# shellcheck shell=bash
# R7：秘书新栈 B 的步 6 到步 10 连着走一遍，再退回步 10。只供 rehearse.sh source。
# 模板是秘书仓库 S2 的原件（r7/，提交 4da630d），运行时只改三处：
#   证书不申请，改为传入导入的自签证书（参数 CertificateArn）；默认域名、默认项目名换成 rehearsal- 的。
# 参数照旧走参数：步 10 要看的正是“同一个值从参数改成引用栈里的资源”时 CloudFormation 怎么做。

# 改写模板。改完还带正式名字就停下
r7_render() { # 源 目标
  awk -v site="$R7_SITE" -v project="$R7_PROJECT" '
    /^  Certificate:$/ { skip = 1; next }
    skip && /^  [A-Za-z]/ { skip = 0 }
    skip { next }
    /^Resources:$/ { printf "  CertificateArn:\n    Type: String\n\n" }
    /^    Default: mysecretary\.curryxu\.com$/ { print "    Default: " site; next }
    /^    Default: mysecretary$/ { print "    Default: " project; next }
    { sub(/!Ref Certificate$/, "!Ref CertificateArn"); print }
  ' "$1" >"$2"
  ! grep -qE 'mysecretary\.curryxu\.com|Default: mysecretary$|AWS::CertificateManager::Certificate$' "$2" ||
    die "拒绝：改写后的模板里还有正式名字或要申请的证书：$2"
}

# 写参数文件，路径放 PARAMS。参数名照模板声明的给
r7_params() { # 文件名 参数名…
  local file="$WORK/r7-$1-$RUN_ID-params.json" key value sep=""
  shift
  {
    printf '['
    for key in "$@"; do
      case "$key" in
        DomainName) value="$R7_SITE" ;;
        HttpsListenerArn) value="$R7_LISTENER" ;;
        TargetGroupArn) value="$R7_TG" ;;
        CertificateArn) value="$R7_CERT" ;;
        DbSecurityGroupId) value="$R7_DB" ;;
        TaskSecurityGroupId) value="$R7_TASK" ;;
        AlbSecurityGroupId) value="$R7_ALB_SG" ;;
        ProjectName) value="$R7_PROJECT" ;;
        VpcId) value="$VPC_ID" ;;
        ContainerPort) value=3000 ;;
        *) die "不认识的参数：$key" ;;
      esac
      need "参数 $key 的值" "$value"
      printf '%s{"ParameterKey":"%s","ParameterValue":"%s"}' "$sep" "$key" "$value"
      sep=,
    done
    printf ']\n'
  } >"$file"
  PARAMS="$file"
}

