"""infra/README.md 手册：owner 照着粘贴、照着敲，所以内嵌的策略和脚本名必须与仓库一致。"""

import fnmatch
import json
import os
import re
import subprocess
import tempfile
import unittest

import cfn
import jmespath

INFRA_DIR = os.path.dirname(cfn.CFN_DIR)
REPO_ROOT = os.path.dirname(INFRA_DIR)
README = os.path.join(INFRA_DIR, "README.md")
# IAM 托管策略的配额，不计空白
POLICY_LIMIT = 6144
ROLES = {f"arn:aws:iam::*:role/curryxu-com-{name}" for name in ("execution", "task", "ci")}
POLICIES = {f"arn:aws:iam::*:policy/curryxu-com-{name}" for name in ("boundary", "deploy")}
ROLE_WRITES = {
    "iam:CreateRole",
    "iam:PutRolePolicy",
    "iam:DeleteRolePolicy",
    "iam:DeleteRole",
    "iam:UpdateAssumeRolePolicy",
}


def as_list(value):
    return value if isinstance(value, list) else [value]


def read(path):
    with open(path, encoding="utf-8") as handle:
        return handle.read()


def policy(name):
    return json.loads(read(os.path.join(INFRA_DIR, "iam", name + ".json")))


def statements(document, effect):
    return [s for s in document["Statement"] if s["Effect"] == effect]


def arns(value):
    """策略里任意深度的 ARN 字符串（Resource、Condition 等）。"""
    if isinstance(value, dict):
        value = list(value.values())
    if isinstance(value, list):
        return [arn for item in value for arn in arns(item)]
    return [value] if isinstance(value, str) and value.startswith("arn:") else []


def grants_iam_write(pattern):
    """动作写法（可带通配）是否够得着任何 iam:Create*、Put*、Attach*、Update*。"""
    service, colon, name = pattern.lower().partition(":")
    if not fnmatch.fnmatchcase("iam", service):
        return False
    head = re.split(r"[*?]", name)[0]
    wild = head != name or not colon
    return any(head.startswith(verb) or (wild and verb.startswith(head)) for verb in ("create", "put", "attach", "update"))


def readme_queries():
    """手册 bash 代码块里的 --query，按 shell 规则还原成 CLI 实际收到的表达式；变量换成占位值。"""
    found = []
    for block in re.findall(r"^```bash\n(.*?)^```$", read(README), re.M | re.S):
        for single, double, bare in re.findall(r"""--query (?:'([^']*)'|"((?:\\.|[^"\\])*)"|([^\s'")]+))""", block):
            single = single or bare
            if double:
                double = re.sub(r"(?<!\\)\$\{?\w+\}?", "VAR", double)
                single = re.sub(r"\\([`\"$\\])", r"\1", double)
            found.append(single)
    return found


