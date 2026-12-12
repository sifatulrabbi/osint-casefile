# OSINT webapp plan

A personal webapp, used only by Sifatul (localhost or over Tailscale), for the OSINT API described in [api-capabilities.md](api-capabilities.md).

## Decisions

- Stack: Bun (package manager, scripts, `bun test`), Vite, React, TypeScript.
- No backend of our own. The API rejects browser cross-origin calls (CORS preflight answers `405`), and the key must not reach the browser anyway because almost all API data is attacker-written text. The Vite proxy (`server.proxy` and `preview.proxy`) forwards `/api/*` to `https://osint.campusbuddies.xyz/*` and injects `X-API-KEY` from `OSINT_API_KEY` in `.env`. The variable has no `VITE_` prefix, so Vite never bundles it.
- Remote access: Tailscale is already running; the app does not configure it. Vite binds to `localhost` by default and to whatever `--host` is given on the command line.
- The key is rate limited to 1 request/second (`rate_limit_per_second` from `GET /v1/me`) and currently has no daily cap (`daily_limit: null`). The client queues requests to stay under the rate limit.
- v1 scope: single search box, target page, background jobs and quota bar, history and export. Stealer-log data is search-only: `database-search` results appear as a list; no machine viewer, no file preview, no downloads.
- Rendering rule: every API value is rendered as text. No `dangerouslySetInnerHTML`; links are rendered only for `http`/`https` URLs.

## Architecture

Pure core, adapters at the real boundaries (HTTP, clock, storage), React on top.

```
src/
  api/        client.ts (typed request, error + quota parsing), endpoints.ts (catalog), poll.ts (job poller)
  search/     detect.ts (input → kinds), plan.ts (kinds + allowed endpoints → lookups)
  history/    store.ts (HistoryStore port, entry builders), indexeddb.ts (the one adapter)
  export/     export.ts (per-lookup CSV, per-target JSON and CSV, file names)
  ui/         routes, result cards, quota bar, jobs panel
```

- `api/client.ts` takes an injected `fetch`. Returns `{ok: true, data, lookupsLeft}` or `{ok: false, error, message, requestId, retryAfter?}`. Respects `429` and `Retry-After`.
- `api/endpoints.ts` is the single source of truth: id, path, group, params, which input kinds it accepts, whether it is a job. The search planner and the UI both read it.
- `api/poll.ts` is one poller for both job types with an injected `sleep`. Deep breach search: every 3 s until `completed`. Footprint: every 1 s while `running|queued|pending|processing|started`.
- `search/detect.ts` classifies input as email, phone, ip, domain, vin, hash, tiktok/instagram link, Roblox/Discord id, or username (fallback). Ambiguous input returns several kinds and the user picks.
- `search/plan.ts` intersects the planned lookups with `GET /v1/endpoints`, so endpoints the key can't use never show up. The UI shows the plan and its quota cost ("6 lookups, 194 left today") before anything runs; the user can untick lookups.
- TanStack Query caches and dedupes requests, so a re-render or double click never spends quota twice. History persists every successful answer in IndexedDB as soon as it arrives (lookups when they return, background jobs through the job store's `onDone`), keyed by target, lookup and params. Opening a target page seeds the query cache from history, so reopening spends nothing. Failed answers are not saved.
- CSV export flattens nested fields into dotted columns, takes the record list out of wrapped answers, and prefixes text starting with `=`, `+`, `-` or `@` with `'` so spreadsheets don't run API-supplied text as formulas.
- Result cards: purpose-built cards for the common shapes (profile, breach list, phone, IP); a collapsible JSON tree for everything else, so every endpoint is usable on day one.

## Testing

- `bun test` for the pure core: detect, plan, client (fake fetch: success, every documented error, 429), poller (fake sleep), CSV export, the IndexedDB history store (against `fake-indexeddb`, also used by the UI tests).
- Contract fixtures in `src/api/fixtures/`: recorded real responses, so rendering is tested against real shapes. Only public, non-personal targets are recorded (GitHub `torvalds`, `1.1.1.1`, `example.com`, a sample VIN, `test@example.com`). Leaked credentials are never stored: the breach fixture keeps its structure with 3 placeholder rows. Request IDs are blanked. Record with `curl -o file`, not by piping through `echo` (zsh's `echo` turns `\n` in JSON into real newlines).
- A few component tests (React Testing Library) for the search → plan → results flow and for text-only rendering of hostile strings.

## Milestones

Each milestone works end to end before the next starts.

1. Scaffold + proxy + quota bar: Bun/Vite/React/TS, `.env`, proxy with key injection, `GET /v1/me` drives the quota bar. Proves the key path.
2. Client, catalog and single lookup: typed client and error display, endpoint catalog, a "run any endpoint" page with the generic JSON card.
3. Search box: detection, plan preview with cost, parallel lookups, result cards.
4. Background jobs: deep breach search and footprint with progress in a jobs panel.
5. Target page: everything about one email/username in one view, linking each finding to the next lookup.
6. History and export: IndexedDB history, JSON/CSV export per lookup and per target.

## Open items

- Response shapes are unknown until we call the API with a key; milestone 2 records the fixtures.
- `email-osint` takes a `purpose` value (query or `X-Purpose` header); its accepted values need checking against a real call.
