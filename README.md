# Firecheck

**Mobile-first, offline-first fire safety equipment inspections.** Facility inspectors walk the building
once a month with a phone, often in stairwells, plant rooms and basements with no signal, and tick a
short **checklist per equipment type**: extinguishers, hose reels and fire blankets. Firecheck tracks
each item's **annual service**, **pressure test** and **end of life**, raises **defects** from failed
answers, takes equipment **out of service** when a critical item fails, and shows **site compliance**
by floor.

![stack](https://img.shields.io/badge/stack-TypeScript%20·%20React%20·%20Node.js%20·%20MariaDB-dc2626)
![pwa](https://img.shields.io/badge/PWA-mobile--first%20·%20offline-fb923c)
![license](https://img.shields.io/badge/license-MIT-blue)

## Features

### Round
* Progress for the month and everything still to check, in walking order by location code.
* Open any item by typing its tag number (e.g. the number printed on the tag).

### Monthly check
* Yes / No checklist per type: in place, access, signage, damage, pin and seal, gauge in the green,
  CO2 horn, hose condition, blanket tabs...
* Every question must be answered; any "no" fails the check and raises a defect; a "no" on a
  **critical** question takes the item **out of service**.

### Equipment
* Register by tag, location code (`B1/F2/STAIR_N`), type, size and manufacture date.
* Due dates: monthly check, annual service, pressure test (5 years, CO2 10 years, none for blankets) and
  end of life (20 years for extinguishers, 25 for hose reels, 7 for blankets).
* Status is the most serious of: out of service, end of life, test due, service due, check due, OK.
* Technicians record services and pressure tests (a test includes the service) and retire items.

### Defects
* Open defects, critical first. **Repaired** closes one defect; **Replaced** closes all of the item's
  defects and resets its dates. The item returns to service when no critical defect is left.

### Compliance
* Percentage of active equipment fully in order, counts per status and compliance per floor.
* Online report: `GET /api/reports/compliance` per site.

## Roles and scope

| Role | Can |
| --- | --- |
| `INSPECTOR` | record monthly checks |
| `TECHNICIAN` | register equipment, resolve defects, record services and tests, retire |

The device **sync scope** is a list of site codes (`SITE_01`). Locations are building / floor / point
codes: **no street addresses, names or phone numbers** are stored.

## Domain commands

| Command | Rules enforced server-side |
| --- | --- |
| `asset.register` | `TECHNICIAN`, site in scope, unique tag, manufacture date not in the future |
| `check.record` | `INSPECTOR`, active asset, every question answered, defects raised once per item, out of service on critical failures |
| `defect.resolve` | `TECHNICIAN`, open defect, replacement date; back in service with no critical defect open |
| `service.record` | `TECHNICIAN`, within the asset life, no pressure test for blankets |
| `asset.retire` | `TECHNICIAN`, with a reason |

## Data model (MariaDB)

| Table | Purpose |
| --- | --- |
| `assets` | tag, site, location code, type, size, manufacture, last check / service / test, out of service, retired |
| `checks` | monthly checks with answers (JSON), result and inspector |
| `defects` | failed items, critical flag, resolution |
| `services` | annual services and pressure tests |
| `sync_mutations`, `sync_change_log` | exactly-once command log and the change feed devices pull |

## Architecture

```
apps/
  web/      React 18 + Vite PWA (TypeScript). Dexie (IndexedDB) holds every synced row and the outbox.
  server/   Node.js 20 + Express API (TypeScript). MariaDB through the official `mariadb` driver.
packages/
  shared/   Domain rules, validation schemas (zod) and money helpers used by both sides, with unit tests.
```

### Offline-first sync

1. **Every write is a command.** The app never edits server rows directly. It writes an optimistic
   local row (flagged *pending sync*) and appends a command with a client-generated `mutationId` to an
   IndexedDB **outbox**, in the same local transaction.
2. **Push.** When the device is online the outbox is sent in order to `POST /api/sync/push`. Each
   command runs in its own MariaDB transaction and is recorded in `sync_mutations`, so a replayed
   command returns its first result: commands are applied **exactly once**.
3. **Validate on the server.** Business rules are enforced against authoritative data. A broken rule
   rejects the command; the device shows it under *Sync issues* where it can be retried or discarded
   (discarding also removes the optimistic row).
4. **Pull.** Applied commands append row snapshots to `sync_change_log`. Devices pull them incrementally
   by sequence number (`GET /api/sync/pull?since=`), filtered by the device's **sync scope**.
5. **Background loop.** Sync runs on start, when the network returns, when the app becomes visible and
   every 15 seconds, with exponential back-off on failure. The service worker caches the app shell only;
   API data never goes through the HTTP cache.

Reports marked *online* in the app are computed by the server and need a connection; every other
screen reads IndexedDB and works offline.

## Getting started

Requirements: **Node.js 20.11+** and **MariaDB 10.6+** running locally or on your network. No Docker needed.

```bash
npm install
cp apps/server/.env.example apps/server/.env   # then replace every CAPITALISED placeholder
npm run db:migrate                              # creates the database and applies migrations/
npm run db:seed                                 # optional demo reference data (codes only)
npm run dev                                     # API on :4000, PWA on :5173 (proxied /api)
```

Open `http://localhost:5173`, then use **Settings** to choose the operator code, roles and sync scope
of this device. Install the app from the browser menu to use it as a standalone PWA.

| Script | What it does |
| --- | --- |
| `npm run dev` | API (tsx watch) and web (Vite) together |
| `npm run build` | Production build of the API (`apps/server/dist`) and the PWA (`apps/web/dist`) |
| `npm run typecheck` | Strict TypeScript check of every workspace |
| `npm test` | Unit tests of the shared domain rules (Vitest) |
| `npm run db:migrate` / `db:seed` | Apply SQL migrations / load demo reference data |

## Configuration

All configuration lives in `apps/server/.env` (see `.env.example`). Every value in the example is a
`CAPITALISED_PLACEHOLDER`; nothing real is committed.

| Variable | Meaning |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MariaDB connection |
| `CORS_ORIGIN` | Comma separated list of allowed browser origins |
| `ORG_NAME`, `ORG_CONTACT` | Placeholders printed on documents |

## Security and privacy

* **No personal data.** People, sites and counterparties are identified by opaque codes
  (`USER_001`, `SITE_001`…). Names, addresses, phone numbers and e-mails are deliberately not modelled;
  labels in the seed are `CAPITALISED_PLACEHOLDERS`.
* **No passwords or API keys.** The API expects an identity-aware proxy (OIDC, mTLS…) in front of it
  that injects verified `X-Actor-Id`, `X-Actor-Roles` and `X-Sync-Scope` headers. The headers set by the
  Settings screen are for local development only. Never expose the API directly.
* Every command is validated with zod and by server-side rules, runs in a transaction, and is
  audit-logged with actor, device and result in `sync_mutations`.

## License

[MIT](LICENSE): free to use, modify and distribute.
