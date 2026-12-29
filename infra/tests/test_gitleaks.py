""".gitleaks.toml 注释写法的断言。"""

import re
import unittest
from pathlib import Path

# tests/ -> infra/ -> <repo root>
REPO_ROOT = Path(__file__).resolve().parents[2]
CONFIG_FILE = REPO_ROOT / ".gitleaks.toml"

# 注释里引用行号会随文件修改过时（verify 报告的 SUGGESTION 2）。
LINE_REFERENCE = re.compile(r"(?i)\bline\s*\d+|第\s*\d+\s*行|行号\s*\d+")


def _lines() -> list[str]:
    return CONFIG_FILE.read_text(encoding="utf-8").splitlines()


def _allowlisted_regex_literal_indexes(lines: list[str]) -> list[int]:
    """`regexes = [ ... ]` 数组里每个字面量所在行的下标（路径放行不在此列）。"""
    indexes: list[int] = []
    inside = False
    for index, line in enumerate(lines):
        stripped = line.strip()
        if stripped.startswith("regexes") and stripped.endswith("["):
            inside = True
        elif inside and stripped == "]":
            inside = False
        elif inside and stripped.startswith("'''"):
            indexes.append(index)
    return indexes


class GitleaksConfigTest(unittest.TestCase):
    def test_comments_do_not_cite_line_numbers(self):
        offenders = [
            f"第 {number} 行：{line.strip()}"
            for number, line in enumerate(_lines(), start=1)
            if line.lstrip().startswith("#") and LINE_REFERENCE.search(line)
        ]
        self.assertFalse(offenders, "注释里不要写文件行号，它们会过时：\n" + "\n".join(offenders))

    def test_every_allowlisted_literal_has_a_comment_above(self):
        lines = _lines()
        indexes = _allowlisted_regex_literal_indexes(lines)
        self.assertGreaterEqual(len(indexes), 3, "没有解析到放行字面量，测试自己失效了")
        missing = [
            f"第 {index + 1} 行：{lines[index].strip()}"
            for index in indexes
            if not lines[index - 1].lstrip().startswith("#")
        ]
        self.assertFalse(
            missing, "这些放行字面量上方没有紧挨着的注释（说明为什么存在）：\n" + "\n".join(missing)
        )


if __name__ == "__main__":
    unittest.main()
