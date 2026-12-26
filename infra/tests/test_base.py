"""curryxu-com-base 模板与两份 IAM 策略的断言。"""

import fnmatch
import glob
import json
import os
import re
import subprocess
import unittest

import cfn

AUTH_SRC = os.path.join(os.path.dirname(os.path.dirname(cfn.CFN_DIR)), "apps", "auth", "src")
IAM_DIR = os.path.join(os.path.dirname(cfn.CFN_DIR), "iam")
REGION = "ap-southeast-1"
ACCOUNT = "123456789012"
# 校验角色权限时给参数代入的样例值，形状与 base.sh 实际传的一致
SAMPLE = {
    "AWS::Partition": "aws",
    "AWS::Region": REGION,
    "AWS::AccountId": ACCOUNT,
    "DomainName": "curryxu.com",
    "AuthSecretArn": f"arn:aws:secretsmanager:{REGION}:{ACCOUNT}:secret:curryxu-com/auth-AbCdEf",
    "DbSecretArn": f"arn:aws:secretsmanager:{REGION}:{ACCOUNT}:secret:curryxu/db-AbCdEf",
    "SesIdentityArn": f"arn:aws:ses:{REGION}:{ACCOUNT}:identity/curryxu.com",
}


def as_list(value):
    return value if isinstance(value, list) else [value]


class BaseTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.template = cfn.load("base.yaml")
        cls.resources = cls.template["Resources"]

    def of_type(self, kind):
        return {k: v["Properties"] for k, v in self.resources.items() if v["Type"] == kind}

    def one(self, kind):
        found = self.of_type(kind)
        self.assertEqual(len(found), 1, f"{kind}: {list(found)}")
        return next(iter(found.items()))


class ParametersTest(BaseTest):
    def test_parameters(self):
        self.assertEqual(
            set(self.template["Parameters"]),
            {
                "DomainName", "VpcId", "SubnetIds", "ListenerArn", "AlbSecurityGroupId",
                "AlbFullName", "ClusterName", "DbHost", "DbSecurityGroupId", "DbSecretArn",
                "AuthSecretArn", "AuthSecretVersionId", "SesIdentityArn", "AlertTopicArn",
                "DbInstanceId", "MonthlyBudgetUsd", "BudgetEmail", "OriginAltDiffers",
            },
        )
        self.assertEqual(self.template["Parameters"]["DomainName"]["Default"], "curryxu.com")
        self.assertEqual(self.template["Parameters"]["MonthlyBudgetUsd"]["Default"], 20)
        self.assertTrue(self.template["Parameters"]["BudgetEmail"]["NoEcho"])

    def test_outputs(self):
        self.assertEqual(
            set(self.template["Outputs"]),
            {
                "RepositoryUri", "SubnetIds", "ClusterName", "DbHost", "DbSecretArn",
                "AuthSecretArn", "SesIdentityArn", "TargetGroupArn", "TaskSecurityGroupId",
                "ExecutionRoleArn", "TaskRoleArn", "LogGroupName",
            },
        )

    def test_no_import_value_in_any_template(self):
        paths = glob.glob(os.path.join(cfn.CFN_DIR, "*.yaml"))
        self.assertTrue(paths)
        for path in paths:
            self.assertNotIn("Fn::ImportValue", json.dumps(cfn.load(path), default=str), path)


