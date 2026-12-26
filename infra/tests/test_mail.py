"""support-mail 收信模板的离线断言。"""

import fnmatch
import importlib.util
import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest

import jmespath
import yaml

import cfn
import test_query

SOURCE = os.path.join(os.path.dirname(cfn.CFN_DIR), "mail", "index.js")
TEMPLATE = os.path.join(cfn.CFN_DIR, "mail.yaml")
RULE_ARN = {
    "Fn::Sub": "arn:${AWS::Partition}:ses:${AWS::Region}:${AWS::AccountId}:"
    "receipt-rule-set/curryxu-com-mail:receipt-rule/support"
}
ALERT_TOPIC = [{"Ref": "AlertTopicArn"}]
README = os.path.join(os.path.dirname(cfn.CFN_DIR), "README.md")
# 日常身份读收信日志的内联策略，文件名就是策略名
LOG_READ = "support-mail-log-read"
LOG_GROUP = "/aws/lambda/curryxu-com-mail"
LOG_GROUP_ARN = f"arn:aws:logs:ap-southeast-1:*:log-group:{LOG_GROUP}:*"
RENDERER = os.path.join(os.path.dirname(SOURCE), "render.py")
NODE_SUITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mail_forwarder.test.js")


def load_renderer():
    spec = importlib.util.spec_from_file_location("render", RENDERER)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def as_list(value):
    return value if isinstance(value, list) else [value]


# 资源写 "*" 的授权里，明知匹配得到但读不到邮箱、也动不了收信的动作
WILDCARD_OK = {
    "cloudformation:GetTemplateSummary", "cloudformation:ValidateTemplate",
    "cloudwatch:DescribeAlarms", "cloudwatch:GetMetricStatistics",
}


def grants(service):
    """日常身份（含读日志的内联策略）、权限边界与 CI 角色里放行某服务动作的全部 (动作, 资源模式)。"""
    iam = os.path.join(os.path.dirname(cfn.CFN_DIR), "iam")
    statements = []
    for name in ("curryxu-com-deploy.json", "curryxu-com-boundary.json", LOG_READ + ".json"):
        statements += json.loads(read(os.path.join(iam, name)))["Statement"]
    for policy in cfn.load("ci.yaml")["Resources"]["CiRole"]["Properties"]["Policies"]:
        statements += policy["PolicyDocument"]["Statement"]
    found = []
    for statement in statements:
        if statement["Effect"] != "Allow":
            continue
        # NotAction / NotResource 这里判不了，出现时直接报 KeyError
        actions = [a for a in as_list(statement["Action"]) if a == "*" or a.startswith(service + ":")]
        if not actions:
            continue
        for resource in as_list(statement["Resource"]):
            text = resource["Fn::Sub"] if isinstance(resource, dict) else resource
            # CI 的静态桶名是部署参数，取它所在的 curryxu-com- 前缀
            for old, new in (("${AWS::Partition}", "aws"), ("${AWS::Region}", "ap-southeast-1"),
                             ("${AWS::AccountId}", "*"), ("${WebBucketName}", "curryxu-com-*")):
                text = text.replace(old, new)
            found.append((actions, text))
    return found


def reachable(service, arn):
    """能作用到这个 ARN 的授权。"""
    return [
        (actions, pattern) for actions, pattern in grants(service)
        if fnmatch.fnmatchcase(arn, pattern) and not (pattern == "*" and set(actions) <= WILDCARD_OK)
    ]


class MailTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.template = cfn.load("mail.yaml")
        cls.resources = cls.template["Resources"]

    def of_type(self, kind):
        return {k: v["Properties"] for k, v in self.resources.items() if v["Type"] == kind}

    def one(self, kind):
        found = self.of_type(kind)
        self.assertEqual(len(found), 1, f"{kind}: {list(found)}")
        return next(iter(found.items()))


