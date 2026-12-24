import { bootOnce } from "@/lib/boot"
import { getFullStatus } from "@/lib/status"

export const dynamic = "force-dynamic"

export function GET(req: Request) {
  bootOnce() // safety net; instrumentation normally boots first
  const status = getFullStatus()
  const since = Number(new URL(req.url).searchParams.get("since"))
  if (Number.isInteger(since) && since > 0) {
    // Incremental poll: only log lines appended after the client's cursor. The default response is unchanged.
    return Response.json({ ...status, logs: status.logs.filter((l) => l.id > since) }, { headers: { "Cache-Control": "no-store" } })
  }
  return Response.json(status, { headers: { "Cache-Control": "no-store" } })
}