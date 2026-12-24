import { NextResponse, type NextRequest } from "next/server"
import { RateLimiter } from "./lib/ratelimit"

// Basic Auth gate for the whole panel and every /api/aether/* route.
// Fails closed: if PANEL_USER / PANEL_PASSWORD are not set, nothing is served.

import { createHash, timingSafeEqual } from "node:crypto"

function safeEqual(a: string, b: string) {
  // Compare fixed-length digests so both the value and the length stay constant-time.
  const digest = (s: string) => createHash("sha256").update(s, "utf8").digest()
  return timingSafeEqual(digest(a), digest(b))
}

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"])

/** Expected public origin, honouring the platform headers set by Railway / Render / a TLS-terminating proxy. */
function publicOrigin(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.nextUrl.host
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "")
  return `${proto}://${host}`
}

/**
 * Rejects state-changing requests that a browser marks as coming from another site.
 * Requests with neither Sec-Fetch-Site nor Origin (curl, the panel's own self-boot call) are allowed:
 * they cannot be produced by a cross-site browser form/fetch, and rejecting them would break automation.
 */
function isCrossSite(req: NextRequest) {
  if (!MUTATING.has(req.method)) return false
  const site = req.headers.get("sec-fetch-site")
  if (site === "cross-site") return true
  if (site === "same-origin" || site === "none") return false
  const origin = req.headers.get("origin")
  if (!origin) return false
  if (origin === "null") return true
  return origin !== publicOrigin(req)
}

/** Number of reverse-proxy hops in front of the panel, when configured. */
function trustedProxyCount(env: NodeJS.ProcessEnv): number | null {
  const raw = env.TRUSTED_PROXY_COUNT
  if (raw === undefined) return null
  const n = Number(raw)
  return Number.isInteger(n) && n >= 0 ? n : -1
}

/**
 * Client IP for login throttling.
 *
 * x-real-ip / X-Forwarded-For are only honoured when a proxy is known to sit in front: either
 * TRUSTED_PROXY_COUNT is set, or the deployment is Railway/Render (whose edge overwrites those
 * headers). Without that proof a direct caller could otherwise forge the key and bypass the
 * login throttle. Anything unrecognised collapses to one bucket ("unknown") so the throttle
 * fails closed instead of being bypassed.
 */
export function clientIp(req: NextRequest, env: NodeJS.ProcessEnv = process.env): string {
  const chain = (req.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
  const trusted = trustedProxyCount(env)
  if (trusted === -1) return "invalid-trusted-proxy-count"
  if (trusted === 0) return "direct"
  if (trusted !== null) return chain[chain.length - 1 - trusted] ?? "unknown"

  const platform = env.RAILWAY_ENVIRONMENT !== undefined || env.RENDER !== undefined
  if (platform) return req.headers.get("x-real-ip")?.trim() || chain.at(-1) || "unknown"
  return "unknown"
}

// Failed-login throttle per client IP: 20 bad attempts in 10 minutes block that IP for 10 minutes.
const g = globalThis as unknown as { __aetherPanelAuth?: RateLimiter }
const authFails = (g.__aetherPanelAuth ??= new RateLimiter({ max: 20, windowMs: 600_000, blockMs: 600_000 }))

export function proxy(req: NextRequest) {
  // Unauthenticated health check for Render / Railway.
  if (req.nextUrl.pathname === "/healthz") return new NextResponse("ok")

  const user = process.env.PANEL_USER
  const pass = process.env.PANEL_PASSWORD
  if (!user || !pass) {
    return new NextResponse("PANEL_USER and PANEL_PASSWORD must be set", { status: 503 })
  }

  const ip = clientIp(req)
  if (isCrossSite(req)) {
    return new NextResponse("Cross-site request blocked", { status: 403 })
  }
  const gate = authFails.check(ip)
  if (!gate.allowed) {
    return new NextResponse("Too many failed attempts", {
      status: 429,
      headers: { "Retry-After": String(Math.ceil(gate.retryAfterMs / 1000)) },
    })
  }

  const [scheme, encoded] = (req.headers.get("authorization") ?? "").split(" ")
  if (scheme === "Basic" && encoded) {
    try {
      const decoded = atob(encoded)
      const i = decoded.indexOf(":")
      if (i >= 0 && safeEqual(decoded.slice(0, i), user) && safeEqual(decoded.slice(i + 1), pass)) {
        authFails.reset(ip)
        return NextResponse.next()
      }
    } catch {
      // fall through to 401
    }
  }

  // The first request of a browser carries no credentials at all; only wrong credentials count as a failure.
  if (encoded) authFails.hit(ip)

  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="ASiRi", charset="UTF-8"' },
  })
}

export const config = { matcher: "/:path*" }