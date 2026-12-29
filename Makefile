# Why: bare 'make' runs the green light; consistent with arch.md §2 "绿灯 = make check".
.DEFAULT_GOAL := check

# GNU Make 3.81 compatibility: no .ONESHELL, no $(file ...), no grouped targets.
.NOTPARALLEL:

.PHONY: _toolchain check test typecheck lint build auth-dev auth-migrate e2e auth-image-check infra-check

# ---------------------------------------------------------------------------
# Variables — override via environment; each is exported so recipes and
# scripts see them without re-assignment.
# ---------------------------------------------------------------------------
APP_ENV      ?= local
POSTGRES_PORT ?= 5432

export APP_ENV
export POSTGRES_PORT

# ---------------------------------------------------------------------------
# Toolchain gate: internal, not a user command. A wrong Node/pnpm used to surface
# only deep inside a build as an opaque ELIFECYCLE, so every target that runs
# Node or pnpm depends on this and fails first with a clear message. make runs a
# prerequisite once per invocation, so `make check` checks once.
# ---------------------------------------------------------------------------
_toolchain:
	scripts/check-toolchain.sh

# ---------------------------------------------------------------------------
# Green light: run all checks in order, sequentially.
# ---------------------------------------------------------------------------
check: _toolchain lint typecheck test build auth-image-check infra-check

# ---------------------------------------------------------------------------
# Targets
# ---------------------------------------------------------------------------
test: _toolchain
	pnpm --dir apps/home exec vitest run
	pnpm --dir apps/auth exec vitest run

typecheck: _toolchain
	pnpm --dir apps/home exec tsc --noEmit
	pnpm --dir apps/auth exec tsc --noEmit

lint: _toolchain
	pnpm --dir apps/home exec eslint .
	pnpm --dir apps/home exec prettier --check .
	pnpm --dir apps/auth lint

build: _toolchain
	pnpm --dir apps/home build
	pnpm --dir apps/auth build
	docker build -t curryxu-auth:local apps/auth

auth-image-check:
	scripts/check-auth-image.sh

# Why: infra-check 检查 curryxu.com 的基础设施，不需要 AWS 凭证。
infra-check:
	scripts/infra-check.sh

auth-dev: _toolchain
	scripts/auth-dev.sh

auth-migrate: _toolchain
	pnpm --dir apps/auth build
	cd apps/auth && node dist/migrate.js

# Why: e2e is kept separate from check (D5): it needs real browsers and is
# expensive; CI runs it in a dedicated job. E2E_ARGS is passed through
# word-split intentionally so callers can supply paths, --grep, etc.
e2e: _toolchain
	E2E_ARGS="$(E2E_ARGS)" scripts/e2e.sh
