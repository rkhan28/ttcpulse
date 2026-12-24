"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";

/** Text field with TTC stop suggestions. Free text is still allowed. */
export default function StopInput({ value, onChange, onEnter, placeholder, label }: {
  value: string;
  onChange: (v: string) => void;
  onEnter?: () => void;
  placeholder: string;
  label: string;
}) {
  const [hits, setHits] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const typed = useRef(false); // only suggest for typing, not programmatic changes

  useEffect(() => {
    const q = value.trim();
    if (!typed.current || q.length < 2) { setHits([]); return; }
    let live = true;
    const id = setTimeout(async () => {
      try {
        const res = await fetch(`/api/stops?q=${encodeURIComponent(q)}`);
        const data = await res.json();
        if (live) setHits((data.stops ?? []).slice(0, 5).map((s: { name: string }) => s.name));
      } catch { /* suggestions are optional */ }
    }, 200);
    return () => { live = false; clearTimeout(id); };
  }, [value]);

  const pick = (name: string) => { typed.current = false; onChange(name); setOpen(false); };

  return (
    <div className="relative flex-1 min-w-0">
      <input
        value={value}
        aria-label={label}
        placeholder={placeholder}
        maxLength={200}
        autoComplete="off"
        onChange={(e) => { typed.current = true; onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (e.key === "Enter") { setOpen(false); onEnter?.(); } if (e.key === "Escape") setOpen(false); }}
        className="w-full bg-transparent border-none outline-none text-white text-[16px] sm:text-[14px] placeholder:text-white/50"
      />
      {open && hits.length > 0 && (
        <div className="absolute top-full left-0 min-w-full w-[min(320px,78vw)] mt-3 rounded-[13px] overflow-hidden z-[700]" style={{ background: "#121214", border: "1px solid rgba(255,255,255,.16)", boxShadow: "0 12px 30px rgba(0,0,0,.6)" }}>
          {hits.map((n) => (
            <button key={n} type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => pick(n)} className="w-full flex items-center gap-2.5 px-3.5 py-3 text-left text-[13px] text-white/85 hover:bg-white/[.06]">
              <MapPin size={14} color="#A78BFA" className="flex-none" /><span className="truncate">{n}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
