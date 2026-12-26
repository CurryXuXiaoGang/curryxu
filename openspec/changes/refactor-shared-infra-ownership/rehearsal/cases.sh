# shellcheck shell=bash
# 六项演练和它们的临时模板。只供 rehearse.sh source。
# 每项在自己的子进程里跑，栈名都带 rehearsal- 前缀和本次编号。

tpl_head() {
  printf 'AWSTemplateFormatVersion: "2010-09-09"\nDescription: rehearsal\nResources:\n'
  # 占位资源：栈不能为空；改它的序号也让“只改保留策略”的更新有变化可执行
  printf '  Keep%s:\n    Type: AWS::CloudFormation::WaitConditionHandle\n' "${1:-0}"
}

# 参数非空时给资源加两种保留策略
policy() {
  [ -z "$1" ] || printf '    DeletionPolicy: Retain\n    UpdateReplacePolicy: Retain\n'
}

default_vpc() {
  VPC_ID="$(aws_cli ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text)"
  [ -n "$VPC_ID" ] && [ "$VPC_ID" != None ] || die "没有默认 VPC"
}

# ---------------------------------------------------------------- R1 保留后移出、再导入、再导回

r1_moved() {
  local p="$1"
  cat <<YAML
  Sg:
    Type: AWS::EC2::SecurityGroup
$(policy "$p")
    Properties:
      GroupName: rehearsal-r1-sg-$RUN_ID
      GroupDescription: rehearsal r1
      VpcId: $VPC_ID
  Tg:
    Type: AWS::ElasticLoadBalancingV2::TargetGroup
$(policy "$p")
    Properties:
      Name: rehearsal-r1-tg-$RUN_ID
      TargetType: ip
      Protocol: HTTP
      Port: 3000
      VpcId: $VPC_ID
      HealthCheckPath: /health
  Repo:
    Type: AWS::ECR::Repository
$(policy "$p")
    Properties:
      RepositoryName: rehearsal-r1-repo-$RUN_ID
  Secret:
    Type: AWS::SecretsManager::Secret
$(policy "$p")
    Properties:
      Name: rehearsal-r1-secret-$RUN_ID
      GenerateSecretString:
        SecretStringTemplate: '{"username":"rehearsal"}'
        GenerateStringKey: password
        PasswordLength: 32
        ExcludePunctuation: true
YAML
}

replaced() {
  printf '%s\n' "$CHANGES" | tr ' ' '\n' | grep -E ':(True|Conditional)$' | tr '\n' ' ' | sed 's/ $//' || true
}

r1_outputs() {
  printf 'Outputs:\n  SgId:\n    Value: !GetAtt Sg.GroupId\n'
}

r1_ids() {
  local logical id ids=""
  for logical in Sg Tg Repo Secret; do
    id="$(physical "$1" "$logical")" || return 1
    need "$logical 的物理编号" "$id"
    ids="$ids${ids:+ }$id"
  done
  printf '%s' "$ids"
}

secret_version() {
  aws_cli secretsmanager list-secret-version-ids --secret-id "$1" \
    --query "Versions[?contains(to_string(VersionStages),'AWSCURRENT')].VersionId | [0]" --output text
}

r1_import_list() {
  local ids sg tg repo secret
  read -r sg tg repo secret <<<"$1"
  cat <<JSON
[{"ResourceType":"AWS::EC2::SecurityGroup","LogicalResourceId":"Sg","ResourceIdentifier":{"Id":"$sg"}},
 {"ResourceType":"AWS::ElasticLoadBalancingV2::TargetGroup","LogicalResourceId":"Tg","ResourceIdentifier":{"TargetGroupArn":"$tg"}},
 {"ResourceType":"AWS::ECR::Repository","LogicalResourceId":"Repo","ResourceIdentifier":{"RepositoryName":"$repo"}},
 {"ResourceType":"AWS::SecretsManager::Secret","LogicalResourceId":"Secret","ResourceIdentifier":{"Id":"$secret"}}]
JSON
}

