# 02 — Admin Order Management P0

Overall: **PARTIALLY VERIFIED**. Local frontend verification against disposable browser fixtures on 2 December 2026 (Asia/Kuala_Lumpur). Base revision `c2346853`, with the existing dirty worktree preserved. No deployment, database write, migration, live cancellation or authenticated API test was performed in this pass.

## Checklist and acceptance evidence

The real `AdminOrders` component and `useAdminOperations` hook run in Vite at `http://127.0.0.1:5173/tests/e2e/admin-orders-harness.html`. Playwright replaces only the repository and order-service boundaries. The project is named `tablet-chromium` but its configured iPad device actually uses **WebKit**. Widths 390 and 1366 were exercised. These results establish frontend behavior for the supplied fixtures, not backend correctness.

| Check | Verification | Evidence / acceptance criterion |
| --- | --- | --- |
| Order list rendering | **VERIFIED PASS** | Renders 25 of 26 fixture orders, staff, table/mode, statuses, dates and totals. Loading, empty and error states are exercised. |
| Search by order number | **VERIFIED PASS** | Search for `QA-2` returns that order; a missing number returns the empty state. Search resets page 2 to page 1 and hides the previous rows throughout debounce. |
| Date, branch and status filters | **PARTIALLY VERIFIED** | Date, order status, payment status and dining-mode selections reach the mocked query; browser Back restores the preceding filter. Reversed dates show an error without issuing that query and recover when corrected. Branch selection is absent from this module: **VERIFIED FAIL** for that UI requirement. |
| Sorting and pagination | **PARTIALLY VERIFIED** | Next/Previous, first/last-page disabling, page reset, 44px targets, horizontal table scrolling and an empty second page returning to page 1 pass. Interactive sorting is absent: **VERIFIED FAIL** for that UI requirement. |
| Order details and item breakdown | **VERIFIED PASS** | Keyboard opening, title, item quantity/name, modifier, note, timeline, price summary, Escape and keyboard focus restoration pass. A deliberately late response for QA-1 cannot replace QA-2's details. |
| Status badges | **VERIFIED PASS** | The CONFIRMED/UNPAID and COMPLETED/PAID fixtures display the shared status badges in list and detail views. Other status transitions were not exercised against live data. |
| Cancellation buttons and confirmation dialogs | **VERIFIED PASS** | Frontend only: reason validation, approver search/empty result, manager selection, recent and selected-manager shortcuts, PIN focus controls, disabled incomplete approval, focus containment, Cancel/Close/Escape, cleared PIN on reopening, pending-action dismissal prevention, error recovery and success-triggered list refresh pass. Completed and read-only fixtures have no Void button. The simulated pending approval records one call before retry. Real authorization/void effects are **NOT VERIFIED**. |
| Displayed order totals | **VERIFIED PASS** | MYR fixture displays subtotal RM9.90, tax RM0.59, service charge RM0.99 and total RM11.48; list and detail agree. Existing amounts are formatted, with no calculation/formula change. Live database/report reconciliation is **NOT VERIFIED** in this pass. |

## Defects fixed and relevant lines

| Issue | Root cause | Minimal change / source |
| --- | --- | --- |
| OM-01: stale list rows | The hook waited 200ms before marking a changed query loading, leaving the preceding query's rows under the new controls. | Bind returned rows, totals and errors to their settled query; show loading immediately on query changes. `src/hooks/useAdminOperations.ts:65`, `:128`. |
| OM-02: wrong order detail | Detail promises had no selection identity check. Closing QA-1, opening QA-2, then resolving QA-1 replaced QA-2's item/status data. | Invalidate detail requests on selection, close and unmount; ignore late responses. `src/components/admin/AdminOrders.jsx:24`, `:71`, `:141`. |
| OM-03: inaccessible details/approval | Clickable rows had no keyboard command. Custom overlays did not use the existing modal focus/backdrop handling; errors lacked alert semantics. | Add a native order button, reuse `AccessibleDialog` for both dialogs and announce errors/loading. `AdminOrders.jsx:233`, `:262`, `:286`, `:370`. |
| OM-04: incomplete breakdown | Detail view rendered item name/subtotal and total, omitting already-available modifiers, notes, tax and service charge. | Reuse `OrderItemLine`, `OrderTotals` and `StatusBadge`; preserve the existing values. `AdminOrders.jsx:270`, `:320`. |
| OM-05: approval failures/pending actions | Thrown service failures could leave loading/busy state stuck; pending work lacked a synchronous guard. Optional history storage failure could interrupt the success path. | Catch approver/detail/void failures, clear busy in finally, guard duplicate invocation/dismissal and disable approval inputs while pending. Make shortcut-history storage optional. `AdminOrders.jsx:45`, `:104`, `:135`, `:382`. Backend validation remains in place. |
| OM-06: empty-page trap | Pagination existed only inside a nonempty table, so an emptied second page lost Previous. | Render the named pager outside the horizontal table scroller and keep it available for pages after page 1. `AdminOrders.jsx:284`, `:466`. |
| OM-07: reversed dates | A date range with From after To was sent without frontend validation. | Date input boundaries and an orders-only query validation error before service invocation. `AdminOrders.jsx:215`, `src/hooks/useAdminOperations.ts:70`. |