class TemplateTest(MailTest):
    def test_parameters_and_outputs(self):
        """部署前的保护：owner 邮箱不回显"""
        parameters = self.template["Parameters"]
        self.assertEqual(set(parameters), {"ForwardTo", "SesIdentityArn", "AlertTopicArn", "HostedZoneId"})
        self.assertTrue(parameters["ForwardTo"]["NoEcho"])
        self.assertNotIn("Default", parameters["ForwardTo"])
        pattern = parameters["ForwardTo"]["AllowedPattern"]
        self.assertRegex("owner@example.com", f"^(?:{pattern})$")
        for bad in ("", "owner", "owner@example", "a@example.com,b@example.com", "a b@example.com"):
            self.assertNotRegex(bad, f"^(?:{pattern})$")
        self.assertEqual(
            set(self.template["Outputs"]), {"MailBucket", "RuleSetName", "FunctionName", "LogGroupName"}
        )



class RenderTest(MailTest):
    """失败可知且可找回：部署的程序与测过的那份行为一致"""

    def setUp(self):
        self.renderer = load_renderer()

    def code(self):
        rendered = self.renderer.render(read(TEMPLATE), read(SOURCE))
        document = yaml.load(rendered, Loader=cfn._Loader)
        name, _ = self.one("AWS::Lambda::Function")
        return rendered, document["Resources"][name]["Properties"]["Code"]["ZipFile"]

    def test_non_ascii_is_escaped_as_utf16_code_units(self):
        self.assertEqual(self.renderer.ascii_js("a中\U0001f600\n"), "a\\u4e2d\\ud83d\\ude00\n")

    def test_zipfile_is_pure_ascii_and_fits_template_body_limit(self):
        rendered, code = self.code()
        code.encode("ascii")
        self.assertEqual(code, self.renderer.ascii_js(read(SOURCE)))
        # 超过 51200 字节时 --template-file 不带桶就部署不了
        self.assertLessEqual(len(rendered.encode("utf-8")), 51200)

    def test_only_comments_of_the_template_are_non_ascii(self):
        for line in read(TEMPLATE).splitlines():
            if not line.lstrip().startswith("#"):
                line.encode("ascii")

    def test_command_line_output_equals_render(self):
        out = subprocess.run(
            ["python3", "-I", RENDERER, TEMPLATE, SOURCE], check=True, stdout=subprocess.PIPE
        ).stdout
        self.assertEqual(out.decode("utf-8"), self.code()[0])

    def test_rendered_source_passes_the_forwarder_suite(self):
        """中文发件人名与通知正文不能因转义而改变"""
        _, code = self.code()
        with tempfile.TemporaryDirectory() as tmp:
            for part in ("mail", "tests"):
                os.mkdir(os.path.join(tmp, part))
            with open(os.path.join(tmp, "mail", "index.js"), "w", encoding="ascii") as f:
                f.write(code)
            suite = shutil.copy(NODE_SUITE, os.path.join(tmp, "tests"))
            result = subprocess.run(
                ["node", "--test", suite], stdout=subprocess.PIPE, stderr=subprocess.STDOUT
            )
        self.assertEqual(result.returncode, 0, result.stdout.decode("utf-8", "replace"))