class ReadmeQueryTest(unittest.TestCase):
    """假 aws 不执行 --query：手册里照抄执行的表达式在这里用真的 jmespath 跑。"""

    def search(self, needle, data):
        matched = {q for q in readme_queries() if needle in q}
        self.assertEqual(len(matched), 1, f"{needle}: {matched}")
        return jmespath.search(matched.pop(), data)

    def test_all_compile(self):
        queries = readme_queries()
        # 一条都不能漏抽
        blocks = "".join(re.findall(r"^```bash\n(.*?)^```$", read(README), re.M | re.S))
        self.assertEqual(len(queries), blocks.count("--query "))
        for query in queries:
            with self.subTest(query):
                self.assertNotRegex(query, r"(?<![\w!])![A-Za-z_]\w*\.")
                jmespath.compile(query)

    def test_stack_outputs_and_exports(self):
        stacks = {"Stacks": [{"Outputs": [{"OutputKey": "VAR", "OutputValue": "v"}]}]}
        self.assertEqual(self.search("OutputKey=='VAR'", stacks), "v")
        exports = {"Exports": [{"Name": "mysecretary-base-RepositoryUri"}, {"Name": "other"}]}
        self.assertEqual(self.search("starts_with(Name", exports), ["mysecretary-base-RepositoryUri"])

    def test_listener_and_rules(self):
        rules = {"Rules": [
            {"Priority": "120", "Conditions": [1], "Actions": [{"Type": "forward", "TargetGroupArn": "tg"}]},
            {"Priority": "default", "Conditions": [], "Actions": [{"Type": "fixed-response"}]},
        ]}
        # 摘要不含默认动作（步 7 本来就要改它）
        self.assertEqual(
            self.search('Priority!=`"default"`', rules),
            [["120", [1], [{"Type": "forward", "TargetGroupArn": "tg"}]]],
        )
        self.assertEqual(self.search("Priority=='120'", rules), ["tg"])
        listeners = {"Listeners": [{"Certificates": [{"CertificateArn": "c"}], "DefaultActions": [{"Type": "forward"}]}]}
        self.assertEqual(self.search("CertificateArn, DefaultActions]", listeners), [["c"], [{"Type": "forward"}]])
        # 删 mysecretary-site 之前核对：默认证书和目标组是不是原来的；固定 404 没有目标组
        original = {"Listeners": [{
            "Certificates": [{"CertificateArn": "old"}],
            "DefaultActions": [{"Type": "forward", "TargetGroupArn": "tg"}],
        }]}
        self.assertEqual(self.search("DefaultActions[0]", original), ["old", "tg"])
        self.assertEqual(self.search("DefaultActions[0]", listeners), ["c", None])

    def test_database_rules(self):
        group = lambda rule, egress: {
            "SecurityGroupRuleId": rule, "IsEgress": egress, "FromPort": 5432, "ToPort": 5433,
            "ReferencedGroupInfo": {"GroupId": "sg-task"},
        }
        data = {"SecurityGroupRules": [group("sgr-in", False), group("sgr-out", True)]}
        self.assertEqual(self.search("[SecurityGroupRuleId,FromPort", data), [["sgr-in", 5432, 5433, "sg-task"]])

    def test_own_database_rule(self):
        """撤临时规则前的守卫：只认任务安全组自己的 5432-5432 入站规则"""
        def rule(name, **changes):
            base = {
                "SecurityGroupRuleId": name, "IsEgress": False, "IpProtocol": "tcp", "FromPort": 5432,
                "ToPort": 5432, "ReferencedGroupInfo": {"GroupId": "VAR"},
            }
            return {**base, **changes}

        data = {"SecurityGroupRules": [
            rule("sgr-own"), rule("sgr-temp", ToPort=5433), rule("sgr-out", IsEgress=True),
            rule("sgr-login", ReferencedGroupInfo={"GroupId": "sg-login"}),
        ]}
        self.assertEqual(self.search("GroupId=='VAR'", data), ["sgr-own"])

    def test_change_set_rows(self):
        data = {"Changes": [{"ResourceChange": {"Action": "Remove", "LogicalResourceId": "DbIngress"}}]}
        self.assertEqual(self.search("LogicalResourceId,Replacement]", data), [["Remove", "DbIngress", None]])
        data["Changes"][0]["ResourceChange"]["PolicyAction"] = "Retain"
        self.assertEqual(self.search("LogicalResourceId,PolicyAction]", data), [["Remove", "DbIngress", "Retain"]])

    def test_site_resources_skip_removed(self):
        """步 9 退回时判断 4 个资源在不在秘书栈里：移出、删掉的条目不算"""
        data = {"StackResources": [
            {"LogicalResourceId": "HostRule", "ResourceStatus": "CREATE_COMPLETE"},
            {"LogicalResourceId": "Repository", "ResourceStatus": "DELETE_SKIPPED"},
            {"LogicalResourceId": "TargetGroup", "ResourceStatus": "DELETE_COMPLETE"},
        ]}
        self.assertEqual(self.search("'DELETE_SKIPPED'].LogicalResourceId", data), ["HostRule"])
        self.assertEqual(self.search("'DELETE_SKIPPED'].[", data), [["HostRule", "CREATE_COMPLETE"]])

    def test_old_certificate_excludes_new(self):
        arn = "arn:aws:acm:ap-southeast-1:123456789012:certificate/"
        data = {"CertificateSummaryList": [
            {"DomainName": "mysecretary.curryxu.com", "CertificateArn": "VAR"},
            {"DomainName": "mysecretary.curryxu.com", "CertificateArn": arn + "old"},
            {"DomainName": "blog.curryxu.com", "CertificateArn": arn + "blog"},
        ]}
        self.assertEqual(self.search("CertificateSummaryList", data), [arn + "old"])

    def test_records_and_secret_version(self):
        records = {"ResourceRecordSets": [
            {"Name": "mysecretary.curryxu.com.", "Type": "A"},
            {"Name": "_abc.mysecretary.curryxu.com.", "Type": "CNAME"},
        ]}
        self.assertEqual(self.search("Type=='A'", records), [records["ResourceRecordSets"][0]])
        self.assertEqual(self.search("Type=='CNAME'", records), ["_abc.mysecretary.curryxu.com."])
        versions = {"Versions": [
            {"VersionId": "old", "VersionStages": ["AWSPREVIOUS"]},
            {"VersionId": "now", "VersionStages": ["AWSCURRENT"]},
        ]}
        self.assertEqual(self.search("AWSCURRENT", versions), ["now"])