Prepared source changes: `src/components/admin/AdminOrders.jsx` and `src/hooks/useAdminOperations.ts`.

New verification files: `tests/e2e/admin-orders-harness.html`, `tests/e2e/admin-orders-harness.jsx`, `tests/e2e/admin-orders.spec.js`, and this report. Existing shared components were reused without changing their implementation. No database, RLS, financial formula or backend authorization changes.

## Integration boundary identified, not executed

- List: `AdminOrders.jsx:10` → `useAdminOperations.ts:75` → `src/services/admin-operations.service.ts:2` → `src/repositories/admin.repository.ts:74` → `list_admin_orders` RPC.
- Details: `AdminOrders.jsx:78` → `src/services/order.service.ts:254` → `src/repositories/order.repository.ts:72` → the orders API.
- Cancellation: `AdminOrders.jsx:114` → `src/services/order.service.ts:272` → `src/repositories/order.repository.ts:115` → the protected orders API void action (`supabase/functions/orders/index.ts:303`).
- Query source: `supabase/migrations/20261123000000_scope_and_index_admin_sales_lists.sql:9`, with the scoped staff-name correction in `20261123001000_use_scoped_sales_staff_names.sql:7`. Its current signature has no selected-branch or sorting parameters; ordering is fixed at created date/id descending (`20261123000000_scope_and_index_admin_sales_lists.sql:45`). This was source inspection only.

Branch filtering and dataset-wide sorting require frontend controls plus query support. Owner: POS application/backend engineer. Keep company/outlet permission checks and stable pagination when implementing them. Neither requirement is completed by sorting or filtering only the currently loaded page. These missing requirements keep the module incomplete before the integration phase.

## Commands and retained evidence

**VERIFIED PASS** — 15 targeted browser tests, including two payments/audit response-shape checks for the shared hook:

```sh
PLAYWRIGHT_JSON_OUTPUT_NAME=test-results/admin-orders-p0/review.json POS_E2E_BASE_URL=http://127.0.0.1:5173 npx playwright test tests/e2e/admin-orders.spec.js --workers=1 --reporter=list,json --output=test-results/admin-orders-p0/review
```

**VERIFIED PASS** — `npm run lint`, `npm run build:staging`, and `git diff --check -- src/components/admin/AdminOrders.jsx src/hooks/useAdminOperations.ts`. Build retains the existing ExcelJS eval and bundle-size warnings. A staging-mode build is a local artifact, not a deployed staging release.

The initial before run reproduced the keyboard, stale-list and missing-alert failures. Corrected selectors were used to independently reproduce the stale-detail overwrite in `test-results/admin-orders-p0/before-detail-race.json`. Empty-page and reversed-date failures are in `before-page-dates.json`. Two initial exact-text selectors did not match the old combined quantity/name text and were corrected; those failures are not classified as product defects. One later focus assertion assumed mouse clicks focus buttons in WebKit; the final test opens with the keyboard to verify keyboard focus restoration.

Final JSON: `test-results/admin-orders-p0/review.json`. Screenshots under `test-results/admin-orders-p0/review/` include `order-details.png` and `order-list.png`; the earlier `after/` screenshots were also visually inspected. UI comparisons covered the visible breakdown and mobile table/pager. No credentials or real customer data are included.

The browser plugin could not initialise (`node:process` import unavailable); the repository's local Playwright runner worked. The earlier execution rejection supplied only `rejected by user`, with no detailed cause. This pass did not encounter that rejection.

Remaining **NOT VERIFIED**: authenticated AdminShell navigation/permission loading for this change, real API responses, tenant/outlet isolation, database totals, durable cancellation/audit effects, concurrency and staging behavior. These require the subsequent integration/backend verification phase. Local changes are prepared for review and have not been deployed.
