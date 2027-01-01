"""curryxu-com-migrate 与 curryxu-com-app 模板的断言。"""

import glob
import json
import os
import re
import unittest

import cfn

AUTH_SRC = os.path.join(os.path.dirname(os.path.dirname(cfn.CFN_DIR)), "apps", "auth", "src")
# 不设也能启动，缺省值就是要用的
OPTIONAL = {"AUTH_EMAIL_DAILY_LIMIT"}
# 服务进程不读：infra/totp-reset.sh 启动一次性任务时传
ONE_OFF = {"TOTP_RESET_EMAIL_SHA256"}
DB_ENV = {"APP_ENV": "production", "DB_HOST": {"Ref": "DbHost"}, "DB_PORT": "5432", "DB_NAME": "curryxu"}
APP_ENV = {
    **DB_ENV,
    "PORT": "4000",
    "AUTH_SITE_ORIGIN": "https://curryxu.com",
    "AUTH_SECRETARY_ORIGIN": "https://mysecretary.curryxu.com",
    "AUTH_BLOG_ORIGIN": "https://blog.curryxu.com",
    "AUTH_COOKIE_DOMAIN": "curryxu.com",
    "EMAIL_PROVIDER": "ses",
    "SES_REGION": "ap-southeast-1",
    "SES_FROM_ADDRESS": "no-reply@curryxu.com",
    "AUTH_OWNER_ACCOUNT_ID": {"Ref": "OwnerAccountId"},
}


def source(name):
    with open(os.path.join(AUTH_SRC, name), encoding="utf-8") as f:
        return f.read()


def variables(text):
    """源码里读取的环境变量名：env.X 与传给解析函数的 'X'。"""
    found = re.findall(r"\benv\.([A-Z][A-Z0-9_]+)|'([A-Z][A-Z0-9]*_[A-Z0-9_]+|PORT)'", text)
    return {dotted or quoted for dotted, quoted in found}


def secret(arn_param, key):
    # 版本段与版本 ID 段都留空：带上版本 ID 的话，换密钥后重启仍会读到旧值
    return {"Fn::Sub": "${" + arn_param + "}:" + key + "::"}


DB_SECRETS = {
    "DB_USER": secret("DbSecretArn", "username"),
    "DB_PASSWORD": secret("DbSecretArn", "password"),
}
APP_SECRETS = {
    **DB_SECRETS,
    **{
        name: secret("AuthSecretArn", name)
        for name in (
            "AUTH_SIGNING_PRIVATE_KEY",
            "AUTH_EXTRA_PUBLIC_KEYS",
            "AUTH_CODE_HMAC_SECRET",
            "AUTH_ORIGIN_SECRETS",
            "AUTH_TOTP_KEY",
        )
    },
}


class TemplateTest(unittest.TestCase):
    name = ""

    @classmethod
    def setUpClass(cls):
        if not cls.name:
            raise unittest.SkipTest("基类")
        cls.template = cfn.load(cls.name)
        cls.resources = cls.template["Resources"]

    def one(self, kind):
        found = [r["Properties"] for r in self.resources.values() if r["Type"] == kind]
        self.assertEqual(len(found), 1, kind)
        return found[0]

    def task(self):
        return self.one("AWS::ECS::TaskDefinition")

    def container(self):
        (container,) = self.task()["ContainerDefinitions"]
        return container

    def environment(self):
        # 带条件的项按条件成立时算；条件本身由各模板的用例断言
        entries = [e["Fn::If"][1] if "Fn::If" in e else e for e in self.container()["Environment"]]
        env = {e["Name"]: e["Value"] for e in entries}
        self.assertEqual(len(env), len(entries), "环境变量重名")
        return env

    def secrets(self):
        entries = self.container()["Secrets"]
        found = {e["Name"]: e["ValueFrom"] for e in entries}
        self.assertEqual(len(found), len(entries), "密钥重名")
        return found

    def check_common(self):
        task = self.task()
        self.assertEqual((task["Cpu"], task["Memory"]), ("256", "512"))
        self.assertEqual(task["RuntimePlatform"], {"CpuArchitecture": "ARM64", "OperatingSystemFamily": "LINUX"})
        self.assertEqual(task["RequiresCompatibilities"], ["FARGATE"])
        self.assertEqual(task["NetworkMode"], "awsvpc")
        self.assertEqual(task["ExecutionRoleArn"], {"Ref": "ExecutionRoleArn"})
        self.assertEqual(self.container()["Image"], {"Fn::Sub": "${RepositoryUri}:${ImageTag}"})
        logs = self.container()["LogConfiguration"]
        self.assertEqual(logs["LogDriver"], "awslogs")
        self.assertEqual(logs["Options"]["awslogs-group"], {"Ref": "LogGroupName"})

    def test_no_iam_alb_or_log_group_resources(self):
        for resource in self.resources.values():
            for prefix in ("AWS::IAM::", "AWS::ElasticLoadBalancingV2::", "AWS::Logs::"):
                self.assertFalse(resource["Type"].startswith(prefix), resource["Type"])
        self.assertNotIn("Fn::ImportValue", json.dumps(self.template, default=str))


