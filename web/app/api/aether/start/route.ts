import { startAether } from "@/lib/aether"
import { assertNoSweep } from "@/lib/bestconfig"
import { getFullStatus } from "@/lib/status"
import { parseOptions } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  try {
    assertNoSweep()
    const body = await req.json().catch(() => ({}))
    assertNoSweep()
    startAether(parseOptions(body))
    return Response.json(getFullStatus())
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 409 })
  }
}
