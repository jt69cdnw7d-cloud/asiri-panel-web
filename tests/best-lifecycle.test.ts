import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, afterEach, test } from "node:test"
import { waitFor } from "./helpers.ts"

const tmp = mkdtempSync(path.join(os.tmpdir(), "aether-best-"))
const bin = path.join(tmp, "aether")
writeFileSync(bin, `#!/bin/sh
echo "socks5 server listening on 127.0.0.1:1819"
exec sleep 60
`, { mode: 0o755 })
writeFileSync(path.join(tmp, "curl"), "#!/bin/sh\nexit 0\n", { mode: 0o755 })
Object.assign(process.env, { TMPDIR: tmp, PATH: `${tmp}:${process.env.PATH}`, AETHER_BIN: bin })

const { getRuntime, startAether, stopAether } = await import("../web/lib/aether.ts")
const { startBest, cancelBest, getBestStatus } = await import("../web/lib/bestconfig.ts")
const { loadConfig } = await import("../web/lib/config-store.ts")
const { DEFAULT_OPTIONS } = await import("../web/lib/types.ts")
const { POST: stop } = await import("../web/app/api/aether/stop/route.ts")
const sweep = { protocols: ["wg"], scans: ["turbo", "balanced"] }
const connected = () => getRuntime().phase === "connected"
const finished = () => getBestStatus().state !== "running"

afterEach(async () => {
  cancelBest()
  await waitFor(finished)
  await stopAether()
})
after(() => rmSync(tmp, { recursive: true, force: true }))

test("stop during a candidate cancels the sweep without saving or restoring the previous tunnel", async () => {
  startAether(DEFAULT_OPTIONS)
  await waitFor(connected)
  const saved = loadConfig()
  startBest(sweep)
  await waitFor(() => getBestStatus().current && connected())
  const response = await stop()
  await waitFor(finished)
  assert.equal(getBestStatus().state, "cancelled")
  assert.equal((await response.json()).bestConfig.state, "cancelled")
  assert.equal(getBestStatus().winner, null)
  assert.deepEqual(loadConfig(), saved)
  assert.equal(getRuntime().maintenance, false)
  assert.equal(getRuntime().alive, false)
  assert.equal(getRuntime().wanted, false)
  assert.equal(getRuntime().phase, "stopped")
})
const { POST: start } = await import("../web/app/api/aether/start/route.ts")

test("start rejects a running sweep with a specific Persian conflict even if cancellation is pending", async () => {
  startBest(sweep)
  cancelBest()
  const response = await start(new Request("http://localhost/api/aether/start", { method: "POST", body: "{}" }))
  assert.equal(response.status, 409)
  assert.match((await response.json()).error, /بهترین کانفیگ/)
  assert.equal(getRuntime().wanted, false)
})
