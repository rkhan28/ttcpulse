"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ListFilter, Loader2, Pencil, Plus, Trash2, WifiOff } from "lucide-react";
import type { PlanResponse } from "@/lib/data";
import { usePoll } from "@/lib/hooks";
import StopInput from "@/components/StopInput";
import PlanList from "@/components/PlanList";

interface Commute { id: string; name: string; from: string; to: string }
type Draft = Omit<Commute, "id"> & { id?: string };

const KEY = "ttc-pulse:commutes";
const MAX = 12;
const card = { background: "#0C0C0C", border: "1px solid rgba(255,255,255,.1)" };
const field = "flex items-center px-3.5 h-[48px] rounded-xl";
const fieldStyle = { background: "#141416", border: "1px solid rgba(255,255,255,.12)" };

function read(): Commute[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((c): c is Commute => ["id", "name", "from", "to"].every((k) => typeof c?.[k] === "string")).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export default function Commutes() {
  const [items, setItems] = useState<Commute[] | null>(null); // null until read in the browser
  const [draft, setDraft] = useState<Draft | null>(null);
  const [warn, setWarn] = useState("");

  useEffect(() => setItems(read()), []);
  const save = (next: Commute[]) => {
    setItems(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); setWarn(""); }
    catch { setWarn("This browser is blocking storage, so commutes will be lost when you close the page."); }
  };

  const submit = () => {
    if (!draft?.from.trim() || !draft.to.trim() || !items) return;
    const c: Commute = {
      id: draft.id ?? `${Date.now()}-${items.length}`,
      from: draft.from.trim(), to: draft.to.trim(),
      name: draft.name.trim() || `${draft.from.trim()} to ${draft.to.trim()}`,
    };
    save(draft.id ? items.map((x) => (x.id === c.id ? c : x)) : [...items, c]);
    setDraft(null);
  };

  return (
    <div className="min-h-screen pt-[94px] pb-[70px] px-[clamp(20px,5vw,64px)]">
      <div className="max-w-site mx-auto">
        <div className="flex items-end justify-between gap-5 flex-wrap">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-[5px] rounded-full text-[12px] text-white/70" style={{ border: "1px solid rgba(255,255,255,.14)" }}>
              <ListFilter size={13} strokeWidth={2} color="#16A34A" />Saved on this device
            </div>
            <h1 className="text-[34px] font-bold tracking-[-1px] mt-3.5 mb-0">Your commutes</h1>
            <p className="text-[15.5px] text-white/60 mt-2.5 max-w-[500px]">Save a trip to see the next direct buses and streetcars for it, straight from the live feed.</p>
          </div>
          {!draft && !!items?.length && items.length < MAX && (
            <button onClick={() => setDraft({ name: "", from: "", to: "" })} className="inline-flex items-center gap-2 px-5 h-[46px] rounded-xl text-[14px] font-semibold text-ink bg-white">
              <Plus size={16} strokeWidth={2.2} />Add commute
            </button>
          )}
        </div>

        {warn && <p role="status" className="mt-4 text-[13.5px] text-[#FBBF24]">{warn}</p>}

        {(draft || items?.length === 0) && (
          <form
            className="mt-7 rounded-[22px] p-5 grid gap-3 sm:grid-cols-2 max-w-[760px]" style={card}
            onSubmit={(e) => { e.preventDefault(); submit(); }}
          >
            <h2 className="sm:col-span-2 text-[17px] font-semibold m-0">{draft?.id ? "Edit commute" : items?.length ? "New commute" : "Add your first commute"}</h2>
            {(["from", "to"] as const).map((k) => (
              <div key={k} className={field} style={fieldStyle}>
                <StopInput label={k === "from" ? "From" : "To"} placeholder={k === "from" ? "From: stop or intersection" : "To: stop or intersection"} value={draft?.[k] ?? ""}
                  onChange={(v) => setDraft((d) => ({ ...(d ?? { name: "", from: "", to: "" }), [k]: v }))} />
              </div>
            ))}
            <div className={`${field} sm:col-span-2`} style={fieldStyle}>
              <input aria-label="Name (optional)" placeholder="Name, like Work (optional)" maxLength={60} value={draft?.name ?? ""}
                onChange={(e) => setDraft((d) => ({ ...(d ?? { from: "", to: "" }), name: e.target.value }))}
                className="w-full bg-transparent border-none outline-none text-white text-[16px] sm:text-[14px] placeholder:text-white/50" />
            </div>
            <div className="sm:col-span-2 flex gap-2.5">
              <button type="submit" disabled={!draft?.from.trim() || !draft?.to.trim()} className="px-5 h-[46px] rounded-xl text-[14px] font-semibold text-ink bg-white disabled:opacity-40">Save commute</button>
              {!!items?.length && <button type="button" onClick={() => setDraft(null)} className="px-5 h-[46px] rounded-xl text-[14px] font-semibold text-white/80 hover:bg-white/[.06]">Cancel</button>}
            </div>
          </form>
        )}

        <div className="mt-7 grid gap-[18px] grid-cols-1 lg:grid-cols-2 items-start">
          {items?.map((c) => (
            <CommuteCard key={`${c.id}|${c.from}|${c.to}`} c={c} onEdit={() => { setDraft(c); window.scrollTo({ top: 0 }); }} onDelete={() => save(items.filter((x) => x.id !== c.id))} />
          ))}
        </div>
      </div>
    </div>
  );
}