drift() {
  local id status
  id="$(aws_cli cloudformation detect-stack-drift --stack-name "$1" --query StackDriftDetectionId --output text)"
  local i
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
    status="$(aws_cli cloudformation describe-stack-drift-detection-status --stack-drift-detection-id "$id" \
      --query DetectionStatus --output text)"
    [ "$status" = DETECTION_IN_PROGRESS ] || break
    sleep "${REHEARSAL_RETRY_DELAY:-10}"
  done
  aws_cli cloudformation describe-stack-drift-detection-status --stack-drift-detection-id "$id" \
    --query StackDriftStatus --output text
}

case_r1() {
  default_vpc
  local a="$WORK/r1-a.yaml" b="$WORK/r1-b.yaml" list="$WORK/r1-import.json" a_id b_id ids ver
  { tpl_head 0; r1_moved ""; } >"$a"
  create_stack "rehearsal-r1-a-$RUN_ID" "$a"
  a_id="$STACK_ID"
  aws_cli cloudformation update-termination-protection --stack-name "$a_id" --enable-termination-protection >/dev/null
  ids="$(r1_ids "$a_id")"
  ver="$(secret_version "rehearsal-r1-secret-$RUN_ID")"
  need "密钥当前版本" "$ver"

  { tpl_head 1; r1_moved yes; } >"$a"
  plan "$a_id" "$a"
  need "变更内容" "${CHANGES#无变更}"
  expect "加保留策略的变更集不替换任何资源（列出会替换的）" "" "$(replaced)"
  apply "$a_id"

  tpl_head 1 >"$a"
  plan "$a_id" "$a"
  expect "移出时只有 4 个 Remove，全是保留" "Remove:Repo:Retain Remove:Secret:Retain Remove:Sg:Retain Remove:Tg:Retain" "$CHANGES"
  apply "$a_id"
  expect "开着终止保护也能移出，栈状态" UPDATE_COMPLETE "$(stack_state "$a_id")"

  tpl_head 0 >"$b"
  create_stack "rehearsal-r1-b-$RUN_ID" "$b"
  b_id="$STACK_ID"
  { tpl_head 0; r1_moved yes; } >"$b"
  r1_import_list "$ids" >"$list"
  plan "$b_id" "$b" IMPORT "$list"
  apply "$b_id" import
  expect "导入后栈状态" IMPORT_COMPLETE "$(stack_state "$b_id")"
  expect "导入后 4 个物理编号不变" "$ids" "$(r1_ids "$b_id")"
  expect "密钥当前版本不变" "$ver" "$(secret_version "rehearsal-r1-secret-$RUN_ID")"

  { tpl_head 0; r1_moved yes; r1_outputs; } >"$b"
  plan "$b_id" "$b"
  apply "$b_id"
  local sg_id
  sg_id="$(physical "$b_id" Sg)"
  need "Sg 的物理编号" "$sg_id"
  expect "导入后只补输出能生效" "$sg_id" "$(aws_cli cloudformation describe-stacks \
    --stack-name "$b_id" --query "Stacks[0].Outputs[?OutputKey=='SgId'].OutputValue | [0]" --output text)"
  expect "导入后没有漂移" IN_SYNC "$(drift "$b_id")"

  # 退回：从新栈移出（保留），导回原栈
  tpl_head 0 >"$b"
  plan "$b_id" "$b"
  apply "$b_id"
  { tpl_head 1; r1_moved yes; } >"$a"
  plan "$a_id" "$a" IMPORT "$list"
  apply "$a_id" import
  expect "退回导入原栈后物理编号不变" "$ids" "$(r1_ids "$a_id")"
}

# ---------------------------------------------------------------- R2 内联规则换成独立规则，临时规则垫着

r2_shared() {
  tpl_head 0
  cat <<YAML
  App:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupName: rehearsal-r2-app-$RUN_ID
      GroupDescription: rehearsal r2 app
      VpcId: $VPC_ID
  Other:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupName: rehearsal-r2-other-$RUN_ID
      GroupDescription: rehearsal r2 other
      VpcId: $VPC_ID
  Db:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupName: rehearsal-r2-db-$RUN_ID
      GroupDescription: rehearsal r2 db
      VpcId: $VPC_ID
YAML
  [ -z "$1" ] || cat <<YAML
      SecurityGroupIngress:
        - IpProtocol: tcp
          FromPort: 5432
          ToPort: 5432
          SourceSecurityGroupId: !Ref App
YAML
}