class InboundTest(MailTest):
    def test_only_support_address_is_received(self):
        """只收客服地址的来信 / 客服地址收信；其他地址不收"""
        _, rule_set = self.one("AWS::SES::ReceiptRuleSet")
        self.assertEqual(rule_set["RuleSetName"], "curryxu-com-mail")
        _, props = self.one("AWS::SES::ReceiptRule")
        set_name, _ = self.one("AWS::SES::ReceiptRuleSet")
        self.assertEqual(props["RuleSetName"], {"Ref": set_name})
        rule = props["Rule"]
        self.assertEqual(rule["Name"], "support")
        self.assertEqual(rule["Recipients"], ["support@curryxu.com"])
        self.assertIs(rule["Enabled"], True)
        self.assertIs(rule["ScanEnabled"], True)

    def test_rule_stores_before_invoking(self):
        """只收客服地址的来信 / 客服地址收信"""
        _, props = self.one("AWS::SES::ReceiptRule")
        bucket, _ = self.one("AWS::S3::Bucket")
        function, _ = self.one("AWS::Lambda::Function")
        self.assertEqual(
            props["Rule"]["Actions"],
            [
                {"S3Action": {"BucketName": {"Ref": bucket}, "ObjectKeyPrefix": "inbound/"}},
                {"LambdaAction": {"FunctionArn": {"Fn::GetAtt": [function, "Arn"]}, "InvocationType": "Event"}},
            ],
        )
        # SES 建规则时就会试写桶、试调函数
        name, _ = self.one("AWS::SES::ReceiptRule")
        self.assertEqual(
            set(as_list(self.resources[name]["DependsOn"])),
            {self.one("AWS::S3::BucketPolicy")[0], self.one("AWS::Lambda::Permission")[0]},
        )

    def test_mail_is_routed_here_only_after_the_rule_exists(self):
        """只收客服地址的来信 / 客服地址收信：规则就位后才把来信指过来"""
        name, _ = self.one("AWS::Route53::RecordSet")
        self.assertEqual(self.resources[name].get("DependsOn"), self.one("AWS::SES::ReceiptRule")[0])

    def test_only_one_mx_record_and_no_mail_authentication_records(self):
        """不影响现有发信 / 域名记录"""
        _, record = self.one("AWS::Route53::RecordSet")
        self.assertEqual(record["HostedZoneId"], {"Ref": "HostedZoneId"})
        self.assertEqual((record["Name"], record["Type"]), ("curryxu.com.", "MX"))
        self.assertEqual(record["ResourceRecords"], ["10 inbound-smtp.ap-southeast-1.amazonaws.com"])
        kinds = {r["Type"] for r in self.resources.values()}
        self.assertNotIn("AWS::Route53::RecordSetGroup", kinds)
        self.assertNotIn("AWS::SES::EmailIdentity", kinds)


class BucketTest(MailTest):
    def test_mail_expires_after_30_days_even_after_stack_deletion(self):
        """来信保存期限 / 到期删除；删除部署"""
        name, bucket = self.one("AWS::S3::Bucket")
        self.assertEqual(self.resources[name]["DeletionPolicy"], "Retain")
        self.assertEqual(self.resources[name]["UpdateReplacePolicy"], "Retain")
        self.assertNotIn("VersioningConfiguration", bucket)
        (rule,) = bucket["LifecycleConfiguration"]["Rules"]
        self.assertEqual((rule["Status"], rule["ExpirationInDays"]), ("Enabled", 30))
        for narrowing in ("Prefix", "TagFilters", "ObjectSizeGreaterThan", "ObjectSizeLessThan"):
            self.assertNotIn(narrowing, rule)

    def test_bucket_is_outside_every_other_identity_s3_grant(self):
        """失败可知且可找回：原信只有账户内指定身份能取，日常身份与 CI 角色的授权够不到"""
        _, bucket = self.one("AWS::S3::Bucket")
        # 按栈 ID 取后缀：删栈重建不会撞上保留下来的旧桶
        self.assertEqual(
            bucket["BucketName"],
            {"Fn::Sub": [
                "support-mail-${Id}",
                {"Id": {"Fn::Select": [2, {"Fn::Split": ["/", {"Ref": "AWS::StackId"}]}]}},
            ]},
        )
        arn = "arn:aws:s3:::support-mail-01234567-89ab-cdef-0123-456789abcdef"
        self.assertIn("arn:aws:s3:::curryxu-com-*", [p for _, p in grants("s3")])
        for target in (arn, arn + "/inbound/m1"):
            self.assertEqual(reachable("s3", target), [])