# 问两次 yes 的假脚本
ASKING = """#!/bin/bash
for tip in '确认按误报处理，输入 yes：' '输入 yes 执行：'; do
  printf '%s' "$tip"
  answer=""
  read -r answer || true
  [ "$answer" = yes ] || { echo '没有输入 yes，什么都没改' >&2; exit 1; }
done
echo 完成
"""


class CutoverEnvTest(unittest.TestCase):
    """切换当天的环境文件：先看清单再回答，查不到时不能报“没变”。"""

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = temp.name
        self.run_dir = os.path.join(self.home, "curryxuxiaogang", "cutover-run")
        os.makedirs(self.run_dir)
        block = re.search(r"^#### 环境文件$.*?^```bash\n(.*?)^```$", read(README), re.M | re.S)[1]
        self.write(os.path.join(self.run_dir, "env.sh"), block)
        self.write(os.path.join(self.home, "asking.sh"), ASKING)

    def write(self, path, text):
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(text)
        os.chmod(path, 0o755)

    def bash(self, script):
        # 每次都是新的 shell，和协调会话一样
        done = subprocess.run(
            ["/bin/bash"], input=". ~/curryxuxiaogang/cutover-run/env.sh\n" + script, text=True, capture_output=True,
            timeout=60, env={**os.environ, "HOME": self.home, "PATH": self.home + ":/usr/bin:/bin"},
        )
        return done.stdout

    def test_answers_one_prompt_at_a_time(self):
        self.assertIn("在等回答", self.bash("ask job bash ~/asking.sh"))
        self.assertIn("还没结束", self.bash("ask job bash ~/asking.sh"))
        second = self.bash("answer job")
        self.assertIn("在等回答", second)
        self.assertNotIn("完成", second)
        self.assertRegex(self.bash("answer job"), r"完成\n\n退出码 0\n")
        self.assertIn("没在等回答", self.bash("answer job"))

    def test_no_stops_the_script(self):
        self.bash("ask job bash ~/asking.sh")
        self.assertRegex(self.bash("answer job no"), r"什么都没改\n\n退出码 1\n")

    def test_dead_script_is_not_waiting(self):
        self.bash("ask job bash ~/asking.sh")
        # 整个进程组一起停掉，日志里没有退出码
        self.bash('pkill -P "$(cat "$ST/job.pid")"; kill "$(cat "$ST/job.pid")"; sleep 1')
        self.assertIn("没在等回答", self.bash("answer job"))
        self.assertIn("在等回答", self.bash("ask job bash ~/asking.sh"))
        self.bash("answer job no")

    def test_alarm_counts_from_the_end(self):
        self.bash("ask job true")
        self.assertIn(int(self.bash("left job 300")), range(290, 301))
        self.assertIn("到点了", self.bash("alarm job 1"))
        # 没有结束时间就当作到点，不能一直等
        self.assertIn("到点了", self.bash("alarm other 300"))

    def test_failed_lookup_prints_nothing(self):
        for reply in ("exit 1", "echo '[]'", "exit 0"):
            with self.subTest(reply):
                self.write(os.path.join(self.home, "aws"), "#!/bin/bash\n" + reply + "\n")
                self.assertEqual(self.bash("L=x ZONE=x; rulehash; dns"), "")

    def test_saved_values_survive(self):
        self.bash("X=$'a\\tb\\n\"c\" $d'; save X")
        self.assertEqual(self.bash("printf %s \"$X\""), 'a\tb\n"c" $d')


