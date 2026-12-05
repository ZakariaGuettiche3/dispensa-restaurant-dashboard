# Dispensa project context

## Scope and evidence

This describes the repository working tree inspected on 2026-12-01 and the follow-up database verification on 2026-12-02. It is based on source, package manifests and lockfiles, SQL migrations, and the seed script; README claims were checked against implementation. The connected local development PostgreSQL database was identified read-only before an additive ingredient migration was applied. No `.env` contents or secret values are recorded here.

The working tree contains multiple generations of the application:

- The repository's tracked root entry is `index.html` -> `app.js` -> `style.css`. `app.js` is a generated/minified 431 KB React bundle; its source is not present at the root.
- The current source layout is `front/` (React source and a separate `front/dist/`) plus `backend/` (Express/TypeScript/PostgreSQL). At inspection time these directories and their dependencies were untracked; the tracked ZIP `Dispensa_React_Frontend.zip` was deleted. The tracked root README describes an older frontend-only state. Treat Git status as important before changing or cleaning anything.
- Root `index.html` does not load `front/` or call the backend. The frontend build and backend are separate packages; there is no root package manifest or composed frontend/API deployment.

## 1. Overview and technology stack

Dispensa is a restaurant operations dashboard. Its newer frontend contains public marketing pages and an authenticated operations workspace. A PostgreSQL-backed API has been added, but the boundary between the frontend's older browser-domain model and the newer API/SQL model is only partially integrated.

Versions below are resolved versions in the package lockfiles present in the working tree, not version guesses from README badges. The `front/` and `backend/` packages are currently untracked.

| Area | Actual stack |
|---|---|
| Frontend | React and React DOM 18.3.1; JavaScript/JSX; esbuild 0.25.12 custom build/dev server; ESLint 9.39.5, eslint-plugin-react 7.37.5, globals 16.5.0; jsdom 26.1.0 in the lockfile |
| Frontend state | Zustand is imported by `front/src/store/useAuthStore.js` and `useRestaurantStore.js`, but is absent from `front/package.json` and `front/package-lock.json`. The present `front/node_modules/zustand` is extraneous and is not a reproducible dependency. |
| Backend | Node.js, TypeScript 5.9.3, tsx 4.23.15, Express 4.22.3, PostgreSQL driver `pg` 8.23.1, Zod 3.25.76 |
| Backend support packages | bcryptjs 3.0.3, jsonwebtoken 9.0.3, cookie-parser 1.4.7, cors 2.8.6, helmet 8.3.0, morgan 1.12.1, dotenv 16.6.1, uuid 14.0.3 |
| Database/container | PostgreSQL 16 Alpine in root `docker-compose.yml`; only the database is containerized |
| Styling/assets | Handwritten CSS; Lucide icon data/license and bundled menu JPEGs under `front/src/assets/` |
| Localization | English/Italian message pairs in `front/src/i18n/`; language state and settings are primarily frontend-managed |

No root-level Node version pin, frontend environment-based API URL, or top-level build/test orchestration was found. The backend package does not declare `"type": "module"` even though its TypeScript compiler emits ESNext modules and its source imports `.js` specifiers; confirm production startup behavior on the intended Node release.

## 2. Frontend architecture

### Entry, rendering, and routes

1. `front/src/main.jsx` finds `#root`, calls `createRoot`, and renders `App`.
2. `front/src/App.jsx` owns a small pathname router rather than using React Router. `/`, `/about`, `/services`, `/contact`, `/login`, and `/register` select public/auth pages; `/workspace` and `/dashboard/...` select the workspace. It registers `popstate` handling and pushes browser history entries itself.
3. `Nav.jsx` renders public navigation and authentication actions. The workspace shell is `components/Workspace.jsx`: sidebar, toolbar, optional role-preview banner, and screen body.
4. `navigation/screenRegistry.js` maps dashboard keys (overview, POS, reports, catalog, stock, purchasing, expenses, approvals, staff, audit, settings and record/detail screens) to feature render functions. `navigation/routes.js` supplies navigation groups and feature-area mappings.
5. Most feature renderers still return HTML strings. `components/ScreenContent.jsx` injects those strings with `dangerouslySetInnerHTML`; the staff directory and parts of overview are React components. Template/form/table helpers centralize much of this legacy HTML rendering. User-controlled values are frequently passed through `utils/escapeHtml.js`; preserve that escaping when touching templates.

### State and action path

