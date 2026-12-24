import { stopTunnel } from "@/lib/bestconfig"
import { getFullStatus } from "@/lib/status"

export const dynamic = "force-dynamic"

export async function POST() {
  await stopTunnel()
  return Response.json(getFullStatus())
}
