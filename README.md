# TradeMetrics

TradeMetrics is an installable, mobile-first personal trading journal that works offline.

- **Phase 1:** email/password sign-in, label settings, Excel import, JSON export.
- **Phase 2:** the calculation engine (`src/core/calc.ts`), dashboard with a period selector (`?p=2026-08`, `?p=2026`, `?p=all`), equity and drawdown chart, calendar, Analytics with seven breakdowns, and the full trade filter set.
- **Phase 3:** every screen reads a copy of the journal stored on the device (IndexedDB via Dexie). Trades are written to the device first and pushed through an outbox, so adding a trade works with no signal. Screenshots are compressed in the browser and uploaded when online. A Serwist service worker keeps the app shell available offline.
- **Phase 4:** tags, a pre-trade checklist, advisory tilt warnings (losses in a row, trades per day; limits in Settings), a process-versus-outcome table, weekly and monthly reviews with reflections and action items (stored on the device and synced), label reordering, and a ZIP backup (JSON, CSV and screenshots) that restores into an empty journal.
- **Design:** the UI follows `TradeMetrics UI.pdf` (Geist and Geist Mono, ink and lime design system).

## Set up the journal

1. Create a Supabase project. In SQL Editor run [0001_init.sql](supabase/migrations/0001_init.sql), then [0002_import.sql](supabase/migrations/0002_import.sql), then [0003_discipline.sql](supabase/migrations/0003_discipline.sql). Each is safe to run twice; apply the later ones even if the first was installed earlier. 0002 adds the transactional importer; 0003 adds tags, reviews, checklist items and tilt-warning limits. **The app needs all three: without 0003, sync reports "Sync is unavailable".**
2. Under Authentication, add your email/password user with Auto Confirm enabled. Turn off public sign-ups. Leave session time-boxing and inactivity timeout disabled.
3. Copy .env.example to .env.local and populate NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY with the project URL and publishable or anon key.
4. With Node.js 22.16 or later, run npm ci, then npm run dev. Open http://localhost:3000 and sign in.
5. Open Settings → Import from Excel and select the .xlsx workbook. The importer reads the Trade Log sheet, reports incomplete rows, and previews the valid trades before saving. A duplicate matches on date, normalized symbol, direction, and result. Retrying an import skips matching active trades.
6. To deploy, import the Git repository into Vercel and set the same two public environment variables. Vercel schedules /api/keepalive daily at 06:17 UTC. Use HTTPS on the phone. On iPhone, open Share → Add to Home Screen, launch the installed app and sign in inside it. On Android, use the browser’s install option.

## Work locally

| Command | Purpose |
| --- | --- |
| npm run dev | Start the development server |
| npm run lint | Type-check the project |
| npm test | Run the engine, import, period, filter and offline sync tests |
| npm run build | Produce the optimized application |
| npm start | Serve the production build and test the service worker |

## How data flows

- **Reads:** pages are client shells. They read the device database (`src/lib/offline`), and every number comes from `src/core/calc.ts`.
- **Writes:** a trade is validated with Zod and written to the device together with an outbox entry, in one transaction. It shows immediately, then is pushed to `POST /api/sync` as an upsert on its id, so retries never duplicate. Failed pushes retry after 5 s, 30 s, then every 5 minutes.
- **Pull:** `GET /api/sync?since=` returns rows changed since the stored cursor, deletions included. A trade with an unsynced local change is never overwritten.
- **Screenshots:** uploaded through `POST /api/screenshots` to `<user>/<trade>/<slot>.webp` (`.jpg` where the browser cannot encode WebP). They are viewed through `GET /api/screenshots`, which redirects to a one-hour signed URL.
- **Sessions:** the session stays in HTTP-only cookies, so the browser never holds Supabase tokens. That is why sync goes through these server routes, which use the signed-in user's session with RLS and never the service-role key.
- **Sign-out:** clears the device copy, and warns first when changes have not synced.
- **Service worker:** precaches the build assets and `/offline`. It keeps the last good HTML shell of each app page; the shells contain no journal data. It never caches `/api/`, and it never caches a redirect to `/login`.
- **Cross-check:** `dashboard_kpis` remains in the database only as a cross-check ([phase2.sql](supabase/tests/phase2.sql)).

## Phase 4 acceptance checks

- `npm test` covers every warning rule (`src/core/warnings.test.ts`), tags and process versus outcome in the engine, reviews syncing once through the outbox and restoring from the cloud, and the ZIP backup: it round-trips through the ZIP, restores into an empty device with the same KPIs (11 trades, +1.50%) and screenshots, and a second restore adds nothing.
- Run [phase4.sql](supabase/tests/phase4.sql) in SQL Editor (two test users, after 0003). It checks that a retried review upsert does not duplicate, the tag and tilt limits, and that the second user cannot read or change the first user's reviews, checklist items or tagged trades. All writes roll back.
- By hand: Settings → Download backup (ZIP), then on an empty project Import → Restore a ZIP backup. The dashboard shows the same figures.

## Phase 3 acceptance checks

- `npm test` covers the outbox:
  - backoff of 5 s, 30 s, then 5 minutes
  - a lost response retried without a duplicate
  - an edit made during a push being kept
  - a rejected trade marked failed with its reason
  - soft delete and undo
  - a screenshot uploading after its trade
  - a stopped session
  - a full restore into an empty device
  - pending rows surviving a pull
  - another user's sign-in clearing the device
- On a phone:
  1. Open the app online once.
  2. Turn on airplane mode.
  3. Add a trade, then reopen the dashboard.
  4. Turn airplane mode off. The pill changes from "Offline · 1 pending" to "Synced", and the trade appears once in Supabase.
  5. Add a screenshot offline and confirm it uploads after reconnecting.
  6. Clear site data and reload: everything comes back from the cloud.

## Phase 2 acceptance checks

- `npm test` asserts every value in AGENTS.md Section 4 for All-time and August 2026, the calendar, weekly and monthly totals and the breakdowns.
- With one test user in a test Supabase project, run [phase2.sql](supabase/tests/phase2.sql) in SQL Editor. It loads the fixture (dated 1990 so it cannot mix with real trades), checks that `dashboard_kpis` returns the same values, and rolls back.
- Import the workbook, open `/?p=2026-08` and `/?p=all`, and compare the tiles with the Expected values table. Check the calendar and charts at 360 px width in light and dark mode.

## Phase 1 acceptance checks

- With two test users in a test Supabase project, run [phase1.sql](supabase/tests/phase1.sql) in SQL Editor after applying both migrations. The script switches to the authenticated role, imports eleven results, checks +1.50%, retries the import, checks that the other user cannot read those trades or attach the first user’s setup, then rolls back its writes.
- Open /trades while signed out and verify the redirect to /login. Sign in, close the browser, reopen it, and visit /trades again. Add, edit, delete and undo a trade.
- In an empty journal import the original workbook twice. Expect eleven trades and +1.50% after the first import and zero new trades after the second.
- Open the production site on a phone, install it, and check the Add trade shortcut. After the first online visit, disconnect and navigate to see the offline fallback.

### Local verification

Type checking, all 12 Vitest cases and the production build passed. An isolated PostgreSQL runtime with Supabase role, Auth and Storage stubs applied both migrations twice and passed the import and two-user SQL check. Production Chromium checks covered signed-out redirects, security headers, manifest and icon dimensions, 360 px light and dark login, installability and offline navigation after stopping the server.

Hosted sign-in and session persistence, the original workbook file, physical phone installation and timed trade entry still need a configured project and device. The local tests used the documented workbook values. The importer is the only additional database function used by the Phase 1 UI beyond the dashboard and keepalive functions.
