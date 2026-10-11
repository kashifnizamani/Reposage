# ──────────────────────────────────────────────────────────────────────────────
# RepoSage backend: NestJS API + the analysis tools it shells out to
#   git       -> clone repositories
#   semgrep   -> security scan (Python)
#   ruff      -> Python code quality
#   gitleaks  -> secret scan (Go binary)
#   eslint / jscpd -> installed from package.json (node_modules)
# ──────────────────────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim

ARG GITLEAKS_VERSION=8.21.2
ARG TARGETARCH

RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates curl python3 python3-pip \
 && rm -rf /var/lib/apt/lists/*

# Semgrep (security) + Ruff (Python code quality)
RUN pip3 install --no-cache-dir --break-system-packages semgrep ruff

# Gitleaks (x64 or arm64)
RUN case "${TARGETARCH:-amd64}" in \
      amd64) GL_ARCH=x64 ;; \
      arm64) GL_ARCH=arm64 ;; \
      *) echo "Unsupported architecture: ${TARGETARCH}" && exit 1 ;; \
    esac \
 && curl -fsSL "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_${GL_ARCH}.tar.gz" \
    | tar -xz -C /usr/local/bin gitleaks \
 && gitleaks version

WORKDIR /app

# Dependencies first (better layer caching).
# devDependencies are kept on purpose: the ESLint runner needs eslint and
# @typescript-eslint/parser at runtime.
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY . .

# Prisma client + Nest build. DATABASE_URL is only a placeholder at build time.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npx prisma generate \
 && npm run build

ENV NODE_ENV=production \
    PORT=3000

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["sh", "./docker-entrypoint.sh"]
