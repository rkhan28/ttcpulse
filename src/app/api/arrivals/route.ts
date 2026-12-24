import { NextResponse } from "next/server";
import type { ArrivalsResponse } from "@/lib/data";
import { getArrivals } from "@/lib/gtfs";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Live arrivals for a stop/station. An empty list with degraded:false means the
// feed is fine but nothing is predicted there.
export async function GET(req: Request) {
  const stop = new URL(req.url).searchParams.get("stop")?.trim() || "";
  if (!stop) return NextResponse.json({ error: "Missing stop" }, { status: 400 });
  if (stop.length > 200) return NextResponse.json({ error: "Query is too long" }, { status: 400 });
  const updated = new Date().toISOString();
  try {
    return NextResponse.json<ArrivalsResponse>({ stop, arrivals: await getArrivals(stop), degraded: false, updated });
  } catch (err) {
    console.error("/api/arrivals failed:", err instanceof Error ? err.message : "unknown error");
    return NextResponse.json<ArrivalsResponse>({ stop, arrivals: [], degraded: true, updated });
  }
}