class ListenerRuleTest(BaseTest):
    def rules(self):
        return {p["Priority"]: p for p in self.of_type("AWS::ElasticLoadBalancingV2::ListenerRule").values()}

    def secret_ref(self, key):
        return {
            "Fn::Sub": "{{resolve:secretsmanager:${AuthSecretArn}:SecretString:"
            + key
            + "::${AuthSecretVersionId}}}"
        }

    def test_bypass_cdn_priorities_110_and_111_on_shared_listener(self):
        rules = self.rules()
        self.assertEqual(sorted(rules), [110, 111])
        for rule in rules.values():
            self.assertEqual(rule["ListenerArn"], {"Ref": "ListenerArn"})

    def test_bypass_cdn_110_requires_host_and_origin_secret(self):
        """接口与页面同源且只经 CDN / 绕过 CDN"""
        rule = self.rules()[110]
        self.assertEqual(
            rule["Conditions"],
            [
                {"Field": "host-header", "Values": [{"Ref": "DomainName"}]},
                {
                    "Field": "http-header",
                    "HttpHeaderConfig": {
                        "HttpHeaderName": "X-Origin-Verify",
                        "Values": [
                            self.secret_ref("ORIGIN_SEND"),
                            {"Fn::If": ["HasAltOrigin", self.secret_ref("ORIGIN_ALT"), {"Ref": "AWS::NoValue"}]},
                        ],
                    },
                },
            ],
        )
        target_group, _ = self.one("AWS::ElasticLoadBalancingV2::TargetGroup")
        self.assertEqual(rule["Actions"], [{"Type": "forward", "TargetGroupArn": {"Ref": target_group}}])

    def test_rotate_origin_secret_alt_value_only_when_it_differs(self):
        parameter = self.template["Parameters"]["OriginAltDiffers"]
        self.assertEqual(parameter["AllowedValues"], ["true", "false"])
        # 没有默认值：漏传时部署要失败，而不是悄悄只认一个值
        self.assertNotIn("Default", parameter)
        self.assertEqual(
            self.template["Conditions"]["HasAltOrigin"],
            {"Fn::Equals": [{"Ref": "OriginAltDiffers"}, "true"]},
        )
        values = self.rules()[110]["Conditions"][1]["HttpHeaderConfig"]["Values"]
        for differs, keys in (("true", ["ORIGIN_SEND", "ORIGIN_ALT"]), ("false", ["ORIGIN_SEND"])):
            resolved = []
            for value in values:
                if "Fn::If" in value:
                    value = value["Fn::If"][1 if differs == "true" else 2]
                if value != {"Ref": "AWS::NoValue"}:
                    resolved.append(value)
            self.assertEqual(resolved, [self.secret_ref(k) for k in keys], differs)

    def test_bypass_cdn_111_is_host_only_fixed_403(self):
        """接口与页面同源且只经 CDN / 绕过 CDN"""
        rule = self.rules()[111]
        self.assertEqual(rule["Conditions"], [{"Field": "host-header", "Values": [{"Ref": "DomainName"}]}])
        self.assertEqual(len(rule["Actions"]), 1)
        self.assertEqual(rule["Actions"][0]["Type"], "fixed-response")
        self.assertEqual(rule["Actions"][0]["FixedResponseConfig"]["StatusCode"], "403")


class ResourceTest(BaseTest):
    def test_target_group(self):
        _, group = self.one("AWS::ElasticLoadBalancingV2::TargetGroup")
        self.assertEqual(group["Name"], "curryxu-com-auth")
        self.assertEqual((group["Port"], group["Protocol"], group["TargetType"]), (4000, "HTTP", "ip"))
        self.assertEqual(group["HealthCheckPath"], "/healthz")

    def test_certificate_covers_only_domain_and_writes_no_dns(self):
        name, cert = self.one("AWS::CertificateManager::Certificate")
        self.assertEqual(cert["DomainName"], {"Ref": "DomainName"})
        self.assertEqual(cert["ValidationMethod"], "DNS")
        self.assertNotIn("DomainValidationOptions", cert)
        self.assertNotIn("SubjectAlternativeNames", cert)
        _, attached = self.one("AWS::ElasticLoadBalancingV2::ListenerCertificate")
        self.assertEqual(attached["ListenerArn"], {"Ref": "ListenerArn"})
        self.assertEqual(attached["Certificates"], [{"CertificateArn": {"Ref": name}}])
        self.assertEqual(self.of_type("AWS::Route53::RecordSet"), {})

    def test_repository_tags_are_immutable(self):
        _, repo = self.one("AWS::ECR::Repository")
        self.assertEqual(repo["RepositoryName"], "curryxu-com-auth")
        self.assertEqual(repo["ImageTagMutability"], "IMMUTABLE")

    def test_log_group(self):
        _, group = self.one("AWS::Logs::LogGroup")
        self.assertEqual((group["LogGroupName"], group["RetentionInDays"]), ("/ecs/curryxu-com/auth", 14))

    def test_task_security_group_only_from_alb(self):
        _, group = self.one("AWS::EC2::SecurityGroup")
        self.assertEqual(
            group["SecurityGroupIngress"],
            [{"IpProtocol": "tcp", "FromPort": 4000, "ToPort": 4000,
              "SourceSecurityGroupId": {"Ref": "AlbSecurityGroupId"}}],
        )
        # EC2 拒绝非 ASCII 的描述
        self.assertTrue(group["GroupDescription"].isascii())

    def test_database_ingress_is_a_standalone_resource(self):
        task_group, _ = self.one("AWS::EC2::SecurityGroup")
        _, ingress = self.one("AWS::EC2::SecurityGroupIngress")
        self.assertEqual(ingress["GroupId"], {"Ref": "DbSecurityGroupId"})
        self.assertEqual((ingress["FromPort"], ingress["ToPort"], ingress["IpProtocol"]), (5432, 5432, "tcp"))
        self.assertEqual(ingress["SourceSecurityGroupId"], {"Ref": task_group})


