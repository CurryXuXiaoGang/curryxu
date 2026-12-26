"""让被测命令的 stdin 是一个终端，并敲入一行：pty_run.py 要输入的一行 命令…

stdout、stderr 原样继承，退出码取被测命令的。只用标准库，macOS 与 Linux 通用。
"""

import os
import pty
import subprocess
import sys

answer, command = sys.argv[1], sys.argv[2:]
master, slave = pty.openpty()
child = subprocess.Popen(command, stdin=slave)
os.close(slave)
# 终端按行缓冲，子进程晚一点才 read 也读得到
os.write(master, (answer + "\n").encode())
try:
    code = child.wait(timeout=120)
except subprocess.TimeoutExpired:
    child.kill()
    code = 124
os.close(master)
sys.exit(code)