class MigrateTest(TemplateTest):
    name = "migrate.yaml"

    def test_task_size_and_image(self):
        self.check_common()
        self.assertEqual(self.task()["Family"], "curryxu-com-migrate")

    def test_command_and_database_settings(self):
        self.assertEqual(self.container()["Name"], "migrate")
        self.assertEqual(self.container()["Command"], ["node", "dist/migrate.js"])
        self.assertEqual(self.environment(), DB_ENV)
        self.assertEqual(self.secrets(), DB_SECRETS)
        # 生产环境缺任何一个，迁移进程直接退出
        self.assertLessEqual({"DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD"}, set(self.environment()) | set(self.secrets()))
        self.assertNotIn("TaskRoleArn", self.task())

    def test_every_database_variable_the_code_reads_is_set(self):
        body = re.search(r"^function database\(.*?^}", source("config.ts"), re.M | re.S).group()
        names = variables(body)
        self.assertIn("DB_PASSWORD", names)
        self.assertLessEqual(names, set(self.environment()) | set(self.secrets()))

    def test_one_task_runs_every_migration(self):
        # 迁移任务只跑 migrate.js，它执行这份清单；新迁移忘了登记就不会上线
        self.assertIn("runMigrations()", source("migrate.ts"))
        listed = re.search(r"^    migrations: \[(.*?)\]", source("database.ts"), re.M | re.S).group(1)
        files = glob.glob(os.path.join(AUTH_SRC, "migrations", "*.ts"))
        self.assertGreaterEqual(len(files), 2)
        for path in files:
            name = re.search(r"export class (\w+)", source(path)).group(1)
            self.assertIn(name, re.split(r"[,\s]+", listed))

    def test_output(self):
        (name,) = [k for k, r in self.resources.items() if r["Type"] == "AWS::ECS::TaskDefinition"]
        self.assertEqual(self.template["Outputs"]["TaskDefinitionArn"]["Value"], {"Ref": name})


class AppTest(TemplateTest):
    name = "app.yaml"

    def test_task_size_and_image(self):
        self.check_common()
        self.assertEqual(self.task()["Family"], "curryxu-com-auth")
        self.assertEqual(self.task()["TaskRoleArn"], {"Ref": "TaskRoleArn"})

    def test_environment_and_secrets(self):
        self.assertEqual(self.environment(), APP_ENV)
        self.assertEqual(self.secrets(), APP_SECRETS)
        self.assertLessEqual({"DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD"}, set(self.environment()) | set(self.secrets()))
        self.assertNotIn("Command", self.container())

    def test_owner_account_id(self):
        """站长编号不回显；没给时任务里根本没有这个变量"""
        parameter = self.template["Parameters"]["OwnerAccountId"]
        self.assertEqual((parameter["Type"], parameter["Default"], parameter["NoEcho"]), ("String", "", True))
        self.assertEqual(
            self.template["Conditions"]["HasOwner"],
            {"Fn::Not": [{"Fn::Equals": [{"Ref": "OwnerAccountId"}, ""]}]},
        )
        (entry,) = [e["Fn::If"] for e in self.container()["Environment"] if "Fn::If" in e]
        self.assertEqual(entry[0], "HasOwner")
        self.assertEqual(entry[2], {"Ref": "AWS::NoValue"})
        self.assertNotIn("OwnerAccountId", json.dumps(self.template.get("Outputs", {}), default=str))

    def test_every_variable_the_code_reads_is_set(self):
        names = variables(source("config.ts").replace("Symbol('AUTH_CONFIG')", "")) - OPTIONAL - ONE_OFF
        self.assertIn("AUTH_SECRETARY_ORIGIN", names)
        self.assertEqual(names, set(self.environment()) | set(self.secrets()))
        # 环境变量只在 config.ts 里解析，别处另读的话上面查不到
        for root, _, files in os.walk(AUTH_SRC):
            for file in files:
                self.assertNotRegex(source(os.path.join(root, file)), r"process\.env[.\[]", file)

    def test_port_and_container_health_check(self):
        self.assertEqual(self.container()["Name"], "auth")
        self.assertEqual(self.container()["PortMappings"], [{"ContainerPort": 4000, "Protocol": "tcp"}])
        health = self.container()["HealthCheck"]
        self.assertEqual(health["Command"][:3], ["CMD", "node", "-e"])
        self.assertIn("http://127.0.0.1:4000/healthz", health["Command"][3])
        self.assertIn("AbortSignal.timeout(", health["Command"][3])

    def test_service(self):
        """登录服务发布失败保留旧版本 / 新版本起不来"""
        service = self.one("AWS::ECS::Service")
        self.assertEqual(service["ServiceName"], "curryxu-com-auth")
        self.assertEqual(service["Cluster"], {"Ref": "ClusterName"})
        self.assertEqual(service["LaunchType"], "FARGATE")
        self.assertEqual(service["DesiredCount"], 1)
        self.assertEqual(
            service["DeploymentConfiguration"],
            {
                "MinimumHealthyPercent": 100,
                "MaximumPercent": 200,
                "DeploymentCircuitBreaker": {"Enable": True, "Rollback": True},
            },
        )
        self.assertEqual(
            service["NetworkConfiguration"]["AwsvpcConfiguration"],
            {
                "AssignPublicIp": "ENABLED",
                "SecurityGroups": [{"Ref": "TaskSecurityGroupId"}],
                "Subnets": {"Ref": "SubnetIds"},
            },
        )
        self.assertEqual(
            service["LoadBalancers"],
            [{"ContainerName": "auth", "ContainerPort": 4000, "TargetGroupArn": {"Ref": "TargetGroupArn"}}],
        )
        (name,) = [k for k, r in self.resources.items() if r["Type"] == "AWS::ECS::TaskDefinition"]
        self.assertEqual(service["TaskDefinition"], {"Ref": name})
        self.assertEqual(self.template["Outputs"]["TaskDefinitionArn"]["Value"], {"Ref": name})


if __name__ == "__main__":
    unittest.main()