class NameTest(MailTest):
    """收件人固定：日常身份与 CI 角色改不了栈和告警，读不到收件邮箱，也停不掉收信"""

    def arns(self, stack, alarm):
        region = "ap-southeast-1:123456789012"
        return (("cloudformation", f"arn:aws:cloudformation:{region}:stack/{stack}/01234567"),
                ("cloudwatch", f"arn:aws:cloudwatch:{region}:alarm:{alarm}"))

    def test_old_prefix_would_be_reachable(self):
        for service, arn in self.arns("curryxu-com-mail", "curryxu-com-mail-alert"):
            self.assertNotEqual(reachable(service, arn), [], arn)

    def test_stack_and_alarms_are_outside_every_other_identity_grant(self):
        stack = re.search(r"^STACK=(\S+)$", read(os.path.join(os.path.dirname(cfn.CFN_DIR), "mail.sh")), re.M)[1]
        self.assertEqual(stack, "support-mail")
        alarms = [p["AlarmName"] for p in self.of_type("AWS::CloudWatch::Alarm").values()]
        self.assertEqual(len(alarms), 6)
        for alarm in alarms:
            for service, arn in self.arns(stack, alarm):
                self.assertEqual(reachable(service, arn), [], arn)


    def test_bucket_is_private_and_encrypted(self):
        """失败可知且可找回：原信只有账户内能取"""
        _, bucket = self.one("AWS::S3::Bucket")
        self.assertEqual(
            bucket["PublicAccessBlockConfiguration"],
            {"BlockPublicAcls": True, "BlockPublicPolicy": True,
             "IgnorePublicAcls": True, "RestrictPublicBuckets": True},
        )
        self.assertEqual(
            bucket["BucketEncryption"]["ServerSideEncryptionConfiguration"],
            [{"ServerSideEncryptionByDefault": {"SSEAlgorithm": "AES256"}}],
        )

    def test_bucket_policy_denies_plaintext_and_lets_only_this_rule_write(self):
        """只收客服地址的来信：只有本条收信规则能写桶"""
        name, _ = self.one("AWS::S3::Bucket")
        _, policy = self.one("AWS::S3::BucketPolicy")
        arn = {"Fn::GetAtt": [name, "Arn"]}
        deny, allow = sorted(policy["PolicyDocument"]["Statement"], key=lambda s: s["Effect"] != "Deny")
        self.assertEqual((deny["Effect"], deny["Principal"], deny["Action"]), ("Deny", "*", "s3:*"))
        self.assertEqual(deny["Condition"], {"Bool": {"aws:SecureTransport": "false"}})
        self.assertEqual(deny["Resource"], [arn, {"Fn::Sub": "${%s.Arn}/*" % name}])
        self.assertEqual(
            (allow["Effect"], allow["Principal"], allow["Action"], allow["Resource"]),
            ("Allow", {"Service": "ses.amazonaws.com"}, "s3:PutObject", {"Fn::Sub": "${%s.Arn}/inbound/*" % name}),
        )
        self.assertEqual(
            allow["Condition"],
            {"StringEquals": {"AWS:SourceAccount": {"Ref": "AWS::AccountId"}, "AWS:SourceArn": RULE_ARN}},
        )


