import { ImageResponse } from "next/og";
import { transitSvg } from "./transit-glyphs";

/** The app icon: the same bus pictogram the map uses, on TTC red. */
export function appIcon(size: number) {
  const g = Math.round(size * 0.62);
  const src = `data:image/svg+xml,${encodeURIComponent(transitSvg("bus", "#ffffff", "#D71920", g))}`;
  return new ImageResponse(
    // eslint-disable-next-line @next/next/no-img-element
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#D71920" }}><img src={src} width={g} height={g} alt="" /></div>,
    { width: size, height: size }
  );
}
