# ASiRi panel: multi-stage production image with a SHA-256 verified Aether binary.
# Build context: repository root. Override the Aether release with --build-arg AETHER_VERSION=vX.Y.Z.

# ---- dependencies (install everything the build needs) ----
FROM node:22-bookworm-slim AS deps
RUN corepack enable && corepack prepare pnpm@10 --activate
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY web/package.json web/package.json
RUN pnpm install --frozen-lockfile

# ---- build ----
FROM deps AS build
COPY web ./web
RUN pnpm --filter asiri-panel-web build

# ---- runtime ----
FROM node:22-bookworm-slim AS runtime
ARG AETHER_VERSION=v1.5.0
ENV AETHER_VERSION=${AETHER_VERSION} \
    AETHER_BIN=/opt/aether/aether \
    NODE_ENV=production \
    PORT=3000

RUN apt-get update && \
    apt-get install -y --no-install-recommends curl ca-certificates tar gzip unzip && \
    rm -rf /var/lib/apt/lists/*

# Pinned upstream release (never :latest), verified against its published checksum.
RUN set -eux; \
    case "$(dpkg --print-architecture)" in \
      amd64) A=x86_64 ;; \
      arm64) A=aarch64 ;; \
      *) echo "unsupported arch" >&2; exit 1 ;; \
    esac; \
    base="https://github.com/CluvexStudio/Aether/releases/download/${AETHER_VERSION}"; \
    f="aether-linux-${A}-musl.tar.gz"; \
    curl -fsSL "$base/$f" -o "/tmp/$f"; \
    curl -fsSL "$base/$f.sha256" -o "/tmp/$f.sha256"; \
    exp="$(cut -d' ' -f1 "/tmp/$f.sha256" | tr 'A-Z' 'a-z')"; \
    echo "$exp  /tmp/$f" | sha256sum -c -; \
    mkdir -p /opt/aether; \
    tar -xzf "/tmp/$f" -C /opt/aether; \
    chmod +x /opt/aether/aether; \
    rm -f "/tmp/$f" "/tmp/$f.sha256"

WORKDIR /app
# pnpm's symlinked node_modules are copied as a tree; both roots are required for resolution.
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/web/node_modules ./web/node_modules
COPY --from=build /app/web/.next ./web/.next
COPY --from=build /app/web/public ./web/public
COPY web/package.json web/package.json
COPY web/server.mjs web/server.mjs
COPY web/next.config.ts web/next.config.ts

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD curl -fsS "http://127.0.0.1:${PORT:-3000}/healthz" || exit 1

# Run Node directly so SIGTERM reaches the process (no `sh -c pnpm` wrapper).
CMD ["node", "server.mjs"]