class RoleTest(BaseTest):
    def setUp(self):
        with open(os.path.join(IAM_DIR, "curryxu-com-boundary.json"), encoding="utf-8") as f:
            self.boundary = json.load(f)["Statement"]
        self.roles = {p["RoleName"]: p for p in self.of_type("AWS::IAM::Role").values()}

    def resolve(self, value):
        if isinstance(value, str):
            return value
        if "Ref" in value:
            return SAMPLE[value["Ref"]]
        if "Fn::Sub" in value:
            return re.sub(r"\$\{([^}]+)\}", lambda m: SAMPLE[m.group(1)], value["Fn::Sub"])
        logical, attribute = value["Fn::GetAtt"]
        resource = self.resources[logical]
        self.assertEqual(attribute, "Arn")
        self.assertEqual(resource["Type"], "AWS::ECR::Repository")
        return f"arn:aws:ecr:{REGION}:{ACCOUNT}:repository/{resource['Properties']['RepositoryName']}"

    def statements(self, role_name):
        return [s for p in self.roles[role_name]["Policies"] for s in p["PolicyDocument"]["Statement"]]

    def within_boundary(self, action, resource, condition):
        return any(
            b["Effect"] == "Allow"
            and any(fnmatch.fnmatchcase(action, a) for a in as_list(b["Action"]))
            and any(fnmatch.fnmatchcase(resource, r) for r in as_list(b["Resource"]))
            # 边界带条件时角色语句要带同样的条件，否则写的和实际能用的不一致
            and ("Condition" not in b or b["Condition"] == condition)
            for b in self.boundary
        )

    def test_fixed_names_boundary_and_inline_only(self):
        self.assertEqual(sorted(self.roles), ["curryxu-com-execution", "curryxu-com-task"])
        for role in self.roles.values():
            self.assertEqual(
                role["PermissionsBoundary"],
                {"Fn::Sub": "arn:${AWS::Partition}:iam::${AWS::AccountId}:policy/curryxu-com-boundary"},
            )
            # 本机部署身份没有挂托管策略的权限
            self.assertNotIn("ManagedPolicyArns", role)
            trust = role["AssumeRolePolicyDocument"]["Statement"]
            self.assertEqual([s["Principal"] for s in trust], [{"Service": "ecs-tasks.amazonaws.com"}])

    def test_every_allow_is_within_boundary(self):
        for name in self.roles:
            for statement in self.statements(name):
                self.assertEqual(statement["Effect"], "Allow")
                self.assertNotIn("NotAction", statement)
                for action in as_list(statement["Action"]):
                    self.assertNotIn("*", action)
                    for resource in as_list(statement["Resource"]):
                        resolved = self.resolve(resource)
                        self.assertTrue(
                            self.within_boundary(action, resolved, statement.get("Condition")),
                            f"{name}: {action} {resolved}",
                        )

    def test_execution_role_can_pull_log_and_read_both_secrets(self):
        granted = {a for s in self.statements("curryxu-com-execution") for a in as_list(s["Action"])}
        self.assertEqual(
            granted,
            {
                "ecr:GetAuthorizationToken", "ecr:BatchCheckLayerAvailability", "ecr:BatchGetImage",
                "ecr:GetDownloadUrlForLayer", "logs:CreateLogStream", "logs:PutLogEvents",
                "secretsmanager:GetSecretValue",
            },
        )
        secrets = [
            self.resolve(r)
            for s in self.statements("curryxu-com-execution")
            if "secretsmanager:GetSecretValue" in as_list(s["Action"])
            for r in as_list(s["Resource"])
        ]
        self.assertEqual(secrets, [SAMPLE["AuthSecretArn"], SAMPLE["DbSecretArn"]])

    def test_task_role_only_sends_as_no_reply(self):
        statements = self.statements("curryxu-com-task")
        self.assertEqual(len(statements), 1)
        self.assertEqual(as_list(statements[0]["Action"]), ["ses:SendEmail"])
        self.assertEqual(as_list(statements[0]["Resource"]), [{"Ref": "SesIdentityArn"}])
        self.assertEqual(
            statements[0]["Condition"], {"StringEquals": {"ses:FromAddress": "no-reply@curryxu.com"}}
        )


