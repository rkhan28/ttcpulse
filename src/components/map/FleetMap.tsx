"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl, { type GeoJSONSource, type Map as MlMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { TripStop, Vehicle } from "@/lib/data";
import { loadBasemap } from "@/lib/basemap";
import { drawHeadingIcon, drawVehicleIcon, iconKey, ICON_PIXEL_RATIO } from "@/lib/vehicle-icons";
import { safeColor, transitSvg } from "@/lib/transit-glyphs";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MapControls {
  zoomIn: () => void;
  zoomOut: () => void;
  recenter: () => void;
  panTo: (lat: number, lng: number) => void;
  fitTo: (points: [number, number][]) => void; // [lat, lng]
}

interface Props {
  vehicles: Vehicle[]; // already filtered; every one of these is drawn
  selected: Vehicle | null;
  path: TripStop[] | null;
  showLabels: boolean;
  userPos: LatLng | null;
  stopPin: LatLng | null;
  onReady: (state: "ready" | "no-basemap" | "unsupported") => void;
  onSelect: (id: string) => void;
  controls: React.MutableRefObject<MapControls | null>;
}

const TORONTO: [number, number] = [-79.3832, 43.6532];
const GLIDE_MS = 1200;
const SNAP_DEG = 0.02; // ~2 km: a jump, not movement
const FLEET = ["fleet-dots", "fleet-icons"];
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const src = (map: MlMap, id: string) => map.getSource(id) as GeoJSONSource | undefined;

