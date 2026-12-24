import { NextResponse } from "next/server";
import type { PlanResponse } from "@/lib/data";
import { planDirect } from "@/lib/gtfs";
import { geocodePlace } from "@/lib/gtfs-static";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_BODY = 2048;

// Direct live rides from a stop/intersection (or GPS fix) to another. POST keeps
// the rider's coordinates out of URLs and access logs.
export async function POST(req: Request) {
  let from = "", to = "";
  let lat: unknown, lng: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return NextResponse.json({ error: "Request is too large" }, { status: 413 });
    const b = JSON.parse(text) as Record<string, unknown>;
    from = typeof b.from === "string" ? b.from.trim().slice(0, 200) : "";
    to = typeof b.to === "string" ? b.to.trim().slice(0, 200) : "";
    lat = b.lat;
    lng = b.lng;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (!to) return NextResponse.json({ error: "Missing destination" }, { status: 400 });

  const updated = new Date().toISOString();
  const gps = typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
  const a = from ? geocodePlace(from) : undefined;
  const b = geocodePlace(to);
  const origin = a ? { lat: a.lat, lng: a.lon } : from ? null : gps;
  const names = { from: a?.name ?? (origin ? "My location" : null), to: b?.name ?? null };
  if (!origin || !b) return NextResponse.json<PlanResponse>({ ...names, options: [], degraded: false, updated });

  try {
    const options = await planDirect(origin, { lat: b.lat, lng: b.lon });
    return NextResponse.json<PlanResponse>({ ...names, options, degraded: false, updated });
  } catch (err) {
    console.error("/api/plan failed:", err instanceof Error ? err.message : "unknown error");
    return NextResponse.json<PlanResponse>({ ...names, options: [], degraded: true, updated });
  }
}