class AlarmTest(BaseTest):
    def alarms(self):
        return {p["AlarmName"]: p for p in self.of_type("AWS::CloudWatch::Alarm").values()}

    def check(self, name, **expected):
        alarm = self.alarms()[name]
        for key, value in expected.items():
            self.assertEqual(alarm.get(key), value, f"{name}.{key}")

    def target_dimensions(self):
        group, _ = self.one("AWS::ElasticLoadBalancingV2::TargetGroup")
        return [
            {"Name": "TargetGroup", "Value": {"Fn::GetAtt": [group, "TargetGroupFullName"]}},
            {"Name": "LoadBalancer", "Value": {"Ref": "AlbFullName"}},
        ]

    def test_alarms_notify_alert_topic(self):
        """故障告警发给 owner / 服务没有健康实例；注销通知送不到；共用数据库快满"""
        self.assertEqual(
            sorted(self.alarms()),
            [
                "curryxu-com-account-event-stuck", "curryxu-com-auth-5xx",
                "curryxu-com-auth-unhealthy", "curryxu-com-db-connections",
                "curryxu-com-db-free-storage", "curryxu-com-ses-bounce", "curryxu-com-ses-complaint",
            ],
        )
        for alarm in self.alarms().values():
            self.assertEqual(alarm["AlarmActions"], [{"Ref": "AlertTopicArn"}])

    def test_no_healthy_instance(self):
        """故障告警发给 owner / 服务没有健康实例"""
        self.check(
            "curryxu-com-auth-unhealthy",
            Namespace="AWS/ApplicationELB", MetricName="HealthyHostCount", Statistic="Maximum",
            Period=60, EvaluationPeriods=5, DatapointsToAlarm=5, Threshold=1,
            ComparisonOperator="LessThanThreshold", TreatMissingData="breaching",
            Dimensions=self.target_dimensions(),
        )

    def test_target_5xx(self):
        self.check(
            "curryxu-com-auth-5xx",
            Namespace="AWS/ApplicationELB", MetricName="HTTPCode_Target_5XX_Count", Statistic="Sum",
            Period=300, EvaluationPeriods=1, Threshold=5,
            ComparisonOperator="GreaterThanOrEqualToThreshold", TreatMissingData="notBreaching",
            Dimensions=self.target_dimensions(),
        )

    def test_account_event_stuck(self):
        """故障告警发给 owner / 注销通知送不到"""
        log_group, _ = self.one("AWS::Logs::LogGroup")
        _, metric_filter = self.one("AWS::Logs::MetricFilter")
        self.assertEqual(metric_filter["LogGroupName"], {"Ref": log_group})
        self.assertEqual(metric_filter["FilterPattern"], '{ $.event = "account_event_stuck" }')
        self.assertEqual(len(metric_filter["MetricTransformations"]), 1)
        metric = metric_filter["MetricTransformations"][0]
        self.assertEqual(metric["MetricValue"], "1")
        self.check(
            "curryxu-com-account-event-stuck",
            Namespace=metric["MetricNamespace"], MetricName=metric["MetricName"], Statistic="Sum",
            Period=3600, EvaluationPeriods=1, Threshold=1,
            ComparisonOperator="GreaterThanOrEqualToThreshold", TreatMissingData="notBreaching",
        )

    def test_stuck_filter_matches_the_line_auth_really_prints(self):
        """故障告警发给 owner / 注销通知送不到"""
        # 直接跑登录服务的源文件（Node 自己去掉类型），不手写样例：字段换了位置或改名时这里会红
        script = (
            "const { logStuck } = await import(process.argv[1]);"
            "const event = { id: 'e-1', target: 'mysecretary', attempts: 8, createdAt: new Date(0) };"
            "logStuck(event, { httpStatus: 404 }, new Date(3601000));"
            "logStuck(event, { errorName: 'TimeoutError' }, new Date(3601000));"
        )
        path = os.path.join(AUTH_SRC, "account-events", "stuck-log.ts")
        output = subprocess.run(
            ["node", "--input-type=module", "-e", script, path],
            check=True, capture_output=True, text=True, timeout=60,
        ).stdout
        # awslogs 按行切成日志事件，一条日志必须正好一行
        lines = output.splitlines()
        self.assertEqual(len(lines), 2, output)
        _, metric_filter = self.one("AWS::Logs::MetricFilter")
        field, expected = re.fullmatch(
            r'\{ \$\.(\w+) = "([^"]+)" \}', metric_filter["FilterPattern"]
        ).groups()
        for line in lines:
            self.assertEqual(json.loads(line).get(field), expected, line)

    def test_shared_database_nearly_full(self):
        """故障告警发给 owner / 共用数据库快满"""
        dimensions = [{"Name": "DBInstanceIdentifier", "Value": {"Ref": "DbInstanceId"}}]
        self.check(
            "curryxu-com-db-free-storage",
            Namespace="AWS/RDS", MetricName="FreeStorageSpace", Statistic="Minimum",
            Period=300, EvaluationPeriods=3, Threshold=4 * 1024**3,
            ComparisonOperator="LessThanOrEqualToThreshold", TreatMissingData="missing",
            Dimensions=dimensions,
        )
        self.check(
            "curryxu-com-db-connections",
            Namespace="AWS/RDS", MetricName="DatabaseConnections", Statistic="Maximum",
            Period=300, EvaluationPeriods=3, Threshold=60,
            ComparisonOperator="GreaterThanOrEqualToThreshold", TreatMissingData="missing",
            Dimensions=dimensions,
        )

    def test_ses_reputation(self):
        for name, metric, threshold in (
            ("curryxu-com-ses-bounce", "Reputation.BounceRate", 0.05),
            ("curryxu-com-ses-complaint", "Reputation.ComplaintRate", 0.001),
        ):
            self.check(
                name,
                Namespace="AWS/SES", MetricName=metric, Statistic="Maximum", Period=3600,
                EvaluationPeriods=1, Threshold=threshold,
                ComparisonOperator="GreaterThanOrEqualToThreshold", TreatMissingData="notBreaching",
                Dimensions=None,
            )

    def test_budget(self):
        _, budget = self.one("AWS::Budgets::Budget")
        body = budget["Budget"]
        self.assertEqual(body["BudgetName"], "curryxu-com-monthly")
        self.assertEqual((body["BudgetType"], body["TimeUnit"]), ("COST", "MONTHLY"))
        self.assertEqual(body["BudgetLimit"], {"Amount": {"Ref": "MonthlyBudgetUsd"}, "Unit": "USD"})
        self.assertEqual(body["CostFilters"], {"TagKeyValue": ["user:Project$curryxu-com"]})
        for item in budget["NotificationsWithSubscribers"]:
            # 共用告警主题没有放行 budgets.amazonaws.com，发到主题会静默丢失
            self.assertEqual(
                item["Subscribers"], [{"SubscriptionType": "EMAIL", "Address": {"Ref": "BudgetEmail"}}]
            )


