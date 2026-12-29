"""仓库级配置的断言：本地依赖的镜像版本、本机部署配置的忽略规则。"""

import re
import subprocess
import unittest
from pathlib import Path

import yaml

# tests/ -> infra/ -> <repo root>
REPO_ROOT = Path(__file__).resolve().parents[2]

# 含账号信息或密钥、只该留在本机的文件；仓库公开，不能靠各人的全局忽略规则兜底
LOCAL_ONLY_FILES = ("deploy/deploy.local.env", "deploy/auth-service-key.local")


class ComposeImageTest(unittest.TestCase):
    def test_images_pin_a_version(self):
        compose = yaml.safe_load((REPO_ROOT / "docker-compose.yml").read_text(encoding="utf-8"))
        images = [s["image"] for s in compose["services"].values() if "image" in s]
        self.assertTrue(images, "没有读到任何 image，测试自己失效了")
        for image in images:
            with self.subTest(image=image):
                # 只看最后一段，免得把仓库地址里的端口当成标签；标签要以数字开头
                self.assertRegex(image.rsplit("/", 1)[-1], re.compile(r"^[^:@]+(:\d[\w.-]*|@sha256:[0-9a-f]{64})$"))


class GitignoreTest(unittest.TestCase):
    def test_local_deploy_files_are_ignored_by_the_repo(self):
        for path in LOCAL_ONLY_FILES:
            with self.subTest(path=path):
                # 只问规则，文件存不存在都一样
                result = subprocess.run(
                    ["git", "check-ignore", "-v", "--no-index", path],
                    cwd=REPO_ROOT, capture_output=True, text=True, check=False,
                )
                self.assertEqual(result.returncode, 0, f"{path} 没有被忽略")
                source, _, pattern = result.stdout.split("\t")[0].split(":", 2)
                self.assertEqual(source, ".gitignore", f"{path} 靠的不是仓库根的 .gitignore")
                # -v 命中取反规则时退出码也是 0
                self.assertFalse(pattern.startswith("!"), f"{path} 被取反规则放了出来")


if __name__ == "__main__":
    unittest.main()
