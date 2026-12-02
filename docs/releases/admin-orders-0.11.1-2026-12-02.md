# Admin Order Management staging release 0.11.1

Prepared 2 December 2026, Asia/Kuala_Lumpur. Deployment was explicitly requested by the product owner after reviewing the frontend findings.

## Scope

The release contains the Order Management changes documented in `docs/verification/admin-orders-p0-2026-12-02.md`, its three browser fixture/test files, and synchronized package/lockfile version 0.11.1. Financial formulas and backend authorization are preserved.

A separate baseline commit `7c62c40` records previously deployed staging source that was missing from GitHub. Its application/backend source fingerprint exactly matches the recorded staging 0.11.0 fingerprint `207b1f60d0657c2e4ef26ed989e106cb5cb60d210f25dd79aafd213e9642f571`. The baseline also records the existing staging migration history. This does not reapply historical migrations. The main dirty worktree and its unrelated pending changes are preserved outside this isolated release.

## Targets

- GitHub branch: `release/admin-orders-0.11.1`.
- Supabase staging project: `tlknhjkbapqshykfrlbs`.
- Cloudflare staging Worker: `syok-syok-pos-staging`.
- Admin URL: https://syok-syok-pos-staging.jengying0503.workers.dev/admin

## Verification before deployment

- **VERIFIED PASS**: 15 tests in `tests/e2e/admin-orders.spec.js`, rerun from the isolated release source at localhost:5175. Fixture data only; no live order writes.
- **VERIFIED PASS**: `npm run lint` and Git whitespace checks.
- **VERIFIED PASS**: `npm run test:preview-routing`: 22 passed, one optional local runtime test skipped.
- **VERIFIED PASS**: Supabase migration list: 421 matching versions, no pending or remote-only versions. `supabase db push --linked --dry-run` reports up to date with empty migrations/seeds/roles arrays.
- **VERIFIED PASS**: staged source scan found no privileged JWT, secret-key pattern, database URL with credentials, private key or GitHub token. Environment files are excluded.

## Deployment procedure

Build the committed release using `.env.staging`, explicitly set VITE_APP_VERSION=0.11.1 and record commit/build ID/timestamp. Publish the release branch to GitHub. Update only Supabase APP_ENV, APP_VERSION, GIT_COMMIT_SHA, BUILD_ID and BUILD_TIMESTAMP metadata. No function source or database migration deployment is required for this frontend-only change. Deploy the staging Worker with existing variables preserved, then compare live document/asset bytes with the release artifact and verify the sign-in screen.

Deployment outcome, Worker version ID, build metadata and post-deployment checks are recorded separately after execution.

## Remaining

**PARTIALLY VERIFIED**: Order Management remains incomplete because branch filtering and interactive sorting are absent. **NOT VERIFIED**: authenticated staging order reads/voids, RLS, durable audit effects and payment/concurrency workflows. No dedicated staging test credentials were supplied; publication does not establish those checks. Existing ExcelJS eval/bundle-size warnings remain.

## Deployment outcome

**VERIFIED PASS** — Published application commit `8f759e0760035ee611cacbcedfb2a2df598fc9ef` to GitHub branch `release/admin-orders-0.11.1` and Cloudflare staging. Worker version `2c666a0c-413b-4499-b4b4-aea2c0973374` serves 100% of traffic. The preceding Worker version is `c61f0674-b8e1-49ce-8f28-cf247fb3c0b4`.

Build ID: `staging-0.11.1-8f759e076003`. Build time: `2026-12-01T23:58:09Z` (2 December 2026, 07:58:09 Malaysia time). VITE_APP_VERSION was explicitly set to 0.11.1; package and lockfile versions agree.

**VERIFIED PASS** — Supabase staging release metadata APP_ENV, APP_VERSION, GIT_COMMIT_SHA, BUILD_ID and BUILD_TIMESTAMP was updated and read back by digest. The CLI lists secret digests under its `value` field; the verification parser was corrected accordingly. No database migrations, seed records, role changes or function source updates were deployed. The unrelated local 20261201 migrations remain outside this release.

**VERIFIED PASS** — The local staging build and Wrangler dry run passed. Live checks compared six application HTML routes and all 35 versioned assets byte-for-byte with the release artifact. Preview routes and a missing asset returned 404. Live Chromium displayed POS 0.11.1 and sign-in controls with zero page errors; the repeat check completed in 569ms. The frontend connection indicator displayed Connected.

The first live browser smoke timed out waiting five seconds for the email field. A diagnostic check displayed the complete form with no page errors or failed requests; the repeat with a 20-second limit passed. No authenticated staging regression is claimed.

Local evidence is retained in the isolated release checkout `/private/tmp/pos-admin-orders-0.11.1/test-results/release-0.11.1/`: `orders.json`, `migrations-before.json`, `metadata.json`, `supabase-metadata.json`, `deployment.json`, `live-verification.json` and `live-admin-sign-in.png`. These artifacts contain no login credentials and remain excluded from Git.