class PolicyFileTest(unittest.TestCase):
    def test_policy_files_parse_and_fit_managed_policy_limit(self):
        for name in ("curryxu-com-boundary.json", "curryxu-com-deploy.json"):
            with open(os.path.join(IAM_DIR, name), encoding="utf-8") as f:
                text = f.read()
            self.assertEqual(json.loads(text)["Version"], "2012-10-17")
            self.assertLessEqual(len(re.sub(r"\s", "", text)), 6144, name)


class BoundaryPolicyTest(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(IAM_DIR, "curryxu-com-boundary.json"), encoding="utf-8") as f:
            self.statements = json.load(f)["Statement"]

    def resources_for(self, action):
        return sorted(
            r
            for s in self.statements
            if any(fnmatch.fnmatchcase(action, a) for a in as_list(s["Action"]))
            for r in as_list(s["Resource"])
        )

    def test_handler_permissions_only_on_site_resources(self):
        ecs = "arn:aws:ecs:ap-southeast-1:*:"
        service = ecs + "service/mysecretary/curryxu-com-auth"
        deployment = ecs + "service-deployment/mysecretary/curryxu-com-auth/*"
        self.assertEqual(self.resources_for("ecs:ListServiceDeployments"), [service])
        self.assertEqual(self.resources_for("ecs:DescribeServiceDeployments"), sorted([service, deployment]))
        self.assertIn(deployment, self.resources_for("ecs:StopServiceDeployment"))
        self.assertEqual(
            self.resources_for("ecs:ListTagsForResource"),
            sorted([service, ecs + "task-definition/curryxu-com-*:*"]),
        )
        self.assertEqual(
            self.resources_for("iam:GetRole"),
            ["arn:aws:iam::*:role/curryxu-com-execution", "arn:aws:iam::*:role/curryxu-com-task"],
        )
        stacks = "arn:aws:cloudformation:ap-southeast-1:*:stack/"
        self.assertEqual(
            self.resources_for("cloudformation:TagResource"),
            [stacks + "curryxu-com-app/*", stacks + "curryxu-com-migrate/*"],
        )
        self.assertEqual(self.resources_for("ecs:UntagResource"), [])

    def test_only_iam_reads_and_pass_role(self):
        actions = {a for s in self.statements for a in as_list(s["Action"]) if a.startswith("iam:")}
        self.assertEqual(actions, {"iam:GetRole", "iam:PassRole"})