function CommuteCard({ c, onEdit, onDelete }: { c: Commute; onEdit: () => void; onDelete: () => void }) {
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from: c.from, to: c.to }) });
      const data: PlanResponse = await res.json();
      if (!res.ok || data.degraded) throw new Error("feed unavailable");
      if (!alive.current) return;
      setPlan(data);
      setFailed(false);
      setNow(Date.now());
    } catch {
      if (alive.current) setFailed(true);
    }
  }, [c.from, c.to]);
  usePoll(load, 30_000);

  const unknown = plan && (!plan.from ? c.from : !plan.to ? c.to : null);
  const msg = "px-[18px] py-6 text-[13.5px] text-white/60 leading-[1.5]";

  return (
    <section className="rounded-[22px] overflow-hidden" style={card}>
      <div className="flex items-start gap-3 p-[18px]" style={{ borderBottom: "1px solid rgba(255,255,255,.07)" }}>
        <div className="flex-1 min-w-0">
          <h2 className="text-[16px] font-semibold m-0 break-words">{c.name}</h2>
          <div className="flex items-center gap-1.5 mt-1 text-[12.5px] text-white/55">
            <span className="truncate">{plan?.from ?? c.from}</span><ArrowRight size={12} className="flex-none" /><span className="truncate">{plan?.to ?? c.to}</span>
          </div>
        </div>
        {confirming ? (
          <div className="flex gap-1.5 flex-none">
            <button onClick={onDelete} className="h-10 px-3 rounded-lg text-[13px] font-semibold text-white" style={{ background: "#B91C1C" }}>Delete</button>
            <button onClick={() => setConfirming(false)} className="h-10 px-3 rounded-lg text-[13px] font-semibold text-white/80 hover:bg-white/[.08]">Keep</button>
          </div>
        ) : (
          <div className="flex flex-none">
            <button onClick={onEdit} aria-label={`Edit ${c.name}`} className="w-10 h-10 rounded-lg flex items-center justify-center text-white/60 hover:bg-white/[.08] hover:text-white"><Pencil size={16} /></button>
            <button onClick={() => setConfirming(true)} aria-label={`Delete ${c.name}`} className="w-10 h-10 rounded-lg flex items-center justify-center text-white/60 hover:bg-white/[.08] hover:text-[#F87171]"><Trash2 size={16} /></button>
          </div>
        )}
      </div>
      {failed && <div className="flex items-center gap-2 px-[18px] pt-4 text-[12.5px] text-[#FBBF24]"><WifiOff size={14} />Live feed unavailable. Retrying.</div>}
      {!plan ? (
        !failed && <div className={`${msg} flex items-center gap-2`}><Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />Checking live trips…</div>
      ) : unknown ? (
        <div className={msg}>Couldn&rsquo;t find &ldquo;{unknown}&rdquo;. Edit this commute and pick a stop from the suggestions.</div>
      ) : plan.options.length ? (
        <PlanList options={plan.options.slice(0, 3)} now={now} />
      ) : (
        <div className={msg}>No direct bus or streetcar is predicted right now. This trip may need a transfer or the subway.</div>
      )}
    </section>
  );
}
