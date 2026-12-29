"""脚本里的 --query：假 aws 不执行它，这里用真的 jmespath 检查。"""

import glob
import os
import re
import unittest

import jmespath

import cfn

INFRA_DIR = os.path.dirname(cfn.CFN_DIR)

_WORD = r"""(?:"((?:\\.|[^"\\])*)"|'([^']*)'|([^\s"'()]+))"""
_VARIABLE = r"\$\{[^}]*\}|\$\w+"
# ! 比 . 绑得紧：!A.B 是 (!A).B，结果永远为空
_NOT_BEFORE_PATH = re.compile(r'!\s*(?:"[^"]*"|[A-Za-z_]\w*)(?:\[[^\]]*\])*\s*\.')


def shell_value(match):
    """把匹配到的 shell 单词换成传给 CLI 的文本，变量用 x 代替。"""
    double, single, bare = match.groups()[-3:]
    if single is not None:
        return single
    text = double if double is not None else bare
    # 一次扫过：\$ 是字面量，不能当变量
    return re.sub(
        r'\\([$`"\\])|' + _VARIABLE,
        lambda m: m[1] if m[1] is not None else "x",
        text,
    )


def parse(name, text):
    """一个脚本里的查询：(相对路径, 行号, 表达式)。"""
    text = re.sub(r"(?m)^[ \t]*#.*$", "", text)
    pattern = r"--query\b(?:[ \t=]|\\\n)*" + _WORD
    all_matches = list(re.finditer(pattern, text))
    # 漏解析的写法要报错，不能悄悄跳过
    assert len(all_matches) == text.count("--query"), "%s：有解析不了的 --query" % name
    found = []
    for match in all_matches:
        # 单词后面紧跟别的字符，说明只读到了半截
        rest = text[match.end() :]
        assert re.match(r"[\s);|&<>]|$", rest), "%s：--query 的值只解析出一部分" % name
        # 由参数传入的查询在这里查不到，会漏检
        assert not re.fullmatch(r"\$\d", match[1] or ""), "%s：查询不能由参数传入" % name
        line = text.count("\n", 0, match.start()) + 1
        found.append((name, line, shell_value(match)))
    return found


def queries():
    """infra/ 下脚本里的全部查询。"""
    found = []
    for path in sorted(glob.glob(os.path.join(INFRA_DIR, "**", "*.sh"), recursive=True)):
        name = os.path.relpath(path, INFRA_DIR)
        if name.startswith("tests" + os.sep):
            continue
        with open(path, encoding="utf-8") as handle:
            found += parse(name, handle.read())
    return found


def not_before_path(expression):
    # 字符串字面量里的 ! 不算
    return _NOT_BEFORE_PATH.search(re.sub(r"'[^']*'|`[^`]*`", "''", expression)) is not None


class HostedZoneQueryTest(unittest.TestCase):
    PUBLIC = {"Id": "/hostedzone/ZPUB", "Name": "curryxu.com.", "Config": {"PrivateZone": False}}
    PRIVATE = {"Id": "/hostedzone/ZPRIV", "Name": "curryxu.com.", "Config": {"PrivateZone": True}}

    def search(self, *zones):
        found = [q for name, _, q in queries() if name == "mail.sh" and "HostedZones" in q]
        self.assertEqual(len(found), 1)
        return jmespath.search(found[0], {"HostedZones": list(zones)})

    def test_only_public_zone(self):
        self.assertEqual(self.search(self.PUBLIC), ["/hostedzone/ZPUB"])

    def test_private_zone_with_same_name_is_ignored(self):
        self.assertEqual(self.search(self.PRIVATE, self.PUBLIC), ["/hostedzone/ZPUB"])

    def test_only_private_zone(self):
        self.assertEqual(self.search(self.PRIVATE), [])


class RootRecordQueryTest(unittest.TestCase):
    """dns.sh 靠这个查询区分没有记录、别名记录、非别名记录。"""

    def search(self, *records):
        found = [q for name, _, q in queries() if name == "lib/cf.sh" and "AliasTarget" in q]
        self.assertEqual(len(found), 1)
        # 变量在解析时换成了 x
        return jmespath.search(found[0], {"ResourceRecordSets": list(records)})

    def test_no_record_of_this_type(self):
        self.assertEqual(self.search({"Name": "x.", "Type": "TXT"}, {"Name": "other.", "Type": "x"}), [])

    def test_alias_record(self):
        alias = {"Name": "x.", "Type": "x", "AliasTarget": {"DNSName": "d111.cloudfront.net."}}
        self.assertEqual(self.search(alias), [["d111.cloudfront.net."]])

    def test_non_alias_record_is_not_dropped(self):
        record = {"Name": "x.", "Type": "x", "ResourceRecords": [{"Value": "192.0.2.7"}]}
        self.assertEqual(self.search(record), [["-"]])


class AllQueriesTest(unittest.TestCase):
    def test_every_query_compiles(self):
        found = queries()
        # 少于现有数量说明解析漏了
        self.assertGreaterEqual(len(found), 52)
        for name, line, expression in found:
            with self.subTest(at="%s:%d" % (name, line)):
                jmespath.compile(expression)

    def test_no_not_directly_before_dotted_path(self):
        bad = ["%s:%d  %s" % q for q in queries() if not_before_path(q[2])]
        self.assertEqual(bad, [], "! 后面的路径要加括号")

    def test_half_read_word_is_rejected(self):
        for script in ("aws x --query length(@)", "aws x --query 'a[?'\"$b\"']'"):
            with self.subTest(script=script), self.assertRaises(AssertionError):
                parse("x.sh", script)
        self.assertEqual(parse("x.sh", 'v="$(aws x --query A.B)"'), [("x.sh", 1, "A.B")])

    def test_rule_tells_the_two_forms_apart(self):
        for expression in ("a[?!Config.PrivateZone]", "a[?x && ! b[0].c]", '!"a".b'):
            self.assertTrue(not_before_path(expression), expression)
        for expression in ("a[?!(Config.PrivateZone)]", "a[?x!='y.z']", "a[?!contains(b.c, 'd')]"):
            self.assertFalse(not_before_path(expression), expression)


if __name__ == "__main__":
    unittest.main()