class DeployPolicyTest(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(IAM_DIR, "curryxu-com-deploy.json"), encoding="utf-8") as f:
            self.statements = json.load(f)["Statement"]

    def granting(self, action):
        return [s for s in self.statements if s["Effect"] == "Allow" and action in as_list(s["Action"])]

    def resources_for(self, action):
        """按 IAM 的通配与大小写规则，返回授予该动作的各语句的资源。"""
        found = []
        for s in self.statements:
            if s["Effect"] == "Allow" and any(
                fnmatch.fnmatchcase(action.lower(), pattern.lower()) for pattern in as_list(s["Action"])
            ):
                found += as_list(s["Resource"])
        return found

    def test_stack_tags_on_own_resources(self):
        # CloudFormation 会把栈标签传到资源上，缺打标签权限时创建或回滚失败
        for action, resource in (
            ("cloudfront:TagResource", "arn:aws:cloudfront::*:function/curryxu-com-*"),
            ("cloudfront:UntagResource", "arn:aws:cloudfront::*:function/curryxu-com-*"),
            ("s3:TagResource", "arn:aws:s3:::curryxu-com-*"),
            ("s3:UntagResource", "arn:aws:s3:::curryxu-com-*"),
            ("s3:ListTagsForResource", "arn:aws:s3:::curryxu-com-*"),
            ("cloudformation:TagResource", "arn:aws:cloudformation:ap-southeast-1:*:stack/curryxu-com-*/*"),
            ("cloudwatch:UntagResource", "arn:aws:cloudwatch:ap-southeast-1:*:alarm:curryxu-com-*"),
        ):
            self.assertIn(resource, self.resources_for(action), action)

    def test_log_group_handler_reads(self):
        # 日志组处理器要读这几项，都不支持资源级授权
        for action in ("logs:DescribeLogGroups", "logs:DescribeIndexPolicies", "logs:DescribeResourcePolicies"):
            self.assertIn("*", self.resources_for(action), action)

    def test_target_health_reads(self):
        # base.sh 要看别站目标组的健康
        self.assertIn("*", self.resources_for("elasticloadbalancing:DescribeTargetHealth"))

    def test_alarm_names_covered(self):
        for resource in cfn.load("base.yaml")["Resources"].values():
            if resource["Type"] != "AWS::CloudWatch::Alarm":
                continue
            arn = "arn:aws:cloudwatch:ap-southeast-1:*:alarm:" + resource["Properties"]["AlarmName"]
            for action in ("cloudwatch:PutMetricAlarm", "cloudwatch:DeleteAlarms"):
                self.assertTrue(any(fnmatch.fnmatchcase(arn, r) for r in self.resources_for(action)), arn)

    def test_bucket_configuration_reads(self):
        # 这些动作名里没有 Bucket，s3:*Bucket* 匹配不到
        for name in ("Accelerate", "Analytics", "IntelligentTiering", "Inventory", "Lifecycle", "Metrics", "Replication"):
            action = f"s3:Get{name}Configuration"
            self.assertIn("arn:aws:s3:::curryxu-com-*", self.resources_for(action), action)

    def test_hosted_zone_listing(self):
        self.assertEqual(self.resources_for("route53:ListHostedZonesByName"), ["*"])
        # 账号内全部托管区的列举只为记录导入放开过，导入已删
        self.assertEqual(self.resources_for("route53:ListHostedZones"), [])
        self.assertEqual(self.resources_for("billing:GetBillingViewData"), [])

    def test_tag_removal_limited_to_site_resources(self):
        for action in ("acm:RemoveTagsFromCertificate", "ec2:DeleteTags"):
            (statement,) = self.granting(action)
            # 本机身份能给别站资源打上 Project=curryxu-com；不限标签键就能接着删掉它们的其他标签
            self.assertEqual(
                statement["Condition"],
                {
                    "StringEquals": {"aws:ResourceTag/Project": "curryxu-com"},
                    "ForAllValues:StringEquals": {"aws:TagKeys": "Project"},
                    "Null": {"aws:TagKeys": "false"},
                },
                action,
            )

    def test_templates_set_no_tags_the_tag_removal_could_not_remove(self):
        # 安全组和证书只带栈标签 Project；模板另加标签的话，以后删它会被上面的条件拒绝
        template = cfn.load("base.yaml")
        for resource in template["Resources"].values():
            if resource["Type"] in ("AWS::EC2::SecurityGroup", "AWS::CertificateManager::Certificate"):
                self.assertNotIn("Tags", resource["Properties"], resource["Type"])

    def test_request_certificate_only_for_site_domain(self):
        (statement,) = self.granting("acm:RequestCertificate")
        # 该动作不支持资源级授权，只能靠条件收窄
        self.assertEqual(as_list(statement["Action"]), ["acm:RequestCertificate"])
        self.assertEqual(statement["Resource"], "*")
        self.assertEqual(
            statement["Condition"],
            {
                "ForAllValues:StringEquals": {"acm:DomainNames": "curryxu.com"},
                "Null": {"acm:DomainNames": "false"},
            },
        )

    def test_create_distribution_on_any_resource(self):
        (statement,) = self.granting("cloudfront:CreateDistribution")
        self.assertEqual(statement["Resource"], "*")
        self.assertNotIn("Condition", statement)

    def test_budget_tagging_on_site_budgets(self):
        for action in ("budgets:TagResource", "budgets:UntagResource", "budgets:ListTagsForResource"):
            (statement,) = self.granting(action)
            self.assertEqual(statement["Resource"], "arn:aws:budgets::*:budget/curryxu-com-*", action)


if __name__ == "__main__":
    unittest.main()
