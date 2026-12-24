import assert from "node:assert/strict"
import test from "node:test"
import { loadComponent, renderToStaticMarkup } from "./render-component.ts"

function row(clipboard: unknown, fallback: () => boolean) {
  let state, removed = false, selected = false
  const field = { style: {}, value: "", select() { selected = true }, remove() { removed = true } }
  const globals = {
    HTMLElement: class {}, navigator: { clipboard }, setTimeout() {}, clearTimeout() {},
    document: {
      createElement: () => field, body: { appendChild() {} },
      execCommand(command: string) {
        assert.ok(selected)
        assert.equal(command, "copy")
        return fallback()
      },
    },
  }
  const react = {
    useState: initial => [state ?? initial, next => { state = next }],
    useEffect() {},
  }
  const { ConnectionCard } = loadComponent("connection-card", {
    react, "./use-copy": loadComponent("use-copy", { react }, globals), "@/lib/labels": { phaseTone() {}, formatDuration() {} },
  }, globals)
  const card = ConnectionCard({ status: {}, options: { port: 1080 } })
  const copyRow = card.props.children.at(-1).props.children[0]
  const render = () => copyRow.type(copyRow.props)
  return {
    click: () => render().props.onClick(),
    html: () => renderToStaticMarkup(render()),
    field, removed: () => removed,
  }
}

test("HTTP clipboard fallback selects the address and cleans up", async () => {
  const ui = row(undefined, () => true)
  await ui.click()
  assert.equal(ui.field.value, "127.0.0.1:1080")
  assert.ok(ui.removed())
  assert.match(ui.html(), /کپی شد/)
})

test("a denied clipboard and failed fallback show a visible failure instead of success", async () => {
  const ui = row({ async writeText() { throw new Error("denied") } }, () => false)
  await ui.click()
  assert.ok(ui.removed())
  assert.match(ui.html(), /role="alert"[^>]*>کپی نشد/)
  assert.doesNotMatch(ui.html(), /کپی شد/)
})

test("native clipboard success skips fallback", async () => {
  let copied
  const ui = row({ async writeText(value) { copied = value } }, () => false)
  await ui.click()
  assert.equal(copied, "127.0.0.1:1080")
  assert.equal(ui.removed(), false)
  assert.match(ui.html(), /کپی شد/)
})
