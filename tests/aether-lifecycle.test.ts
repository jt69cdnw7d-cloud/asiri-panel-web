import test from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, writeFileSync, readFileSync, chmodSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { waitFor } from "./helpers.ts"

const tmp = mkdtempSync(path.join(os.tmpdir(), "aether-env-"))
const dump = path.join(tmp, "env.json")
const bin = path.join(tmp, "aether")
writeFileSync(
  bin,
  `#!/bin/sh\nenv | sort > ${dump}\nexec sleep 30\n`,
  { mode: 0o755 },
)
Object.assign(process.env, { TMPDIR: tmp, AETHER_BIN: bin, PANEL_TOKEN: "panel-secret", NOTIFY_URL: "https://notify.test/x", SHARE_PASSWORD: "share-secret", KEEP_ME: "yes" })

const { startAether, stopAether, killAether, getRuntime } = await import("../web/lib/aether.ts")
const { DEFAULT_OPTIONS } = await import("../web/lib/types.ts")

test("Aether inherits only allowlisted non-panel variables", async () => {
  startAether(DEFAULT_OPTIONS)
  await waitFor(() => { try { return readFileSync(dump, "utf8").length > 0 } catch { return false } })
  const env = readFileSync(dump, "utf8")
  for (const secret of ["PANEL_TOKEN", "NOTIFY_URL", "SHARE_PASSWORD"]) assert.ok(!env.includes(secret), secret)
  assert.ok(env.includes("KEEP_ME=yes"))
  await stopAether()
})

test("stopAether resolves when the child fails to spawn instead of hanging", async () => {
  chmodSync(bin, 0o644)
  try {
    startAether(DEFAULT_OPTIONS)
    const result = await Promise.race([stopAether(), new Promise((r) => setTimeout(() => r("timeout"), 1500))])
    assert.notEqual(result, "timeout")
    assert.equal(getRuntime().phase, "stopped")
  } finally {
    chmodSync(bin, 0o755)
  }
})

test("killAether resolves when the process already exited", async () => {
  startAether(DEFAULT_OPTIONS)
  await waitFor(() => getRuntime().alive)
  await stopAether()
  await assert.doesNotReject(killAether())
})
