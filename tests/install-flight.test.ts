import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"

test("install shares concurrent requests, retries failures and replaces the binary atomically", {
  skip: process.platform !== "linux" || !["x64", "arm64"].includes(process.arch),
}, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "install-test-"))
  t.mock.method(os, "tmpdir", () => root)
  const version = process.env.AETHER_VERSION
  process.env.AETHER_VERSION = "v1.2.3"
  t.after(async () => {
    if (version === undefined) delete process.env.AETHER_VERSION
    else process.env.AETHER_VERSION = version
    await rm(root, { recursive: true, force: true })
  })
  const { POST } = await import("../web/app/api/aether/install/route.ts")
  const dir = path.join(root, ".aether")
  const bin = path.join(dir, "aether")
  assert.equal((await import("../web/lib/aether.ts")).AETHER_DIR, dir)
  await mkdir(dir)
  await writeFile(bin, "old")
  const old = await stat(bin)
  await writeFile(path.join(root, "aether"), '#!/bin/sh\necho "fixture $1"\n')
  const archive = execFileSync("tar", ["-czf", "-", "-C", root, "aether"])
  let body = archive
  let checksum = "invalid"
  const urls: string[] = []
  t.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(url)
    return new Response(url.endsWith(".sha256") ? checksum : body)
  })
  const failed = await Promise.all([POST(), POST()])
  assert.deepEqual(failed.map((res) => res.status), [500, 500])
  assert.match((await failed[0].json()).error, /checksum/)
  assert.equal(urls.length, 2)

  body = Buffer.from("broken archive")
  checksum = createHash("sha256").update(body).digest("hex")
  assert.equal((await POST()).status, 500)
  assert.equal(await readFile(bin, "utf8"), "old")
  assert.deepEqual(await readdir(dir), ["aether"])

  body = archive
  checksum = createHash("sha256").update(body).digest("hex")
  const responses = await Promise.all([POST(), POST()])
  for (const res of responses) {
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { path: bin, sha256: checksum, version: "fixture --version" })
  }
  assert.equal(urls.length, 6)
  assert.ok(urls.every((url) => url.includes("/releases/download/v1.2.3/")))
  assert.notEqual((await stat(bin)).ino, old.ino)
  assert.equal((await stat(bin)).mode & 0o777, 0o755)
  assert.deepEqual(await readdir(dir), ["aether"])
})
