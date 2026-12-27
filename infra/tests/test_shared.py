"""共用栈 mysecretary-base 阶段模板的断言：每一步只差该差的东西。"""

import copy
import json
import os
import re
import unittest

import jmespath

import cfn

LEAVING = ["Repository", "TaskSecurityGroup", "TargetGroup", "Certificate", "AppDbSecret", "DnsRecord"]
NEUTRAL_NAME = {"Fn::Sub": "shared.${HostedZoneName}"}
POLICIES = ("DeletionPolicy", "UpdateReplacePolicy")


def retained(resource):
    return all(resource.get(key) == "Retain" for key in POLICIES)


IMPORTED = ["Repository", "TaskSecurityGroup", "TargetGroup", "AppDbSecret"]
IMPORTED_OUTPUTS = ["RepositoryUri", "TargetGroupArn", "TaskSecurityGroupId", "AppDbSecretArn"]


class SharedTest(unittest.TestCase):
    maxDiff = None

    def test_u0_shape(self):
        resources = cfn.load("shared-u0.yaml")["Resources"]
        self.assertEqual(len(resources), 26)
        self.assertNotIn("JwtSecret", resources)
        self.assertEqual(sum(retained(r) for r in resources.values()), 19)

    def test_u1_only_adds(self):
        expected = copy.deepcopy(cfn.load("shared-u0.yaml"))
        resources = expected["Resources"]
        for name in LEAVING:
            resources[name].update({key: "Retain" for key in POLICIES})
        resources["NeutralCertificate"] = {
            "Type": "AWS::CertificateManager::Certificate",
            "Properties": {
                "DomainName": NEUTRAL_NAME,
                "ValidationMethod": "DNS",
                "DomainValidationOptions": [{"DomainName": NEUTRAL_NAME, "HostedZoneId": {"Ref": "HostedZoneId"}}],
            },
        }
        resources["NeutralDnsRecord"] = {
            "Type": "AWS::Route53::RecordSet",
            "Properties": {**resources["DnsRecord"]["Properties"], "Name": NEUTRAL_NAME},
        }
        expected["Outputs"]["LoadBalancerDnsName"] = {"Value": {"Fn::GetAtt": ["LoadBalancer", "DNSName"]}}
        expected["Outputs"]["LoadBalancerZoneId"] = {
            "Value": {"Fn::GetAtt": ["LoadBalancer", "CanonicalHostedZoneID"]}
        }
        self.assertEqual(expected, cfn.load("shared-u1.yaml"))

    def test_u2_only_listener(self):
        expected = copy.deepcopy(cfn.load("shared-u1.yaml"))
        listener = expected["Resources"]["HttpsListener"]["Properties"]
        listener["Certificates"] = [{"CertificateArn": {"Ref": "NeutralCertificate"}}]
        listener["DefaultActions"] = [
            {
                "Type": "fixed-response",
                "FixedResponseConfig": {"StatusCode": "404", "ContentType": "text/plain", "MessageBody": "Not Found"},
            }
        ]
        self.assertEqual(expected, cfn.load("shared-u2.yaml"))

    def test_u3_only_db_ingress(self):
        expected = copy.deepcopy(cfn.load("shared-u2.yaml"))
        del expected["Resources"]["DbSecurityGroup"]["Properties"]["SecurityGroupIngress"]
        self.assertEqual(expected, cfn.load("shared-u3.yaml"))

    def test_final_only_removes_secretary(self):
        expected = copy.deepcopy(cfn.load("shared-u3.yaml"))
        for name in LEAVING:
            del expected["Resources"][name]
        for name in ("RepositoryUri", "TargetGroupArn", "TaskSecurityGroupId", "AppDbSecretArn", "Url"):
            del expected["Outputs"][name]
        for name in ("DomainName", "ContainerPort"):
            del expected["Parameters"][name]
        self.assertEqual(expected, cfn.load("shared.yaml"))

    def test_final_shape(self):
        template = cfn.load("shared.yaml")
        resources = template["Resources"]
        self.assertEqual(len(resources), 22)
        text = json.dumps(template)
        for word in ("TargetGroup", "TaskSecurityGroup", 'AppDbSecret"', "Repository", "ImportValue"):
            self.assertNotIn(word, text)
        balancer = resources["LoadBalancer"]
        attributes = {a["Key"]: a["Value"] for a in balancer["Properties"]["LoadBalancerAttributes"]}
        self.assertEqual(attributes["idle_timeout.timeout_seconds"], "120")
        self.assertEqual(attributes["deletion_protection.enabled"], "true")
        self.assertTrue(retained(balancer))
        self.assertIn("BudgetEmail", template["Parameters"])

    def test_import_template_only_adds_the_four(self):
        expected = copy.deepcopy(cfn.load("shared.yaml"))
        before = cfn.load("shared-u3.yaml")
        for name in IMPORTED:
            self.assertTrue(retained(before["Resources"][name]), name)
            expected["Resources"][name] = before["Resources"][name]
        expected["Parameters"]["ContainerPort"] = before["Parameters"]["ContainerPort"]
        # 导入时不能改输出和描述：除了加回的资源和参数，整个模板与 shared.yaml 一样
        self.assertEqual(expected, cfn.load("shared-u4i.yaml"))

    def test_u3r_adds_the_four_outputs(self):
        expected = copy.deepcopy(cfn.load("shared-u4i.yaml"))
        before = cfn.load("shared-u3.yaml")["Outputs"]
        for name in IMPORTED_OUTPUTS:
            expected["Outputs"][name] = before[name]
        self.assertEqual(expected, cfn.load("shared-u3r.yaml"))

    def test_templates_fit_template_body(self):
        for name in sorted(os.listdir(cfn.CFN_DIR)):
            if name.startswith("shared"):
                self.assertLessEqual(os.path.getsize(os.path.join(cfn.CFN_DIR, name)), 51200, name)

    def test_reader_outputs(self):
        outputs = set(cfn.load("shared.yaml")["Outputs"])
        self.assertLessEqual(
            {
                "HttpsListenerArn", "AlbSecurityGroupId", "DbSecurityGroupId", "ClusterName", "AlertTopicArn",
                "SesIdentityArn", "DbEndpoint", "LoadBalancerDnsName", "LoadBalancerZoneId",
            },
            outputs,
        )


