# Verification: add-curryxu-com-deployment

## Implementation Evidence

### `infra/iam/` 与 design D16 两段 JSON（2026-12-25，Task 8）

一次性命令：取 design.md 里的两个 `json` 代码块，与 `infra/iam/` 两个文件分别 `json.loads` 后比较，并数非空白字符。

| 策略 | 解析后相等 | 文件非空白字符 | design 代码块非空白字符（上限 6144） |
|---|---|---|---|
| `curryxu-com-boundary` | True | 3440 | 3440 |
| `curryxu-com-deploy` | True | 6062 | 6062 |

`make check` 在 GitHub 上跑，还没有结果，记为还没通过。
