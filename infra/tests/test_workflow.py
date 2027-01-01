"""发布工作流与 CI 工作流的断言。"""

import os
import re
import unittest

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORKFLOW = os.path.join(ROOT, ".github", "workflows", "curryxu-com-release.yml")
CI = os.path.join(ROOT, ".github", "workflows", "ci.yml")
ECR_NODE = "public.ecr.aws/docker/library/node:"


def runs(job):
    return "\n".join(s.get("run", "") for s in job["steps"])


def position(job, text):
    found = [i for i, s in enumerate(job["steps"]) if text in s.get("run", "") + s.get("uses", "")]
    assert found, f"没有步骤含 {text}"
    return found[0]


class WorkflowTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(WORKFLOW, encoding="utf-8") as f:
            cls.text = f.read()
        cls.workflow = yaml.safe_load(cls.text)
        # YAML 1.1 把键 on 读成布尔值
        cls.on = cls.workflow[True]
        cls.jobs = cls.workflow["jobs"]

    def test_merge_does_not_release(self):
        """只有 owner 手动从 main 能发布 / 合并不发布"""
        self.assertEqual(list(self.on), ["workflow_dispatch"])
        inputs = self.on["workflow_dispatch"]["inputs"]
        self.assertEqual(set(inputs), {"action", "version", "url"})
        self.assertEqual(
            inputs["action"]["options"],
            ["release-all", "release-auth", "release-web", "rollback-auth", "rollback-web", "smoke"],
        )

    def test_url_has_no_default(self):
        # 首发忘填时要在触发时就被拦下，而不是发布完才对着解析不到本站的域名检查
        url = self.on["workflow_dispatch"]["inputs"]["url"]
        self.assertIs(url["required"], True)
        self.assertNotIn("default", url)

    def test_no_environment_and_credentials_only_for_release_and_rollback(self):
        self.assertEqual(sorted(self.jobs), ["release", "rollback", "smoke"])
        self.assertEqual(self.workflow["permissions"], {"contents": "read"})
        for name, job in self.jobs.items():
            # 带 environment 的任务 sub 不同，会被信任策略拒绝
            self.assertNotIn("environment", job, name)
        for name in ("release", "rollback"):
            self.assertEqual(self.jobs[name]["permissions"], {"contents": "read", "id-token": "write"})
        smoke = self.jobs["smoke"]
        self.assertNotIn("id-token", smoke.get("permissions", {}))
        self.assertNotIn("secrets.", yaml.safe_dump(smoke))
        self.assertNotIn("configure-aws-credentials", yaml.safe_dump(smoke))

    def test_job_selection(self):
        self.assertEqual(self.jobs["release"]["if"], "${{ startsWith(inputs.action, 'release-') }}")
        self.assertEqual(self.jobs["rollback"]["if"], "${{ startsWith(inputs.action, 'rollback-') }}")
        self.assertEqual(self.jobs["smoke"]["if"], "${{ inputs.action == 'smoke' }}")
        self.assertEqual(self.jobs["release"]["runs-on"], "ubuntu-24.04-arm")
        self.assertEqual(
            self.workflow["concurrency"], {"group": "curryxu-com-release", "cancel-in-progress": False}
        )

    def test_release_checks_before_touching_aws(self):
        job = self.jobs["release"]
        order = [
            position(job, "infra/check-version.sh"),
            position(job, "docker pull"),
            position(job, "make check"),
            position(job, "aws-actions/configure-aws-credentials@"),
            position(job, "get-caller-identity"),
            position(job, "infra/release-auth.sh"),
            position(job, "infra/release-web.sh"),
            position(job, "infra/smoke.sh"),
        ]
        self.assertEqual(order, sorted(order))
        for app in ("auth", "home"):
            self.assertLess(position(job, f"pnpm --dir apps/{app} install --frozen-lockfile"), order[2])

    def test_release_installs_what_ci_check_installs(self):
        # 发布作业在 PR 上跑不了，少装了东西只能靠和 CI 对照发现
        with open(CI, encoding="utf-8") as f:
            check = yaml.safe_load(f)["jobs"]["check"]

        def installs(job):
            return {s["run"] for s in job["steps"] if "install --frozen-lockfile" in s.get("run", "")}

        self.assertEqual(installs(self.jobs["release"]), installs(check))
        for job in (self.jobs["release"], check):
            self.assertTrue(any(s.get("uses", "").startswith("astral-sh/setup-uv@") for s in job["steps"]))

    def test_workflows_do_not_reference_old_code(self):
        for path in (WORKFLOW, CI):
            with open(path, encoding="utf-8") as f:
                text = f.read()
            for old in ("apps/web", "apps/api", "NEXT_TELEMETRY_DISABLED"):
                self.assertNotIn(old, text, os.path.basename(path))

    def test_owner_account_id_reaches_release_and_rollback(self):
        # 回滚同样要带上，否则换回旧版本时后台会被关掉
        expected = "${{ secrets.AUTH_OWNER_ACCOUNT_ID }}"
        for name, script in (("release", "release-auth.sh"), ("rollback", "rollback-auth.sh")):
            job = self.jobs[name]
            step = job["steps"][position(job, f"infra/{script}")]
            self.assertEqual(step["env"]["AUTH_OWNER_ACCOUNT_ID"], expected)
        self.assertEqual(self.text.count("AUTH_OWNER_ACCOUNT_ID }}"), 2)

    def test_release_all_runs_auth_then_web(self):
        job = self.jobs["release"]
        steps = job["steps"]
        self.assertEqual(steps[position(job, "infra/release-auth.sh")]["if"], "${{ inputs.action != 'release-web' }}")
        self.assertEqual(steps[position(job, "infra/release-web.sh")]["if"], "${{ inputs.action != 'release-auth' }}")

    def test_base_images_pulled_from_docker_hub_under_ecr_public_names(self):
        # GitHub 的机器匿名拉 ECR Public 常超限额
        with open(os.path.join(ROOT, "Makefile"), encoding="utf-8") as f:
            apps = re.findall(r"^\tdocker build .*?(apps/\S+)", f.read(), re.M)
        self.assertTrue(apps)
        tags = {"26-bookworm-slim"}
        for app in apps:
            with open(os.path.join(ROOT, app, "Dockerfile"), encoding="utf-8") as f:
                tags.update(re.findall(rf"^FROM {re.escape(ECR_NODE)}(\S+)", f.read(), re.M))
        with open(CI, encoding="utf-8") as f:
            check = yaml.safe_load(f)["jobs"]["check"]
        for job in (self.jobs["release"], check):
            script = job["steps"][position(job, "docker pull")]["run"]
            self.assertEqual(set(re.findall(r"docker pull --quiet node:(\S+)", script)), tags)
            for tag in tags:
                self.assertIn(f"docker tag node:{tag} {ECR_NODE}{tag}", script)
            self.assertNotIn("for ", script)

    def test_account_mismatch_stops(self):
        for name in ("release", "rollback"):
            job = self.jobs[name]
            step = job["steps"][position(job, "get-caller-identity")]
            self.assertEqual(step["env"], {"EXPECTED_ACCOUNT_ID": "${{ secrets.EXPECTED_ACCOUNT_ID }}"})
            self.assertIn('[ "$account" = "$EXPECTED_ACCOUNT_ID" ]', step["run"])
            self.assertIn("exit 1", step["run"])
            creds = job["steps"][position(job, "configure-aws-credentials@")]["with"]
            self.assertEqual(creds["role-to-assume"], "${{ secrets.AWS_ROLE_ARN }}")

    def test_account_id_masked_in_public_logs(self):
        for name in ("release", "rollback"):
            job = self.jobs[name]
            creds = job["steps"][position(job, "configure-aws-credentials@")]["with"]
            self.assertIs(creds["mask-aws-account-id"], True, name)

    def test_rollback_is_not_limited_to_current_main(self):
        self.assertNotIn("check-version", runs(self.jobs["rollback"]))

    def test_rollback_scripts_and_smoke(self):
        job = self.jobs["rollback"]
        steps = job["steps"]
        for script, action in (("rollback-auth", "rollback-auth"), ("rollback-web", "rollback-web")):
            step = steps[position(job, f"infra/{script}.sh")]
            self.assertEqual(step["if"], f"${{{{ inputs.action == '{action}' }}}}")
        self.assertLess(position(job, "get-caller-identity"), position(job, "infra/rollback-auth.sh"))
        self.assertLess(position(job, "infra/rollback-web.sh"), position(job, "infra/smoke.sh"))

    def test_inputs_reach_scripts_through_env_only(self):
        # 直接内插进 run 会被当成脚本执行
        for name, job in self.jobs.items():
            self.assertNotIn("${{", runs(job), name)

    def test_third_party_actions_pinned_to_commits(self):
        uses = [s["uses"] for j in self.jobs.values() for s in j["steps"] if "uses" in s]
        self.assertTrue(uses)
        for ref in uses:
            self.assertRegex(ref, r"^[\w.-]+/[\w.-]+@[0-9a-f]{40}$")

    def test_ci_job_names_are_stable(self):
        # 分支保护按检查名认 check；改作业 id 或加 name 都会让必过检查永远等不到
        with open(CI, encoding="utf-8") as f:
            jobs = yaml.safe_load(f)["jobs"]
        self.assertEqual(sorted(jobs), ["check", "e2e", "security"])
        for name, job in jobs.items():
            self.assertNotIn("name", job, name)

    def test_pnpm_version_comes_from_home(self):
        with open(CI, encoding="utf-8") as f:
            ci = yaml.safe_load(f)
        steps = [
            step
            for workflow in (ci, self.workflow)
            for job in workflow["jobs"].values()
            for step in job["steps"]
            if step.get("uses", "").startswith("pnpm/action-setup@")
        ]
        self.assertGreaterEqual(len(steps), 4)
        for step in steps:
            self.assertEqual(step["with"]["package_json_file"], "apps/home/package.json")


if __name__ == "__main__":
    unittest.main()