def shared_queries():
    """shared.sh 里的全部查询。"""
    with open(os.path.join(os.path.dirname(cfn.CFN_DIR), "shared.sh"), encoding="utf-8") as handle:
        text = re.sub(r"(?m)^[ \t]*#.*$", "", handle.read())
    found = [single or double for single, double in re.findall(r"""--query (?:'([^']*)'|"([^"]*)")""", text)]
    # 没加引号的写法会漏掉，要报错
    assert len(found) == text.count("--query"), "有没加引号的 --query"
    return found


class QueryTest(unittest.TestCase):
    """假 aws 不执行 --query，这里用真的 jmespath 跑样例响应。"""

    def search(self, word, data):
        found = {q for q in shared_queries() if word in q}
        self.assertEqual(len(found), 1, found)
        return jmespath.search(found.pop(), data)

    def test_every_query_compiles(self):
        found = shared_queries()
        self.assertTrue(found)
        for expression in found:
            with self.subTest(expression=expression):
                jmespath.compile(expression)

    def test_listener_certificates_skip_the_default(self):
        def cert(arn, default):
            return {"CertificateArn": arn, "IsDefault": default}

        self.assertEqual(self.search("IsDefault", {"Certificates": [cert("old", True)]}), [])
        self.assertEqual(
            self.search("IsDefault", {"Certificates": [cert("old", True), cert("new", False)]}), ["new"]
        )

    def test_certificate(self):
        sample = {"Certificate": {"Status": "ISSUED", "DomainName": "a.example.com"}}
        self.assertEqual(self.search("DomainName", sample), ["ISSUED", "a.example.com"])

    def test_rules_yield_only_target_groups(self):
        def condition(field, *values):
            return {"Field": field, "Values": list(values)}

        def rule(group, *conditions, action="forward"):
            return {"Conditions": list(conditions), "Actions": [{"Type": action, "TargetGroupArn": group}]}

        secret = {
            "Field": "http-header",
            "HttpHeaderConfig": {"HttpHeaderName": "X-Origin-Verify", "Values": ["fake-origin-secret"]},
        }
        domain = "mysecretary.curryxu.com"
        host = condition("host-header", domain)
        others = [
            rule("with-secret", secret),
            rule("host-and-secret", host, secret),
            rule("other-host", condition("host-header", "blog.curryxu.com")),
            rule("path", condition("path-pattern", domain)),
            rule("redirect", host, action="redirect"),
            {"Conditions": [{"Field": "host-header"}], "Actions": []},
            rule("default"),
        ]
        self.assertEqual(self.search("Conditions", {"Rules": others}), [])
        found = self.search("Conditions", {"Rules": others + [rule("secretary", host)]})
        self.assertEqual(found, ["secretary"])

    def test_target_health(self):
        sample = {"TargetHealthDescriptions": [{"TargetHealth": {"State": "healthy"}}]}
        self.assertEqual(self.search("TargetHealth", sample), ["healthy"])

    def test_temporary_db_rule(self):
        def rule(source, low, high, protocol="tcp", egress=False):
            found = {"IsEgress": egress, "IpProtocol": protocol, "FromPort": low, "ToPort": high}
            if source:
                found["ReferencedGroupInfo"] = {"GroupId": source}
            return found

        others = [
            rule("inline", 5432, 5432),
            rule("egress", 5432, 5433, egress=True),
            rule("udp", 5432, 5433, protocol="udp"),
            rule("all", -1, -1, protocol="-1"),
            rule("above", 5433, 5434),
            rule("below", 5430, 5431),
            rule(None, 5432, 5433),
        ]
        self.assertEqual(self.search("SecurityGroupRules", {"SecurityGroupRules": others}), [])
        found = self.search("SecurityGroupRules", {"SecurityGroupRules": others + [rule("task", 5432, 5433)]})
        self.assertEqual(found, ["task"])

    def test_imports(self):
        self.assertEqual(self.search("Imports", {"Imports": ["mysecretary-app"]}), ["mysecretary-app"])

    def test_stack_state(self):
        sample = {"Stacks": [{"StackStatus": "UPDATE_COMPLETE", "LastUpdatedTime": "t"}]}
        self.assertEqual(self.search("LastUpdatedTime", sample), ["UPDATE_COMPLETE", "t"])
        self.assertEqual(
            self.search("LastUpdatedTime", {"Stacks": [{"StackStatus": "CREATE_COMPLETE"}]}), ["CREATE_COMPLETE", None]
        )

    def test_change_rows(self):
        changes = [
            {"Action": "Add", "LogicalResourceId": "X", "Scope": [], "Details": []},
            {"Action": "Add", "LogicalResourceId": "X"},
            {"Action": "Remove", "LogicalResourceId": "Y", "PolicyAction": "Retain", "Scope": []},
            {"Action": "Modify", "LogicalResourceId": "Z", "Replacement": "False", "Scope": ["Properties"]},
            {
                "Action": "Modify",
                "LogicalResourceId": "W",
                "Replacement": "False",
                "Scope": ["DeletionPolicy", "UpdateReplacePolicy"],
            },
        ]
        sample = {"Changes": [{"Type": "Resource", "ResourceChange": change} for change in changes]}
        self.assertEqual(
            self.search("ResourceChange", sample),
            [
                ["Add", "X", "-", "-", "-"],
                ["Add", "X", "-", "-", "-"],
                ["Remove", "Y", "-", "Retain", "-"],
                ["Modify", "Z", "False", "-", "Properties"],
                ["Modify", "W", "False", "-", "DeletionPolicy,UpdateReplacePolicy"],
            ],
        )

    def test_stack_resources(self):
        sample = {"StackResources": [{"LogicalResourceId": "Database", "PhysicalResourceId": "db-1"}]}
        self.assertEqual(self.search("StackResources", sample), [["Database", "db-1"]])

    def test_removed_resources_do_not_count(self):
        statuses = [
            "CREATE_COMPLETE", "UPDATE_COMPLETE", "IMPORT_COMPLETE", "UPDATE_FAILED",
            "DELETE_COMPLETE", "DELETE_SKIPPED",
        ]
        sample = {"StackResources": [
            {"LogicalResourceId": s, "PhysicalResourceId": "p", "ResourceStatus": s} for s in statuses
        ]}
        self.assertEqual([row[0] for row in self.search("StackResources", sample)], statuses[:4])

    def test_parameters(self):
        sample = {"Parameters": [{"ParameterKey": "A"}, {"ParameterKey": "B", "NoEcho": True}]}
        self.assertIn("Parameters[].ParameterKey", shared_queries())
        self.assertEqual(jmespath.search("Parameters[].ParameterKey", sample), ["A", "B"])

    def test_import_lookups(self):
        for expression, sample, expected in (
            ("repositories[].repositoryName", {"repositories": [{"repositoryName": "r"}]}, ["r"]),
            ("TargetGroups[].TargetGroupArn", {"TargetGroups": [{"TargetGroupArn": "t"}]}, ["t"]),
            ("SecurityGroups[].GroupId", {"SecurityGroups": [{"GroupId": "sg"}]}, ["sg"]),
            ("Stacks[0].Parameters[].ParameterKey", {"Stacks": [{"Parameters": [{"ParameterKey": "A"}]}]}, ["A"]),
        ):
            self.assertIn(expression, shared_queries())
            self.assertEqual(jmespath.search(expression, sample), expected)
        parameters = [{"ParameterKey": "B"}, {"ParameterKey": "VpcId", "ParameterValue": "vpc-1"}]
        self.assertEqual(self.search("'VpcId'", {"Stacks": [{"Parameters": parameters}]}), "vpc-1")
        self.assertEqual(self.search("DeletedDate", {"ARN": "a"}), ["a", "-"])
        self.assertEqual(self.search("DeletedDate", {"ARN": "a", "DeletedDate": "t"}), ["a", "t"])

    def test_change_set_status(self):
        sample = {"Status": "FAILED", "StatusReason": "No updates are to be performed."}
        self.assertEqual(self.search("StatusReason", sample), ["FAILED", "No updates are to be performed."])


if __name__ == "__main__":
    unittest.main()
