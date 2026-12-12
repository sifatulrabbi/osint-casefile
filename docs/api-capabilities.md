# OSINT API capabilities

Source: Swagger docs at https://osint.campusbuddies.xyz/docs/ ("My OSINT API" v1.0, explored 2026-12-12). The raw `openapi.json` needs a logged-in browser session; a plain `curl` returns `{"detail":"Login required"}`.

## Cross-cutting rules

- Auth: `X-API-KEY` header (or `Authorization: Bearer <key>`). The docs say the key must stay on a server, never in a website, so the webapp needs a backend proxy.
- Quota: each successful lookup counts once per day, resetting 00:00 UTC. Failed lookups, job polling and `/v1/me` are free. Successful answers carry `_meta.lookups_left_today` and `X-Quota-Remaining`.
- Rate limit: per-second, from `GET /v1/me`. Over it: `429` with `Retry-After`.
- Async jobs: deep breach search (`POST` → `202` + poll path, poll every few seconds until `completed`) and footprint (create → `task_id`, poll ~1/s while `running|queued|pending|processing|started`). Only the key that started a job can poll it.
- Errors: `{"error","message","request_id"}`. 400 `bad_request`, 401 `api_key_required`, 403 `invalid_api_key` / `endpoint_not_allowed` / `module_unavailable`, 404 `unknown_endpoint` / `job_not_found` / `not_found`, 424 `source_unavailable`, 429 rate limit.

## Endpoints (36)

### Account
- `GET /v1/me` quota and limits
- `GET /v1/endpoints` endpoints this key may use

### Breach & leaks
- `GET /v1/breach` `query*`, `type` = email/username/password/name/domain/ip/hash/phone
- `POST /v1/breach/search` deep search across every source, body `{query*, type}`; `GET /v1/breach/search/{job_id}` to poll
- `GET /v1/database-search` stealer-log and combo-list collections, `query*`, `type` = email/domain
- `GET /v1/discord` leaked Discord account records, `query*`

### People & contact
- `GET /v1/email-osint` where an e-mail is registered and which breaches it is in, `query*`, `purpose` (also `X-Purpose` header)
- `GET /v1/phone-osint` carrier, line type, country, linked accounts, risk score, `query*`
- `GET /v1/footprint/create-task` which of 100+ platforms an e-mail/username is on, `query*`, `type` = email/username; `GET /v1/footprint/get-task` `id*`

### Network
- `GET /v1/ip` open ports, services, location, network of an IP
- `GET /v1/dns-resolver` hostname → IPs

### Social & gaming
- Profiles by `username*`: `github-lookup`, `reddit`, `twitch`, `steam-lookup`, `xbox-lookup`, `minecraft-lookup-v2`
- `GET /v1/twitter-osint` X profile, recent posts, summary, `query*`
- `GET /v1/tiktok-resolver` / `GET /v1/instagram-resolver` who shared a link, `link*`
- `GET /v1/roblox` Discord accounts linked to a Roblox account; `GET /v1/discord-to-roblox` the reverse
- `GET /v1/minecraft` profile, name history, leaked records, `type` = username/uuid/email/ip
- `GET /v1/chess-osint` Chess.com profile, ratings, clubs, leaked records
- `GET /v1/gta/players` and `GET /v1/gta/spotted` GTA Online players / sightings, `type` = name/rid

### Vehicles
- `GET /v1/vin` `type` = decode/batch/wmi/makes/manufacturers/variables/canadian, plus `query`, `model_year`, `extended`, `search_type`, `year`, `make`, `model`

### Machine viewer (stealer logs)
- `GET /v1/machine_viewer/stats`, `GET /v1/machine_viewer/search` `query*`
- `GET /v1/machine_viewer/machines/{machine_id}/info`, `/files/treeview`, `/download` (zip)
- `GET /v1/machine_viewer/files/{file_id}/info` (content as text), `/download`
