import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

// OpenFreeMap: free public vector tiles, no API key. (CARTO's raster basemaps,
// used previously, now stamp "API KEY REQUIRED" on every tile.)
const STYLE_URL = process.env.NEXT_PUBLIC_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/dark";

// Drawn when the basemap host is unreachable, so vehicles still show.
const BLANK: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": "#0c0c0e" } }],
};

// The stock dark style is nearly black on black; lift roads and names so riders
// can actually place a vehicle on a street.
const LINE: Record<string, string> = {
  highway_minor: "#232327",
  highway_major_inner: "#323239",
  highway_major_subtle: "#323239",
  highway_motorway_inner: "#43434c",
  railway: "#34343a",
};
function tune(layer: LayerSpecification): LayerSpecification {
  if (layer.type === "line" && LINE[layer.id]) return { ...layer, paint: { ...layer.paint, "line-color": LINE[layer.id] } };
  if (layer.type === "fill" && layer.id === "water") return { ...layer, paint: { ...layer.paint, "fill-color": "#141d2b" } };
  if (layer.type === "symbol" && /^(highway_name|place_)/.test(layer.id)) {
    const color = layer.id.startsWith("place_") ? "#a9a9b4" : "#85858f";
    return { ...layer, paint: { ...layer.paint, "text-color": color, "text-halo-color": "rgba(0,0,0,.85)", "text-halo-width": 1.2 } };
  }
  return layer;
}

export async function loadBasemap(): Promise<{ style: StyleSpecification; ok: boolean }> {
  try {
    const res = await fetch(STYLE_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    const style = (await res.json()) as StyleSpecification;
    return { style: { ...style, layers: style.layers.map(tune) }, ok: true };
  } catch {
    return { style: BLANK, ok: false };
  }
}
