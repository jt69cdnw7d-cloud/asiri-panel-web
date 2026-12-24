import assert from "node:assert/strict"
import test from "node:test"
import { createElement, loadComponent, renderToStaticMarkup } from "./render-component.ts"

test("failed status polls keep the last good phase and warn until recovery", async () => {
  let response: Response
  let poll: () => Promise<void>
  let data, error
  function useSWR(url, fetcher) {
    poll = async () => {
      try {
        data = await fetcher(url)
        error = undefined
      } catch (err) {
        error = err
      }
    }
    return { data, error }
  }
  const cards = ["BestCard", "ConnectionCard", "ExitCard", "HealthCard", "InstallCard", "LogsPanel", "PersistenceBanner", "SettingsCard", "ShareCard"]
  const imports = Object.fromEntries(cards.map(name => ["./" + name.replace(/[A-Z]/g, "-$&").slice(1).toLowerCase(), { [name]: () => null }]))
  const { Dashboard } = loadComponent("dashboard", {
    ...imports, "@/lib/types": {}, "./status-pill": { StatusPill: ({ phase }) => phase }, swr: { default: useSWR },
  }, { fetch: async () => response })
  const initialStatus = { phase: "idle", share: { phase: "off" }, bestConfig: {} }
  const render = () => renderToStaticMarkup(createElement(Dashboard, { initialStatus }))
  render()
  response = Response.json({ ...initialStatus, phase: "connected" })
  await poll!()
  assert.match(render(), /connected/)
  response = Response.json({ error: "unavailable" }, { status: 503 })
  await poll!()
  assert.ok(error, "SWR must receive a rejection on HTTP errors")
  assert.match(render(), /connected/)
  assert.match(render(), /ارتباط با سرور قطع شد/)
  response = Response.json(initialStatus)
  await poll!()
  assert.match(render(), /idle/)
  assert.doesNotMatch(render(), /ارتباط با سرور قطع شد/)
})
