# Spec Delta

## REMOVED Requirements

### Requirement: 切换可验证可回退
**Reason**: 切换已完成，旧分发在 2026-12-28 删除，没有可切回的旧站。
**Migration**: 重建时用新分发默认域名做线上检查，再挂域名、写根域名记录。

### Requirement: 删除旧资源前检查
**Reason**: 旧站资源已经删除，删除脚本随之移除。
**Migration**: 无。

## ADDED Requirements

### Requirement: 根域名记录只在安全时写入
写 `curryxu.com` 根域名记录的命令 MUST 只在新分发已带 `curryxu.com` 且部署完成后写入；记录已指向别处时 MUST 拒绝执行，MUST NOT 覆盖。

#### Scenario: 重建时没有记录
- **GIVEN** 根域名没有 A、AAAA 记录，分发已带域名且部署完成
- **WHEN** 运行写记录的命令
- **THEN** A、AAAA 在同一批里指向本站分发

#### Scenario: 记录指向别处
- **GIVEN** 根域名记录指向另一个地址
- **WHEN** 运行写记录的命令
- **THEN** 命令以非零状态结束并指出那条记录，没有写任何记录
