# API Integration Matrix

## Scope and conventions

This matrix describes the active source path: `front/src/App.jsx` -> `front/src/api/workspace.js` -> Express routes in `backend/src/routes/index.ts` -> controllers/models -> PostgreSQL. The root `index.html` still points at the older bundled app and is not the active source build. Re-check the files before treating a status here as current.

API paths are prefixed with `/api`. Successful resource responses use `{ success: true, data }`; errors use `{ success: false, error }`. The frontend API client returns the envelope; callers must use `response.data`. `restaurantId` is the current tenant, not a client-selectable tenant.

The existing domain uses scaled integers: money in cents, unit prices/costs in micro-EUR, ingredient/stock quantities in thousandths, and product sale quantities as integers. PostgreSQL stores EUR and physical quantities as `NUMERIC`. The workspace adapter is responsible for converting at this boundary; clients must not send calculated sale totals as authoritative values.

## Read path

| Workspace data | HTTP method and path | Frontend consumer | Contract/status at audit |
|---|---|---|---|
| Current restaurant | `GET /restaurants` | Workspace config | API currently returns every tenant; unsafe and not a single-restaurant response. |
| Staff | `GET /staff?restaurantId=...` | Staff/settings/actor | List filters by query; access middleware does not require the query. |
| Ingredients | `GET /ingredients?restaurantId=...` | Catalog, inventory, recipes, receiving | List filters by query; API NUMERIC values require unit conversion. |
| Products | `GET /products?restaurantId=...` | Menu, POS, reports | List filters by query; prices are decimal EUR vs frontend cents. |
| Product recipe | `GET /recipes?productId=...` | Product cost, POS | Route checks tenant access only through a query value; product ownership needs enforcement. |
| Ingredient usage | `GET /recipes/:recipeId/usage` | Recipe detail | Route supplies a path parameter but controller reads `query.recipeId`; broken contract. |
| Suppliers | `GET /suppliers?restaurantId=...` | Purchasing | List filters by query. |
| Quotes | `GET /quotes?restaurantId=...` | Purchasing | List filters by query; micro-EUR conversion required. |
| Purchase orders | `GET /purchase-orders?restaurantId=...` | Purchasing/receiving | List filters by query; quantities and prices require conversion. |
| Receipts | `GET /receipts?restaurantId=...` | Purchasing/receiving | List filters by query; creation currently does not update stock/order state. |
| Stock movements | `GET /stock-moves?restaurantId=...` | Inventory/audit | List filters by query; movement creation currently does not update ingredient balance. |
| Sales | `GET /sales?restaurantId=...` | POS, sales, overview, reports | List filters by query; product lines are not represented in the existing schema. |
| Sale lines | `GET /sales/:saleId/lines` | Sale details/receipts | No product/name/recipe snapshot in schema; tenant check must go through the parent sale. |
| Payments | `GET /payments?restaurantId=...` | POS, sales, reports | Controller ignores `restaurantId`; an unfiltered request exposes all payments. |
| Adjustments | `GET /adjustments?restaurantId=...` | Corrections/receipt | List filters by query; creation currently does not update the sale or payment balance. |
| Expenses | `GET /expenses?restaurantId=...` | Expenses/reports | List filters by query; decimal EUR requires conversion. |
| Recurring rules | `GET /expense-rules?restaurantId=...` | Expenses | List filters by query; no recurrence scheduler exists. |
| Approval requests | `GET /requests?restaurantId=...` | Approvals | List filters by query; status update currently does not execute the approved operation. |
| Audit history | `GET /audit?restaurantId=...` | Audit | Route checks role but not tenant query; no business write currently creates audit events. |
| File metadata | `GET /files?restaurantId=...` | Attachments | Metadata only; route permits incomplete records and file bytes are not stored. |

## Mutation path