r2_rule() {
  tpl_head 0
  cat <<YAML
  Rule:
    Type: AWS::EC2::SecurityGroupIngress
    Properties:
      GroupId: $1
      IpProtocol: tcp
      FromPort: 5432
      ToPort: 5432
      SourceSecurityGroupId: $2
YAML
}

# 数据库安全组现有的来源，排好序
sources() {
  aws_cli ec2 describe-security-group-rules --filters "Name=group-id,Values=$1" \
    --query 'SecurityGroupRules[?!IsEgress].ReferencedGroupInfo.GroupId' --output text |
    tr '\t' '\n' | grep -v '^$' | sort -u | tr '\n' ' ' | sed 's/ $//'
}

# 某个来源放行的端口段
ports() {
  aws_cli ec2 describe-security-group-rules --filters "Name=group-id,Values=$1" \
    --query "SecurityGroupRules[?!IsEgress && ReferencedGroupInfo.GroupId=='$2'].join('-',[to_string(FromPort),to_string(ToPort)])" \
    --output text | tr '\t' '\n' | grep -v '^$' | sort | tr '\n' ' ' | sed 's/ $//'
}

temp_rule() { # 数据库安全组 来源
  aws_cli ec2 authorize-security-group-ingress --group-id "$1" \
    --ip-permissions "IpProtocol=tcp,FromPort=5432,ToPort=5433,UserIdGroupPairs=[{GroupId=$2}]" \
    --query 'SecurityGroupRules[0].SecurityGroupRuleId' --output text
}

sorted() { printf '%s\n' "$@" | sort | tr '\n' ' ' | sed 's/ $//'; }

case_r2() {
  default_vpc
  local a="$WORK/r2-a.yaml" o="$WORK/r2-other.yaml" m="$WORK/r2-mine.yaml" a_id mine_id db app other temp
  r2_shared inline >"$a"
  create_stack "rehearsal-r2-a-$RUN_ID" "$a"
  a_id="$STACK_ID"
  db="$(physical "$a_id" Db)"
  app="$(physical "$a_id" App)"
  other="$(physical "$a_id" Other)"
  need "Db 安全组" "$db"
  need "App 安全组" "$app"
  need "Other 安全组" "$other"
  r2_rule "$db" "$other" >"$o"
  create_stack "rehearsal-r2-other-$RUN_ID" "$o"
  expect "开始时有内联和别人的独立规则" "$(sorted "$app" "$other")" "$(sources "$db")"

  expect "开始时内联规则放行" "5432-5432" "$(ports "$db" "$app")"

  # 临时规则：同一来源，端口段不同，所以能和内联规则并存。它不进任何栈，编号记本地
  temp="$(temp_rule "$db" "$app")"
  record sgrule "$db|$temp"
  expect "临时规则能与原规则并存" "5432-5432 5432-5433" "$(ports "$db" "$app")"

  r2_shared "" >"$a"
  plan "$a_id" "$a"
  expect "U3 的变更集恰好一项、不替换" "Modify:Db:False" "$CHANGES"
  apply "$a_id"
  expect "删掉内联属性后只撤内联那条，别人的规则还在" "$(sorted "$app" "$other")" "$(sources "$db")"
  expect "这时靠临时规则放行" "5432-5433" "$(ports "$db" "$app")"

  r2_rule "$db" "$app" >"$m"
  create_stack "rehearsal-r2-mine-$RUN_ID" "$m"
  mine_id="$STACK_ID"
  expect "独立规则能与临时规则并存" "5432-5432 5432-5433" "$(ports "$db" "$app")"
  revoke_rule "$db|$temp"
  mark_done sgrule "$db|$temp"
  expect "撤临时规则后剩独立规则" "5432-5432" "$(ports "$db" "$app")"

  # 退回
  temp="$(temp_rule "$db" "$app")"
  record sgrule "$db|$temp"
  expect "退回：垫上临时规则后两条并存" "5432-5432 5432-5433" "$(ports "$db" "$app")"
  delete_stack "$mine_id"
  mark_done stack "$mine_id"
  expect "退回：删掉独立规则后靠临时规则放行" "5432-5433" "$(ports "$db" "$app")"
  r2_shared inline >"$a"
  plan "$a_id" "$a"
  expect "退回内联的变更集恰好一项、不替换" "Modify:Db:False" "$CHANGES"
  apply "$a_id"
  expect "退回：内联规则恢复后两条并存" "5432-5432 5432-5433" "$(ports "$db" "$app")"
  revoke_rule "$db|$temp"
  mark_done sgrule "$db|$temp"
  expect "退回后内联规则回来" "5432-5432" "$(ports "$db" "$app")"
  expect "别人的规则始终还在" "$(sorted "$app" "$other")" "$(sources "$db")"
}

