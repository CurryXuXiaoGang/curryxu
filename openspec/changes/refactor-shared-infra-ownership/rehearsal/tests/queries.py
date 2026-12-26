"""把 rehearsal/*.sh 里的每条 --query 用真的 jmespath 跑一遍（假 aws 不执行查询）。

用法：uv run --no-project --with jmespath==1.0.1 python -I tests/queries.py
每条查询按“哪个命令”配样本：正常、空列表、字段缺失、字段为 null。哪种都不许报错。
"""

import pathlib
import re
import sys

import jmespath

ROOT = pathlib.Path(__file__).resolve().parent.parent


def variants(sample):
    """正常样本，外加：逐层把字段删掉 / 置 null、列表清空。"""
    yield "正常", sample
    yield "全缺", {}

    def walk(node, path):
        if isinstance(node, dict):
            for key, value in node.items():
                yield path + [key]
                yield from walk(value, path + [key])
        elif isinstance(node, list):
            for i, value in enumerate(node):
                yield from walk(value, path + [i])

    def edit(node, path, op):
        copy = dict(node) if isinstance(node, dict) else list(node)
        head = path[0]
        if len(path) > 1:
            copy[head] = edit(copy[head], path[1:], op)
        elif op == "缺":
            del copy[head]
        else:
            copy[head] = None if op == "null" else []
        return copy

    for path in walk(sample, []):
        value = sample
        for step in path:
            value = value[step]
        for op in ("缺", "null") + (("空",) if isinstance(value, list) else ()):
            yield f"{op} {path}", edit(sample, path, op)


def named(key, field, extra=None):
    """列表接口的样本：一个 rehearsal- 的，一个别人的。"""
    return {key: [{field: "rehearsal-x", **(extra or {})}, {field: "prod", **(extra or {})}]}


RR = {
    "ResourceRecordSets": [
        {"Name": "rehearsal-x.curryxu.com.", "Type": "CNAME", "ResourceRecords": [{"Value": "v."}]},
        {"Name": "_a.rehearsal-y.curryxu.com.", "Type": "A", "ResourceRecords": [{"Value": "1"}]},
        {"Name": "curryxu.com.", "Type": "A"},
    ]
}
STACK = {
    "StackName": "rehearsal-x",
    "StackId": "arn:stack/rehearsal-x/1",
    "StackStatus": "CREATE_COMPLETE",
    "Tags": [{"Key": "Project", "Value": "rehearsal"}],
    "Outputs": [{"OutputKey": "SgId", "OutputValue": "sg-1"}],
}
DETAILS = [{"Target": {"Name": "P", "Attribute": "Properties", "RequiresRecreation": "Always"},
            "Evaluation": "Static", "ChangeSource": "ResourceReference"}]
CHANGE = lambda **kw: {"ResourceChange": {"Details": DETAILS, **kw}}  # noqa: E731

# 命令 -> 样本
SAMPLES = {
    "sts get-caller-identity": {"Arn": "arn:aws:iam::1:user/admin"},
    "route53 list-hosted-zones-by-name": {"HostedZones": [{"Id": "/hostedzone/Z", "Name": "curryxu.com."}]},
    "route53 list-resource-record-sets": RR,
    "route53 test-dns-answer": {"RecordData": ["192.0.2.1"]},
    "cloudformation describe-stacks": {"Stacks": [STACK, {**STACK, "StackName": "prod", "Tags": []}]},
    "cloudformation create-stack": {"StackId": "arn:stack/x"},
    "cloudformation create-change-set": {"Id": "arn:cs/x"},
    "cloudformation describe-change-set": {
        "StatusReason": "r",
        "Changes": [
            CHANGE(Action="Remove", LogicalResourceId="Sg", PolicyAction="Retain"),
            CHANGE(Action="Modify", LogicalResourceId="Db", Replacement="False"),
            CHANGE(Action="Add", LogicalResourceId="Extra"),
        ],
    },
    "cloudformation describe-stack-resource": {"StackResourceDetail": {"PhysicalResourceId": "p"}},
    "cloudformation list-stack-resources": {
        "StackResourceSummaries": [
            {"ResourceType": "AWS::CertificateManager::Certificate", "PhysicalResourceId": "arn:c",
             "ResourceStatus": "CREATE_COMPLETE"},
            {"ResourceType": "AWS::EC2::SecurityGroup", "PhysicalResourceId": "sg-1",
             "ResourceStatus": "DELETE_COMPLETE"},
        ]
    },
    "cloudformation detect-stack-drift": {"StackDriftDetectionId": "d"},
    "cloudformation describe-stack-drift-detection-status": {
        "DetectionStatus": "DETECTION_COMPLETE", "StackDriftStatus": "IN_SYNC"},
    "secretsmanager list-secrets": named("SecretList", "Name"),
    "secretsmanager list-secret-version-ids": {
        "Versions": [{"VersionId": "v0", "VersionStages": ["AWSPREVIOUS"]},
                     {"VersionId": "v1", "VersionStages": ["AWSCURRENT"]}]},
    "ecr describe-repositories": named("repositories", "repositoryName"),
    "elbv2 describe-target-groups": named("TargetGroups", "TargetGroupName"),
    "elbv2 describe-load-balancers": named("LoadBalancers", "LoadBalancerName", {"DNSName": "d.elb"}),
    "ec2 describe-security-groups": {
        "SecurityGroups": [{"GroupId": "sg-1", "GroupName": "rehearsal-x",
                            "Tags": [{"Key": "rev", "Value": "old"}]}]},
    "ec2 describe-security-group-rules": {
        "SecurityGroupRules": [
            {"SecurityGroupRuleId": "sgr-a", "IsEgress": False, "FromPort": 5432, "ToPort": 5433,
             "ReferencedGroupInfo": {"GroupId": "x"}},
            {"IsEgress": False, "FromPort": 443, "ToPort": 443, "CidrIpv4": "0.0.0.0/0"},
            {"IsEgress": True, "FromPort": -1, "ToPort": -1},
        ]},
    "ec2 authorize-security-group-ingress": {"SecurityGroupRules": [{"SecurityGroupRuleId": "sgr-1"}]},
    "elbv2 describe-rules": {"Rules": [
        {"Priority": "120", "RuleArn": "arn:rule", "Actions": [{"TargetGroupArn": "arn:tg"}]},
        {"Priority": "default", "Actions": [{}]}]},
    "ec2 describe-vpcs": {"Vpcs": [{"VpcId": "vpc-1"}]},
    "ec2 describe-subnets": {"Subnets": [{"SubnetId": "subnet-b"}, {"SubnetId": "subnet-a"}]},
    "acm list-certificates": named("CertificateSummaryList", "DomainName", {"CertificateArn": "arn:c"}),
    "acm describe-certificate": {
        "Certificate": {"DomainName": "rehearsal-x.example.com", "Status": "ISSUED", "Serial": "0a:ff",
                        "DomainValidationOptions": [{"ResourceRecord": {"Name": "_a.rehearsal-x.curryxu.com."}}]}},
    "acm import-certificate": {"CertificateArn": "arn:c"},
}