- `useAuthStore.js` is a Zustand store for `user`, access-token string, auth status, and errors. It persists the auth object under `dispensa_auth` in `localStorage`.
- Operational screen data is not primarily kept in that Zustand store. `state/session.js` holds mutable `session.model`, restaurant, account and preview values; `state/viewState.js` holds current screen, basket, filters, forms, dialog and reporting state. `state/workspaceStore.js` publishes a snapshot/revision, consumed with `useSyncExternalStore` by `hooks/useWorkspace.js`.
- `app/refreshWorkspace.js` derives navigation, access-filtered groups, screen HTML and other view fields from the session, then publishes them. `screenRegistry` render functions read selectors over that model.
- Delegated DOM events are bound in `app/browserEvents.js`. Click/form handlers feed feature actions and `app/actionQueue.js`; form submission builds a payload, calls `services/restaurantSession.js::executeCommand`, then `api/workspace.js::workspaceService.call`, reloads workspace data, navigates, and notifies.
- Most successful mutations therefore intend to follow: form/action -> API command map -> backend endpoint -> reload -> publish -> render. Many command maps or endpoint semantics do not match, so the intended flow is not proof of working persistence.

### Initialization, loading, persistence, and errors

- `App.jsx` reads the persisted access token, calls `/auth/me`, and tries refresh if that fails. Once authenticated it calls `workspaceService.load(user.restaurant_id)`, constructs the mutable session model, then publishes a new workspace.
- `workspaceService.load` makes a sequence of API GET requests for the restaurant, staff, ingredients, products, suppliers, sales, orders, receipts, stock moves, expenses, requests, audit and files. It then requests sale lines per sale and recipes per product, followed by payments, quotes, expense rules and adjustments. It transforms a few fields (notably a `sale` alias for each sale line and a derived `expenseTotals` array), but otherwise passes backend rows through without converting SQL/API records into the domain's older compact shape.
- Required-load errors are partly collected as `loadErrors`; failures loading sale lines, payments, recipes, quotes, rules and adjustments are caught and discarded. `safeGet` turns failed endpoints into empty arrays, which can make a partial workspace resemble valid empty data. `App` has a workspace-level error/retry display for a failed top-level load.
- `front/src/services/browserStorage.js` still stores a synthetic restaurant, account/preview state, attachments and visual preferences. `front/src/data/seedRestaurant.js` and `front/src/app/initialize.js::initializeWorkspace` implement the earlier browser-only demo startup, but `App.jsx` does not call `initializeWorkspace`; the current entry instead uses API authentication/loading. Some older code and tests still target that browser-only path.
- `front/src/store/useRestaurantStore.js` duplicates operational state and imports the API facades, but no import of that store was found in the application source. `front/src/domain/workspaceBridge.js` is likewise not on the active path; the app uses `restaurantSession.js`.
- The React `App.jsx` and `Workspace.jsx` both bind `bindWorkspaceEvents()` while the workspace is rendered. This can register the same delegated document handlers twice. They also each install route/popstate behavior.

### Frontend access model

`App.jsx::computeRights` gives fixed dashboard areas by role. The older `domain/permissions.js`/`projectRole.js` additionally model role, active state and denied `access` entries, but that projection is not how `App.jsx` creates its API-loaded session rights. The backend `checkRole` checks the role claim only; it does not enforce the frontend `access` array. Frontend visibility must not be treated as backend authorization.

### Frontend module map

| Directory | Responsibility |
|---|---|
| `front/src/pages/` | Public Home, About, Services and Contact pages |
| `front/src/features/auth/` | React Login/Register forms plus older template-based sign-in/recovery actions |
| `front/src/features/cashier/`, `sales/` | Basket, bills, payments, corrections, shortage and sales history |
| `front/src/features/catalog/` | Ingredients/products, recipe UI, product images |
| `front/src/features/inventory/` | Stock screens, counts, waste, alerts and import UI |
| `front/src/features/purchasing/` | Suppliers, quotes, purchase orders and receiving |
| `front/src/features/expenses/` | Expense and recurring-rule screens |
| `front/src/features/approvals/`, `audit/`, `staff/`, `settings/`, `overview/`, `reports/` | Administration and reporting screens/actions |
| `front/src/domain/` | Framework-independent synthetic-data model, business rules and old command handlers |
| `front/src/forms/`, `templates/` | Shared payload/form events, HTML render helpers and tables |
| `front/src/api/` | Fetch client and endpoint facades; active workspace loading/mutation mapping is concentrated in `workspace.js` |
| `front/src/services/`, `state/`, `hooks/`, `navigation/` | Browser storage/files/reports, mutable session/view state, subscriptions and routing |
| `front/src/styles/`, `assets/`, `i18n/`, `utils/` | Styling, images/icons, English/Italian messages and common helpers |

