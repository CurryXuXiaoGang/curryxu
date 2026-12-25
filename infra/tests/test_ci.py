"""curryxu-com-ci 模板的断言。"""

import fnmatch
import json
import os
import re
import unittest

import cfn

REGION = "ap-southeast-1"
ACCOUNT = "123456789012"
BUCKET = f"curryxu-com-web-{ACCOUNT}-{REGION}"
SAMPLE = {
    "AWS::Partition": "aws",
    "AWS::Region": REGION,
    "AWS::AccountId": ACCOUNT,
    "GitHubOwnerId": "111",
    "GitHubRepositoryId": "222",
    "ClusterName": "mysecretary",
    "DistributionId": "E111",
    "WebBucketName": BUCKET,
}


def as_list(value):
    return value if isinstance(value, list) else [value]


def resolve(value):
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return [resolve(v) for v in value]
    if "Ref" in value:
        return SAMPLE[value["Ref"]]
    if "Fn::Sub" in value:
        return re.sub(r"\$\{([^}]+)\}", lambda m: SAMPLE[m.group(1)], value["Fn::Sub"])
    return {k: resolve(v) for k, v in value.items()}


class CiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.template = cfn.load("ci.yaml")
        roles = [r["Properties"] for r in cls.template["Resources"].values() if r["Type"] == "AWS::IAM::Role"]
        assert len(cls.template["Resources"]) == len(roles) == 1
        cls.role = roles[0]
        cls.statements = [s for p in cls.role["Policies"] for s in p["PolicyDocument"]["Statement"]]
        with open(os.path.join(os.path.dirname(cfn.CFN_DIR), "iam", "curryxu-com-boundary.json")) as f:
            cls.boundary = json.load(f)["Statement"]

    def grants(self):
        for statement in self.statements:
            for action in as_list(statement["Action"]):
                for resource in as_list(statement["Resource"]):
                    yield action, resolve(resource), resolve(statement.get("Condition", {}))

    def resources_of(self, action):
        return sorted(r for a, r, _ in self.grants() if a == action)

    def test_parameters_and_output(self):
        self.assertEqual(
            set(self.template["Parameters"]),
            {"OidcProviderArn", "GitHubOwnerId", "GitHubRepositoryId", "ClusterName",
             "DistributionId", "WebBucketName"},
        )
        self.assertEqual(set(self.template["Outputs"]), {"RoleArn"})

    def test_only_main_branch_of_this_repository(self):
        statements = self.role["AssumeRolePolicyDocument"]["Statement"]
        self.assertEqual(len(statements), 1)
        trust = statements[0]
        self.assertEqual(trust["Principal"], {"Federated": {"Ref": "OidcProviderArn"}})
        self.assertEqual(trust["Action"], "sts:AssumeRoleWithWebIdentity")
        self.assertEqual(
            resolve(trust["Condition"]),
            {
                "StringEquals": {
                    "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
                    "token.actions.githubusercontent.com:sub":
                        "repo:CurryXuXiaoGang@111/curryxu@222:ref:refs/heads/main",
                }
            },
        )

    def test_fixed_name_boundary_inline_only(self):
        self.assertEqual(self.role["RoleName"], "curryxu-com-ci")
        self.assertEqual(
            self.role["PermissionsBoundary"],
            {"Fn::Sub": "arn:${AWS::Partition}:iam::${AWS::AccountId}:policy/curryxu-com-boundary"},
        )
        self.assertNotIn("ManagedPolicyArns", self.role)

    def test_every_allow_is_within_boundary(self):
        for statement in self.statements:
            self.assertEqual(statement["Effect"], "Allow")
            self.assertNotIn("NotAction", statement)
            self.assertNotIn("NotResource", statement)
        for action, resource, condition in self.grants():
            self.assertNotIn("*", action)
            self.assertTrue(
                any(
                    any(fnmatch.fnmatchcase(action, a) for a in as_list(b["Action"]))
                    and any(fnmatch.fnmatchcase(resource, r) for r in as_list(b["Resource"]))
                    and all(condition.get(k, {}).items() >= v.items() for k, v in b.get("Condition", {}).items())
                    for b in self.boundary
                ),
                f"{action} {resource}",
            )

    def test_no_iam_write_secret_read_elb_or_object_delete(self):
        actions = {a for a, _, _ in self.grants()}
        self.assertEqual({a for a in actions if a.startswith("iam:")}, {"iam:GetRole", "iam:PassRole"})
        for action in actions:
            self.assertFalse(action.startswith(("secretsmanager:", "elasticloadbalancing:", "sts:")), action)
        self.assertNotIn("s3:DeleteObject", actions)

    def test_pass_role_only_the_two_task_roles_to_ecs(self):
        self.assertEqual(
            self.resources_of("iam:PassRole"),
            [f"arn:aws:iam::{ACCOUNT}:role/curryxu-com-execution", f"arn:aws:iam::{ACCOUNT}:role/curryxu-com-task"],
        )
        for action, _, condition in self.grants():
            if action == "iam:PassRole":
                self.assertEqual(condition, {"StringEquals": {"iam:PassedToService": "ecs-tasks.amazonaws.com"}})

    def test_writes_limited_to_this_site(self):
        stacks = f"arn:aws:cloudformation:{REGION}:{ACCOUNT}:stack/"
        for action in ("cloudformation:CreateChangeSet", "cloudformation:ExecuteChangeSet",
                       "cloudformation:DeleteStack"):
            self.assertEqual(
                self.resources_of(action), [stacks + "curryxu-com-app/*", stacks + "curryxu-com-migrate/*"]
            )
        self.assertEqual(self.resources_of("cloudformation:DescribeStacks"), [stacks + "curryxu-com-*/*"])
        self.assertEqual(
            self.resources_of("ecr:PutImage"),
            [f"arn:aws:ecr:{REGION}:{ACCOUNT}:repository/curryxu-com-auth"],
        )
        ecs = f"arn:aws:ecs:{REGION}:{ACCOUNT}:"
        self.assertEqual(self.resources_of("ecs:UpdateService"), [ecs + "service/mysecretary/curryxu-com-auth"])
        self.assertEqual(self.resources_of("ecs:RunTask"), [ecs + "task-definition/curryxu-com-migrate:*"])
        for action, _, condition in self.grants():
            if action == "ecs:RunTask":
                self.assertEqual(condition, {"ArnEquals": {"ecs:cluster": ecs + "cluster/mysecretary"}})
        self.assertEqual(self.resources_of("s3:PutObject"), [f"arn:aws:s3:::{BUCKET}/*"])
        self.assertEqual(
            self.resources_of("cloudfront:CreateInvalidation"),
            [f"arn:aws:cloudfront::{ACCOUNT}:distribution/E111"],
        )

    def test_handler_permissions_on_exact_resources(self):
        # CloudFormation 的 ECS 处理器用调用者的权限做这些事
        ecs = f"arn:aws:ecs:{REGION}:{ACCOUNT}:"
        service = ecs + "service/mysecretary/curryxu-com-auth"
        deployment = ecs + "service-deployment/mysecretary/curryxu-com-auth/*"
        # 服务授权清单里 ListServiceDeployments 只认 service 这一种资源
        self.assertEqual(self.resources_of("ecs:ListServiceDeployments"), [service])
        self.assertEqual(self.resources_of("ecs:DescribeServiceDeployments"), sorted([service, deployment]))
        self.assertIn(deployment, self.resources_of("ecs:StopServiceDeployment"))
        self.assertEqual(
            self.resources_of("ecs:ListTagsForResource"),
            sorted([service, ecs + "task-definition/curryxu-com-*:*"]),
        )
        self.assertEqual(
            self.resources_of("iam:GetRole"),
            [f"arn:aws:iam::{ACCOUNT}:role/curryxu-com-execution", f"arn:aws:iam::{ACCOUNT}:role/curryxu-com-task"],
        )
        stacks = f"arn:aws:cloudformation:{REGION}:{ACCOUNT}:stack/"
        self.assertEqual(
            self.resources_of("cloudformation:TagResource"),
            [stacks + "curryxu-com-app/*", stacks + "curryxu-com-migrate/*"],
        )
        self.assertNotIn("ecs:UntagResource", {a for a, _, _ in self.grants()})

    def test_covers_what_the_release_scripts_call(self):
        actions = {a for a, _, _ in self.grants()}
        self.assertLessEqual(
            {
                "ecr:GetAuthorizationToken", "ecr:DescribeImages", "ecr:PutImage",
                "cloudformation:DescribeStacks", "cloudformation:GetTemplateSummary",
                "cloudformation:CreateChangeSet", "cloudformation:DescribeChangeSet",
                "cloudformation:ExecuteChangeSet", "cloudformation:DescribeStackEvents",
                "ecs:RegisterTaskDefinition", "ecs:RunTask", "ecs:DescribeTasks",
                "ecs:CreateService", "ecs:UpdateService", "ecs:DescribeServices", "ecs:TagResource",
                "iam:PassRole", "s3:ListBucket", "s3:GetObject", "s3:PutObject",
                "cloudfront:CreateInvalidation", "cloudfront:GetInvalidation",
            },
            actions,
        )


if __name__ == "__main__":
    unittest.main()
