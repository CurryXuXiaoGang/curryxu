"""工具链检查脚本与 Makefile 工具链门禁的断言。"""

from __future__ import annotations

import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

# tests/ -> infra/ -> <repo root>
REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT = REPO_ROOT / "scripts" / "check-toolchain.sh"

TOOLCHAIN_CALL = "scripts/check-toolchain.sh"
OK_NODE = "v26.1.0"
OK_PNPM = "12.29.0"
OLD_NODE = "v16.15.0"
OLD_PNPM = "6.11.0"

# 用到 Node 或 pnpm 的目标
TARGETS = ("check", "test", "typecheck", "lint", "build", "e2e", "auth-dev", "auth-migrate")

# 检查脚本与 make 自己要用的系统命令。node、pnpm 故意不在其中：它们由各测试按情形伪造。
SYSTEM_TOOLS = ("env", "sed", "tr", "cut", "head", "dirname", "cat", "grep", "make")


def _hermetic_bin(tmp_path: Path) -> Path:
    """只含系统命令的 PATH 目录，保证宿主机上真实的 node、pnpm 不会漏进来。"""
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir(parents=True)
    # 固定用 /bin/bash（macOS 上是 3.2），这样能暴露对新版 bash 特性的依赖。
    (bin_dir / "bash").symlink_to("/bin/bash")
    for tool in SYSTEM_TOOLS:
        found = shutil.which(tool)
        assert found is not None, f"测试需要系统命令 {tool}"
        (bin_dir / tool).symlink_to(found)
    return bin_dir


def _fake_tool(bin_dir: Path, name: str, version: str) -> None:
    path = bin_dir / name
    path.write_text(f'#!/bin/sh\necho "{version}"\n', encoding="utf-8")
    path.chmod(0o755)


def _toolchain(tmp_path: Path, *, node: str | None, pnpm: str | None) -> Path:
    bin_dir = _hermetic_bin(tmp_path)
    if node is not None:
        _fake_tool(bin_dir, "node", node)
    if pnpm is not None:
        _fake_tool(bin_dir, "pnpm", pnpm)
    return bin_dir


def _run(args: list[str], bin_dir: Path, cwd: Path = REPO_ROOT) -> subprocess.CompletedProcess[str]:
    env = {"PATH": str(bin_dir), "HOME": str(cwd), "LC_ALL": "C"}
    return subprocess.run(
        args, cwd=cwd, env=env, capture_output=True, text=True, timeout=60, check=False
    )


def _skeleton(tmp_path: Path, *, node_version: str, package_manager: str) -> Path:
    """复制检查脚本到一个只含两份“要求来源”文件的临时仓库，用来证明要求不是写死的。"""
    root = tmp_path / "skeleton"
    (root / "scripts").mkdir(parents=True)
    (root / "apps" / "home").mkdir(parents=True)
    shutil.copy(SCRIPT, root / "scripts" / "check-toolchain.sh")
    (root / ".node-version").write_text(node_version, encoding="utf-8")
    (root / "apps" / "home" / "package.json").write_text(
        f'{{\n  "name": "home",\n  "packageManager": "{package_manager}"\n}}\n', encoding="utf-8"
    )
    return root / "scripts" / "check-toolchain.sh"


class TempDirTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp_path = Path(tmp.name)