# 替代共用栈 A。full：还带着要搬走的 4 个资源（属性和 B 的模板逐项一样）
r7_shared() { # full|moved
  tpl_head 0
  cat <<YAML
  AlbSg:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupName: rehearsal-r7-alb-$RUN_ID
      GroupDescription: rehearsal r7 alb
      VpcId: $VPC_ID
      SecurityGroupIngress:
        - { IpProtocol: tcp, FromPort: 443, ToPort: 443, CidrIp: 0.0.0.0/0 }
  DbSg:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupName: rehearsal-r7-db-$RUN_ID
      GroupDescription: rehearsal r7 db
      VpcId: $VPC_ID
  Alb:
    Type: AWS::ElasticLoadBalancingV2::LoadBalancer
    Properties:
      Name: rehearsal-r7-$RUN_ID
      Scheme: internet-facing
      SecurityGroups: [!GetAtt AlbSg.GroupId]
      Subnets: [$R7_SUBNETS]
  Listener:
    Type: AWS::ElasticLoadBalancingV2::Listener
    Properties:
      LoadBalancerArn: !Ref Alb
      Port: 443
      Protocol: HTTPS
      SslPolicy: ELBSecurityPolicy-TLS13-1-2-2021-06
      Certificates:
        - CertificateArn: $R7_NEUTRAL_CERT
      DefaultActions:
        - Type: fixed-response
          FixedResponseConfig: { StatusCode: "404" }
YAML
  [ "$1" = full ] || return 0
  cat <<YAML
  Repo:
    Type: AWS::ECR::Repository
    DeletionPolicy: Retain
    UpdateReplacePolicy: Retain
    Properties:
      RepositoryName: $R7_PROJECT-backend
      ImageTagMutability: IMMUTABLE
      EmptyOnDelete: true
      ImageScanningConfiguration:
        ScanOnPush: true
      LifecyclePolicy:
        LifecyclePolicyText: |
          {"rules":[{"rulePriority":1,"description":"只保留最近 10 个镜像","selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":10},"action":{"type":"expire"}}]}
  TaskSg:
    Type: AWS::EC2::SecurityGroup
    DeletionPolicy: Retain
    UpdateReplacePolicy: Retain
    Properties:
      GroupDescription: Backend tasks - app port from the load balancer only (tasks have a public IP but no open inbound)
      VpcId: $VPC_ID
      SecurityGroupIngress:
        - IpProtocol: tcp
          FromPort: 3000
          ToPort: 3000
          SourceSecurityGroupId: !GetAtt AlbSg.GroupId
  Tg:
    Type: AWS::ElasticLoadBalancingV2::TargetGroup
    DeletionPolicy: Retain
    UpdateReplacePolicy: Retain
    Properties:
      Name: $R7_PROJECT-tg
      TargetType: ip
      Protocol: HTTP
      Port: 3000
      VpcId: $VPC_ID
      HealthCheckProtocol: HTTP
      HealthCheckPath: /health
      Matcher:
        HttpCode: '200'
      HealthCheckIntervalSeconds: 30
      HealthCheckTimeoutSeconds: 5
      HealthyThresholdCount: 2
      UnhealthyThresholdCount: 3
      TargetGroupAttributes:
        - { Key: deregistration_delay.timeout_seconds, Value: '30' }
  Secret:
    Type: AWS::SecretsManager::Secret
    DeletionPolicy: Retain
    UpdateReplacePolicy: Retain
    Properties:
      Name: $R7_PROJECT/app-db
      Description: Application database account mysecretary_app (generated once, not rotated)
      GenerateSecretString:
        SecretStringTemplate: '{"username":"mysecretary_app"}'
        GenerateStringKey: password
        PasswordLength: 32
        ExcludePunctuation: true
YAML
}

# 只记下看到了什么，不判过没过
observe() { # 名称 值
  printf '  [记录] %s：%s\n' "$1" "${2:-（空）}"
}

# 变更集里某个资源的 Replacement（或 PolicyAction）
change_of() {
  local found
  found="$(printf '%s\n' "$CHANGES" | tr ' ' '\n' | awk -F: -v id="$1" '$2 == id {print $3}')"
  printf '%s' "${found:-不在变更集里}"
}

change_details() { # 逻辑ID：哪个属性、要不要重建、静态还是动态判断
  [ -n "$CS" ] || return 0
  aws_cli cloudformation describe-change-set --change-set-name "$CS" \
    --query "Changes[?ResourceChange.LogicalResourceId=='$1'].ResourceChange.Details[].join(':',[Target.Name||Target.Attribute||'?',Target.RequiresRecreation||'-',Evaluation||'-',ChangeSource||'-'])" \
    --output text
}

r7_db_rule() {
  aws_cli ec2 describe-security-group-rules --filters "Name=group-id,Values=$R7_DB" \
    --query "SecurityGroupRules[?!IsEgress && FromPort==\`5432\` && ToPort==\`5432\` && ReferencedGroupInfo.GroupId=='$R7_TASK'].SecurityGroupRuleId" \
    --output text
}

r7_host_rule() {
  aws_cli elbv2 describe-rules --listener-arn "$R7_LISTENER" \
    --query "Rules[?Priority=='120'].join(' ',[RuleArn||'?',Actions[0].TargetGroupArn||'?'])" --output text
}

