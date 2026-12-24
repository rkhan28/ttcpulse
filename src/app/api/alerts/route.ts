import { NextResponse } from "next/server";
import type { AlertsResponse } from "@/lib/data";
import { getAlerts } from "@/lib/gtfs";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Live service alerts from the feed behind ttc.ca. `?fresh=1` skips the short
// server cache so a manual Refresh always pulls the latest.
export async function GET(req: Request) {
  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  const updated = new Date().toISOString();
  try {
    return NextResponse.json<AlertsResponse>({ alerts: await getAlerts(fresh), degraded: false, updated });
  } catch (err) {
    console.error("/api/alerts failed:", err instanceof Error ? err.message : "unknown error");
    return NextResponse.json<AlertsResponse>({ alerts: [], degraded: true, updated });
  }
}