# ---------------------------------------------------------------- R3 换默认证书与默认动作

cert_yaml() { # 逻辑ID 域名 是否写验证项 [保留]
  guard_fqdn "$2"
  printf '  %s:\n    Type: AWS::CertificateManager::Certificate\n' "$1"
  policy "${4:-}"
  printf '    Properties:\n      DomainName: %s\n      ValidationMethod: DNS\n' "$2"
  [ -z "$3" ] || printf '      DomainValidationOptions:\n        - DomainName: %s\n          HostedZoneId: %s\n' "$2" "$ZONE_ID"
}

# 这台电脑连不上任何 curryxu.com 的名字（公司网络按握手里的域名断开），
# 所以 R3 用自签证书导入 ACM；证书签发和验证记录由 R4 单独试。结果放 CERT_ARN，一拿到就记下
import_cert() { # 标签 域名
  local key="$WORK/r3-$1-$RUN_ID.key" crt="$WORK/r3-$1-$RUN_ID.crt"
  [[ $2 =~ ^rehearsal-[a-z0-9-]+\.example\.com$ ]] || die "拒绝：自签证书的名字不对：$2"
  openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj "/CN=$2" -addext "subjectAltName=DNS:$2" \
    -keyout "$key" -out "$crt" 2>/dev/null || die "自签证书生成失败"
  record certname "$2"
  CERT_ARN="$(aws_cli acm import-certificate --certificate "fileb://$crt" --private-key "fileb://$key" \
    --tags Key=Project,Value=rehearsal --query CertificateArn --output text)"
  record cert "$CERT_ARN"
  : >"$key"
}

r3_shared() { # old|neutral
  tpl_head 0
  cat <<YAML
  Sg:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupName: rehearsal-r3-alb-$RUN_ID
      GroupDescription: rehearsal r3
      VpcId: $VPC_ID
      SecurityGroupIngress:
        - { IpProtocol: tcp, FromPort: 443, ToPort: 443, CidrIp: 0.0.0.0/0 }
  Alb:
    Type: AWS::ElasticLoadBalancingV2::LoadBalancer
    Properties:
      Name: rehearsal-r3-$RUN_ID
      Scheme: internet-facing
      SecurityGroups: [!GetAtt Sg.GroupId]
      Subnets: [$R3_SUBNETS]
  Tg:
    Type: AWS::ElasticLoadBalancingV2::TargetGroup
    Properties:
      Name: rehearsal-r3-tg-$RUN_ID
      TargetType: ip
      Protocol: HTTP
      Port: 3000
      VpcId: $VPC_ID
  Listener:
    Type: AWS::ElasticLoadBalancingV2::Listener
    Properties:
      LoadBalancerArn: !Ref Alb
      Port: 443
      Protocol: HTTPS
      SslPolicy: ELBSecurityPolicy-TLS13-1-2-2021-06
YAML
  if [ "$1" = old ]; then
    printf '      Certificates:\n        - CertificateArn: %s\n' "$R3_OLD"
    printf '      DefaultActions:\n        - Type: forward\n          TargetGroupArn: !Ref Tg\n'
  else
    printf '      Certificates:\n        - CertificateArn: %s\n' "$R3_NEUTRAL_CERT"
    printf '      DefaultActions:\n        - Type: fixed-response\n          FixedResponseConfig: { StatusCode: "404" }\n'
  fi
}