## 3. Backend architecture and behavior

### Startup and layers

`backend/src/server.ts` creates the Express app, tests the database with `SELECT 1`, exits if it cannot connect, then listens on `PORT` (default 5001). `app.ts` installs Helmet, permissive credentialed CORS (`origin: true`), Morgan dev logging, JSON/urlencoded parsing, cookie-parser, `/health`, `/api` routes, and a final error handler.

The code is a thin route -> controller -> model -> `pg.Pool` arrangement. There is no separate service/repository transaction layer. Most model functions execute one SQL statement; `backend/scripts/seed.ts` is the notable multi-statement transaction. `config/db.ts::query` logs a truncated SQL string, duration and row count, but most models call `pool.query` directly and bypass it.

Validation uses Zod in `utils/validation.ts`. Route `validate()` handles selected POST request bodies and forwards a structured 400; many controller-level `.parse()` calls and inline schemas bypass that middleware. The final handler returns `{ success:false, error }`; unclassified errors become 500 with a generic message, with stack included only when `NODE_ENV=development`. Successful resource handlers generally return `{ success:true, data }`; creates use HTTP 201. Deletes typically return `{ success:true, message:"Deleted" }`. `/health` is `{ status:"ok", service:"dispensa-backend" }`.

### Authentication, authorization, and tenant boundaries

- Roles stored/recognized: `owner`, `manager`, `cashier`, `stock`. Passwords are bcryptjs hashes (12 rounds); JWT access/refresh tokens use `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET`, with fixed fallback secrets in `utils/jwt.ts`. Defaults are 15-minute access and 7-day refresh.
- Login/register issue an access token in JSON and an HttpOnly refresh-token cookie. The refresh token is also stored in `refresh_tokens`; code calls the field `token_hash` but persists the raw token. `authenticate` accepts only `Authorization: Bearer ...`; `logout-all` and `/auth/me` require this.
- Registration is public and the payload supplies `restaurant_id` and `role`; it does not create a restaurant or require an invitation. The frontend register form sends an empty restaurant ID, so it cannot pass UUID validation. The seed script creates demo data and logs its fixed owner credentials; credential values are intentionally omitted here.
- `checkRole` checks the role in the JWT. `checkRestaurantAccess` only compares `req.query.restaurantId` when the query parameter is present; it does not infer/enforce tenant ownership for body IDs or resource IDs. Several GET-by-ID handlers lack a restaurant query, list `/restaurants` returns all restaurants, and writes accept restaurant/related IDs without comparing them to the authenticated token. Treat tenant isolation as incomplete.
- `optionalAuth` and `refreshTokenMiddleware` exist but are not attached by `routes/index.ts`.
- Login reads a staff row with `SELECT *`, then returns that object in `data.staff`; this includes `password_hash`. Public `/auth/register` can choose a role and restaurant ID. JWT fallback secrets and permissive CORS are also unsafe production defaults.

### API reference

All API paths below are prefixed with `/api`. Unless noted, reads require a bearer token; writes additionally use the stated role gate. Resource responses use the common envelope described above. Typical failures are 400 for missing/invalid required input, 401 unauthenticated, 403 role/restaurant denied, 404 missing row, 409 duplicate email on registration, and 500 for database/unclassified parse errors.

