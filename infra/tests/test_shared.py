"""共用栈 mysecretary-base 阶段模板的断言：每一步只差该差的东西。"""

import copy
import json
import unittest

import cfn

LEAVING = ["Repository", "TaskSecurityGroup", "TargetGroup", "Certificate", "AppDbSecret", "DnsRecord"]
NEUTRAL_NAME = {"Fn::Sub": "shared.${HostedZoneName}"}
POLICIES = ("DeletionPolicy", "UpdateReplacePolicy")


def retained(resource):
    return all(resource.get(key) == "Retain" for key in POLICIES)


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

    def test_reader_outputs(self):
        outputs = set(cfn.load("shared.yaml")["Outputs"])
        self.assertLessEqual(
            {
                "HttpsListenerArn", "AlbSecurityGroupId", "DbSecurityGroupId", "ClusterName", "AlertTopicArn",
                "SesIdentityArn", "DbEndpoint", "LoadBalancerDnsName", "LoadBalancerZoneId",
            },
            outputs,
        )


if __name__ == "__main__":
    unittest.main()