class LogReadTest(MailTest):
    """日常身份只能读处理日志，读不到来信和收件邮箱"""

    def mail_section(self):
        return re.search(r"^## 收信转发$(.*?)(?=^## )", read(README), re.M | re.S)[1]

    def bash_blocks(self):
        return re.findall(r"^```bash\n(.*?)^```$", self.mail_section(), re.M | re.S)

    def log_commands(self):
        return [line for block in self.bash_blocks() for line in block.splitlines()
                if line.startswith("aws logs ")]

    def test_policy_is_one_action_on_one_log_group(self):
        path = os.path.join(os.path.dirname(cfn.CFN_DIR), "iam", LOG_READ + ".json")
        self.assertEqual(json.loads(read(path)), {
            "Version": "2012-10-17",
            "Statement": [{"Effect": "Allow", "Action": "logs:FilterLogEvents", "Resource": LOG_GROUP_ARN}],
        })
        self.assertEqual(self.one("AWS::Logs::LogGroup")[1]["LogGroupName"], LOG_GROUP)

    def test_mail_log_gets_only_filtering_beyond_describe(self):
        arn = f"arn:aws:logs:ap-southeast-1:123456789012:log-group:{LOG_GROUP}:*"
        found = {a for actions, _ in reachable("logs", arn) for a in actions}
        self.assertEqual(found, {"logs:Describe*", "logs:FilterLogEvents"})
        other = arn.replace("curryxu-com-mail", "curryxu-com-other")
        self.assertNotIn("logs:FilterLogEvents", {a for actions, _ in reachable("logs", other) for a in actions})

    def test_function_configuration_stays_unreadable(self):
        """函数环境变量里有收件邮箱"""
        name = self.one("AWS::Lambda::Function")[1]["FunctionName"]
        self.assertEqual(reachable("lambda", f"arn:aws:lambda:ap-southeast-1:123456789012:function:{name}"), [])

    def test_manual_adds_and_removes_the_inline_policy(self):
        text = self.mail_section()
        target = f"--user-name curryxu --policy-name {LOG_READ}"
        self.assertIn(
            f"aws iam put-user-policy {target} --policy-document file://infra/iam/{LOG_READ}.json", text)
        self.assertIn(f"aws iam delete-user-policy {target}", text)
        self.assertNotIn("本节所有 AWS 命令都用【管理员】", text)
        teardown = re.search(r"^## 拆除顺序$(.*)", read(README), re.M | re.S)[1]
        self.assertIn(LOG_READ, teardown)

    def test_log_commands_run_as_daily_identity(self):
        commands = self.log_commands()
        self.assertEqual(len(commands), 3)
        for command in commands:
            self.assertIn(f"aws logs filter-log-events --region ap-southeast-1 --log-group-name {LOG_GROUP} ", command)
        for block in self.bash_blocks():
            if "aws logs " in block:
                self.assertIn("# 【curryxu】", block)
                self.assertNotIn("【管理员】", block)

    def test_log_queries_return_the_messages(self):
        events = {"events": [{"message": "m1", "logStreamName": "s"}, {"message": "m2"}]}
        for command in self.log_commands():
            ((_, _, query),) = test_query.parse("README", command)
            self.assertEqual(jmespath.search(query, events), ["m1", "m2"])

    def test_weekly_command_takes_a_time_range(self):
        (block,) = [b for b in self.bash_blocks() if "held_scan" in b]
        self.assertIn('--start-time "$start" --end-time "$end"', block)
        assignments = "".join(f"{line}\n" for line in block.splitlines() if re.match(r"(days|start|end)=", line))
        out = subprocess.run(
            ["bash", "-euc", assignments + 'echo "$start $end"'], check=True, capture_output=True, text=True
        ).stdout
        start, end = map(int, out.split())
        # 毫秒时间戳，默认最近 7 天
        self.assertEqual(end - start, 7 * 86400 * 1000)
        self.assertGreater(start, 1_700_000_000_000)