| Resource / URL | Methods, gate, input/behavior |
|---|---|
| `/health` | `GET`, public; liveness JSON, does not itself query the database |
| `/auth/register` | `POST`, public; `RegisterStaffSchema`: restaurant UUID, name, email, password (min 6), role, optional access/lang/theme/mode. Creates staff, issues tokens/cookie. |
| `/auth/login` | `POST`, public; email/password. Rejects missing/inactive/bad-password staff with 401. Returns staff and access token plus refresh cookie. |
| `/auth/refresh`, `/auth/logout` | `POST`, public; body `refresh_token` required by route validation. Refresh rotates stored token and cookie; logout revokes and clears cookie. |
| `/auth/logout-all`, `/auth/me` | `POST` / `GET`, bearer; revokes all refresh rows for current staff / returns staff profile. |
| `/restaurants` | `GET`, bearer only; returns every restaurant. `POST`, owner; body name plus optional city/timezone/default_lang/tolerance; creates a new restaurant. There is no restaurant GET-by-ID or update route. |
| `/staff` | `GET`, bearer + restaurant query check; requires `restaurantId`. `/staff/:id` `GET`, same middleware but lookup is only by ID. `PUT /staff/:id`, owner/manager, partial staff profile fields. `DELETE /staff/:id`, owner. No `POST /staff` route. |
| `/ingredients` | `GET` list (`restaurantId` required), `POST` owner/manager/stock with `CreateIngredientSchema`; `GET /:id`, `PUT /:id` owner/manager/stock (partial fields), `DELETE /:id` owner. Rows include name/code/category/unit/qty/avg_cost/min_qty/tolerance/active/count fields. |
| `/products` | Same CRUD shape; write roles owner/manager; create schema has restaurant_id/name/code/category/price/edit_price. |
| `/recipes` | `GET ?productId=...`, `POST` owner/manager (product_id, ingredient_id, quantity), `DELETE /:id` owner. |
| `/recipes/:recipeId/usage`, `/usage/:id` | `GET` and `POST` on recipe path (owner/manager for POST); `DELETE /usage/:id` owner. The route passes `recipeId` as a path parameter but controller reads `req.query.recipeId`, so the GET handler reports missing recipeId; frontend also reads the path form. |
| `/quotes` | CRUD; list requires `restaurantId`; create owner/manager/stock; update owner/manager/stock; delete owner. Create needs restaurant_id/supplier_id/ingredient_id/price/date. |
| `/suppliers` | CRUD; list requires `restaurantId`; create/update owner/manager; delete owner. |
| `/purchase-orders` | CRUD; list requires `restaurantId`; create owner/manager/stock with restaurant/supplier/ingredient/qty/price/date and optional status/expected/actor/note; update owner/manager; delete owner. |
| `/receipts` | `GET` list (`restaurantId` required), `POST` owner/manager/stock (restaurant_id/order_id/qty/price/date/actor_id plus optional references), `GET /:id`. Creation only inserts a receipt row. |
| `/stock-moves` | `GET` list requires restaurantId and supports optional ingredientId; `POST` owner/manager/stock (restaurant_id/ingredient_id/qty/type/date and optional refs/actor/note/price); `GET /:id`. Creation only inserts a movement row. |
| `/sales` | `GET` list requires restaurantId; `POST` owner/manager/cashier with restaurant_id/staff_id/status/total/paid/date; `GET /:id`; `PUT /:id` owner/manager/cashier partial sale fields; `DELETE /:id` owner. |
| `/sales/:saleId/lines` | `GET`, `POST` owner/manager/cashier. Line schema: sale_id, ingredient_id, qty, unit, qty_reversed. It does not model a product line or update stock/sale totals. |
| `/payments` | `GET` bearer, optional `saleId` filter; it ignores `restaurantId` and with no saleId lists all payments. `POST` owner/manager/cashier with sale_id/cash/card/date/actor_id/ref; `GET /:id`. Create only inserts a payment. |
| `/adjustments` | `GET` requires restaurantId; `POST` owner/manager/cashier with restaurant_id, optional sale_id/line_id, kind, amount, impact. Create only inserts an adjustment. |
| `/expenses` | CRUD; list requires restaurantId; create/update owner/manager; delete owner. Create schema has restaurant_id/category/amount/date/actor_id/note. |
| `/expense-rules` | `GET` list requires restaurantId; `POST` owner/manager with restaurant_id/amount. No scheduler or update/delete endpoint. |
| `/files` | `GET` list requires restaurantId; `POST` bearer with a schema where every metadata field is optional; `GET /:id`; `DELETE /:id` owner. API stores metadata/path only, not bytes. |
| `/requests` | `GET` list requires restaurantId; `POST` owner/manager with restaurant_id/kind/ref/impact/details/actor_id/date; `GET /:id`; `PATCH /:id/status` owner with status pending/approved/rejected. Status update is a plain column update. |
| `/audit` | `GET` owner/manager, requires restaurantId; reads audit rows. No route writes audit events. Missing restaurantId throws an unclassified error (500). |

