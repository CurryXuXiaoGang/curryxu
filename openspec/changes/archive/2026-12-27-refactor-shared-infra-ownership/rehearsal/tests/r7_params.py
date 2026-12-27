"""每次建栈、建变更集传的参数，和同一次传的模板声明的参数要一致。

用法：python3 -I tests/r7_params.py <假命令存下来的文件目录>
文件名是“日志行号-原文件名”，同一行号的模板和参数是同一次调用。
"""

import json
import pathlib
import re
import sys

calls = {}
for path in pathlib.Path(sys.argv[1]).iterdir():
    line, name = path.name.split("-", 1)
    calls.setdefault(line, {})[name] = path.read_text()

bad, checked = [], 0
for line, files in calls.items():
    params = next((v for k, v in files.items() if k.endswith("params.json")), None)
    template = next((v for k, v in files.items() if k.endswith(".yaml")), None)
    if params is None:
        continue
    checked += 1
    block = re.search(r"^Parameters:\n(.*?)^Resources:", template, re.M | re.S).group(1)
    declared = set(re.findall(r"^  (\w+):", block, re.M))
    passed = {p["ParameterKey"] for p in json.loads(params)}
    if declared != passed:
        bad.append(f"第 {line} 次调用：声明 {sorted(declared)}，传了 {sorted(passed)}")
    bad += [f"第 {line} 次调用：{p['ParameterKey']} 是空的" for p in json.loads(params) if not p["ParameterValue"]]

print("\n".join(bad) or f"核对了 {checked} 次调用")
sys.exit(1 if bad or checked < 6 else 0)
