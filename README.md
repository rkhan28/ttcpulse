# TTC Pulse

TTC Pulse brings Toronto vehicle positions, service alerts and stop predictions into one place, with an optional assistant for questions about a stop or route.

## Current features

- `/map`: every bus and streetcar the TTC is reporting, drawn as live icons. Tap one to track it, search a route or stop, or plan a direct ride.
- `/alerts`: TTC service alerts.
- `/ask`: optional server-side AI assistant using transit tools.
- `/routes`: saved commutes with the next direct rides from the live feed. Stored in the browser only.
- Installable to a phone home screen.

TTC subway vehicle tracking is not provided by the surface feed. Location requires browser permission. Predictions can be stale or unavailable; this app does not guarantee arrival times or an optimal route.

## Run locally

```bash
npm ci
cp .env.local.example .env.local
npm run dev
```

Open `http://localhost:3000`. The map and alerts do not need a paid API key. Ask Pulse requires an OpenAI key and Upstash Redis credentials for shared usage controls. Without an OpenAI key, it explains that it is unavailable. See the [setup guide](docs/SETUP.md) for exact credentials and deployment steps.

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run start
```

## Transit data

Public feed URLs are built in and can be overridden (see `.env.local.example`). The repository includes static route/stop JSON. Refresh it when needed with `npm run build:gtfs`; this command downloads external TTC data and needs network access.

There is no sample transit data. When a feed fails, API responses are empty with `degraded: true` and the interface says so. The server may serve its last real vehicle positions for up to five minutes; each keeps its own GPS report time. The only illustrative content is the example chat and decorative line art on the home page.

Trip planning covers direct rides only: no transfers, and no subway, because the TTC publishes no live subway feed. Between GPS reports a tracked vehicle is moved along its predicted stops in straight lines, so its exact position is an estimate.

The basemap is [OpenFreeMap](https://openfreemap.org) (no API key), rendered with MapLibre GL. Set `NEXT_PUBLIC_MAP_STYLE_URL` to use another MapLibre style. If the basemap cannot load, vehicles still draw on a plain background.

## Deployment

Import into Vercel using the Next.js preset and `npm run build`. Existing static JSON avoids depending on a GTFS download during every deployment. The public feed URLs are built in, so the map needs no environment variables. For Ask Pulse, configure the server-only OpenAI and Redis credentials, then redeploy. Shared limits admit 10 assistant requests per clock minute and 100 per UTC day; unavailable usage controls block paid calls. These limits are app-wide, not per-user or a dollar cap. See [setup](docs/SETUP.md) and [security](SECURITY.md).

## Structure

- `src/app/api/`: transit and assistant endpoints.
- `src/lib/request-security.ts` and `ask-budget.ts`: input validation and shared usage limits.
- `src/lib/gtfs.ts`: realtime feed handling and caching.
- `src/lib/ttc-alerts.ts`: alert extraction.
- `src/lib/gtfs-static.ts`: stop and route lookup.
- `src/components/map/`: map interface.
- `scripts/build-gtfs.mjs`: static data importer.

## Status

Personal project with live integrations and prototype areas. It is not affiliated with the TTC. External feed availability, deployed AI access controls, and end-to-end live-data behaviour need verification for each deployment.
