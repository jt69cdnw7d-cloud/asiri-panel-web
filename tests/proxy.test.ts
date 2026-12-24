import test from "node:test"
import assert from "node:assert/strict"
import { clientIp, proxy } from "../web/proxy"

const USER = "panel"
const PASS = "s3cret-pass"

const basic = () => "Basic " + Buffer.from(`${USER}:${PASS}`).toString("base64")

function req(path: string, init: { headers?: Record<string, string>; method?: string; valid?: boolean } = {}) {
  const url = new URL(`http://panel.test${path}`)
  const headers = new Headers(init.headers)
  headers.set("x-forwarded-host", "panel.test")
  headers.set("x-forwarded-proto", "https")
  headers.set("authorization", init.valid === false ? "Basic " + Buffer.from(`${USER}:wrong`).toString("base64") : basic())
  return {
    method: init.method ?? "GET",
    headers,
    nextUrl: url,
  } as unknown as Parameters<typeof proxy>[0]
}

test.beforeEach(() => {
  process.env.PANEL_USER = USER
  process.env.PANEL_PASSWORD = PASS
  delete process.env.RAILWAY_ENVIRONMENT
  delete process.env.RENDER
  delete process.env.TRUSTED_PROXY_COUNT
})

test("healthz stays unauthenticated", async () => {
  assert.equal((await proxy({ method: "GET", headers: new Headers(), nextUrl: new URL("http://panel.test/healthz") } as unknown as Parameters<typeof proxy>[0])).status, 200)
})

test("valid credentials pass and missing credentials fail closed", async () => {
  assert.equal((await proxy(req("/"))).status, 200)
  const noAuth = { method: "GET", headers: new Headers({ "x-forwarded-host": "panel.test" }), nextUrl: new URL("http://panel.test/") } as unknown as Parameters<typeof proxy>[0]
  assert.equal((await proxy(noAuth)).status, 401)
})

test("cross-site state-changing requests are blocked, same-origin allowed", async () => {
  const cross = req("/api/aether/start", { method: "POST", headers: { "sec-fetch-site": "cross-site", origin: "https://evil.test" } })
  assert.equal((await proxy(cross)).status, 403)

  const evilOrigin = req("/api/aether/start", { method: "POST", headers: { origin: "https://evil.test" } })
  assert.equal((await proxy(evilOrigin)).status, 403)

  const same = req("/api/aether/start", { method: "POST", headers: { "sec-fetch-site": "same-origin", origin: "https://panel.test" } })
  assert.equal((await proxy(same)).status, 200)

  const behindProxy = req("/api/aether/start", {
    method: "POST",
    headers: { "sec-fetch-site": "same-origin", origin: "https://panel.test", "x-forwarded-host": "panel.test", "x-forwarded-proto": "https" },
  })
  assert.equal((await proxy(behindProxy)).status, 200)
})

test("requests without Sec-Fetch-Site and Origin (curl, self-boot) still work", async () => {
  assert.equal((await proxy(req("/api/aether/status", { method: "POST" }))).status, 200)
})

test("GET is never blocked as a CSRF attempt", async () => {
  assert.equal((await proxy(req("/", { headers: { "sec-fetch-site": "cross-site" } }))).status, 200)
})

test("client IP trusts proxy headers only when a proxy is proven", () => {
  const base = { headers: new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2", "x-real-ip": "9.9.9.9" }), nextUrl: new URL("http://panel.test/") } as unknown as Parameters<typeof proxy>[0]
  assert.equal(clientIp(base), "unknown")
  assert.equal(clientIp(base, { RAILWAY_ENVIRONMENT: "1" }), "9.9.9.9")
  assert.equal(clientIp(base, { RENDER: "1" }), "9.9.9.9")
  assert.equal(clientIp(base, { TRUSTED_PROXY_COUNT: "2" }), "unknown")
  assert.equal(clientIp({ ...base, headers: new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2, 3.3.3.3" }) } as never, { TRUSTED_PROXY_COUNT: "2" }), "1.1.1.1")
  assert.equal(clientIp(base, { TRUSTED_PROXY_COUNT: "1" }), "1.1.1.1")
  assert.equal(clientIp(base, { TRUSTED_PROXY_COUNT: "0" }), "direct")
  assert.equal(clientIp(base, { TRUSTED_PROXY_COUNT: "nope" }), "invalid-trusted-proxy-count")
  assert.equal(clientIp({ headers: new Headers(), nextUrl: new URL("http://panel.test/") } as never), "unknown")
})

test("spoofed x-real-ip cannot reset the login throttle", async () => {
  for (let i = 0; i < 22; i++) {
    const res = await proxy(
      req("/api/aether/start", { method: "POST", headers: { "x-real-ip": `10.0.0.${i}`, origin: "https://panel.test" }, valid: false }),
    )
    if (i === 21) assert.equal(res.status, 429)
  }
})