import assert from "node:assert/strict"
import test from "node:test"
import { createElement, loadComponent, renderToStaticMarkup } from "./render-component.ts"

test("share settings explain process lifetime and how to persist defaults", () => {
  const { ShareCard } = loadComponent("share-card", { "./use-copy": loadComponent("use-copy") })
  const share = { phase: "off", settings: { username: "", password: "", auto: false } }
  const text = renderToStaticMarkup(createElement(ShareCard, { share })).replace(/<[^>]*>/g, " ")
  assert.match(text, /تا راه‌اندازی مجدد پنل/)
  for (const key of ["SHARE_USERNAME", "SHARE_PASSWORD", "SHARE_AUTO"]) assert.ok(text.includes(key), key)
  assert.doesNotMatch(text, /ثابت‌کردن آدرس|مقدارها ذخیره می‌شوند/)
})