Most list queries do filter by the supplied restaurant ID in SQL, but that does not make the partial middleware a complete tenant boundary. By-ID reads and writes generally use only the record ID. The CRUD API has no pagination or aggregate dashboard/report endpoints.

## 4. Database schema and relationships

`backend/migrations/schema.sql` defines the base PostgreSQL schema, `uuid-ossp` extension and indexes. Additive migrations are stored alongside it; there is no migration-history table. IDs are UUID primary keys; amounts/quantities use `NUMERIC`, dates use `DATE`, timestamps use `TIMESTAMPTZ`, and selected flexible data uses JSONB. `ingredients.min_qty` is the nonnegative minimum-stock threshold, defaulting to zero; it is included in the base schema and added to existing databases by `20261202_ingredient_min_qty.sql`.

| Tables | Purpose and important links |
|---|---|
| `restaurants` | Tenant/config record: name, city, timezone, default language, tolerance, created_at. |
| `staff` | Restaurant membership, identity/contact/preferences, role/status/access, password_hash and version. `restaurant_id -> restaurants`. Role/status checks. Email index is not unique. |
| `refresh_tokens` | Staff token lifecycle: token_hash, expires_at, revoked_at; staff FK cascades. |
| `suppliers` | Restaurant-scoped supplier/contact details and active flag. |
| `ingredients` | Restaurant-scoped inventory item: unit, qty, avg_cost, min_qty (minimum stock threshold, default 0), tolerance, active, last_count/count_date. |
| `products` | Restaurant-scoped menu product, category, price/edit_price and active flag. |
| `recipes` | Product-to-ingredient quantity junction; both FKs cascade; unique `(product_id, ingredient_id)`. |
| `ingredient_usage` | Recipe/ingredient quantity rows, separate from `recipes`. |
| `quotes` | Restaurant/supplier/ingredient dated price observations. |
| `purchase_orders` | Restaurant, supplier, ingredient, ordered qty/price, received quantity/status/dates, actor/note. |
| `receipts` | Goods-received record linked to order, with optional supplier/ingredient, qty/price/reference/date/actor. |
| `stock_moves` | Restaurant/ingredient stock ledger: signed qty, constrained type opening/delivery/count/waste, ref_id, actor/date/note/price. |
| `sales`, `sale_lines`, `payments` | Sale header (status draft/confirmed, total/paid/date), lines (ingredient_id/qty/unit/qty_reversed), cash/card payments and actor. Lines and payments cascade from sale. |
| `adjustments` | Discount/refund/cancel type, amount/impact, optional sale/line references. |
| `expenses`, `expense_rules`, `files` | Expense records/category/amount/date/actor/note and a plain file_id; recurring rule amount; file metadata name/mime/size/path. `expenses.file_id` has no FK; `files.path` is metadata, not content storage. |
| `requests`, `audit_events` | Approval request kind/status/ref/impact/details/actor/date; audit action/ref/before/after JSON and timestamps. Both belong to a restaurant; actor references staff. |

The schema has 19 non-unique indexes for tenant/date/status/relationship lookups. Besides recipe pair uniqueness, no unique constraints were found for staff email or item/supplier codes. Foreign keys generally point to entity IDs but do not enforce that referenced records belong to the same restaurant. The seed script inserts a demo restaurant, owner, three ingredients, two products and one supplier in a transaction; it does not seed recipes, sales, receipts or stock ledger entries.

## 5. Business workflows and frontend/backend integration

### Implemented surfaces versus complete workflows

“UI exists” below means screen/rendering and client-domain behavior is present; it does not imply the live API workflow is correct.

