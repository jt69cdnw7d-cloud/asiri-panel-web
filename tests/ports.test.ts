import test from "node:test"
import assert from "node:assert/strict"
import { parseOptions } from "../web/lib/types"
import { startAether } from "../web/lib/aether"

test("omitted port defaults; invalid explicit ports are rejected", () => {
  assert.equal(parseOptions({}).port, 1819)
  for (const port of [1023, 65535, 1500.5, null, "", "invalid", [1819]]) {
    assert.throws(() => parseOptions({ port }), /پورت/)
  }
  assert.equal(parseOptions({ port: "65534" }).port, 65534)
})
test("every launch checks the SOCKS and optional adjacent HTTP listener before spawn", () => {
  Object.assign(process.env, { PORT: "7701", RELAY_PORT: "7801", GATEWAY_PORT: "7901", AETHER_BIN: "/nonexistent/test" })
  for (const port of [7701, 7801, 7901]) {
    assert.throws(() => startAether(parseOptions({ port })), new RegExp(`پورت ${port}`))
    assert.throws(() => startAether(parseOptions({ port: port - 1, httpProxy: true })), new RegExp(`پورت ${port}`))
  }
})
