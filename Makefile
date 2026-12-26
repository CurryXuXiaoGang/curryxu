# Why: bare 'make' runs the green light; consistent with arch.md §2 "绿灯 = make check".
.DEFAULT_GOAL := check

# GNU Make 3.81 compatibility: no .ONESHELL, no $(file ...), no grouped targets.
.NOTPARALLEL:

.PHONY: _toolchain check test typecheck lint build dev auth-dev migrate auth-migrate api-client api-contract e2e web-image-check auth-image-check deploy-check infra-check

# ---------------------------------------------------------------------------
# Variables — override via environment; each is exported so recipes and
# scripts/dev.sh see them without re-assignment.
# ---------------------------------------------------------------------------
APP_ENV      ?= local
POSTGRES_PORT ?= 5432
API_PORT     ?= 8000
WEB_PORT     ?= 3000

# DATABASE_URL is derived from POSTGRES_PORT so POSTGRES_PORT=5433 overrides work end-to-end.
DATABASE_URL ?= postgresql+psycopg://curryxu:curryxu@localhost:$(POSTGRES_PORT)/curryxu

export APP_ENV
export POSTGRES_PORT
export API_PORT
export WEB_PORT
export DATABASE_URL
# Why: Next.js telemetry is noisy in CI and local runs; disable it unconditionally.
export NEXT_TELEMETRY_DISABLED = 1

# ---------------------------------------------------------------------------
# Toolchain gate: internal, not a user command. A wrong Node/pnpm used to surface
# only deep inside `next build` as an opaque ELIFECYCLE, so every target that runs
# Node or pnpm depends on this and fails first with a clear message. make runs a
# prerequisite once per invocation, so `make check` checks once. `migrate` only
# uses uv and is deliberately not gated.
# ---------------------------------------------------------------------------
_toolchain:
	scripts/check-toolchain.sh

# ---------------------------------------------------------------------------
# Green light: run all checks in order, sequentially (契约一致性检查在前).
# ---------------------------------------------------------------------------
check: _toolchain api-contract lint typecheck test build auth-image-check deploy-check infra-check

# ---------------------------------------------------------------------------
# Targets
# ---------------------------------------------------------------------------
test: _toolchain
	cd apps/api && uv run pytest
	pnpm --dir apps/web exec vitest run
	pnpm --dir apps/home exec vitest run
	pnpm --dir apps/auth exec vitest run

typecheck: _toolchain
	cd apps/api && uv run mypy .
	pnpm --dir apps/web exec tsc --noEmit
	pnpm --dir apps/home exec tsc --noEmit
	pnpm --dir apps/auth exec tsc --noEmit

lint: _toolchain
	cd apps/api && uv run ruff check .
	cd apps/api && uv run ruff format --check .
	pnpm --dir apps/web exec eslint .
	pnpm --dir apps/web exec prettier --check .
	pnpm --dir apps/home exec eslint .
	pnpm --dir apps/home exec prettier --check .
	pnpm --dir apps/auth lint

build: _toolchain
	pnpm --dir apps/web build
	pnpm --dir apps/home build
	pnpm --dir apps/auth build
	docker build -t curryxu-api:local apps/api
	docker build -t curryxu-web:local apps/web
	docker build -t curryxu-auth:local apps/auth

web-image-check:
	scripts/check-web-image.sh

auth-image-check:
	scripts/check-auth-image.sh

# Why: deploy-check validates CFN templates and runs the image check without
# requiring AWS credentials or Node/pnpm toolchain — only uv and Docker.
deploy-check:
	scripts/deploy-check.sh

# Why: curryxu.com 的基础设施与博客的 deploy/ 分开检查，博客迁走时互不牵连。
infra-check:
	scripts/infra-check.sh

dev: _toolchain
	scripts/dev.sh

auth-dev: _toolchain
	scripts/auth-dev.sh

migrate:
	cd apps/api && uv run alembic upgrade head

auth-migrate: _toolchain
	pnpm --dir apps/auth build
	cd apps/auth && node dist/migrate.js

api-client: _toolchain
	scripts/api-client.sh

api-contract: _toolchain
	scripts/check-api-contract.sh

# Why: e2e is kept separate from check (D5): it needs a running compose stack
# and is expensive; CI runs it in a dedicated job. E2E_APP=web|home picks one app
# (default: both; E2E_ARGS alone: web only). E2E_ARGS is passed through
# word-split intentionally so callers can supply paths, --grep, etc.
e2e: _toolchain
	E2E_APP="$(E2E_APP)" E2E_ARGS="$(E2E_ARGS)" scripts/e2e.sh