class ToolchainTest(TempDirTest):
    def assert_in_stderr(self, result, *expected):
        for text in expected:
            self.assertIn(text, result.stderr, f"报错里应出现 {text!r}")

    def test_node_too_old(self):
        bin_dir = _toolchain(self.tmp_path / "t", node=OLD_NODE, pnpm=OK_PNPM)
        result = _run([str(SCRIPT)], bin_dir)
        self.assertNotEqual(result.returncode, 0)
        self.assert_in_stderr(result, "Node", "26", OLD_NODE, ".node-version")

    def test_pnpm_major_older(self):
        bin_dir = _toolchain(self.tmp_path / "t", node=OK_NODE, pnpm=OLD_PNPM)
        result = _run([str(SCRIPT)], bin_dir)
        self.assertNotEqual(result.returncode, 0)
        self.assert_in_stderr(result, "pnpm", "12", OLD_PNPM, "packageManager")

    def test_pnpm_major_newer(self):
        """packageManager 钉的是 pnpm 12，不是“12 及以上”。"""
        bin_dir = _toolchain(self.tmp_path / "t", node=OK_NODE, pnpm="13.0.0")
        result = _run([str(SCRIPT)], bin_dir)
        self.assertNotEqual(result.returncode, 0)
        self.assert_in_stderr(result, "13.0.0")

    def test_both_wrong_reported_together(self):
        bin_dir = _toolchain(self.tmp_path / "t", node=OLD_NODE, pnpm=OLD_PNPM)
        result = _run([str(SCRIPT)], bin_dir)
        self.assertNotEqual(result.returncode, 0)
        self.assert_in_stderr(result, OLD_NODE, OLD_PNPM)

    def test_missing_command(self):
        for missing in ("node", "pnpm"):
            with self.subTest(missing=missing):
                bin_dir = _toolchain(
                    self.tmp_path / missing,
                    node=None if missing == "node" else OK_NODE,
                    pnpm=None if missing == "pnpm" else OK_PNPM,
                )
                result = _run([str(SCRIPT)], bin_dir)
                self.assertNotEqual(result.returncode, 0)
                self.assert_in_stderr(result, "未找到", missing)

    def test_ok_is_silent(self):
        bin_dir = _toolchain(self.tmp_path / "t", node=OK_NODE, pnpm=OK_PNPM)
        result = _run([str(SCRIPT)], bin_dir)
        self.assertEqual((result.returncode, result.stdout, result.stderr), (0, "", ""))

    def test_newer_node_ok(self):
        """package.json 的 engines 是 >=26，不是 ==26。"""
        bin_dir = _toolchain(self.tmp_path / "t", node="v28.0.0", pnpm=OK_PNPM)
        result = _run([str(SCRIPT)], bin_dir)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_node_requirement_from_node_version_file(self):
        script = _skeleton(self.tmp_path, node_version="18\n", package_manager="pnpm@12.29.0")
        ok = _run([str(script)], _toolchain(self.tmp_path / "ok", node="v18.2.0", pnpm=OK_PNPM))
        self.assertEqual(ok.returncode, 0, ok.stderr)
        bad = _run([str(script)], _toolchain(self.tmp_path / "bad", node=OLD_NODE, pnpm=OK_PNPM))
        self.assertNotEqual(bad.returncode, 0)
        self.assert_in_stderr(bad, "18")

    def test_pnpm_requirement_from_package_manager(self):
        script = _skeleton(self.tmp_path, node_version="26\n", package_manager="pnpm@9.1.0")
        ok = _run([str(script)], _toolchain(self.tmp_path / "ok", node=OK_NODE, pnpm="9.15.4"))
        self.assertEqual(ok.returncode, 0, ok.stderr)
        bad = _run([str(script)], _toolchain(self.tmp_path / "bad", node=OK_NODE, pnpm=OK_PNPM))
        self.assertNotEqual(bad.returncode, 0)
        self.assert_in_stderr(bad, "9")

    def test_unreadable_requirement_fails(self):
        """要求来源文件读不出版本时报错，而不是放行。"""
        script = _skeleton(self.tmp_path, node_version="\n", package_manager="pnpm@12.29.0")
        result = _run([str(script)], _toolchain(self.tmp_path / "t", node=OK_NODE, pnpm=OK_PNPM))
        self.assertNotEqual(result.returncode, 0)
        self.assert_in_stderr(result, ".node-version")


class MakefileTest(TempDirTest):
    def test_targets_check_toolchain_first(self):
        bin_dir = _hermetic_bin(self.tmp_path)
        for target in TARGETS:
            with self.subTest(target=target):
                result = _run(["make", "-n", target], bin_dir)
                self.assertEqual(result.returncode, 0, result.stderr)
                first_recipe = next(line for line in result.stdout.splitlines() if line.strip())
                self.assertEqual(
                    first_recipe, TOOLCHAIN_CALL, f"make {target} 的第一条命令应是工具链检查"
                )

    def test_old_code_is_not_run(self):
        bin_dir = _hermetic_bin(self.tmp_path)
        for target in ("check", "test", "typecheck", "lint", "build", "e2e"):
            with self.subTest(target=target):
                result = _run(["make", "-n", target], bin_dir)
                self.assertEqual(result.returncode, 0, result.stderr)
                for old in ("apps/web", "apps/api", "check-api-contract", "deploy-check", "E2E_APP"):
                    self.assertNotIn(old, result.stdout)

    def test_check_runs_toolchain_once(self):
        result = _run(["make", "-n", "check"], _hermetic_bin(self.tmp_path))
        self.assertEqual(result.returncode, 0, result.stderr)
        calls = [line for line in result.stdout.splitlines() if line.strip() == TOOLCHAIN_CALL]
        self.assertEqual(len(calls), 1, result.stdout)

    def test_wrong_versions_fail_before_any_tool(self):
        bin_dir = _toolchain(self.tmp_path / "t", node=OLD_NODE, pnpm=OLD_PNPM)
        for target in ("check", "typecheck", "build", "e2e"):
            with self.subTest(target=target):
                result = _run(["make", target], bin_dir)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(OLD_NODE, result.stderr)
                # make 只来得及回显检查这一条命令，之后的 uv、pnpm、构建、e2e.sh 都没有被启动。
                self.assertEqual(result.stdout.strip(), TOOLCHAIN_CALL, result.stdout)


if __name__ == "__main__":
    unittest.main()