# 正常样本上要得到的结果：（命令, 查询里的子串）-> 值
EXPECT = {
    ("cloudformation describe-change-set", "Changes[]"):
        ["Remove:Sg:Retain", "Modify:Db:False", "Add:Extra:-"],
    ("cloudformation describe-stacks", "starts_with"): ["rehearsal-x"],
    ("cloudformation describe-stacks", "Project"): "arn:stack/rehearsal-x/1",
    ("cloudformation list-stack-resources", "DELETE_COMPLETE"):
        [["AWS::CertificateManager::Certificate", "arn:c"]],
    ("secretsmanager list-secret-version-ids", "AWSCURRENT"): "v1",
    ("ec2 describe-security-group-rules", "join"): ["5432-5433"],
    ("ec2 describe-security-group-rules", "].ReferencedGroupInfo"): ["x"],
    ("elbv2 describe-rules", "Priority"): ["arn:rule arn:tg"],
    ("ec2 describe-security-group-rules", "[SecurityGroupRuleId,"): [["sgr-a", "x"]],
    ("cloudformation describe-change-set", "Details[]"): [],
    ("cloudformation describe-stacks", "OutputKey, "): "SgId",
    ("ec2 describe-subnets", "sort"): ["subnet-a", "subnet-b"],
    ("route53 list-resource-record-sets", "contains"):
        ["rehearsal-x.curryxu.com.", "_a.rehearsal-y.curryxu.com."],
    ("secretsmanager list-secrets", "starts_with"): ["rehearsal-x"],
    ("acm list-certificates", "starts_with"): ["rehearsal-x"],
}

TOKEN = re.compile(r"""--query[ =]+("(?:[^"\\]|\\.)*"|'[^']*'|[^\s)]+)""")
COMMAND = re.compile(r"aws_cli\s+([a-z0-9-]+)\s+([a-z0-9-]+)")


def shell_value(text):
    """把双引号串里的 shell 转义和变量换成可执行的查询。"""
    text = re.sub(r"\\([\"`$\\])|\$\{?\w+\}?", lambda m: m.group(1) or "x", text)
    return text


def queries():
    for path in sorted(ROOT.glob("*.sh")):
        source = path.read_text().replace("\\\n", " ")
        found = 0
        for match in TOKEN.finditer(source):
            found += 1
            raw = match.group(1)
            before = source[: match.start()]
            commands = COMMAND.findall(before)
            command = " ".join(commands[-1])
            if raw == '"$q"':
                raw = re.findall(r'\bq=("(?:[^"\\]|\\.)*")', before)[-1]
            if raw[0] == "'":
                query = raw[1:-1]
            elif raw[0] == '"':
                query = shell_value(raw[1:-1])
            else:
                query = raw
            yield path.name, command, query
        assert found == len(re.findall(r"--query\b", source)), f"{path.name}: 有没解析到的 --query"


def main():
    failures, count = [], 0
    for name, command, query in queries():
        count += 1
        if command not in SAMPLES:
            failures.append(f"{name}: {command} 没有样本：{query}")
            continue
        try:
            compiled = jmespath.compile(query)
        except jmespath.exceptions.JMESPathError as error:
            failures.append(f"{name}: {command} 语法错：{query}\n    {error}")
            continue
        for label, data in variants(SAMPLES[command]):
            try:
                compiled.search(data)
            except Exception as error:  # noqa: BLE001
                failures.append(f"{name}: {command}（{label}）：{query}\n    {error}")
                break
        for (want_command, part), want in EXPECT.items():
            if command == want_command and part in query:
                got = compiled.search(SAMPLES[command])
                if got != want:
                    failures.append(f"{name}: {command}：{query}\n    应得 {want}，实得 {got}")
    for line in failures:
        print(line)
    print(f"查询 {count} 条，问题 {len(failures)} 个")
    sys.exit(1 if failures or not count else 0)


main()