class FunctionTest(MailTest):
    def test_function_settings(self):
        """失败可知且可找回 / 发送失败：异步重试与日志保存"""
        name, function = self.one("AWS::Lambda::Function")
        self.assertEqual(function["FunctionName"], "curryxu-com-mail")
        self.assertEqual(
            (function["Runtime"], function["Architectures"], function["Handler"]),
            ("nodejs26.x", ["arm64"], "index.handler"),
        )
        self.assertEqual((function["MemorySize"], function["Timeout"]), (512, 60))
        self.assertNotIn("ReservedConcurrentExecutions", function)
        self.assertEqual(function["Code"], {"ZipFile": "__FORWARDER_SOURCE__"})
        group_name, group = self.one("AWS::Logs::LogGroup")
        self.assertEqual((group["LogGroupName"], group["RetentionInDays"]), ("/aws/lambda/curryxu-com-mail", 14))
        self.assertEqual(function["LoggingConfig"], {"LogGroup": {"Ref": group_name}})
        _, invoke = self.one("AWS::Lambda::EventInvokeConfig")
        self.assertEqual(invoke["FunctionName"], {"Ref": name})
        self.assertEqual((invoke["Qualifier"], invoke["MaximumRetryAttempts"]), ("$LATEST", 2))

    def test_environment_matches_what_the_forwarder_reads(self):
        """收件人固定 / 每小时转发上限 / 异常邮件不丢信"""
        _, function = self.one("AWS::Lambda::Function")
        variables = function["Environment"]["Variables"]
        self.assertEqual(set(variables), set(re.findall(r"env\.([A-Z_]+)", read(SOURCE))))
        self.assertEqual(variables["BUCKET"], {"Ref": self.one("AWS::S3::Bucket")[0]})
        self.assertEqual(variables["TABLE"], {"Ref": self.one("AWS::DynamoDB::Table")[0]})
        self.assertEqual(variables["CONFIG_SET"], {"Ref": self.one("AWS::SES::ConfigurationSet")[0]})
        self.assertEqual(variables["FORWARD_TO"], {"Ref": "ForwardTo"})
        self.assertEqual(variables["FROM_ADDRESS"], "forwarder@curryxu.com")
        self.assertEqual((variables["MAX_PER_HOUR"], variables["MAX_FORWARD_BYTES"]), ("20", "10485760"))

    def test_only_this_rule_may_invoke(self):
        """只收客服地址的来信：只有本条收信规则能调函数"""
        name, _ = self.one("AWS::Lambda::Function")
        _, permission = self.one("AWS::Lambda::Permission")
        self.assertEqual(
            permission,
            {
                "FunctionName": {"Ref": name},
                "Action": "lambda:InvokeFunction",
                "Principal": "ses.amazonaws.com",
                "SourceAccount": {"Ref": "AWS::AccountId"},
                "SourceArn": RULE_ARN,
            },
        )

    def test_state_table(self):
        """同一封信只转发一次"""
        _, table = self.one("AWS::DynamoDB::Table")
        self.assertEqual(table["BillingMode"], "PAY_PER_REQUEST")
        self.assertEqual(table["KeySchema"], [{"AttributeName": "pk", "KeyType": "HASH"}])
        self.assertEqual(table["AttributeDefinitions"], [{"AttributeName": "pk", "AttributeType": "S"}])
        self.assertEqual(table["TimeToLiveSpecification"], {"AttributeName": "ttl", "Enabled": True})


class RoleTest(MailTest):
    def test_role_is_inline_only(self):
        """不影响现有发信 / 发信权限"""
        name, role = self.one("AWS::IAM::Role")
        _, function = self.one("AWS::Lambda::Function")
        self.assertEqual(function["Role"], {"Fn::GetAtt": [name, "Arn"]})
        self.assertNotIn("ManagedPolicyArns", role)
        self.assertNotIn("PermissionsBoundary", role)
        self.assertEqual(
            [s["Principal"] for s in role["AssumeRolePolicyDocument"]["Statement"]],
            [{"Service": "lambda.amazonaws.com"}],
        )
        self.assertEqual(self.of_type("AWS::IAM::Policy"), {})

    def test_role_grants_exactly_what_is_needed(self):
        """收件人固定 / 不影响现有发信 / 发信权限"""
        _, role = self.one("AWS::IAM::Role")
        bucket, _ = self.one("AWS::S3::Bucket")
        table, _ = self.one("AWS::DynamoDB::Table")
        group, _ = self.one("AWS::Logs::LogGroup")
        config_set, _ = self.one("AWS::SES::ConfigurationSet")
        statements = [s for p in role["Policies"] for s in p["PolicyDocument"]["Statement"]]
        for statement in statements:
            self.assertEqual(statement["Effect"], "Allow")
            self.assertFalse({"NotAction", "NotResource"} & set(statement))
        got = {tuple(as_list(s["Action"])): (as_list(s["Resource"]), s.get("Condition")) for s in statements}
        self.assertEqual(len(got), len(statements))
        self.assertEqual(
            got,
            {
                ("logs:CreateLogStream", "logs:PutLogEvents"): ([{"Fn::GetAtt": [group, "Arn"]}], None),
                ("s3:GetObject",): ([{"Fn::Sub": "${%s.Arn}/inbound/*" % bucket}], None),
                ("dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:DeleteItem"): (
                    [{"Fn::GetAtt": [table, "Arn"]}], None,
                ),
                # 身份只出现在这一条里：别的语句都不能绕过发件人与收件人条件
                ("ses:SendEmail", "ses:SendRawEmail"): (
                    [
                        {"Ref": "SesIdentityArn"},
                        {"Fn::Sub": "arn:${AWS::Partition}:ses:${AWS::Region}:${AWS::AccountId}:"
                         "configuration-set/${%s}" % config_set},
                    ],
                    {
                        "StringEquals": {"ses:FromAddress": "forwarder@curryxu.com"},
                        "ForAllValues:StringEquals": {"ses:Recipients": [{"Ref": "ForwardTo"}]},
                    },
                ),
            },
        )


