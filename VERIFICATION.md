# Verification record — upgraded ASiRi panel

Branch: `upgrade/safe-panel`
Node: 22.24.0 · pnpm: 10.34.10 · Next.js: 16.4.5

## Final matrix (all green)

| Command | Result |
|---|---|
| `pnpm install --frozen-lockfile` | pass (lockfile up to date) |
| `pnpm typecheck` | pass |
| `pnpm test` | **39 pass / 0 fail** |
| `pnpm build` | pass (production build) |
| `pnpm -C worker typecheck` | pass |
| `pnpm audit --audit-level=high` | no known vulnerabilities |

Baseline before changes: install/typecheck/tests/worker typecheck passed on Node 22; `pnpm build` failed because Next.js 16.4.0 had known advisories. That is why Next was patched to 16.4.5.

## What the tests cover

- Default inbound links are byte-identical; custom port/TLS produce the expected URIs.
- Port ranges and collisions (panel/relay/gateway, SOCKS and HTTP port+1) are rejected in the UI and before spawn; legacy config still loads.
- `/stop` cancels a best-config run and keeps the tunnel stopped; `/start` during a run returns 409 (Persian).
- CSRF: cross-site mutations are rejected, same-origin allowed, requests without `Sec-Fetch-Site`/`Origin` (curl/self-boot) still work; proxy IPs are trusted only when a proxy is proven; spoofed `x-real-ip` cannot reset the login throttle.
- Aether child env scrubbing; `stopAether`/`killAether` resolve on spawn failure or an already-exited child.
- Gateway connection limits and the Shadowsocks salt replay cache.
- Install single-flight + atomic rename; Shadowsocks drain-listener guard.
- SIGTERM/SIGINT: verified by starting the production server, curling `/healthz`, sending SIGTERM, and confirming exit code 0 in ~214 ms with the port closed.

## Not verified in this environment

- `docker build` (Docker daemon unavailable). The multi-stage Dockerfile and `CMD ["node","server.mjs"]` are written but not built.
- Real Aether binary / real client connections (no Aether binary or external network in this environment). Env scrub was tested with a fake child that dumps its environment.
- Non-root runtime migration and mounted-volume ownership (deliberately left as root).
- Dashboard `?since` wiring (endpoint implemented; UI still polls the default snapshot).

## Packaging

This repository is delivered as a source archive built from `HEAD` with `git archive`, so `node_modules/`, `.next/` and VCS metadata are excluded. Restore with:

```bash
pnpm install --frozen-lockfile
pnpm typecheck && pnpm test && pnpm build
```