function el(html: string): HTMLDivElement {
  const d = document.createElement("div");
  d.style.pointerEvents = "none";
  d.innerHTML = html;
  return d;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function selectedHtml(v: Vehicle): string {
  const color = safeColor(v.color, "#D71920");
  const tc = safeColor(v.tc, "#ffffff");
  return (
    `<div style="position:relative;display:flex;align-items:center;justify-content:center">` +
    `<span style="position:absolute;width:52px;height:52px;border-radius:50%;background:${color};opacity:.35;animation:pulseRing 2.4s ease-out infinite"></span>` +
    `<span style="position:relative;display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 13px;border-radius:${v.type === "streetcar" ? 999 : 12}px;` +
    `font:700 15px/1 var(--font-geist-sans),system-ui,sans-serif;color:${tc};background:${color};border:2.5px solid #fff;box-shadow:0 6px 20px rgba(0,0,0,.6);white-space:nowrap">` +
    `${transitSvg(v.type, tc, color, 19)}${esc(v.label)}</span></div>`
  );
}
const USER_HTML =
  `<div style="position:relative;width:18px;height:18px">` +
  `<span style="position:absolute;inset:-9px;border-radius:50%;background:rgba(37,99,235,.3);animation:pulseRing 2.4s ease-out infinite"></span>` +
  `<span style="position:absolute;inset:0;border-radius:50%;background:#2563EB;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.55)"></span></div>`;
const PIN_HTML =
  `<svg width="30" height="40" viewBox="0 0 24 32" style="display:block"><path d="M12 1C6 1 1 6 1 12c0 7.5 11 19 11 19s11-11.5 11-19C23 6 18 1 12 1z" fill="#7C3AED" stroke="#fff" stroke-width="2"/><circle cx="12" cy="12" r="4.2" fill="#fff"/></svg>`;

function addLayers(map: MlMap) {
  map.addImage("heading", drawHeadingIcon(), { pixelRatio: ICON_PIXEL_RATIO });
  for (const id of ["trip-line", "trip-stops", "fleet"]) map.addSource(id, { type: "geojson", data: EMPTY });

  map.addLayer({ id: "trip-glow", type: "line", source: "trip-line", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": 13, "line-opacity": 0.2 } });
  map.addLayer({ id: "trip-line", type: "line", source: "trip-line", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": 4 } });
  map.addLayer({ id: "trip-stops", type: "circle", source: "trip-stops", paint: { "circle-radius": ["case", ["get", "next"], 6, 4], "circle-color": ["case", ["get", "next"], "#ffffff", ["get", "color"]], "circle-stroke-color": "#0A0A0A", "circle-stroke-width": 2 } });

  // Every vehicle always has a dot. Badges sit on top and may hide each other when
  // crowded, so a vehicle never vanishes: it just falls back to its dot.
  map.addLayer({
    id: "fleet-dots", type: "circle", source: "fleet",
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 2.4, 11, 3.6, 13, 5.5, 15, 7],
      "circle-color": ["get", "color"], "circle-stroke-color": "#ffffff",
      "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 13, 1.4],
    },
  });
  map.addLayer({
    id: "fleet-heading", type: "symbol", source: "fleet", minzoom: 14.5, filter: ["has", "bearing"],
    layout: { "icon-image": "heading", "icon-rotate": ["get", "bearing"], "icon-rotation-alignment": "map", "icon-offset": [0, -26], "icon-allow-overlap": true, "icon-ignore-placement": true },
  });
  map.addLayer({
    id: "fleet-icons", type: "symbol", source: "fleet", minzoom: 11,
    layout: {
      "icon-image": ["get", "icon"],
      "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.62, 13, 0.82, 15, 1],
      "icon-allow-overlap": ["step", ["zoom"], false, 14.5, true],
      "icon-padding": 0,
    },
  });
}

interface Waypoint { lat: number; lng: number; t: number }

export default function FleetMap({ vehicles, selected, path, showLabels, userPos, stopPin, onReady, onSelect, controls }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MlMap | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  // ---- lifecycle
  useEffect(() => {
    let dead = false;
    let m: MlMap | null = null;
    (async () => {
      const { style, ok } = await loadBasemap();
      if (dead || !box.current) return;
      try {
        m = new maplibregl.Map({
          container: box.current, style, center: TORONTO, zoom: 13, minZoom: 9, maxZoom: 18.5,
          dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: { compact: true },
        });
      } catch {
        onReadyRef.current("unsupported"); // no WebGL
        return;
      }
      const inst = m;
      inst.touchZoomRotate.disableRotation();
      inst.keyboard.disableRotation();
      inst.on("load", () => {
        if (dead) return;
        addLayers(inst);
        const at = (p: maplibregl.Point) => {
          const r = 12; // finger-sized target
          const hits = inst.queryRenderedFeatures([[p.x - r, p.y - r], [p.x + r, p.y + r]], { layers: FLEET });
          let best: string | null = null;
          let bestD = Infinity;
          for (const h of hits) {
            const q = inst.project((h.geometry as GeoJSON.Point).coordinates as [number, number]);
            const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
            if (d < bestD) { bestD = d; best = String(h.properties.id); }
          }
          return best;
        };
        inst.on("click", (e) => { const id = at(e.point); if (id) onSelectRef.current(id); });
        inst.on("mousemove", (e) => { inst.getCanvas().style.cursor = at(e.point) ? "pointer" : ""; });
        setMap(inst);
        onReadyRef.current(ok ? "ready" : "no-basemap");
      });
    })();
    return () => {
      dead = true;
      m?.remove();
      setMap(null);
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    const small = () => map.getContainer().clientWidth < 600;
    controls.current = {
      zoomIn: () => map.zoomIn(),
      zoomOut: () => map.zoomOut(),
      recenter: () => map.easeTo({ center: TORONTO, zoom: 13 }),
      // On phones the tracking card covers the lower part of the map, so aim above it.
      panTo: (lat, lng) => map.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 14.6), offset: [0, small() ? -60 : 0] }),
      fitTo: (pts) => {
        if (!pts.length) return;
        const b = new maplibregl.LngLatBounds();
        pts.forEach(([lat, lng]) => b.extend([lng, lat]));
        map.fitBounds(b, { padding: small() ? { top: 135, bottom: 225, left: 45, right: 75 } : { top: 130, bottom: 70, left: 60, right: 70 }, maxZoom: 15.5 });
      },
    };
    return () => { controls.current = null; };
  }, [map, controls]);

  // ---- street names on/off
  useEffect(() => {
    if (!map) return;
    for (const l of map.getStyle().layers) {
      if (l.type === "symbol" && !l.id.startsWith("fleet-")) map.setLayoutProperty(l.id, "visibility", showLabels ? "visible" : "none");
    }
  }, [map, showLabels]);

  // ---- the fleet: glide every vehicle from where it is drawn to its new report
  const shown = useRef(new Map<string, { lat: number; lng: number }>());
  const hiddenId = selected?.id ?? null;
  useEffect(() => {
    if (!map) return;
    let dead = false;
    let raf = 0;
    const list = vehicles.filter((v) => v.id !== hiddenId); // the tracked one is its own marker
    (async () => {
      const missing = new Map<string, Vehicle>();
      for (const v of list) if (!map.hasImage(iconKey(v))) missing.set(iconKey(v), v);
      await Promise.all([...missing].map(async ([key, v]) => {
        const img = await drawVehicleIcon(v).catch(() => null); // dot still shows without it
        if (img && !dead && !map.hasImage(key)) map.addImage(key, img, { pixelRatio: ICON_PIXEL_RATIO });
      }));
      if (dead) return;

      const from = list.map((v) => {
        const p = shown.current.get(v.id);
        return p && Math.abs(p.lat - v.lat) < SNAP_DEG && Math.abs(p.lng - v.lng) < SNAP_DEG ? p : v;
      });
      const draw = (f: number) => {
        const next = new Map<string, { lat: number; lng: number }>();
        const features = list.map((v, i): GeoJSON.Feature => {
          const lat = from[i].lat + (v.lat - from[i].lat) * f;
          const lng = from[i].lng + (v.lng - from[i].lng) * f;
          next.set(v.id, { lat, lng });
          return {
            type: "Feature",
            geometry: { type: "Point", coordinates: [lng, lat] },
            properties: { id: v.id, route: v.label, color: safeColor(v.color), icon: iconKey(v), ...(v.bearing ? { bearing: v.bearing } : {}) },
          };
        });
        shown.current = next;
        src(map, "fleet")?.setData({ type: "FeatureCollection", features });
      };
      if (reducedMotion() || from.every((p, i) => p === list[i])) return draw(1);
      const t0 = performance.now();
      let last = 0;
      const step = (now: number) => {
        if (dead) return;
        const f = Math.min(1, (now - t0) / GLIDE_MS);
        if (f === 1 || now - last > 60) { last = now; draw(f * (2 - f)); }
        if (f < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    })();
    return () => { dead = true; cancelAnimationFrame(raf); };
  }, [map, vehicles, hiddenId]);

  // While tracking, fade everything except the same route.
  const route = selected?.label ?? null;
  useEffect(() => {
    if (!map) return;
    const opacity = route == null ? 1 : (["case", ["==", ["get", "route"], route], 1, 0.25] as maplibregl.ExpressionSpecification);
    map.setPaintProperty("fleet-icons", "icon-opacity", opacity);
    map.setPaintProperty("fleet-heading", "icon-opacity", opacity);
    map.setPaintProperty("fleet-dots", "circle-opacity", opacity);
    map.setPaintProperty("fleet-dots", "circle-stroke-opacity", opacity);
  }, [map, route]);

  // ---- the tracked vehicle: marker + upcoming stops, moving along predictions
  const waypoints = useRef<Waypoint[]>([]);
  useEffect(() => {
    if (!map) return;
    if (!selected) {
      waypoints.current = [];
      src(map, "trip-line")?.setData(EMPTY);
      src(map, "trip-stops")?.setData(EMPTY);
      return;
    }
    const now = Date.now() / 1000;
    const upcoming = (path ?? []).filter((s) => s.time > now + 1);
    const wps: Waypoint[] = [{ lat: selected.lat, lng: selected.lng, t: now }];
    for (const s of upcoming) if (s.time > wps[wps.length - 1].t + 0.5) wps.push({ lat: s.lat, lng: s.lng, t: s.time });
    waypoints.current = wps;
    const color = safeColor(selected.color);
    src(map, "trip-line")?.setData(upcoming.length ? {
      type: "Feature", properties: { color },
      geometry: { type: "LineString", coordinates: [[selected.lng, selected.lat], ...upcoming.map((s) => [s.lng, s.lat])] },
    } : EMPTY);
    src(map, "trip-stops")?.setData({
      type: "FeatureCollection",
      features: upcoming.map((s, i) => ({ type: "Feature", properties: { color, next: i === 0 }, geometry: { type: "Point", coordinates: [s.lng, s.lat] } })),
    });
  }, [map, selected, path]);

  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  useEffect(() => {
    const v = selectedRef.current;
    if (!map || !hiddenId || !v) return;
    const pos = { lat: v.lat, lng: v.lng };
    const marker = new maplibregl.Marker({ element: el(selectedHtml(v)) }).setLngLat([v.lng, v.lat]).addTo(map);
    marker.getElement().style.zIndex = "3";
    let raf = 0;
    let last = 0;
    const step = (ts: number) => {
      const w = waypoints.current;
      if (w.length) {
        const t = Date.now() / 1000;
        let target: LatLng = w[w.length - 1];
        for (let i = 0; i < w.length - 1; i++) {
          if (t < w[i + 1].t) {
            const f = Math.max(0, (t - w[i].t) / (w[i + 1].t - w[i].t));
            target = { lat: w[i].lat + (w[i + 1].lat - w[i].lat) * f, lng: w[i].lng + (w[i + 1].lng - w[i].lng) * f };
            break;
          }
        }
        // Ease toward the target so a fresh GPS report blends in instead of snapping.
        const far = Math.abs(target.lat - pos.lat) > SNAP_DEG || Math.abs(target.lng - pos.lng) > SNAP_DEG;
        const k = far || reducedMotion() ? 1 : 1 - Math.exp(-Math.min(0.05, (ts - last) / 1000) / 0.28);
        pos.lat += (target.lat - pos.lat) * k;
        pos.lng += (target.lng - pos.lng) * k;
        marker.setLngLat([pos.lng, pos.lat]);
      }
      last = ts;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); marker.remove(); };
  }, [map, hiddenId]);

  usePin(map, userPos, USER_HTML, "center");
  usePin(map, stopPin, PIN_HTML, "bottom");

  // MapLibre sets position:relative on its container, so size it from a wrapper.
  return <div className="absolute inset-0"><div ref={box} className="h-full w-full" role="region" aria-label="Live map of TTC buses and streetcars" /></div>;
}

function usePin(map: MlMap | null, pos: LatLng | null, html: string, anchor: "center" | "bottom") {
  const lat = pos?.lat;
  const lng = pos?.lng;
  useEffect(() => {
    if (!map || lat == null || lng == null) return;
    const m = new maplibregl.Marker({ element: el(html), anchor }).setLngLat([lng, lat]).addTo(map);
    return () => { m.remove(); };
  }, [map, lat, lng, html, anchor]);
}
