# TaskFlow – Team Project Tracker

[![CI](https://github.com/pavansrinivasmamidala/taskflow/actions/workflows/ci.yml/badge.svg)](https://github.com/pavansrinivasmamidala/taskflow/actions/workflows/ci.yml)
![Demo · synthetic data](https://img.shields.io/badge/demo-synthetic%20data-8A4FBF)
[![License: MIT](https://img.shields.io/badge/license-MIT-0B6E63)](LICENSE)

**Live demo:** <https://taskflow-flax-five.vercel.app> (deployed 2026-12-09; no database connected yet, see [Deploy](#deploy-vercel--neon))
**Future domain:** `https://taskflow.pavankumar.work` (DNS not set up yet)

TaskFlow is a demo team project tracker. It has Kanban boards with drag-and-drop and a keyboard alternative. Tasks carry an assignee, due date, priority, labels and comments. There is a sortable, filterable and paginated task table, a team dashboard, and an admin area for members and roles. The front end is an Angular 22 app (standalone components, RxJS stores, reactive forms, Angular Material + CDK). It talks to a Node/Express REST API in TypeScript, which runs as a Vercel function in the same project. Every visitor signs in as a demo admin or demo member and gets a private sandbox. The sandbox is seeded from a fixed seed of **synthetic data** and can be reset at any time.

![TaskFlow board for the "Website Relaunch" project, with To do, In progress, Review and Done columns](docs/screenshot-board.png)

<details>
<summary>Dashboard screenshot</summary>

![TaskFlow dashboard showing task totals, tasks by status, tasks by assignee, workload and the overdue list](docs/screenshot-dashboard.png)

</details>

## Features

| Area          | What it does                                                                                                                                                                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Boards**    | One Kanban board per project. Cards move between columns and within a column with **CDK drag-and-drop**. Moves are optimistic: the card moves at once and rolls back if the API refuses. **Keyboard alternative:** <kbd>Alt</kbd> + arrow keys on a focused card, or its _Move_ menu. Every move is announced through a live region. |
| **Tasks**     | A task detail **MatDialog** built on a **reactive form**: title, description, assignee, priority, start and due dates, labels (chips) and comments. Validation errors are listed in an error summary (`role="alert"`) and linked to the fields.                                                                                      |
| **All tasks** | A **MatTable** with **sort**, a **paginator** (10/25/50) and filters for text, project, status, assignee and priority.                                                                                                                                                                                                               |
| **Search**    | A global search box: **`debounceTime` → `distinctUntilChanged` → `switchMap`** against `GET /api/search`. Results appear in an autocomplete, with a polite status announcement.                                                                                                                                                      |
| **Dashboard** | Tasks by status, tasks by assignee, workload (open tasks weighted by priority) and an overdue list. Every chart has an accessible summary and a "Show as table" alternative.                                                                                                                                                         |
| **Admin**     | Admin-only (route guard **and** API check). Invite, edit and remove members; change roles. You can't demote yourself, and the two demo accounts are protected.                                                                                                                                                                       |
| **Roles**     | _Admin_ sees Team and roles, can delete projects and columns, and manage members. _Member_ never sees those controls. Going to `/admin` as a member shows a "no access" page.                                                                                                                                                        |
| **Demo data** | Each visitor gets a sandbox (id in the signed JWT plus an httpOnly cookie). It is seeded from seed `20261209`, can be reset from the user menu, and expires after 7 days. A **"Demo · synthetic data"** badge is always visible.                                                                                                     |
| **Theme**     | Material 3 light and dark themes with the TaskFlow palette (teal `#0B6E63`, violet `#8A4FBF`). Follows the system setting, or can be chosen manually. Text meets AA contrast.                                                                                                                                                        |

### How the resume bullets map to the code

| Claim                                                     | Where                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lazy-loaded feature areas, route guards, role-based views | [`app.routes.ts`](src/app/app.routes.ts) (`loadComponent` / `loadChildren` for auth, boards, tasks, dashboard and admin) · [`guards.ts`](src/app/core/auth/guards.ts) (functional `authGuard`, `guestGuard`, `roleGuard('admin')`)                                                                                                                                        |
| RxJS state and async data, shared services                | [`collection-store.ts`](src/app/core/data/collection-store.ts) (BehaviorSubject store) · [`board.store.ts`](src/app/features/boards/board.store.ts) (`switchMap` per project, optimistic move with rollback) · [`search.service.ts`](src/app/core/data/search.service.ts) (debounced `switchMap`, marble-tested) · [`auth.service.ts`](src/app/core/auth/auth.service.ts) |
| Reactive forms with custom validators                     | [`validators.ts`](src/app/shared/validators.ts): due date not in the past, title unique within the board, start ≤ due (cross-field), not blank · [`task-dialog.component.ts`](src/app/features/tasks/task-dialog.component.ts)                                                                                                                                            |
| HTTP interceptors                                         | [`auth.interceptor.ts`](src/app/core/http/auth.interceptor.ts) (Bearer token; on 401 clears the session and goes to login) · [`error.interceptor.ts`](src/app/core/http/error.interceptor.ts) (retries idempotent GETs once, shows a snackbar) · [`loading.interceptor.ts`](src/app/core/http/loading.interceptor.ts) (drives the global progress bar)                    |
| Angular Material and CDK                                  | [`all-tasks.page.ts`](src/app/features/tasks/all-tasks.page.ts) (MatTable + MatSort + MatPaginator) · [`board.page.html`](src/app/features/boards/board.page.html) (`cdkDropListGroup` / `cdkDropList` / `cdkDrag`) · dialogs, menus, autocomplete, chips and datepicker                                                                                                  |
| REST API                                                  | [`api/_src/app.ts`](api/_src/app.ts): Express 5, zod validation, consistent error JSON                                                                                                                                                                                                                                                                                    |
| Jest and Cypress                                          | 12 Jest suites in `src/**/*.spec.ts`, 4 in `api/__tests__/`, and 4 Cypress specs in `cypress/e2e/` with axe checks                                                                                                                                                                                                                                                        |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["Angular 22 SPA<br/>standalone + zoneless<br/>lazy feature routes"]
    Stores["RxJS stores<br/>(BehaviorSubject services)"]
    HTTP["HttpClient<br/>interceptors: loading → auth → error"]
    UI <--> Stores --> HTTP
  end

  subgraph Vercel["Vercel project 'taskflow'"]
    CDN["Static output<br/>dist/taskflow/browser<br/>SPA rewrite → index.html"]
    Fn["Function api/index.ts<br/>Express 5 + zod + JWT"]
    Svc["TaskflowService<br/>business rules"]
    Store{{"Store interface"}}
    Fn --> Svc --> Store
  end

  PG[("Neon Postgres<br/>DATABASE_URL")]
  Mem[("In-memory store<br/>fallback")]

  UI -- "GET /, /projects/…" --> CDN
  HTTP -- "/api/* (Bearer JWT + tf_sbx cookie)" --> Fn
  Store -- "PostgresStore" --> PG
  Store -- "MemoryStore" --> Mem
```

- **Front end** ([`src/app`](src/app)) is split into `core/` (auth, HTTP, data stores), `shared/` (validators, dialogs, small components), `layout/` (the shell) and `features/` (auth, boards, tasks, dashboard, admin, each lazy-loaded). The initial bundle is only the framework, the router and auth. Material, forms, icons and the snackbar all load lazily.
- **API** ([`api/`](api)): Vercel turns `api/index.ts` into one function. Files and folders that start with `_` are not functions. `vercel.json` rewrites `/api/*` to it, and Express routes the original URL. All business rules live in [`service.ts`](api/_src/service.ts) behind a `Store` interface. There are two implementations: [`MemoryStore`](api/_src/store/memory-store.ts) and [`PostgresStore`](api/_src/store/postgres-store.ts). The same API test suite runs against both, using PGlite (real Postgres compiled to WASM) for the second.
- **Sandboxes:** `POST /api/auth/demo` creates a sandbox, or reuses the one in the signed `tf_sbx` cookie, and returns a JWT with `{ sub, role, sbx }`. Every query is scoped by sandbox id. Sandboxes expire after 7 days and are purged when new ones are created.

### REST API

All routes are under `/api` and return JSON. Errors always look like `{ "error": { "code", "message", "details?" } }`, with codes `VALIDATION_ERROR` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409 and `CONFIG_ERROR` / `INTERNAL` 500.

| Resource  | Endpoints                                                                                                                                    |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Health    | `GET /health` (storage mode, whether it is persistent)                                                                                       |
| Auth      | `POST /auth/demo` `{ role: "admin" \| "member" }` · `GET /auth/me` · `POST /sandbox/reset`                                                   |
| Members   | `GET /members` · `POST /members`, `PATCH /members/:id`, `DELETE /members/:id` (admin)                                                        |
| Projects  | `GET /projects` · `POST /projects` · `GET/PATCH /projects/:id` · `DELETE /projects/:id` (admin) · `GET /projects/:id/board`                  |
| Columns   | `GET /columns` · `GET/POST /projects/:id/columns` · `PATCH /columns/:id` · `DELETE /columns/:id` (admin)                                     |
| Tasks     | `GET /tasks?projectId&assigneeId&columnId` · `POST /tasks` · `GET/PATCH/DELETE /tasks/:id` · `POST /tasks/:id/move` `{ columnId, position }` |
| Comments  | `GET/POST /tasks/:id/comments` · `DELETE /comments/:id` (author or admin)                                                                    |
| Search    | `GET /search?q&limit`                                                                                                                        |
| Dashboard | `GET /dashboard?today&projectId`                                                                                                             |

## Stack

- **Front end:** Angular 22.3 (standalone, zoneless, signals for local UI state, strict templates), TypeScript 6.0 `strict`, RxJS 7.8, Angular Material 22 (M3) and the CDK (drag-drop, a11y, layout).
- **API:** Node 24, Express 5, zod 4, jsonwebtoken, `pg` (Neon Postgres), and an in-memory fallback.
- **Testing:** Jest 30 + `jest-preset-angular` (app), Jest + ts-jest + supertest + PGlite (API), Cypress 15 + cypress-axe + axe-core (e2e and accessibility).
- **Tooling:** ESLint 10 (typescript-eslint and angular-eslint, including template accessibility rules), Prettier, GitHub Actions, Vercel.

## Run it locally

Requires Node 22 or later (CI uses Node 24, see `.nvmrc`).

```bash
npm ci
npm run dev          # API on :3000 (tsx watch) + ng serve on :4200 with an /api proxy
```

Open <http://localhost:4200> and choose **Continue as demo admin** or **Continue as demo member**. No database is needed: without `DATABASE_URL` the API uses the in-memory store, and data resets when the server restarts.

To run the production build behind the same Express server that Cypress uses:

```bash
npm run build
npm run serve:prod   # http://localhost:3000 (set PORT to change it)
```

### Environment variables

Copy [`.env.example`](.env.example). Real values live only in the Vercel project settings and are never committed.

| Variable                 | Needed                 | Purpose                                                                                                                                                  |
| ------------------------ | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `JWT_SECRET`             | **Production: yes**    | Signs the demo JWTs and the sandbox cookie. Locally a fixed dev secret is used. If it is missing in production, the API answers `500 CONFIG_ERROR`.      |
| `DATABASE_URL`           | Optional               | Neon/Postgres connection string. `POSTGRES_URL` also works. Without either, the in-memory store is used, and production shows a "not saved" banner.      |
| `CYPRESS_INSTALL_BINARY` | Optional (Vercel: `0`) | Skips the Cypress binary download during Vercel builds.                                                                                                  |
| `PORTFOLIO_URL`          | Optional (build time)  | Where the "Built by Pavan Kumar" link points. Read by `npm run build` ([`scripts/build.mjs`](scripts/build.mjs)). Defaults to `https://pavankumar.work`. |

### Database: migrations and seed

- **Migrations** are SQL embedded in [`api/_src/store/migrations.ts`](api/_src/store/migrations.ts). They are tracked in a `schema_migrations` table and applied under a Postgres advisory lock. The API applies pending migrations lazily on its first request. You can also run them yourself:
  ```bash
  DATABASE_URL=postgres://… npm run db:migrate
  ```
- **Seed:** [`api/_src/seed.ts`](api/_src/seed.ts) builds the demo data from seed `20261209` with a small deterministic PRNG. That gives 8 members (all `@example.com`), 3 projects, 12 columns, 33 tasks and their comments. Dates are relative to the day the sandbox is created, so "overdue" and "due soon" always mean something. Visitors are seeded automatically on sign-in. `npm run db:seed` prints a summary; with `DATABASE_URL` set it also writes and checks one sandbox.

## Tests and quality checks

```bash
npm run lint           # ESLint (TS + Angular templates, including accessibility rules)
npm run format:check   # Prettier
npm run typecheck      # app, specs, API and Cypress tsconfigs
npm test               # Jest: app (jest-preset-angular) + API (supertest, memory + PGlite)
npm run build          # production build with bundle budgets
npm run e2e            # needs `npm run build` first; serves it on :4300 and runs Cypress headless
npm run cy:open        # Cypress UI (start `PORT=4300 npm run serve:prod` first)
```

- **Unit tests (Jest)** cover the services, stores, guards, interceptors and validators, plus key components: the task dialog, task card, bar chart and login page. The search stream is marble-tested with `TestScheduler`.
- **API tests** run the whole REST surface against both stores: auth and roles, sandbox isolation and expiry, validation errors, conflicts, moves and renumbering, search and the dashboard.
- **E2E (Cypress)**: sign-in per role, and a member blocked from `/admin`; creating and editing a task, including validation errors; moving a card by drag-and-drop, with <kbd>Alt</kbd>+arrows, and with the Move menu; search; and sorting and filtering the table. Every page and dialog the tests visit is checked with **axe** (WCAG 2.0/2.1 A + AA + best practices).

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs Prettier, ESLint, typecheck, both Jest suites and the production build. A second job runs Cypress headless against that build.

## Accessibility

Target: **WCAG 2.1 AA**.

- **Keyboard:** everything works from the keyboard. There is a skip link. Focus moves to the page heading on navigation and back to the card after a move or after closing a dialog. Drag-and-drop has two keyboard alternatives: <kbd>Alt</kbd>+arrows and the Move menu. Both announce the result ("Moved … to Review, position 2 of 4").
- **Visible focus:** a 3px focus ring that keeps AA contrast in both themes.
- **Forms:** every field has a label. Errors are linked with `aria-describedby`. On submit, an error summary gets focus and links to each invalid field. Cross-field errors (start after due) mark both fields.
- **Structure:** landmarks (`header`, `nav`, `main`), one `h1` per page, `aria-current` in the navigation, and tables with real headers.
- **Charts** are `role="img"` with a text summary. Each one has a "Show as table" alternative.
- **Motion:** `prefers-reduced-motion` turns off animations and transitions, including Material's.
- **Colour:** AA contrast in light and dark themes. Priority and overdue states use text and icons as well as colour.

## Measurements

All figures were measured on **2026-12-09** with **Lighthouse 13.7.0** at its default mobile settings (simulated slow 4G, 4× CPU slowdown). Each run starts with a cold HTTP cache, and the board was measured signed in as the demo member. Each figure is the median of 5 runs, with the range in brackets.

**Live site** (<https://taskflow-flax-five.vercel.app>, Vercel, brotli, no database connected):

| Page                      | Performance (mobile) | Accessibility | FCP   | LCP       | CLS   |
| ------------------------- | -------------------- | ------------- | ----- | --------- | ----- |
| Login `/login`            | **99** (98–99)       | **100**       | 0.8 s | 2.2 s     | 0.03  |
| Board `/projects/prj_web` | **95** (91–96)       | **100**       | 0.8 s | 2.7–2.8 s | 0.059 |

**Local production server** (`npm run serve:prod`, gzip):

| Page                      | Performance (mobile) | Accessibility | FCP   | LCP       | CLS |
| ------------------------- | -------------------- | ------------- | ----- | --------- | --- |
| Login `/login`            | **96** (95–96)       | **100**       | 0.6 s | 2.6–2.8 s | 0   |
| Board `/projects/prj_web` | **90** (87–90)       | **100**       | 0.6 s | 3.4–3.7 s | 0   |

| Check                                  | Result (2026-12-09)                                                                                               |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| axe violations (Cypress + cypress-axe) | **0**, on every page and dialog visited by the e2e suite                                                          |
| Jest: Angular app                      | **80 tests** in 12 suites, all passing                                                                            |
| Jest: API                              | **85 tests** in 4 suites, all passing (in-memory store + PGlite Postgres)                                         |
| Cypress e2e                            | **16 tests** in 4 specs, all passing                                                                              |
| Initial bundle (`ng build`)            | **401.08 kB** raw / **106.03 kB** estimated transfer. Everything else is lazy.                                    |
| Cypress e2e against the live site      | 14–16 of 16 pass. Only write-then-reload steps fail intermittently, because there is no database yet (see below). |

**Performance notes:**

- On the live site both pages are above the ≥ 90 mobile target on every run. Locally, the board ranged from 87 to 90.
- The board's LCP waits for the lazy shell and board chunks plus two API calls. The main bundle is already just Angular, the router and auth; Material, forms, the search box (loaded when idle), icons and dialogs are all lazy. A static splash paints first.
- The small live CLS comes from the "no database" banner. It is shown only in production without a database and appears once `/api/health` answers. It goes away when Neon is connected.

## Deploy (Vercel + Neon)

[`vercel.json`](vercel.json) holds the build settings, the `/api/*` rewrite to the Express function, the SPA fallback and cache headers.

**Status on 2026-12-09:**

- Steps 1–3 are done. The Vercel project `taskflow` is linked to this repo, so pushes to `main` deploy to production.
- `JWT_SECRET`, `CYPRESS_INSTALL_BINARY` and `PORTFOLIO_URL` (the portfolio's current Vercel address, until `pavankumar.work` is live) are set for Production. Preview deployments need `JWT_SECRET` too if you use them.
- Once `pavankumar.work` serves the portfolio, delete `PORTFOLIO_URL` in Vercel and redeploy; the link then falls back to the default.
- Steps 4 and 5 are still to do.

> **Why the database matters on Vercel:** the in-memory store lives inside one function instance. Vercel can send consecutive requests to different instances. Each one then holds its own copy of a visitor's sandbox, so a move or a new task can seem to vanish on reload. Connecting Neon (step 4) fixes this.

To deploy from scratch:

1. **Import** `pavansrinivasmamidala/taskflow` in Vercel (_Add New… → Project_).
2. **Framework preset:** Angular. **Root directory:** `./`. **Install:** `npm ci`. **Build:** `npm run build`. **Output:** `dist/taskflow/browser`. These are already set in `vercel.json`. Node.js version: 24.x (Project Settings → General).
3. **Environment variables** (Production and Preview):
   - `JWT_SECRET`: a long random string, for example from `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
   - `CYPRESS_INSTALL_BINARY` = `0`.
   - `PORTFOLIO_URL` (optional): only while the portfolio isn't on `https://pavankumar.work` yet.
4. **Database (optional but recommended):** in the project, open _Storage → Marketplace → Neon_, create a database and connect it to the project. This sets `DATABASE_URL`. Redeploy. Migrations run on the first API request, or run `DATABASE_URL=… npm run db:migrate` from your machine. Without a database the app still runs on the in-memory store, and shows a banner saying changes can disappear.
5. **Custom domain:** add `taskflow.pavankumar.work` under _Settings → Domains_. Then create the DNS record Vercel shows, normally **`CNAME taskflow → cname.vercel-dns.com`**.
6. Check `https://<your-domain>/api/health`. It should report `"storage":"postgres","persistent":true`.

## License

[MIT](LICENSE) © 2026 Pavan Kumar. All names, emails and tasks in the demo are synthetic.
