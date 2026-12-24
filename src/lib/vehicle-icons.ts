// Rasterises the shared transit pictograms into map icons: a coloured badge with
// the bus/streetcar glyph above the route number.
import type { Mode, Vehicle } from "./data";
import { safeColor, transitSvg } from "./transit-glyphs";

const SCALE = 3; // crisp on high-density phones
const W = 38;
const H = 38;
export const ICON_PIXEL_RATIO = SCALE;

export const iconKey = (v: Pick<Vehicle, "type" | "label" | "color">) => `veh:${v.type}:${v.label}:${v.color}`;

const glyphs = new Map<string, Promise<HTMLImageElement>>();
function glyph(mode: Mode, body: string, win: string): Promise<HTMLImageElement> {
  const key = `${mode}|${body}|${win}`;
  let p = glyphs.get(key);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("glyph failed to load"));
      img.src = `data:image/svg+xml,${encodeURIComponent(transitSvg(mode, body, win, 24 * SCALE))}`;
    });
    glyphs.set(key, p);
  }
  return p;
}

function canvas(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement("canvas");
  c.width = w * SCALE;
  c.height = h * SCALE;
  const ctx = c.getContext("2d")!;
  ctx.scale(SCALE, SCALE);
  return ctx;
}

export async function drawVehicleIcon(v: Pick<Vehicle, "type" | "label" | "color" | "tc">): Promise<ImageData> {
  const color = safeColor(v.color, "#D71920");
  const tc = safeColor(v.tc, "#ffffff");
  const img = await glyph(v.type, tc, color);
  const ctx = canvas(W, H);
  ctx.beginPath();
  ctx.roundRect(2, 2, W - 4, H - 4, v.type === "streetcar" ? 14 : 9);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.drawImage(img, W / 2 - 9, 4, 18, 18);
  ctx.fillStyle = tc;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 ${v.label.length > 3 ? 9 : 11.5}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(v.label, W / 2, 32, W - 8);
  return ctx.getImageData(0, 0, W * SCALE, H * SCALE);
}

/** Small white wedge that orbits the badge to show heading (points north at 0°). */
export function drawHeadingIcon(): ImageData {
  const ctx = canvas(16, 10);
  ctx.beginPath();
  ctx.moveTo(8, 1);
  ctx.lineTo(14.5, 9);
  ctx.lineTo(1.5, 9);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  return ctx.getImageData(0, 0, 16 * SCALE, 10 * SCALE);
}
