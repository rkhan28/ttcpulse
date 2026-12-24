import type { PlanOption } from "@/lib/data";
import { TransitGlyph } from "./TransitGlyph";

const clock = (t: number) => new Date(t * 1000).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" });
const mins = (t: number, now: number) => Math.max(0, Math.round((t - now / 1000) / 60));

/** Live direct rides, soonest arrival first. */
export default function PlanList({ options, now, onPick }: { options: PlanOption[]; now: number; onPick?: (o: PlanOption) => void }) {
  return (
    <ul className="m-0 p-0 list-none">
      {options.map((o, i) => {
        const leave = mins(o.board.time - o.walkToMin * 60, now);
        const body = (
          <>
            <span className="inline-flex items-center justify-center gap-1.5 min-w-[62px] h-[38px] px-2 rounded-[10px] font-bold text-[13px] flex-none" style={{ background: o.color, color: o.tc }}>
              <TransitGlyph mode={o.type} body={o.tc} win={o.color} size={16} />{o.route}
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[13.5px] font-semibold truncate">{o.board.name}</span>
              <span className="block text-[11.5px] text-white/55">
                {clock(o.board.time)}{o.walkToMin ? ` · ${o.walkToMin} min walk` : ""} · {o.stops} {o.stops === 1 ? "stop" : "stops"}
              </span>
            </span>
            <span className="text-right flex-none">
              <span className="block text-[13.5px] font-bold" style={{ color: "#4ADE80" }}>{leave === 0 ? "Leave now" : `Leave in ${leave}`}</span>
              <span className="block text-[11.5px] text-white/55">Arrive {clock(o.arrive)}</span>
            </span>
          </>
        );
        const cls = "w-full flex items-center gap-3 px-[18px] py-[13px] text-left";
        return (
          <li key={`${o.tripId}-${i}`} style={{ borderTop: i ? "1px solid rgba(255,255,255,.06)" : undefined }}>
            {onPick ? <button onClick={() => onPick(o)} className={`${cls} hover:bg-white/[.04]`}>{body}</button> : <div className={cls}>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}
