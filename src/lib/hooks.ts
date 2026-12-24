"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertItem, AlertsResponse, ArrivalCard, ArrivalsResponse, DEMO_MSGS, VehiclesResponse } from "./data";

/** Runs `load` now and every `ms`, skipping ticks while the tab is hidden. */
export function usePoll(load: () => void, ms: number) {
  useEffect(() => {
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, ms);
    const onShow = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [load, ms]);
}

export type FeedStatus = "loading" | "ready" | "error";

export interface BoardView {
  id: string;
  badge: string;
  color: string;
  dest: string;
  dir: string;
  mins: string;
  unit: string;
  prog: string;
}

/** Live arrivals for one stop, counting down every second between polls. */
export function useTicker(stop = "Finch West Station"): { board: BoardView[]; status: FeedStatus } {
  const [arrivals, setArrivals] = useState<ArrivalCard[]>([]);
  const [status, setStatus] = useState<FeedStatus>("loading");
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/arrivals?stop=${encodeURIComponent(stop)}`, { cache: "no-store" });
      const data: ArrivalsResponse = await res.json();
      if (!res.ok || data.degraded) throw new Error("feed unavailable");
      setArrivals(data.arrivals);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [stop]);
  usePoll(load, 15_000);

  useEffect(() => {
    setNow(Date.now() / 1000);
    const id = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(id);
  }, []);

  const board = arrivals
    .filter((a) => a.at != null && a.at > now - 20)
    .slice(0, 4)
    .map((a) => {
      const secs = Math.max(0, a.at! - now);
      const due = secs <= 30;
      return {
        id: `${a.route}-${a.direction}`,
        badge: a.route,
        color: a.color,
        dest: a.routeName,
        dir: a.direction,
        mins: due ? "Due" : String(Math.ceil(secs / 60)),
        unit: due ? "now" : "min",
        prog: `${Math.max(4, 100 - (secs / 1200) * 100)}%`, // fills as it approaches
      };
    });
  return { board, status };
}

export interface BoardItem {
  id: string;
  badge: string;
  color: string;
  tcol: string;
  dest: string;
  sub: string;
}

/** Fleet totals plus the vehicles nearest downtown, for previews. */
export function useLiveBoard(): { items: BoardItem[]; counts: VehiclesResponse["counts"] | null; status: FeedStatus } {
  const [items, setItems] = useState<BoardItem[]>([]);
  const [counts, setCounts] = useState<VehiclesResponse["counts"] | null>(null);
  const [status, setStatus] = useState<FeedStatus>("loading");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/vehicles?limit=6", { cache: "no-store" });
      const data: VehiclesResponse = await res.json();
      if (!res.ok || data.degraded) throw new Error("feed unavailable");
      setItems(data.vehicles.map((v) => ({
        id: v.id, badge: v.label, color: v.color, tcol: v.tc, dest: v.line, sub: v.type === "streetcar" ? "Streetcar" : "Bus",
      })));
      setCounts(data.counts);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);
  usePoll(load, 15_000);
  return { items, counts, status };
}

export interface AlertsState {
  alerts: AlertItem[];
  status: "loading" | "ready" | "error";
  degraded: boolean;
  refreshing: boolean;
  refresh: () => void;
}

/** Polls /api/alerts (~15s), with a manual refresh, keeping the last real alerts on failure. */
export function useAlerts(): AlertsState {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [degraded, setDegraded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // `fresh` forces the server to re-scrape ttc.ca (used by the manual Refresh);
  // the background poll uses the short server cache.
  const load = useCallback(async (fresh = false) => {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/alerts${fresh ? "?fresh=1" : ""}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data: AlertsResponse = await res.json();
      if (data.degraded) throw new Error("feed unavailable");
      setAlerts(data.alerts);
      setStatus("ready");
      setDegraded(false);
    } catch {
      setStatus("error");
      setDegraded(true);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const poll = useCallback(() => { void load(); }, [load]);
  usePoll(poll, 30_000);

  return { alerts, status, degraded, refreshing, refresh: () => load(true) };
}

/** Auto-playing demo chat used on the home Ask Pulse card. */
export function useDemoChat() {
  const [step, setStep] = useState(2);

  useEffect(() => {
    const id = setInterval(() => {
      setStep((s) => (s >= 10 ? 0 : s + 1));
    }, 1700);
    return () => clearInterval(id);
  }, []);

  return DEMO_MSGS.slice(0, step).map((m) => ({
    text: m.text,
    isUser: m.role === "user",
    isBot: m.role === "bot",
  }));
}

/** Tracks whether the page has scrolled past a small threshold (for nav glass). */
export function useScrolled(threshold = 24): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const s = (window.scrollY || document.documentElement.scrollTop) > threshold;
      setScrolled((prev) => (prev !== s ? s : prev));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);
  return scrolled;
}
