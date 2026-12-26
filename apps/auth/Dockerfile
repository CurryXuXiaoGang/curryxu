# syntax=docker/dockerfile:1

# ── base ─────────────────────────────────────────────────────────────────────
FROM public.ecr.aws/docker/library/node:26-bookworm-slim AS base
WORKDIR /app

# ── pnpm ─────────────────────────────────────────────────────────────────────
# Node 25+ 不再自带 corepack
FROM base AS pnpm
RUN npm install -g corepack@0.37.0 --silent \
    && corepack enable \
    && corepack prepare pnpm@12.29.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# ── 生产依赖 ─────────────────────────────────────────────────────────────────
FROM pnpm AS prod-deps
RUN pnpm install --frozen-lockfile --prod

# ── 编译 ─────────────────────────────────────────────────────────────────────
FROM pnpm AS build
RUN pnpm install --frozen-lockfile
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm build

# ── 运行 ─────────────────────────────────────────────────────────────────────
FROM base AS runner
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
# 连 RDS 时校验服务器证书；URL 来源的文件权限是 600，须归服务用户。不用 --chmod：它要求 BuildKit
ADD --chown=node:node https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /app/certs/rds-global-bundle.pem
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
