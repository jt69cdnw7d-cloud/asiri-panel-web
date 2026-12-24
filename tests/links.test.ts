import test from "node:test"
import assert from "node:assert/strict"
import { buildInboundLinks, deriveInbound } from "../web/lib/inbound"
import { loadInboundConfig } from "../web/lib/relay"

const id = deriveInbound("user", "example", "/ws/foo")
const links = (env = {}) => buildInboundLinks(loadInboundConfig({ RAILWAY_PUBLIC_DOMAIN: "example.org", ...env }), id, "example")

test("default inbound links retain exact bytes", () => {
  assert.deepEqual(links().map(l => l.uri), [
    `vless://${id.uuid}@example.org:443?encryption=none&security=tls&insecure=0&type=ws&host=example.org&allowInsecure=0&alpn=http%2F1.1&sni=example.org&fp=chrome&path=%2Fws%2Ffoo#${encodeURIComponent(`ASiRi-VLESS-WS`)}`,
    `trojan://${id.uuid}@example.org:443?allowInsecure=0&fp=chrome&host=example.org&type=ws&security=tls&sni=example.org&insecure=0&path=%2Fws%2Ffoo&alpn=http%2F1.1#${encodeURIComponent(`ASiRi-Trojan-WS`)}`,
  ])
})
test("both link types honor custom TLS and plain WS endpoints", () => {
  for (const tls of [false, true]) {
    const result = links({ INBOUND_TLS: String(tls), INBOUND_PUBLIC_PORT: "8443" })
    assert.equal(result.length, 2)
    for (const { uri, label } of result) {
      const u = new URL(uri)
      assert.equal(u.port, "8443")
      assert.equal(u.searchParams.get("security"), tls ? "tls" : "none")
      assert.equal(u.searchParams.has("sni"), tls)
      assert.equal(label.includes("TLS"), tls)
    }
  }
})