| Area | Evidence/status |
|---|---|
| Public pages and dashboard shell | Present in React. Authenticated workspace requires backend auth and calls workspace loading, but API field/tenant issues mean complete operation is unverified. |
| Dashboard and reports | Extensive client-side charts/calculations in `features/overview`, `features/reports`, and `services/reports.js`; no backend aggregate API. The calculation expects compact domain fields such as `settled`, `net`, `cost`, `kind`, not the database row fields supplied by `workspaceService.load`. |
| Cashier/POS, sales, payments | UI/domain rules cover basket, drafts, confirmation, payment and corrections. Current API command handler maps basket commands to `/sales` without the required `staff_id`/line persistence structure; sale-line creation is not implemented in `workspaceService.call`. Backend payment creation does not update `sales.paid`, and no transaction links payment, sale status, line creation and inventory. Partial, not end-to-end. |
| Ingredients, products, recipes | UI and CRUD APIs exist. API rows use `avg_cost`, `ingredient_id`, `product_id`, `restaurant_id`; renderers/domain expect fields such as `avg`, `ing`, `product`, `supplier`, `actor`, and `kind`. Product-save API mapping omits the UI's recipe array; recipe usage GET has a path/query mismatch. Partial. |
| Inventory, stock count, waste, alerts | UI and stock-movement CRUD exist. Backend movement create inserts only a `stock_moves` row and does not change ingredient qty/avg_cost; no backend transaction or reconciliation enforces inventory. Partial. |
| Suppliers, quotes, orders, receiving | UI and CRUD endpoints exist. Backend receipt create only inserts `receipts`; it does not increment PO received/status, update average cost, create stock movement or quote. Frontend's receive command sends one receipt request. The older synthetic-domain command does those operations, but is not the active persistence layer. Partial. |
| Expenses and recurring expenses | Expense and rules screens/endpoints exist. A frontend “run rule” creates a simple expense; there is no recurrence scheduler and no backend recurrence semantics. Attachment upload is not connected to the file metadata endpoint. Partial. |
| Approvals/corrections | UI/domain describes purchase, count, price and cashier correction outcomes. Backend requests restrict kinds to count/price/purchase/correction and status update only changes status; UI correction kinds include discount/cancel/refund and expect approval effects. Backend does not execute stock/order/sale correction effects. Partial/mismatched. |
| Staff and permissions | Staff list/update/delete and auth exist; backend has no staff create route despite frontend/API facade calling `POST /staff`. Frontend role/access preview is not a substitute for server enforcement. Partial. |
| Audit history | Read screen and audit table/list model exist; only a model-level `createAuditEvent` exists and no route/controller/workflow calls it. New actions therefore are not recorded through the current backend path. |
| Files/imports | File metadata CRUD exists but no upload/storage service; old browser attachment flow reads base64 from local state. UI ingredient import exists, but `workspaceService.call` has no `importItems` command handler. |
| Settings/organization | Theme/language are locally configurable and staff preferences can be sent by PUT. “Organization” calls `POST /restaurants`, which creates a new restaurant; no restaurant update endpoint exists. |

### Contract and data-flow mismatches to resolve before feature work

1. `workspaceService.load` chooses `restaurants[0]` from unscoped `GET /restaurants`, rather than the authenticated user's `restaurant_id`. `checkRestaurantAccess` is not applied on that route. This can select the wrong workspace even for ordinary authenticated loading.
2. SQL/API data is not adapted to the old model shape used by screen renderers and reports: examples include `avg_cost` vs `avg`, `ingredient_id` vs `ing`, `supplier_id` vs `supplier`, `actor_id` vs `actor`, stock `type` vs `kind`, and sales lacking computed `settled/net/cost` fields. `workspaceService.load` performs only limited transformations.
3. Auth refresh is contract-mismatched: the backend returns the refresh token only as an HttpOnly cookie and requires a refresh JWT in `body.refresh_token`; `useAuthStore` persists/sends its access token as that body value. Refresh after an expired access token will fail. Logout also prefers the supplied body token over the cookie.
4. Register sends `restaurant_id: ''` and collects `restaurant_name`, but backend requires a UUID for an existing restaurant and does not create one. Registration is not usable through this form.
5. Frontend calls `POST /staff`, but there is no such backend route. `restaurantService.get()` calls a nonexistent `GET /restaurants/:id`.
6. Recipe usage GET route is `/recipes/:recipeId/usage`, while its controller requires a `recipeId` query parameter. Calls from both frontend facades use the path-only form.
7. Frontend payments load with `?restaurantId=...`; backend's payment list recognizes only `saleId`, so it returns unscoped payments. `GET /payments` without a saleId is global.
8. Backend DB models perform simple inserts rather than the state transitions in the frontend domain. Payments do not update a sale; receipts do not update PO/stock; stock moves do not update ingredient balance; request decisions do not execute approved business actions; audit writes are absent. No multi-step business mutation uses a DB transaction.
9. `App.jsx` mounts a React auth system while older custom template login/recovery/demo and `initializeWorkspace` still exist. `front/tests/` and READMEs describe the older synthetic, browser-persisted flow and are not evidence that the current backend-integrated path works.
10. The frontend API base URL is hardcoded to `http://localhost:5001/api`. The dev server in `scripts/build.mjs` contains an `/api` proxy, but the absolute API URL bypasses that proxy. Deployment requires matching origins/CORS or a deliberate API URL strategy.

