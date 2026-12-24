// Shared types and static copy. There is deliberately no sample transit data in
// this app: when a feed is down the UI says so instead of showing fake vehicles.

export type Mode = "subway" | "bus" | "streetcar";

export interface Vehicle {
  id: string;
  type: Mode;
  label: string;
  color: string;
  tc: string; // text color
  lat: number; // geographic position
  lng: number;
  bearing?: number; // heading in degrees (0 = north)
  line: string;
  ts?: number; // unix seconds of the GPS report, when the feed includes it
  routeId?: string; // GTFS route_id (for joining to static data)
  tripId?: string; // GTFS-RT trip_id — resolves the live path via /api/trip
  speed?: number; // metres/second, when the feed reports it
  occupancy?: string; // rider-friendly label, e.g. "Many seats"
}

// One upcoming stop on a live trip, used to draw the path and animate the
// vehicle gliding forward between stops in real time ("future buses moving").
export interface TripStop {
  seq: number;
  stopId: string;
  name: string;
  lat: number;
  lng: number;
  time: number; // predicted unix seconds at this stop
  eta: string; // "Due" / "3 min"
  passed: boolean; // already behind the vehicle's current sequence
}

// Full live detail for a single trip: route metadata + the ordered stop path.
export interface TripDetail {
  tripId: string;
  route: string; // short label, e.g. "504"
  routeName: string; // long name / line
  type: Mode;
  color: string;
  tc: string;
  dest: string; // final stop / headsign
  stops: TripStop[];
  degraded: boolean;
  updated: string;
}

export interface AlertItem {
  id: string;
  sev: "major" | "minor" | "info";
  mode: Mode;
  color: string;
  title: string;
  routes: string;
  desc: string;
  updated: string;
  url?: string; // link to the official TTC advisory, when available
  kind?: "alert" | "accessibility" | "service-change"; // source category on ttc.ca
}

export interface ArrivalCard {
  route: string;
  routeName: string;
  stop: string;
  direction: string;
  next: string;
  then: string;
  updated: string;
  status: string;
  color: string;
  at?: number; // predicted unix seconds of the next arrival, for live countdowns
}

// A one-seat ride that is on the road (or predicted) right now.
export interface PlanOption {
  tripId: string;
  route: string;
  routeName: string;
  type: Mode;
  color: string;
  tc: string;
  board: { name: string; lat: number; lng: number; time: number };
  alight: { name: string; lat: number; lng: number; time: number };
  walkToMin: number;
  walkFromMin: number;
  stops: number;
  arrive: number; // unix seconds at the destination, final walk included
}

export interface PlanResponse {
  from: string | null;
  to: string | null;
  options: PlanOption[];
  degraded: boolean;
  updated: string;
}

export interface ChatMsg {
  role: "user" | "assistant";
  text: string;
  card?: ArrivalCard; // legacy single card
  cards?: ArrivalCard[]; // one card per route/vehicle the answer is about
}

// API response envelopes. `degraded` is true when the live feed could not be
// read; the payload is then empty, never sample data.
export interface VehiclesResponse {
  vehicles: Vehicle[];
  counts: { bus: number; streetcar: number }; // whole fleet, even when limited
  degraded: boolean;
  updated: string;
}

export interface AlertsResponse {
  alerts: AlertItem[];
  degraded: boolean;
  updated: string;
}

export interface ArrivalsResponse {
  stop: string;
  arrivals: ArrivalCard[];
  degraded: boolean;
  updated: string;
}

export interface TripResponse {
  trip: TripDetail | null;
  degraded: boolean;
  updated: string;
}

export const PROMPTS = [
  "When's my next ride?",
  "Any delays right now?",
  "What's nearby?",
  "Plan a trip",
  "How's my commute?",
];

export const DEMO_MSGS: { role: "user" | "bot"; text: string }[] = [
  { role: "user", text: "When's the next 939 home?" },
  { role: "bot", text: "The 939 Finch Express arrives in 4 min, then 11 and 18." },
  { role: "user", text: "Is Line 1 delayed?" },
  { role: "bot", text: "Line 1 is running normally — no major delays right now." },
  { role: "user", text: "Streetcars near King & Bathurst?" },
  { role: "bot", text: "The 504 King is 3 min away, westbound." },
  { role: "user", text: "How's my commute home tonight?" },
  { role: "bot", text: "About 38 min — normal for now. Leave in 6 to be safe." },
  { role: "user", text: "Any alerts near Finch West?" },
  { role: "bot", text: "One: Line 2 has minor delays near Broadview." },
];

export const FAQ = [
  { q: "Can I see TTC vehicles live?", a: "Yes. TTC Pulse shows every bus and streetcar the TTC is reporting. The TTC does not publish live subway train positions, so those are not shown." },
  { q: "Can I ask when my bus is coming?", a: "Yes. Ask Pulse uses route, stop, and arrival data to answer natural commute questions." },
  { q: "Do I need to know stop IDs?", a: "No. The app asks for normal stop or station names, never numeric GTFS stop IDs." },
  { q: "Does it show service alerts?", a: "Yes. TTC Pulse includes alerts and disruptions so you can understand what is affecting your route." },
  { q: "Can I save my usual commute?", a: "Yes. Save a From and To on the Routes page and it shows the next direct buses and streetcars for that trip. Commutes are stored in your browser only." },
  { q: "Is this only a map?", a: "No. It combines a live map, arrival predictions, alerts, saved routes, and an AI assistant." },
];

