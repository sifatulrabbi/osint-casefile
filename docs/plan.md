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

7. People at a domain, likely identity, and a simpler app. Planned in detail below.

## Milestone 7 plan

Goal: searching a company domain answers "who works there and who are they" on one page, and the app needs fewer pages and fewer decisions to get there.

### What the API gives for a domain (checked against sequesto.com, 2026-12-12)

- The quick lookups are thin: `GET /v1/breach?type=domain` returned 2 rows and `GET /v1/database-search?type=domain` 1 row. The deep breach search (a background job across sources b1, b2, b3, b5) returned 8 rows, and only it carried professional records with name, surname, job title, company, city, country and a profile link. For domains the deep search is the source that matters.
- Rows don't all have the same fields: `domain` and `_domain`; `name` alone or `name` + `surname`; `link` and `url`; `source_db` only on some rows; rows holding nothing but a `link`; extra `_kind` and `breach_date` on some. Some fields come back already redacted by the API, and some `email` values aren't email addresses at all.
- `GET /v1/email-osint` on a found email returns `results.api` (services the address is registered with), `results.breach` (breaches with a short note) and `results.register`, each entry `{name, website, status, type, extraData}`.
- This key reports `lookups_left_today: null`: it has no daily cap.
- There is no WHOIS, MX or email-format endpoint, so for a domain nobody has leaked, the honest answer is "nothing found".

### Design

- `src/targets/profile.ts`: one pure function that reads any leaked record into a `Profile` (emails, name, title, company, location, links, usernames, whether a password is exposed, source), using one table of field aliases (`name`+`surname`, `first_name`/`last_name`, `full_name`, `job_title`/`title`, `the_name_of_the_company`/`company`, `location` or `city`+`country`, `link`/`url`/`linkedin`, `source_db`). Emails count only if `detect` accepts them. Both features below read records through it, so a new field name is fixed in one place.
- `src/targets/people.ts`: `collectPeople(domain, sources)` groups profiles from every saved result for the domain into people, keyed by email, or by name when a record has no usable email. Each person lists every source that mentions them. Records with only a link are kept separately as "other mentions". Pure and tested against a synthetic fixture with the real shapes.
- `src/targets/identity.ts`: `likelyIdentity(email, sources)` merges names, titles, companies, locations and links from leaked records with the services and breaches from email OSINT, each value with the sources that support it. It is evidence, not a verified owner, and the UI says so.
- `src/targets/summary.ts`: one line per result for the folded view ("8 records from 4 sources", "registered with 2 services, in 1 breach"), falling back to "Answer received" for lookups without a summarizer.
- Batch pivot: the people table runs the quick email plan (email OSINT, breach search, stealer logs) for the selected emails through the existing `useStartRun`, without leaving the page, showing the cost first and asking the email OSINT purpose once for the batch. Each row shows not run / running / done with a one-line result and a link to the email's own page. Results save to history like any other run.
- Passwords stay out of these views: a person shows "password exposed", never the value.
- No new ports: all of this is pure functions over results we already fetch and save.

### UI changes

- Home: the search box with recent targets under it, replacing the History tab. `/history` keeps working for the full list and deleting.
- Search: two buttons instead of a checklist first. "Quick look" runs the default lookups; "Go deep" adds the background jobs. "Choose lookups" opens today's checklist. For domains the deep breach search becomes part of "Quick look", since it's where the people are.
- Target page: an "At a glance" section first. For a domain, the people table and other mentions. For an email, the likely identity box. For everything else, the key facts and leads. Below it, every result starts folded to its one-line summary and opens on click. Jobs for this target show inline with their progress.
- Navigation: Search (home) and a running-jobs indicator. Jobs and All lookups move behind an "Advanced" menu; their routes stay.

### Slices, in order

Each slice is test-first and works end to end before the next.

1. Synthetic fixtures (`breach_search_domain.json`, `email_osint.json`, fake names on `example.com`, real field shapes) and `profile.ts`.
2. `people.ts` and the people table on domain target pages, from results already saved. The deep breach search joins "Quick look" for domains.
3. Batch pivot from the people table.
4. `identity.ts` and the likely identity box on email target pages.
5. `summary.ts`, folded results and the "At a glance" layout.
6. Search presets, home with recent targets, the "Advanced" menu and inline jobs.
7. Browser check on sequesto.com: domain search, people table, batch pivot on the found emails, then the identity box on one of them.

## Open items

- Response shapes are unknown until we call the API with a key; milestone 2 records the fixtures.
- `email-osint` takes a `purpose` value (query or `X-Purpose` header); its accepted values need checking against a real call.
