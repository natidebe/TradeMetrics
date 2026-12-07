# TradeMetrics

TradeMetrics is an installable, mobile-first personal trading journal. Phase 1 includes email/password sign-in, trade entry and editing, soft deletion with a ten-second Undo, a paginated trade log with symbol search, label settings, Excel import, all-time dashboard tiles, and JSON export. The offline page explains how to reconnect. Offline trade entry is scheduled for Phase 3.

## Set up the journal

1. Create a Supabase project. In SQL Editor run [0001_init.sql](supabase/migrations/0001_init.sql), then [0002_import.sql](supabase/migrations/0002_import.sql). Apply the second migration even if the first was already installed. It provides the transactional importer and limits execution of the internal seed function.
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
| npm test | Run the import and trade validation tests |
| npm run build | Produce the optimized application |
| npm start | Serve the production build and test the service worker |

The database enforces user isolation. All journal reads and writes use the signed-in user’s session. Phase 1 uses the dashboard_kpis SQL function for the dashboard and the shared outcome function for the form. The service worker caches static assets and the public offline fallback. Settings → Export JSON downloads the profile, accounts, all lookup labels (including archived labels) and active trades.

## Phase 1 acceptance checks

- With two test users in a test Supabase project, run [phase1.sql](supabase/tests/phase1.sql) in SQL Editor after applying both migrations. The script switches to the authenticated role, imports eleven results, checks +1.50%, retries the import, checks that the other user cannot read those trades or attach the first user’s setup, then rolls back its writes.
- Open /trades while signed out and verify the redirect to /login. Sign in, close the browser, reopen it, and visit /trades again. Add, edit, delete and undo a trade.
- In an empty journal import the original workbook twice. Expect eleven trades and +1.50% after the first import and zero new trades after the second.
- Open the production site on a phone, install it, and check the Add trade shortcut. After the first online visit, disconnect and navigate to see the offline fallback.

### Local verification

Type checking, all 12 Vitest cases and the production build passed. An isolated PostgreSQL runtime with Supabase role, Auth and Storage stubs applied both migrations twice and passed the import and two-user SQL check. Production Chromium checks covered signed-out redirects, security headers, manifest and icon dimensions, 360 px light and dark login, installability and offline navigation after stopping the server.

Hosted sign-in and session persistence, the original workbook file, physical phone installation and timed trade entry still need a configured project and device. The local tests used the documented workbook values. The importer is the only additional database function used by the Phase 1 UI beyond the dashboard and keepalive functions.