class AlarmTest(MailTest):
    def alarms(self):
        return {p["AlarmName"]: p for p in self.of_type("AWS::CloudWatch::Alarm").values()}

    def check(self, name, namespace, metric, dimensions):
        alarm = self.alarms()[name]
        self.assertEqual(
            (alarm["Namespace"], alarm["MetricName"], alarm.get("Dimensions")), (namespace, metric, dimensions)
        )

    def test_every_alarm_notifies_the_ops_topic(self):
        """失败可知且可找回 / 发送失败"""
        self.assertEqual(
            sorted(self.alarms()),
            [
                "support-mail-alert", "support-mail-bounce", "support-mail-complaint",
                "support-mail-dropped", "support-mail-errors",
                "support-mail-reject",
            ],
        )
        for alarm in self.alarms().values():
            self.assertEqual(alarm["AlarmActions"], ALERT_TOPIC)
            self.assertEqual(alarm["TreatMissingData"], "notBreaching")
            self.assertEqual(
                (alarm["Statistic"], alarm["Threshold"], alarm["ComparisonOperator"], alarm["EvaluationPeriods"]),
                ("Sum", 1, "GreaterThanOrEqualToThreshold", 1),
            )

    def test_function_errors_and_dropped_events(self):
        """失败可知且可找回 / 发送失败；同一封信只转发一次 / 发送结果不明"""
        name, _ = self.one("AWS::Lambda::Function")
        dimensions = [{"Name": "FunctionName", "Value": {"Ref": name}}]
        self.check("support-mail-errors", "AWS/Lambda", "Errors", dimensions)
        self.check("support-mail-dropped", "AWS/Lambda", "AsyncEventsDropped", dimensions)

    def test_alert_log_lines(self):
        """失败可知且可找回 / 超过上限、扫描没有结论"""
        group, _ = self.one("AWS::Logs::LogGroup")
        name, metric_filter = self.one("AWS::Logs::MetricFilter")
        self.assertEqual(metric_filter["LogGroupName"], {"Ref": group})
        self.assertEqual(metric_filter["FilterPattern"], "MAIL_ALERT")
        self.assertIn("MAIL_ALERT", read(SOURCE))
        self.assertEqual(
            metric_filter["MetricTransformations"],
            [{"MetricNamespace": "curryxu-com", "MetricName": "MailAlert", "MetricValue": "1"}],
        )
        self.check("support-mail-alert", "curryxu-com", "MailAlert", None)

    def test_bounce_and_complaint(self):
        """失败可知且可找回：退信与投诉"""
        config_set, _ = self.one("AWS::SES::ConfigurationSet")
        _, destination = self.one("AWS::SES::ConfigurationSetEventDestination")
        self.assertEqual(destination["ConfigurationSetName"], {"Ref": config_set})
        event = destination["EventDestination"]
        self.assertIs(event["Enabled"], True)
        self.assertEqual(event["MatchingEventTypes"], ["bounce", "complaint", "reject"])
        self.assertEqual(
            event["CloudWatchDestination"]["DimensionConfigurations"],
            [{"DimensionName": "mail-flow", "DimensionValueSource": "messageTag",
              "DefaultDimensionValue": "forward"}],
        )
        dimensions = [{"Name": "mail-flow", "Value": "forward"}]
        self.check("support-mail-bounce", "AWS/SES", "Bounce", dimensions)
        self.check("support-mail-complaint", "AWS/SES", "Complaint", dimensions)
        self.check("support-mail-reject", "AWS/SES", "Reject", dimensions)


if __name__ == "__main__":
    unittest.main()