| Frontend command | HTTP method and path | Expected persisted behavior | Contract/status at audit |
|---|---|---|---|
| `staffSave` / `staffDelete` | `POST /staff` / `PUT, DELETE /staff/:id` | Tenant-owned staff CRUD; restrict role grants | `POST /staff` is missing; form currently supplies a fallback password. |
| `ingredientSave` / `ingredientDelete` | `POST, PUT, DELETE /ingredients[/:id]` | Persist catalog fields without allowing client tenant reassignment | Create accepts client-supplied tenant and quantity/cost; update-by-ID is not tenant-scoped. |
| `productSave` / `productDelete` | `POST, PUT, DELETE /products[/:id]` | Persist menu item, then persist its recipe rows | Product save sends a `recipe` array but backend does not persist it; update-by-ID is not tenant-scoped. |
| `recipeSave` / `recipeDelete` | `POST /recipes`, `DELETE /recipes/:id` | Maintain one product/ingredient recipe relationship | Frontend uses `ing`/`qty` domain names while API expects `ingredient_id`/`quantity`; cross-tenant references are possible. |
| `supplierSave` / `supplierDelete` | `POST, PUT, DELETE /suppliers[/:id]` | Tenant-owned supplier CRUD | Create trusts request tenant; ID writes are not tenant-scoped. |
| `quoteSave`, `quoteUpdate`, `quoteDelete` | `POST, PUT, DELETE /quotes[/:id]` | Store supplier/ingredient price observations | Related IDs and resource IDs are not checked against the caller's restaurant. |
| `orderSave` / `orderDelete` | `POST, PUT, DELETE /purchase-orders[/:id]` | Persist order lifecycle with supplier/ingredient references | API accepts actor and state from client; create/update do not enforce tenant or transition rules. |
| `receive` | `POST /receipts` | Atomically create receipt, update PO received/status, update ingredient qty/average cost, write delivery movement and audit | Existing handler only inserts the receipt row. |
| `opening`, `count`, `waste` | `POST /stock-moves` | Atomically update ingredient balance and append signed movement; count is absolute stock count and can require approval beyond tolerance | Existing handler only inserts movement. Frontend count sends `actual`/`expected`, not `qty`. |
| `draft`, `confirm` | `POST /sales`, `PUT /sales/:id` | Persist product lines with server price; confirmation snapshots recipe costs and atomically consumes stock | Create trusts client total/staff/paid; confirmation only updates header; lines are not created by active command path. |
| `pay` | `POST /payments` | Atomically record cash/card tender and update sale paid/settled totals | Frontend sends `id`; handler expects `sale_id`; create only inserts payment. |
| `requestCorrection`, `applyCorrection` | `POST /requests`, `POST /adjustments` | Create request, authorize decision, apply refund/discount/cancel effects and audit atomically | Payload keys do not match API names consistently; adjustment currently only inserts a row; approval status is not connected to execution. |
| `expenseSave` / `expenseDelete` | `POST, PUT, DELETE /expenses[/:id]` | Tenant-owned expense and attachment metadata | Backend uses decimal EUR; frontend sends cents; update/delete are not tenant-scoped. |
| `ruleSave`, `runRule` | `POST /expense-rules`, `POST /expenses` | Persist recurring rule and explicit expense creation | Rule has amount only; no schedule or automatic runner. |
| `preferences` | `PUT /staff/:id` | Update the signed-in user's allowed preferences | Existing path accepts role/status/access changes from the caller. |
| `organization` | `POST /restaurants` | Update current restaurant settings | Existing endpoint creates another restaurant; current frontend posts no restaurant ID. |
| `file` commands | `POST, DELETE /files[/:id]` | Tenant-scoped metadata and reference validation | Current form reads local file data but backend is metadata-only; no upload storage integration. |

## Authentication and authorization

| Endpoint | Gate and contract |
|---|---|
| `POST /auth/register` | Public restaurant + owner onboarding. Must create both records transactionally; never accept caller-selected role or tenant ID. |
| `POST /auth/login` | Public email/password; return sanitized staff profile, access token, and HttpOnly refresh cookie. |
| `POST /auth/refresh` | Public access token refresh using only the HttpOnly cookie; rotate and persist a token digest. |
| `POST /auth/logout` | Public; revoke cookie token and clear cookie. |
| `POST /auth/logout-all`, `GET /auth/me` | Bearer access token; current staff only. |

Every authenticated tenant read derives the restaurant from the verified token. A supplied tenant query/body value may only match that claim. Resource-ID reads and writes must verify ownership, and every related ID in a mutation must belong to the same restaurant. Role gates remain server-side; frontend navigation visibility is not authorization.

## End-to-end workflow ownership

| Workflow | Authoritative boundary |
|---|---|
| Workspace load | `/auth/me` -> tenant-bound list APIs -> explicit API/domain adapters -> publish one complete workspace or surface a load error. |
| Product and recipe | Product create/update plus recipe replacement must validate tenant ownership and persist together; the backend owns price/cost calculations. |
| Receiving | Receipt, purchase order status/received qty, ingredient balance/average cost, stock movement, and audit event form one PostgreSQL transaction. |
| POS sale | Draft lines use server catalog prices. Confirmation locks required ingredients, checks recipe/stock, writes recipe snapshot and movement rows, and transitions the sale in one transaction. |
| Payment | Payment must reference a confirmed same-tenant sale; cash/card values are validated and accumulated against due balance in one transaction. |
| Approval | Only an authorized approver can transition a pending request once; applying the referenced operation and recording decision/audit must be atomic. |
| Expenses/settings | Server derives tenant and actor; amounts are converted at adapter boundary; edits cannot change ownership. |

## Verification requirements

- Never connect automated tests to the configured/local application database. Integration tests use an isolated ephemeral PostgreSQL instance and unique test tenants.
- Database schema changes must be additive, isolated in a new migration, reviewed for existing-row compatibility, and not applied to any existing database without explicit approval.
- Automated coverage must include multi-step persistence and unauthenticated/cross-tenant rejection. Browser tests must exercise the actual SPA rather than importing components into jsdom.
- The legacy frontend `npm test` builds into `front/dist`; inspect/restore its original state before running and do not overwrite unrelated user artifacts.
