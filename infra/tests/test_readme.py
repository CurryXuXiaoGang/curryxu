"""infra/README.md 手册：owner 照着粘贴、照着敲，所以内嵌的策略和脚本名必须与仓库一致。"""

import fnmatch
import json
import os
import re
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
    """假 aws 不执行 --query：手册里照抄执行的表达式在这里用真的 jmespath 编译。"""

    def test_all_compile(self):
        queries = readme_queries()
        # 一条都不能漏抽
        blocks = "".join(re.findall(r"^```bash\n(.*?)^```$", read(README), re.M | re.S))
        self.assertEqual(len(queries), blocks.count("--query "))
        for query in queries:
            with self.subTest(query):
                self.assertNotRegex(query, r"(?<![\w!])![A-Za-z_]\w*\.")
                jmespath.compile(query)


class ReadmeTest(unittest.TestCase):
    def test_shared_section_is_daily(self):
        """共用资源由本仓库统一管理：手册只讲日常更新"""
        text = read(README)
        section = re.search(r"^## 共用栈$(.*?)(?=^## )", text, re.M | re.S)
        self.assertIsNotNone(section)
        for command in ("apply", "compare", "lock"):
            self.assertIn(f"bash infra/shared.sh {command}`", section[1])
        for gone in ("切换共用栈", "rollback u", "shared-u", "apply final"):
            self.assertNotIn(gone, text)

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
            "base edge ci secrets dns release-auth release-web "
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
