"""共用栈 mysecretary-base 的模板与 shared.sh 查询的断言。"""

import json
import os
import re
import unittest

import jmespath

import cfn

POLICIES = ("DeletionPolicy", "UpdateReplacePolicy")
# 删掉重建也没关系的资源：中性证书、它的解析记录、预算告警
NOT_RETAINED = {"NeutralCertificate", "NeutralDnsRecord", "Budget"}


def retained(resource):
    return all(resource.get(key) == "Retain" for key in POLICIES)


class SharedTest(unittest.TestCase):
    maxDiff = None

    def test_resources_are_retained(self):
        resources = cfn.load("shared.yaml")["Resources"]
        self.assertLessEqual(NOT_RETAINED, set(resources))
        self.assertEqual({name for name, resource in resources.items() if not retained(resource)}, NOT_RETAINED)

    def test_shape(self):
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

    def test_default_certificate_and_action_are_neutral(self):
        """默认证书和默认动作不属于任何站点"""
        listener = cfn.load("shared.yaml")["Resources"]["HttpsListener"]["Properties"]
        self.assertEqual(listener["Certificates"], [{"CertificateArn": {"Ref": "NeutralCertificate"}}])
        [action] = listener["DefaultActions"]
        self.assertEqual(action["Type"], "fixed-response")
        self.assertEqual(action["FixedResponseConfig"]["StatusCode"], "404")

    def test_database_ingress_belongs_to_the_sites(self):
        group = cfn.load("shared.yaml")["Resources"]["DbSecurityGroup"]["Properties"]
        self.assertNotIn("SecurityGroupIngress", group)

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

    def test_template_parameters_say_whether_they_have_a_default(self):
        sample = {"Parameters": [
            {"ParameterKey": "A", "NoEcho": False},
            {"ParameterKey": "B", "DefaultValue": "x", "NoEcho": False},
            {"ParameterKey": "C", "DefaultValue": "", "NoEcho": False},
        ]}
        self.assertEqual(self.search("DefaultValue", sample), [["A", False], ["B", True], ["C", True]])

    def test_live_parameter_names(self):
        sample = {"Stacks": [{"Parameters": [{"ParameterKey": "A"}, {"ParameterKey": "B", "ParameterValue": "v"}]}]}
        self.assertEqual(self.search("Stacks[0].Parameters", sample), ["A", "B"])

    def test_change_set_status(self):
        sample = {"Status": "FAILED", "StatusReason": "No updates are to be performed."}
        self.assertEqual(self.search("StatusReason", sample), ["FAILED", "No updates are to be performed."])


if __name__ == "__main__":
    unittest.main()
