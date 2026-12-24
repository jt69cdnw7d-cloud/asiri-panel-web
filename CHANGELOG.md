# Changelog

All notable changes to the ASiRi panel are recorded here. Format: [Keep a Changelog](https://keepachangelog.com/), versioning: [SemVer](https://semver.org/).

## Unreleased

### Security
- Next.js upgraded to the patched 16.4.5 (all advisories from the audit are resolved; `pnpm audit` is clean).
- Basic Auth comparison now uses SHA-256 digests with `timingSafeEqual`.
- Cross-site state-changing requests are rejected via `Sec-Fetch-Site`/`Origin`; requests without either header (curl, self-boot) still work.
- `x-real-ip` / `X-Forwarded-For` are trusted only behind a proven proxy (`TRUSTED_PROXY_COUNT` or Railway/Render); otherwise all clients share one throttle bucket.
- The Aether child no longer inherits `PANEL_*`, `NOTIFY_*` or `SHARE_*` variables.
- Gateway caps: global/per-IP connections and a 64 KiB pre-auth buffer; duplicate Shadowsocks salts are rejected by a bounded replay cache.

### Fixes
- `/stop` cancels a best-config run and keeps the tunnel stopped; `/start` during a run returns 409 with a Persian message.
- Failed status polls keep the last good data and show a Persian connection-loss banner; clipboard has a non-secure-context fallback with visible errors.
- Share settings text now states that credentials live only in memory and points to `SHARE_USERNAME` / `SHARE_PASSWORD`.
- Install is single-flight, stages into a temp directory and atomically renames the binary.
- Shadowsocks backpressure uses one drain listener per stall.
- WS links honour `INBOUND_PUBLIC_PORT`/`INBOUND_TLS`; default output is byte-identical.
- Ports are validated (1024-65534, no collision with panel/relay/gateway) in the UI and before spawn.
- `killAether`/`stopAether` resolve when the child failed to spawn or already exited.
- SIGTERM/SIGINT stop accepting connections, stop the tunnel and exit within a timeout; Docker runs `node server.mjs` directly.
- Status supports `?since=<id>` for incremental logs; polling pauses in hidden tabs.
- `maximumScale` removed; mixed Latin/Persian labels kept LTR where technical.

### DevOps
- Multi-stage Dockerfile, `.dockerignore`, `.gitignore`, GitHub Actions CI, `CHANGELOG.md`.