class ReadmeTest(unittest.TestCase):
    def test_sections(self):
        headings = re.findall(r"^## (.+)$", read(README), re.M)
        for title in ("权限", "上线", "发布与回滚", "更换密钥", "踩坑检查", "费用", "拆除顺序", "收信转发"):
            self.assertIn(title, headings)

    def test_embedded_policies_match_iam_files(self):
        blocks = re.findall(r"^```json\n(.*?)^```$", read(README), re.M | re.S)
        self.assertEqual(len(blocks), 2)
        for block, name in zip(blocks, ("curryxu-com-boundary", "curryxu-com-deploy")):
            with self.subTest(name):
                self.assertEqual(json.loads(block), policy(name))
                self.assertLessEqual(len("".join(block.split())), POLICY_LIMIT)
                file_text = read(os.path.join(INFRA_DIR, "iam", name + ".json"))
                self.assertLessEqual(len("".join(file_text.split())), POLICY_LIMIT)

    def test_cannot_create_role_without_boundary(self):
        """本机部署身份不能提权 / 不带边界建角色"""
        deploy = policy("curryxu-com-deploy")
        seen = set()
        for statement in statements(deploy, "Allow"):
            self.assertNotIn("NotAction", statement)
            writes = {a for a in as_list(statement["Action"]) if grants_iam_write(a) or a in ROLE_WRITES}
            if not writes:
                continue
            # 通配或清单之外的写动作一律不许，哪怕带了条件
            self.assertLessEqual(writes, ROLE_WRITES)
            seen |= writes
            self.assertLessEqual(set(as_list(statement["Resource"])), ROLES)
            self.assertEqual(
                statement.get("Condition"),
                # 边界只能是本账号或 AWS 托管的策略，账号段写 * 不放宽上限
                {"ArnLike": {"iam:PermissionsBoundary": "arn:aws:iam::*:policy/curryxu-com-boundary"}},
            )
        self.assertEqual(seen, ROLE_WRITES)
        denied = {
            action: set(as_list(s["Resource"]))
            for s in statements(deploy, "Deny")
            for action in as_list(s["Action"])
        }
        for action in ("iam:PutRolePermissionsBoundary", "iam:DeleteRolePermissionsBoundary"):
            self.assertEqual(denied[action], {"arn:aws:iam::*:role/curryxu-com-*"})
        for action in (
            "iam:CreatePolicyVersion",
            "iam:SetDefaultPolicyVersion",
            "iam:DeletePolicyVersion",
            "iam:DeletePolicy",
        ):
            self.assertEqual(denied[action], POLICIES)

    def test_boundary_caps_wider_role_policy(self):
        """本机部署身份不能提权 / 带边界的角色写了更大的权限"""
        for statement in statements(policy("curryxu-com-boundary"), "Allow"):
            self.assertNotIn("NotAction", statement)
            for action in as_list(statement["Action"]):
                self.assertNotEqual(action, "*")
                if action.lower().startswith("iam:"):
                    self.assertIn(action, ("iam:PassRole", "iam:GetRole"))

    def test_no_policy_variable_before_the_arn_resource_part(self):
        # 控制台拒绝过账号段带变量的写法（The policy failed legacy parsing，推测是变量名里的冒号），ValidatePolicy 查不出
        for name in ("curryxu-com-boundary", "curryxu-com-deploy"):
            found = arns(policy(name)["Statement"])
            self.assertTrue(found)
            for arn in found:
                with self.subTest(name, arn=arn):
                    self.assertNotIn("${", ":".join(arn.split(":", 5)[:5]))

    def test_release_commands_fill_required_url(self):
        commands = re.findall(r"^gh workflow run .+$", read(README), re.M)
        self.assertGreaterEqual(len(commands), 5)
        for command in commands:
            self.assertIn(" -f url=https://", command)

    def test_no_local_curl_to_site_domains(self):
        # owner 的电脑访问不了 *.curryxu.com
        for block in re.findall(r"^```bash\n(.*?)^```$", read(README), re.M | re.S):
            self.assertNotRegex(block, r"curl[^\n]*curryxu\.com(?!-)")

    def test_mail_section(self):
        """失败可知且可找回：手册说得清怎样取信、移出抑制名单、停用"""
        section = re.search(r"^## 收信转发$(.*?)(?=^## )", read(README), re.M | re.S)
        self.assertIsNotNone(section)
        text = section[1]
        for needle in (
            "infra/mail.sh", "infra/mail.sh off", "FORWARD_TO=", "aws s3 cp", "messageId",
            "get-suppressed-destination", "delete-suppressed-destination",
            *(f"support-mail-{n}" for n in ("alert", "errors", "dropped", "bounce", "complaint", "reject")),
            "6 个告警", "空桶", "`received`", "`duplicate_", "AMAZON_SES_SETUP_NOTIFICATION",
        ):
            self.assertIn(needle, text)
        self.assertRegex(text, "首次部署失败.*空桶.*控制台")
        self.assertIn("--filter-pattern '?held_scan ?held_dmarc ?held_loop'", text)
        self.assertRegex(text, "每周至少.*日志只留 14 天")
        self.assertIn("--stack-name support-mail ", text)
        self.assertNotRegex(text, r"--stack-name curryxu-com-mail|curryxu-com-mail-(alert|errors|dropped|bounce|complaint|reject)")
        for block in re.findall(r"^```bash\n(.*?)^```$", text, re.M | re.S):
            self.assertNotRegex(block, r"(?<![\w-])rm(?![\w-])")

    def test_mail_yearly_cleanup(self):
        """载明客服来信的处理：QQ 邮箱每年清理"""
        text = re.search(r"^## 收信转发$(.*?)(?=^## )", read(README), re.M | re.S)[1]
        for needle in (
            "每年清一次", "已发送", "已删除", "垃圾箱", "1 年",
            "收件箱", "草稿箱", "自建", "12 个月", "[未直接转发]", "forwarder@curryxu.com",
            "「客服」文件夹", "移进去",
        ):
            self.assertIn(needle, text)

    def test_two_step_section(self):
        """验证器密钥加密存放 / 部署、运维清除两步验证：上线每一步都有命令和身份"""
        section = re.search(r"^## 两步验证$(.*?)(?=^## )", read(README), re.M | re.S)
        self.assertIsNotNone(section)
        text = section[1]
        blocks = re.findall(r"^```bash\n(.*?)^```$", text, re.M | re.S)
        # 每个代码块第一行标身份
        for block in blocks:
            self.assertRegex(block, r"\A# 【(curryxu|GitHub)】")
        commands = "".join(blocks)
        # 与账号页改版同一天上线：网页 → 补密钥 → 登录服务；release-all 会先发登录服务
        order = ("action=release-web", "infra/secrets.sh totp-key", "action=release-auth")
        self.assertEqual(sorted(order, key=commands.index), list(order))
        self.assertNotIn("action=release-all", commands)
        for needle in ("infra/totp-reset.sh <邮箱>", "action=rollback-auth"):
            self.assertIn(needle, commands)
        for needle in ("LEGAL_VERSION", "恢复码", "无痕窗口", "docs/contracts/login.md"):
            self.assertIn(needle, text)

    def test_teardown_removes_mail_before_shared_stack(self):
        """收信栈用着秘书的发信身份与告警主题"""
        section = re.search(r"^## 拆除顺序$(.*)", read(README), re.M | re.S)[1]
        before = section.split("1. ", 1)[0]
        for needle in ("`support-mail`", "停用与撤销"):
            self.assertIn(needle, before)

    def test_referenced_scripts_are_executable(self):
        scripts = set(re.findall(r"infra/[A-Za-z0-9_./-]*?\.sh", read(README)))
        for name in (
            "base edge ci secrets cutover dns cleanup-old release-auth release-web "
            "rollback-auth rollback-web smoke mail totp-reset"
        ).split():
            self.assertIn(f"infra/{name}.sh", scripts)
        for script in sorted(scripts):
            with self.subTest(script):
                path = os.path.join(REPO_ROOT, script)
                self.assertTrue(os.path.isfile(path))
                self.assertTrue(os.access(path, os.X_OK))


if __name__ == "__main__":
    unittest.main()
