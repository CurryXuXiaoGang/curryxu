"""curryxu-com-migrate 与 curryxu-com-app 模板的断言。"""

import json
import unittest

import cfn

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
}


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
        entries = self.container()["Environment"]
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
