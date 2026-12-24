import test from "node:test"
import assert from "node:assert/strict"
import { ConnectionLimiter, DEFAULT_GATEWAY_LIMITS, ReplayCache } from "../web/lib/gateway"

test("connection limiter enforces global and per-IP caps and releases on close", () => {
  const limiter = new ConnectionLimiter({ maxConnections: 3, maxPerIp: 2, maxPreauthBytes: 1024 })
  assert.ok(limiter.try("1.1.1.1"))
  assert.ok(limiter.try("1.1.1.1"))
  assert.equal(limiter.try("1.1.1.1"), false) // per-IP
  assert.ok(limiter.try("2.2.2.2"))
  assert.equal(limiter.try("3.3.3.3"), false) // global
  limiter.release("1.1.1.1")
  assert.ok(limiter.try("3.3.3.3"))
  limiter.release("2.2.2.2")
  limiter.release("1.1.1.1")
  limiter.release("3.3.3.3")
  assert.ok(limiter.try("4.4.4.4"))
})

test("shadowsocks replay cache rejects duplicate salts and stays bounded", () => {
  const cache = new ReplayCache(4)
  const a = Buffer.alloc(16, 1)
  const b = Buffer.alloc(16, 2)
  assert.ok(cache.accept(a))
  assert.equal(cache.accept(a), false)
  assert.ok(cache.accept(b))
  for (let i = 0; i < 20; i++) assert.ok(cache.accept(Buffer.alloc(16, 3 + i)))
  assert.equal(cache.size, 4)
  assert.equal(cache.accept(Buffer.alloc(16, 22)), false)
})