## 6. Security, consistency, and project-health findings

- **Tenant isolation is incomplete:** list routes rely on caller-supplied query IDs; `checkRestaurantAccess` allows an absent query; by-ID model calls use only primary keys; writes do not verify restaurant membership of the body or referenced IDs. `/restaurants` lists all tenants and `/payments` can return all rows.
- **Credential handling:** login returns the result of `SELECT * FROM staff`, including `password_hash`; the frontend persists the returned staff object with the access token in localStorage. Refresh JWTs are stored raw despite the `token_hash` column name. JWT utilities use hardcoded fallback secrets if environment variables are absent.
- **Registration/authorization:** public registration accepts a client-selected restaurant ID and role, including owner; no invitation/owner bootstrap policy is enforced. `access` preferences are not checked by backend `checkRole`.
- **Error status consistency:** Zod errors thrown by controllers are not normalized by the error handler unless passed through `validate`; unclassified errors become 500. Examples include invalid UUID parses in some controllers, inline `/restaurants` validation and missing `/audit` restaurantId.
- **Consistency:** backend has no transactional service for correlated sale/payment/stock, receiving/PO/stock, adjustment/refund, or approval effects. DB constraints do not prevent cross-restaurant FK associations.
- **Operational setup:** `.env.example` documents only `POSTGRES_PASSWORD`, while code/scripts also expect `DATABASE_URL`, token secrets/TTLs and `PORT`. `npm run migrate` reads `DATABASE_URL`; the example alone does not provide it. Docker Compose starts only PostgreSQL and maps host port 5434 to container 5432 with a named persistent volume.
- **Documentation drift:** root `README.md` says there is no backend/database; `front/README.md` says the app is synthetic/browser-persisted; backend README gives `http://localhost:5001/auth` although mounted API routes are under `/api`. These descriptions are not current contracts.
- **Repository hygiene:** no `.gitignore` was found at the root; `front/node_modules`, `backend/node_modules`, local `.env` files, source trees, and build output appear as untracked files. Do not delete, stage, or rewrite this pre-existing worktree state without approval. The tracked frontend ZIP is already deleted in the current worktree.

## 7. Development and environment

There is no root `package.json`; run commands from the correct package directory.

```sh
# Frontend
cd front
npm ci
npm run dev       # custom esbuild server on localhost:5173
npm run build     # writes front/dist
npm run lint
npm test          # build + node:test tests

# Backend
cd backend
npm install
npm run dev       # tsx watch src/server.ts; API port defaults to 5001
npm run build     # TypeScript output under backend/dist
npm start
npm run migrate   # executes psql against DATABASE_URL; destructive schema setup
npm run seed       # writes demo records; never run without explicit approval

# Database service only
docker compose up -d postgres
```

`npm run migrate` and `npm run seed` are included for reference only; neither was run. Do not run them against an existing database without explicit approval. The compose volume is persistent. No environment file values are documented here. Backend code reads `DATABASE_URL`, `PORT`, `NODE_ENV`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `ACCESS_TOKEN_TTL`, and `REFRESH_TOKEN_TTL`; compose reads `POSTGRES_PASSWORD`. `front/src/api/client.js` hardcodes the API origin.

Validation performed during this inspection:

- `cd backend && ./node_modules/.bin/tsc --noEmit` passed.
- `cd front && npm run lint` could not run: the frontend's local `node_modules/.bin/eslint` executable is absent/invalid.
- `cd front && node --test tests/*.test.cjs` could not load tests because local `jsdom` is incomplete (`Cannot find module 'jsdom'`), despite being declared in the lockfile.
- `npm ls --depth=0` reports invalid/incomplete frontend installs and extraneous packages. `zustand` is present only as an extraneous untracked install, not in the manifest or lockfile; a clean `npm ci` is not expected to preserve it.
- Frontend build was not run because its script writes `front/dist`; no source, generated bundle, dependency manifest, configuration, or database was changed for this analysis.

## 8. Key files