# 记一次：时间、5432 规则编号、主机名规则、实际请求的返回码。查不出来记“查询失败”，不当成在
r7_sample() { # 记录文件
  local db rule code
  db="$(r7_db_rule)" || db=查询失败
  rule="$(r7_host_rule)" || rule=查询失败
  code="$(http_code "$R7_DNS" "$R7_SITE")"
  db="$(printf '%s' "$db" | tr '\t\n' ',,')"
  rule="$(printf '%s' "$rule" | tr '\t\n' ',,')"
  [ "$db" != None ] || db=""
  [ "$rule" != None ] || rule=""
  printf '%s\t%s\t%s\t%s\n' "$(date +%T)" "${db:-缺}" "${rule:-缺}" "${code:-缺}" >>"$1"
}

r7_stack_time() {
  aws_cli cloudformation describe-stacks --stack-name "$1" \
    --query 'Stacks[0].[StackStatus,LastUpdatedTime]' --output text
}

# 执行 CS，从执行前到结束后每隔几秒记一次。结束状态放 R7_STATE
r7_watched_apply() { # 栈编号 记录文件
  local before last now="" i interval="${REHEARSAL_WATCH_INTERVAL:-2}"
  : >"$2"
  before="$(r7_stack_time "$1")"
  last="${before#*"$TAB"}"
  r7_sample "$2"
  [ -z "$CS" ] || aws_cli cloudformation execute-change-set --change-set-name "$CS"
  for ((i = 1; i <= 600; i++)); do
    r7_sample "$2"
    if now="$(r7_stack_time "$1")"; then
      case "${now%%"$TAB"*}" in
        *_IN_PROGRESS) ;;
        # 更新时间变了才算这次执行完；刚发出去时状态可能还是上一次的
        *) [ -n "$CS" ] && [ "${now#*"$TAB"}" = "$last" ] || break ;;
      esac
    fi
    sleep "$interval"
  done
  [ "$i" -le 600 ] || die "等了太久，栈还没有更新完"
  sleep "$interval"
  r7_sample "$2"
  r7_sample "$2"
  R7_STATE="${now%%"$TAB"*}"
  harvest_stack "$1"
}

r7_count() { # 记录文件 awk条件
  awk -F '\t' "$2 {n++} END {print n + 0}" "$1"
}

r7_judge() { # 标签 记录文件
  observe "$1：采样次数和起止" "$(awk -F '\t' 'NR == 1 {a = $1} {b = $1} END {print NR " 次，" a " 到 " b}' "$2")"
  observe "$1：见过的组合（次数、5432 规则、主机名规则、返回码）" "
$(cut -f2- "$2" | sort | uniq -c)"
  expect "$1：更新后的栈状态" UPDATE_COMPLETE "$R7_STATE"
  expect "$1：过程中 5432 规则每次都查得到（查不到的次数）" 0 "$(r7_count "$2" '$2 == "缺" || $2 == "查询失败"')"
  expect "$1：过程中主机名规则每次都查得到（查不到的次数）" 0 "$(r7_count "$2" '$3 == "缺" || $3 == "查询失败"')"
  expect "$1：过程中请求每次都走到目标组（不是 503 的次数）" 0 "$(r7_count "$2" '$4 != "503"')"
  expect "$1：5432 规则编号不变" "$R7_DB_ID" "$(tail -1 "$2" | cut -f2)"
  expect "$1：主机名规则编号和目标组不变" "$R7_RULE" "$(tail -1 "$2" | cut -f3)"
}

r7_import_list() {
  cat <<JSON
[{"ResourceType":"AWS::ECR::Repository","LogicalResourceId":"Repository","ResourceIdentifier":{"RepositoryName":"$R7_REPO"}},
 {"ResourceType":"AWS::EC2::SecurityGroup","LogicalResourceId":"TaskSecurityGroup","ResourceIdentifier":{"Id":"$R7_TASK"}},
 {"ResourceType":"AWS::ElasticLoadBalancingV2::TargetGroup","LogicalResourceId":"TargetGroup","ResourceIdentifier":{"TargetGroupArn":"$R7_TG"}},
 {"ResourceType":"AWS::SecretsManager::Secret","LogicalResourceId":"AppDbSecret","ResourceIdentifier":{"Id":"$R7_SECRET"}}]
JSON
}