r3_site() { # 监听器 目标组
  tpl_head 0
  cat <<YAML
  ListenerCert:
    Type: AWS::ElasticLoadBalancingV2::ListenerCertificate
    Properties:
      ListenerArn: $1
      Certificates:
        - CertificateArn: $R3_NEW
  Rule:
    Type: AWS::ElasticLoadBalancingV2::ListenerRule
    Properties:
      ListenerArn: $1
      Priority: 120
      Conditions:
        - { Field: host-header, Values: [$R3_SITE] }
      Actions:
        - { Type: forward, TargetGroupArn: "$2" }
YAML
}

norm_serial() { tr -d ':\n' | tr 'A-F' 'a-f'; }

acm_serial() {
  aws_cli acm describe-certificate --certificate-arn "$1" --query Certificate.Serial --output text | norm_serial
}

# 握手拿到的证书序号；参数 2 为空表示不带 SNI
served_serial() {
  local sni="-noservername" out
  # macOS 自带的 LibreSSL 不认 -noservername，它不给 -servername 就不带 SNI
  case "$(openssl version 2>/dev/null)" in
    LibreSSL*) sni="" ;;
  esac
  [ -z "$2" ] || sni="-servername $2"
  # shellcheck disable=SC2086
  # 握手可能连上了却不往下走，s_client 自己没有时限；macOS 没有 timeout 命令
  out="$(perl -e 'alarm shift; exec @ARGV' "${REHEARSAL_HANDSHAKE_TIMEOUT:-15}" \
    openssl s_client -connect "$1:443" $sni </dev/null 2>/dev/null |
    openssl x509 -noout -serial 2>/dev/null)" || {
    printf '连不上'
    return 0
  }
  printf '%s' "${out#serial=}" | norm_serial
}

http_code() {
  curl -sk -o /dev/null -w '%{http_code}' --max-time 10 --connect-to "$2:443:$1:443" "https://$2/" || true
}

# 改完要等几秒到几十秒才生效：实际不等于预期就再试
settle() { # 预期 命令…
  local want="$1" got="" i
  shift
  for ((i = 1; i <= 18; i++)); do
    got="$("$@")"
    [ "$got" = "$want" ] && break
    [ "$i" -eq 18 ] || sleep "${REHEARSAL_RETRY_DELAY:-10}"
  done
  printf '%s' "$got"
}