| Path | Responsibility |
|---|---|
| `index.html`, `app.js`, `style.css` | Tracked root static/compiled frontend generation; root HTML loads only this bundle |
| `README.md` | Older frontend-only project description; currently inaccurate |
| `front/package.json`, `front/package-lock.json`, `front/scripts/build.mjs` | Frontend scripts, locked stack, custom esbuild build/dev server |
| `front/src/main.jsx`, `front/src/App.jsx` | React entry, page selection, auth initialization, route and workspace lifecycle |
| `front/src/api/client.js`, `front/src/api/workspace.js` | HTTP contract, workspace data-loading/adaptation and command-to-endpoint mapping |
| `front/src/store/useAuthStore.js`, `front/src/state/session.js`, `front/src/state/viewState.js`, `front/src/state/workspaceStore.js` | Auth persistence, business session, transient screen state, published render snapshot |
| `front/src/navigation/screenRegistry.js`, `routes.js`, `router.js` | Dashboard screen registry, role areas/navigation, custom history |
| `front/src/app/refreshWorkspace.js`, `browserEvents.js`, `dispatchAction.js`, `recordActions.js` | View model construction, delegated UI events, action routing and mutation entry point |
| `front/src/domain/` | Earlier client-side business rules and synthetic data model; useful as current UI contract evidence, not proof of API behavior |
| `front/src/features/` | Screen renderers and behavior grouped by restaurant feature |
| `front/tests/` | Browser/domain tests using JSDOM and built `dist`; currently not runnable with the installed dependency tree |
| `backend/package.json`, `backend/tsconfig.json` | Backend scripts and strict TypeScript configuration |
| `backend/src/server.ts`, `app.ts`, `routes/index.ts` | Server startup, middleware and complete API route registration |
| `backend/src/controllers/`, `backend/src/models/` | HTTP handlers/validation and direct PostgreSQL queries |
| `backend/src/middleware/auth.ts`, `validate.ts`, `error.ts` | JWT identity, role/restaurant checks, request validation and error envelope |
| `backend/src/utils/validation.ts`, `jwt.ts`, `password.ts` | Zod request contracts, token behavior and password hashing |
| `backend/src/config/db.ts` | PostgreSQL pool and query helper |
| `backend/migrations/schema.sql`, `backend/scripts/seed.ts` | Sole schema definition and demo transaction |
| `docker-compose.yml`, `backend/.env.example`, `backend/README.md`, `front/README.md` | DB-only container and setup documentation (documentation drift noted above) |

## 9. Safe development rules

1. Treat the SQL schema and API contracts as authoritative only after aligning them with the current UI needs; preserve existing records and migrations.
2. Never reset, drop, truncate, reseed or migrate a database without explicit approval. The Docker volume is persistent; do not casually change its name, database, ports or connection settings.
3. Do not open, overwrite, stage or document `.env` values. Keep the existing root and backend environment files untouched.
4. Fix and test tenant scoping in both authentication middleware and every query/write path before adding tenant-owned workflows. Never trust a frontend restaurant ID or UI-hidden control as authorization.
5. Keep frontend adapters, Zod schemas, controller contracts and SQL row types synchronized. Map API rows into one deliberate domain type rather than making individual screens guess field names.
6. Make correlated business transitions (sale + lines + payment + stock; receipt + order + stock; approval + correction + audit) atomic and validate state transitions at the server boundary.
7. Keep audit events server-side for sensitive actions; do not rely on the older browser-only audit model.
8. Distinguish the root bundle from `front/src` and `front/dist`. Do not edit generated bundles to patch source behavior or assume GitHub Pages serves the current backend-connected application.
9. Check Git status before cleanup: much of the current application, dependencies, environment files and build output are untracked, while the old ZIP is deleted. Do not “clean” or stage these unrelated changes implicitly.
10. Preserve HTML escaping in template renderers and validate every backend request even when the frontend also validates it.

## 10. Limits of this inspection

- The live PostgreSQL instance and its actual rows/schema were intentionally not inspected; database understanding is limited to `backend/migrations/schema.sql`, SQL model queries and `backend/scripts/seed.ts`.
- Root `app.js` is a large minified bundle with no corresponding root source map/source tree available in tracked files; its complete bundled internals were not reverse-engineered. Its active root HTML entry and separation from `front/` were verified.
- The feature inventory is based on the source tree, screen registry, current action/API path and targeted feature renderers/domain handlers. Not every CSS declaration, image, generated artifact, dependency source file or every line of every screen renderer was audited individually.
- Runtime frontend validation is blocked by the current local dependency install, and the frontend build was deliberately not run because it rewrites `front/dist`. Therefore frontend behavior described as present is source evidence, not a claim of runtime success.
