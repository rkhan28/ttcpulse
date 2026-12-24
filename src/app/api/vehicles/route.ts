import { NextResponse } from "next/server";
import type { VehiclesResponse } from "@/lib/data";
import { getVehicles, nearestVehicles } from "@/lib/gtfs";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const DOWNTOWN = { lat: 43.6532, lng: -79.3832 };

// Live vehicle positions from TTC GTFS-RT. Returns the whole in-service fleet so
// the map can draw all of it; `?limit=N` returns only the N nearest downtown for
// small previews. A feed failure is an empty list with degraded:true.
export async function GET(req: Request) {
  const raw = Number(new URL(req.url).searchParams.get("limit") || NaN);
  const updated = new Date().toISOString();
  try {
    const all = await getVehicles();
    const streetcar = all.filter((v) => v.type === "streetcar").length;
    const body: VehiclesResponse = {
      vehicles: raw >= 1 ? nearestVehicles(all, DOWNTOWN, Math.floor(raw)) : all,
      counts: { bus: all.length - streetcar, streetcar },
      degraded: false,
      updated,
    };
    // Same answer for everyone, so let the CDN absorb the polling.
    return NextResponse.json(body, { headers: { "Cache-Control": "public, max-age=0, s-maxage=8, stale-while-revalidate=15" } });
  } catch (err) {
    console.error("/api/vehicles failed:", err instanceof Error ? err.message : "unknown error");
    const body: VehiclesResponse = { vehicles: [], counts: { bus: 0, streetcar: 0 }, degraded: true, updated };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  }
}