case_r3() {
  default_vpc
  R3_SUBNETS="$(aws_cli ec2 describe-subnets --filters "Name=vpc-id,Values=$VPC_ID" Name=default-for-az,Values=true \
    --query 'sort(not_null(Subnets[].SubnetId, `[]`))[:2]' --output text | tr '\t' ',')"
  R3_SITE="rehearsal-a-$RUN_ID.example.com"
  R3_NEUTRAL="rehearsal-neutral-$RUN_ID.example.com"
  local a="$WORK/r3-a.yaml" b="$WORK/r3-b.yaml" a_id listener tg dns old neutral new
  # 同一个秘书域名两张：原默认证书，和秘书新栈挂上去的那张
  import_cert old "$R3_SITE"
  R3_OLD="$CERT_ARN"
  import_cert neutral "$R3_NEUTRAL"
  R3_NEUTRAL_CERT="$CERT_ARN"
  import_cert new "$R3_SITE"
  R3_NEW="$CERT_ARN"
  r3_shared old >"$a"
  create_stack "rehearsal-r3-a-$RUN_ID" "$a"
  a_id="$STACK_ID"
  listener="$(physical "$a_id" Listener)"
  tg="$(physical "$a_id" Tg)"
  dns="$(aws_cli elbv2 describe-load-balancers --load-balancer-arns "$(physical "$a_id" Alb)" \
    --query 'LoadBalancers[0].DNSName' --output text)"
  r3_site "$listener" "$tg" >"$b"
  create_stack "rehearsal-r3-b-$RUN_ID" "$b"
  old="$(acm_serial "$R3_OLD")"
  neutral="$(acm_serial "$R3_NEUTRAL_CERT")"
  new="$(acm_serial "$R3_NEW")"
  need "原默认证书序号" "$old"
  need "中性证书序号" "$neutral"
  need "新证书序号" "$new"
  expect "换之前不带 SNI 拿到原默认证书" "$old" "$(settle "$old" served_serial "$dns" "")"

  r3_shared neutral >"$a"
  plan "$a_id" "$a"
  expect "换默认的变更集恰好一项、不替换" "Modify:Listener:False" "$CHANGES"
  apply "$a_id"
  expect "换后秘书域名拿到新栈的证书" "$new" "$(settle "$new" served_serial "$dns" "$R3_SITE")"
  expect "换后不带 SNI 拿到中性证书" "$neutral" "$(settle "$neutral" served_serial "$dns" "")"
  expect "换后秘书域名仍走到目标组（空目标组回 503）" 503 "$(settle 503 http_code "$dns" "$R3_SITE")"
  expect "换后别的域名得 404" 404 "$(settle 404 http_code "$dns" "$R3_NEUTRAL")"

  r3_shared old >"$a"
  plan "$a_id" "$a"
  expect "退回默认的变更集恰好一项、不替换" "Modify:Listener:False" "$CHANGES"
  apply "$a_id"
  expect "退回后不带 SNI 又拿到原默认证书" "$old" "$(settle "$old" served_serial "$dns" "")"
  expect "退回后别的域名又走默认目标组" 503 "$(settle 503 http_code "$dns" "$R3_NEUTRAL")"
}

# ---------------------------------------------------------------- R4 同域名两张证书，删第一张

cname_of() { # 记录名
  aws_cli route53 list-resource-record-sets --hosted-zone-id "$ZONE_ID" \
    --query "ResourceRecordSets[?Name=='$1' && Type=='CNAME'].ResourceRecords[0].Value | [0]" --output text
}

case_r4() {
  local domain="rehearsal-r4-$RUN_ID.$ZONE_NAME" a="$WORK/r4-a.yaml" b="$WORK/r4-b.yaml" a_id b_id first second name before
  { tpl_head 0; cert_yaml Cert "$domain" yes; } >"$a"
  create_stack "rehearsal-r4-a-$RUN_ID" "$a"
  a_id="$STACK_ID"
  first="$(physical "$a_id" Cert)"
  harvest_validation "$first"
  name="$(aws_cli acm describe-certificate --certificate-arn "$first" \
    --query 'Certificate.DomainValidationOptions[0].ResourceRecord.Name' --output text)"
  need "验证记录名" "$name"
  before="$(cname_of "$name")"
  need "验证记录的值" "$before"
  { tpl_head 0; cert_yaml Cert "$domain" ""; } >"$b"
  create_stack "rehearsal-r4-b-$RUN_ID" "$b"
  b_id="$STACK_ID"
  second="$(physical "$b_id" Cert)"
  expect "不写验证项的第二张证书签发" ISSUED \
    "$(aws_cli acm describe-certificate --certificate-arn "$second" --query Certificate.Status --output text)"
  delete_stack "$a_id"
  mark_done stack "$a_id"
  expect "删第一张后验证记录还在" "$before" "$(cname_of "$name")"
  expect "第二张仍是已签发" ISSUED \
    "$(aws_cli acm describe-certificate --certificate-arn "$second" --query Certificate.Status --output text)"
}

# ---------------------------------------------------------------- R5 解析记录保留后由脚本接管

r5_template() { # 序号 是否有记录 是否保留
  tpl_head "$1"
  [ -z "$2" ] || {
    printf '  Record:\n    Type: AWS::Route53::RecordSet\n'
    policy "$3"
    printf '    Properties:\n      HostedZoneId: %s\n      Name: %s\n      Type: A\n      TTL: "60"\n      ResourceRecords: [192.0.2.1]\n' \
      "$ZONE_ID" "$R5_NAME"
  }
}