r7_ids() { # 栈编号 4 个逻辑ID
  local stack="$1" logical id ids=""
  shift
  for logical in "$@"; do
    id="$(physical "$stack" "$logical")" || return 1
    need "$logical 的物理编号" "$id"
    ids="$ids${ids:+ }$id"
  done
  printf '%s' "$ids"
}

case_r7() {
  default_vpc
  R7_SUBNETS="$(aws_cli ec2 describe-subnets --filters "Name=vpc-id,Values=$VPC_ID" Name=default-for-az,Values=true \
    --query 'sort(not_null(Subnets[].SubnetId, `[]`))[:2]' --output text | tr '\t' ',')"
  R7_PROJECT="rehearsal-r7-$RUN_ID"
  R7_SITE="rehearsal-r7-site-$RUN_ID.example.com"
  local src="$REHEARSAL_DIR/r7" a="$WORK/r7-a.yaml" list="$WORK/r7-import.json" a_id b_id ids ver f
  local t6="$WORK/r7-step6.yaml" t8="$WORK/r7-step8.yaml" ti="$WORK/r7-step9-import.yaml"
  local t9="$WORK/r7-step9.yaml" t10="$WORK/r7-final.yaml"
  local base="DomainName HttpsListenerArn TargetGroupArn CertificateArn"
  local all="$base DbSecurityGroupId TaskSecurityGroupId ProjectName VpcId ContainerPort AlbSecurityGroupId"
  local final="DomainName HttpsListenerArn VpcId ContainerPort AlbSecurityGroupId DbSecurityGroupId CertificateArn ProjectName"

  import_cert r7-neutral "rehearsal-r7-neutral-$RUN_ID.example.com"
  R7_NEUTRAL_CERT="$CERT_ARN"
  import_cert r7-site "$R7_SITE"
  R7_CERT="$CERT_ARN"

  r7_shared full >"$a"
  create_stack "rehearsal-r7-a-$RUN_ID" "$a"
  a_id="$STACK_ID"
  R7_LISTENER="$(physical "$a_id" Listener)"
  R7_DB="$(physical "$a_id" DbSg)"
  R7_ALB_SG="$(physical "$a_id" AlbSg)"
  ids="$(r7_ids "$a_id" Repo TaskSg Tg Secret)"
  read -r R7_REPO R7_TASK R7_TG R7_SECRET <<<"$ids"
  R7_DNS="$(aws_cli elbv2 describe-load-balancers --load-balancer-arns "$(physical "$a_id" Alb)" \
    --query 'LoadBalancers[0].DNSName' --output text)"
  need "监听器" "$R7_LISTENER"
  need "数据库安全组" "$R7_DB"
  need "负载均衡安全组" "$R7_ALB_SG"
  need "负载均衡域名" "$R7_DNS"
  ver="$(secret_version "$R7_SECRET")"
  need "密钥当前版本" "$ver"
  for f in step6 step8 step9-import step9; do r7_render "$src/site-$f.yaml" "$WORK/r7-$f.yaml"; done
  r7_render "$src/site.yaml" "$t10"

  # 步 6
  # shellcheck disable=SC2086  # 参数名表按空格拆开
  r7_params step6 $base
  create_stack "rehearsal-r7-b-$RUN_ID" "$t6"
  b_id="$STACK_ID"
  expect "步 6：请求按主机名规则走到目标组（空目标组回 503）" 503 "$(settle 503 http_code "$R7_DNS" "$R7_SITE")"
  R7_RULE="$(r7_host_rule)"
  need "主机名规则" "$R7_RULE"

  # 步 8
  # shellcheck disable=SC2086
  r7_params step8 $base DbSecurityGroupId TaskSecurityGroupId
  plan "$b_id" "$t8"
  expect "步 8：变更集只加数据库规则" "Add:DbIngress:-" "$CHANGES"
  apply "$b_id"
  R7_DB_ID="$(r7_db_rule)"
  need "5432 规则编号" "$R7_DB_ID"

  # 步 9：A 带 Retain 移出，导入到已经有东西的 B
  PARAMS=""
  r7_shared moved >"$a"
  plan "$a_id" "$a"
  expect "步 9：A 移出 4 个，全是保留" "Remove:Repo:Retain Remove:Secret:Retain Remove:TaskSg:Retain Remove:Tg:Retain" "$CHANGES"
  apply "$a_id"
  r7_import_list >"$list"
  # shellcheck disable=SC2086
  r7_params step9-import $all
  plan "$b_id" "$ti" IMPORT "$list"
  expect "步 9：导入变更集恰好 4 个导入" "Import:AppDbSecret Import:Repository Import:TargetGroup Import:TaskSecurityGroup" \
    "$(printf '%s\n' "$CHANGES" | tr ' ' '\n' | cut -d: -f1,2 | tr '\n' ' ' | sed 's/ $//')"
  apply "$b_id" import
  expect "步 9：导入后栈状态" IMPORT_COMPLETE "$(stack_state "$b_id")"
  expect "步 9：导入后 4 个物理编号不变" "$ids" "$(r7_ids "$b_id" Repository TaskSecurityGroup TargetGroup AppDbSecret)"
  expect "步 9：密钥当前版本不变" "$ver" "$(secret_version "$R7_SECRET")"
  expect "步 9：导入后没有漂移" IN_SYNC "$(drift "$b_id")"
  # shellcheck disable=SC2086
  r7_params step9 $all
  plan "$b_id" "$t9"
  expect "步 9：补输出不改任何资源" "" "$CHANGES"
  apply "$b_id"
  expect "步 9：4 个输出都有了" "AppDbSecretArn RepositoryUri TargetGroupArn TaskSecurityGroupId" \
    "$(aws_cli cloudformation describe-stacks --stack-name "$b_id" \
      --query "join(' ', sort(not_null(Stacks[0].Outputs[].OutputKey, \`[]\`)))" --output text)"

  # 步 10
  # shellcheck disable=SC2086
  r7_params final $final
  plan "$b_id" "$t10"
  observe "步 10 的变更集" "$CHANGES"
  # 无变更时下面没有东西可执行，过程中的几项就什么也没证明
  expect "步 10：变更集有变更可执行" 有 "$([ -n "$CS" ] && echo 有 || echo 无)"
  observe "DbIngress 的 Replacement" "$(change_of DbIngress)"
  observe "DbIngress 的变更细节" "$(change_details DbIngress)"
  observe "HostRule 的 Replacement" "$(change_of HostRule)"
  observe "HostRule 的变更细节" "$(change_details HostRule)"
  expect "步 10：4 个导入资源都不替换" "" "$(printf '%s\n' "$CHANGES" | tr ' ' '\n' |
    grep -E ':(AppDbSecret|Repository|TargetGroup|TaskSecurityGroup):(True|Conditional)$' | tr '\n' ' ' | sed 's/ $//')"
  r7_watched_apply "$b_id" "$WORK/r7-watch-step10-$RUN_ID.tsv"
  r7_judge "步 10" "$WORK/r7-watch-step10-$RUN_ID.tsv"
  expect "步 10：4 个物理编号不变" "$ids" "$(r7_ids "$b_id" Repository TaskSecurityGroup TargetGroup AppDbSecret)"

  # 退回步 10：换回带 Retain、用参数的模板
  # shellcheck disable=SC2086
  r7_params rollback $all
  plan "$b_id" "$t9"
  observe "退回的变更集" "$CHANGES"
  expect "退回：变更集有变更可执行" 有 "$([ -n "$CS" ] && echo 有 || echo 无)"
  observe "退回：DbIngress 的 Replacement" "$(change_of DbIngress)"
  observe "退回：HostRule 的 Replacement" "$(change_of HostRule)"
  r7_watched_apply "$b_id" "$WORK/r7-watch-rollback-$RUN_ID.tsv"
  r7_judge "退回" "$WORK/r7-watch-rollback-$RUN_ID.tsv"
  expect "退回：4 个物理编号不变" "$ids" "$(r7_ids "$b_id" Repository TaskSecurityGroup TargetGroup AppDbSecret)"
  expect "退回：密钥当前版本不变" "$ver" "$(secret_version "$R7_SECRET")"
  PARAMS=""
}
