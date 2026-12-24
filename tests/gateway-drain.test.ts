import assert from "node:assert/strict"
import net from "node:net"
import { test } from "node:test"
import { setImmediate } from "node:timers/promises"
import { createSsCodec, handleClient } from "../web/lib/gateway.ts"

test("Shadowsocks: coalesced frames share one upstream drain listener per stall", async (t) => {
  const client = new net.Socket()
  const upstream = new net.Socket()
  t.after(() => {
    client.destroy()
    upstream.destroy()
  })
  t.mock.method(net, "connect", () => {
    queueMicrotask(() => upstream.emit("connect"))
    return upstream
  })
  const replies = [Buffer.from([5, 0]), Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0])]
  const payloads: string[] = []
  t.mock.method(upstream, "write", (chunk: Buffer) => {
    const reply = replies.shift()
    if (reply) {
      queueMicrotask(() => upstream.emit("data", reply))
      return true
    }
    payloads.push(chunk.toString())
    return false
  })

  const enc = createSsCodec("aes-256-gcm", "fixture").encryptor()
  const start = handleClient(client, "test", {
    username: "test", password: "fixture", protocols: ["ss"], ssCipher: "aes-256-gcm",
    upstreamPort: 1080, onAuthFailure: async () => assert.fail("unexpected auth failure"),
  })
  const checkStall = (batch: string[]) => {
    assert.deepEqual(payloads.splice(0), batch)
    assert.ok(client.isPaused())
    assert.equal(upstream.listenerCount("drain"), 1)
    upstream.emit("drain")
    assert.equal(client.isPaused(), false)
    assert.equal(upstream.listenerCount("drain"), 0)
  }

  // The address frame carries payload, followed by a frame queued during connect.
  client.emit("data", Buffer.concat([
    enc.seal(Buffer.from([1, 127, 0, 0, 1, 0, 80, 97])),
    enc.seal(Buffer.from("b")),
  ]))
  await start
  await setImmediate()
  checkStall(["a", "b"])
  client.emit("data", Buffer.concat(["c", "d", "e"].map((s) => enc.seal(Buffer.from(s)))))
  checkStall(["c", "d", "e"])
})