answer() {
  aws_cli route53 test-dns-answer --hosted-zone-id "$ZONE_ID" --record-name "$R5_NAME" --record-type A \
    --query 'RecordData[0]' --output text
}

case_r5() {
  R5_NAME="rehearsal-r5-$RUN_ID.$ZONE_NAME."
  guard_fqdn "$R5_NAME"
  local a="$WORK/r5.yaml" a_id
  r5_template 0 yes "" >"$a"
  record record "$R5_NAME|A"
  create_stack "rehearsal-r5-$RUN_ID" "$a"
  a_id="$STACK_ID"
  r5_template 1 yes yes >"$a"
  plan "$a_id" "$a"
  apply "$a_id"
  r5_template 1 "" "" >"$a"
  plan "$a_id" "$a"
  expect "移出记录的变更集只有一个 Remove，且保留" "Remove:Record:Retain" "$CHANGES"
  apply "$a_id"
  expect "移出后仍能解析" 192.0.2.1 "$(answer)"
  aws_cli route53 change-resource-record-sets --hosted-zone-id "$ZONE_ID" --change-batch \
    "{\"Changes\":[{\"Action\":\"UPSERT\",\"ResourceRecordSet\":{\"Name\":\"$R5_NAME\",\"Type\":\"A\",\"TTL\":60,\"ResourceRecords\":[{\"Value\":\"192.0.2.1\"}]}}]}" >/dev/null
  expect "脚本写同值后仍是原值" 192.0.2.1 "$(answer)"
}

# ---------------------------------------------------------------- R6 栈策略

r6_template() { # 占位序号 描述标签值 [多一个新资源]
  tpl_head "$1"
  cat <<YAML
  Sg:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupName: rehearsal-r6-sg-$RUN_ID
      GroupDescription: rehearsal r6
      VpcId: $VPC_ID
      Tags:
        - { Key: rev, Value: "$2" }
YAML
  [ -z "${3:-}" ] || cat <<YAML
  Extra:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupName: rehearsal-r6-extra-$RUN_ID
      GroupDescription: rehearsal r6 extra
      VpcId: $VPC_ID
YAML
}

rev_tag() {
  aws_cli ec2 describe-security-groups --group-ids "$1" --query "SecurityGroups[0].Tags[?Key=='rev'].Value | [0]" --output text
}

stack_policy() { # 栈编号 Allow|Deny
  aws_cli cloudformation set-stack-policy --stack-name "$1" --stack-policy-body \
    "{\"Statement\":[{\"Effect\":\"$2\",\"Action\":\"Update:*\",\"Principal\":\"*\",\"Resource\":\"*\"}]}"
}

case_r6() {
  default_vpc
  local a="$WORK/r6.yaml" a_id sg rc=0
  r6_template 0 old >"$a"
  create_stack "rehearsal-r6-$RUN_ID" "$a"
  a_id="$STACK_ID"
  sg="$(physical "$a_id" Sg)"
  stack_policy "$a_id" Deny
  r6_template 0 changed extra >"$a"
  plan "$a_id" "$a"
  apply "$a_id" 2>/dev/null || rc=$?
  expect "拒绝策略下改现有资源的更新失败" 失败 "$([ "$rc" -eq 0 ] && echo 成功 || echo 失败)"
  expect "失败后栈回到原样" UPDATE_ROLLBACK_COMPLETE "$(stack_state "$a_id")"
  expect "现有资源没被改" old "$(rev_tag "$sg")"
  local extra
  # 单独赋值：写在参数里的话，查询失败得到空串，正好等于预期
  extra="$(aws_cli ec2 describe-security-groups \
    --filters "Name=group-name,Values=rehearsal-r6-extra-$RUN_ID" --query 'SecurityGroups[].GroupId' --output text)"
  expect "顺带要新建的资源没留下" "" "$extra"

  stack_policy "$a_id" Allow
  r6_template 0 new >"$a"
  plan "$a_id" "$a"
  apply "$a_id"
  stack_policy "$a_id" Deny
  expect "放开后能更新" new "$(rev_tag "$sg")"
}
