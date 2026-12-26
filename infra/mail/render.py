"""把转发程序填进收信模板：render.py 模板 源码，结果写到标准输出。

要能在本机旧版 python3 上跑。
"""

import re
import sys

PLACEHOLDER = re.compile(r"(?m)^( *)ZipFile: __FORWARDER_SOURCE__$")


def ascii_js(source):
    """非 ASCII 字符写成 \\uXXXX：内联代码里的中文可能被 CloudFormation 换成问号。"""

    def escape(match):
        units = match[0].encode("utf-16-be")
        return "".join("\\u%02x%02x" % (units[i], units[i + 1]) for i in range(0, len(units), 2))

    return re.sub(r"[^\x00-\x7f]", escape, source)


def render(template, source):
    def block(match):
        pad = match[1] + "  "
        body = "\n".join(pad + line for line in ascii_js(source).rstrip("\n").split("\n"))
        return match[1] + "ZipFile: |\n" + body

    rendered, count = PLACEHOLDER.subn(block, template)
    if count != 1:
        sys.exit("占位行应当恰好一处，实际 %d" % count)
    return rendered


def main():
    texts = []
    for path in sys.argv[1:3]:
        with open(path, encoding="utf-8") as handle:
            texts.append(handle.read())
    sys.stdout.buffer.write(render(*texts).encode("utf-8"))


if __name__ == "__main__":
    main()
