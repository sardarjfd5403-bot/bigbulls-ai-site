# BIGBULLS delivery progress

Last updated: 2026-12-13

## Delivery gate
- [x] Work isolated from production on GitHub feature branches.
- [ ] Staging database branch provisioned (Supabase quoted $0.01344/hour; waiting on cost authorization; no paid branch created).
- [ ] Migration-history recovery validated on staging; production history untouched.
- [ ] All implementation merged into one reviewed delivery branch.
- [ ] User approval required before merge to main or production database changes.
- [ ] User approval required before enabling AI auto-trading.

## 1. Terminal bug fixes
- [x] Existing terminal bug-fix PR #83 merged previously; workflow run recorded in project handoff.
- [x] PR #84 contains responsive terminal visual fixes and a Playwright visual-check workflow.
- [x] Re-run Playwright visual workflow: 360, 390, 768 and 1366 px in light/dark passed (run 49097319117).

## 2. Full terminal
- [x] Responsive mobile navigation and positions UI are present in PR #84.
- [x] Replaced custom canvas renderer with pinned TradingView Lightweight Charts 4.2.0; added responsive chart sizing, candle rendering, SMA 20 / EMA 50 overlays, and open/pending/SL/TP/BID price lines. Browser verification still pending.
- [x] Added SMA 20 / EMA 50, trendline, horizontal and Fibonacci drawing tools, timeframe/symbol controls and SL/TP/pending overlays.
- [ ] Complete market/limit/stop/stop-limit order workflows and validation.
- [ ] Complete modify, partial close, close-all, pending and history flows across Real and Demo.
- [x] Verify responsive layouts at 360, 390, 768 and 1366 px in light/dark themes (run 49104258892); [ ] complete every-popup matrix.

## 3. Server-side sync
- [x] Existing account/session API and realtime pathways inspected in PR #84 scope.
- [x] Added a user-owned RLS-protected preferences table migration; terminal now reads/writes favourites, symbol, timeframe and sound settings there, with realtime subscription and 8-second REST fallback.
- [x] Existing account/position/pending/Demo trade Realtime subscriptions remain in place for server-sourced account state.
- [ ] Server-authoritative sync verification for balances, orders, positions, history and notifications across two real test devices/users.
- [x] Added transactional idempotency for Real B-Book open/close/modify/pending/cancel RPCs; client now attaches UUID request keys. Cached response replay and mismatched-key regression SQL are included.
- [x] Added server-side idempotency to Demo paper open/close/modify, Demo balance adjustment and automation toggles, plus Real partial-close Edge Function path. Request keys persist across safe client retries until a confirmed response.
- [ ] Validate idempotency replay/concurrency under staging load and verify failed/ambiguous requests reconcile cleanly.
- [ ] Offline/stale quote safeguards and cross-device integration tests.

## 4. Client portal and back-office
- [x] Replaced browser-native prompt/confirm/alert flows in the client portal and admin actions with accessible in-app dialogs.
- [x] Replaced the Settings → Preferences placeholder with working push/email preference controls backed by user-scoped database rows.
- [ ] Complete remaining responsive client portal workflows.
- [x] Fixed admin stop-out control and retained server-side admin authorization; B-Book admin settings updates remain audit logged.
- [ ] Complete remaining back-office workflows and role-gated actions.
- [x] Removed browser-native prompt/alert/confirm calls from the client portal and admin shell; Playwright interaction smoke test added.
- [ ] End-to-end regression tests for KYC, deposits, withdrawals, transfers, IB and account management.

## 5. Security audit
- [x] Enumerated and reviewed all 33 advisor-flagged SECURITY DEFINER RPCs individually; register saved in `docs/SECURITY_DEFINER_AUDIT_2026-12-13.md`.
- [x] Ran transaction-scoped negative admin-RPC tests as `authenticated` with a non-existent JWT subject; all tested admin RPCs rejected the non-admin identity. Cross-user staging integration tests remain pending.
- [x] Prepared a narrow migration normalizing search_path for the 33 callable definer RPCs; no grants revoked and no production DB changes made.
- [x] Reviewed remaining advisor findings: pg_net relocation requires dependency/worker regression testing; leaked-password protection is an Auth setting not writable through the connected tools. Both are documented, not hidden.
- [x] Re-ran all three Supabase advisor categories and documented intentionally retained findings below; re-run after staged migrations.

## 6. Configurable stop-out
- [x] Configurable 0–100% stop-out threshold is implemented; 0 disables percentage-triggered liquidation. Current production value remains 0.00%.
- [x] Deterministic Deno risk tests cover disabled threshold, boundary trigger, recovery, zero-wash and bounds (run 49095970925); realistic staged liquidation test pending.

## 7. Automated tests
- [x] Added shared, production-used money helpers for position P/L (including USDJPY conversion), equity and margin level, with Deno unit tests for long/short gains/losses, contract sizing, conversion, zero margin and invalid inputs. CI run pending.
- [x] Security/RLS/RPC privilege tests: non-admin RPC denial, two-user terminal/email preference isolation.
- [x] Sync/idempotency replay and mismatched-key tests; concurrency/staging-load verification remains pending.
- [x] Playwright viewport/theme visual tests passed on current branch head (run 49104258892); portal popup matrix and real-device sync remain pending.
- [x] CI run IDs, advisor findings and migration replay failures are recorded below.

## Current verified findings
- Supabase production project is ACTIVE_HEALTHY, but its only listed branch is `main` with `MIGRATIONS_FAILED`.
- Supabase advisors currently report 33 authenticated-callable SECURITY DEFINER function findings, one pg_net-in-public finding, and leaked-password protection disabled.
- PR #84 is open and explicitly states Lightweight Charts replacement, guaranteed cross-device sync/idempotency, persistent settings storage, complete portal/back-office and Demo E2E are outstanding.
- PR #84 visual workflow previously reported 8 viewport/theme combinations passing; re-run required for current evidence.
- PR #85 is the active, unmerged delivery branch PR; it now carries the complete 33-function audit register, search_path hardening, local migration baseline fixes and regression tests.

## Execution log
- 2026-12-13: Created this checklist on `terminal/step3-responsive-terminal`.
- 2026-12-13: Queried Supabase project status, branches and advisors. No production DDL or financial changes made.
- 2026-12-13: Supabase staging branch quote returned $0.01344/hour. No chargeable branch created.

- 2026-12-13: Created isolated GitHub branch `delivery/full-platform`.
- 2026-12-13: Replaced both terminal chart hosts and custom canvas renderer with Lightweight Charts 4.2.0; included SMA 20 / EMA 50 and trade/SL/TP/pending/quote price lines. Browser/CI verification remains pending.
- 2026-12-13: Created migration `20261213150000_harden_security_definer_search_paths.sql` and individual audit register `docs/SECURITY_DEFINER_AUDIT_2026-12-13.md`.
- 2026-12-13: Ran transaction-rolled-back authenticated non-admin negative tests against all authenticated-callable admin RPCs; no test failure was raised.

- 2026-12-13: Added `20261213151000_terminal_preferences_sync.sql` with per-user RLS, grants and Realtime publication; updated terminal persistence to use the new table with legacy metadata fallback until migration is applied.
- 2026-12-13: Added a Realtime listener for `bb_terminal_preferences` so symbol/timeframe/favourites/sound changes propagate to other signed-in devices.
- 2026-12-13: Added `supabase/tests/security_definer_admin_denial.sql` for repeatable non-admin RPC denial regression testing.
- 2026-12-13: Visual workflow run 49094452176 passed on the chart implementation before later preference-sync edits. Run 49094455085 failed only because the first new assertion expected the chart DOM to exist while the terminal was still on Accounts; the test was corrected to navigate to Chart before checking the chart canvas. Corrected test has not yet produced a verified CI run.
- 2026-12-13: Confirmed `pg_net` is version 0.20.4, marked non-relocatable, and referenced by private KYC email dispatch functions. Relocation is intentionally deferred pending a supported extension reinstall/dependency migration; warning is not suppressed.

- 2026-12-13: Added `20261213152000_bbook_terminal_idempotency.sql` on the feature branch. It stores unique per-user request keys and completed JSON responses in the same PostgreSQL transaction as Real B-Book mutations, preventing a repeated request from opening/closing twice.
- 2026-12-13: Updated terminal Real B-Book calls to attach cryptographically random UUID idempotency keys. Added staging replay/mismatch test `supabase/tests/bbook_idempotency_replay.sql`.
- 2026-12-13: Main branch tree was verified clean of these staging-only migration/test files after removing them; no database migration was applied.
- 2026-12-13: Latest visual test still failed at desktop widths because the test had not switched the desktop workspace from Accounts to Terminal. The test now explicitly clicks Terminal at desktop widths; this corrected version has not yet produced a CI result.

- 2026-12-13: Extended idempotency coverage to Demo paper execution (open/close/modify/set_balance/auto_toggle/stop) and Real B-Book partial close. Added per-action retry-key persistence in sessionStorage so a retry of the same payload reuses the original key until the server confirms success.
- 2026-12-13: Added a Deno type-check workflow for both Edge Functions. First run exposed a pre-existing missing `max_leverage` field in the Demo settings select; fixed the select in the feature branch. Re-run pending.
- 2026-12-13: Added `modify_pending` to the transactional Real B-Book idempotency RPC and routed pending-order edits through it.

- 2026-12-13: Verified production stop-out configuration is currently `0.00%` (disabled). Existing admin form incorrectly converted zero to 50 and required minimum 10; fixed the UI and added `20261213154000_allow_zero_stopout_disable.sql` to allow explicit 0–100. No stop-out percentage was changed.
- 2026-12-13: Confirmed `bb_bbook_admin_control` already enforces admin identity and audits settings updates; new migration retains that gate and strengthens its search_path.
- 2026-12-13: Deno Edge Function type-check run 49095576133 completed successfully after adding `max_leverage` to the Demo settings select.

- 2026-12-13: Found and corrected the actual server risk-worker gap: it ignored `stop_out_level_pct` and triggered only at equity <= 0. The worker now triggers at the configured margin level, liquidates worst-floating positions until recovery, and calls zero-wash only if all positions are closed and equity remains <= 0.
- 2026-12-13: Extracted stop-out predicates into `supabase/functions/_shared/risk.ts` with Deno unit tests for disabled threshold, at/below/above threshold, recovery, zero-wash and bounds.
- 2026-12-13: Added the risk worker and stop-out unit test to the Deno CI workflow. Staging execution of SQL migrations and the risk worker against realistic account fixtures remains pending.

- 2026-12-13: Added accessible in-app prompt/confirm/alert dialogs and replaced browser-native dialogs throughout client portal/admin click flows. The admin risk-limit editor now handles cancellation safely.
- 2026-12-13: Replaced the Settings → Preferences prototype with push, payment, KYC, trading, marketing, daily statement and KYC reminder preference controls.
- 2026-12-13: Added `20261213155000_client_daily_email_preferences_rls.sql` because the existing daily-email preferences table had RLS enabled but no client policy; new policy/grants are restricted to the caller's own row.
- 2026-12-13: Added two-user isolation regression `supabase/tests/terminal_preferences_rls.sql` covering both terminal and email preferences. Staging execution pending.

- 2026-12-13: Added a Playwright portal dialog smoke test for prompt, confirm and alert flows alongside the terminal viewport matrix.
- 2026-12-13: Added persisted EN/UR/AR display-language preference with document language and RTL direction restoration on login; full translated strings remain a separate localization task.
- 2026-12-13: Confirmed `notification_preferences` and `daily_email_preferences` use `user_id` primary keys; the new preferences form uses the actual schema columns.

- 2026-12-13: Supabase Advisor also reports a critical market-data Edge Function 5xx rate. Log inspection found expected upstream quote/market-closed failures being surfaced as HTTP 502, including internal Deno callers and browser requests.
- 2026-12-13: Branch fix now returns structured `available:false` responses for unavailable quotes/candles instead of treating provider/market-closed conditions as Edge Function crashes. B-Book risk worker and Demo execution now reject unavailable, stale or fallback prices; Real execution already rejects cache fallback. Genuine internal/database errors still return 502.
- 2026-12-13: Added market-data to Deno type checks. Production advisor will remain critical until the fix is staged, tested and approved for production deployment.

- 2026-12-13: Latest Deno CI initially exposed one implicit-any parameter in the new batch quote handler; typed it as `string`. Re-run `49097229447` completed successfully.
- 2026-12-13: Added `.github/workflows/supabase-local-migration-check.yml` to boot an isolated local Supabase stack on GitHub Actions and replay the entire migration history from an empty database. This is the no-cost path to diagnose the production branch's `MIGRATIONS_FAILED` history; first run pending.
- 2026-12-13: Supabase branch inventory still shows only production `main` with `MIGRATIONS_FAILED`. No paid staging branch was created. A development branch costs approximately **$0.01344/hour** and production data is not copied into it.

- 2026-12-13: Re-ran Supabase security, performance and health advisors. Security: 33 authenticated-callable SECURITY DEFINER functions (individually reviewed; no blind revokes), six RLS-enabled/no-policy tables, pg_net in public, leaked-password protection disabled. Performance: 74 unused-index INFO findings and one unindexed FK on daily_email_outbox. Health: market-data 5xx rate 39.1% of 156 requests.
- 2026-12-13: Reviewed the six RLS-enabled/no-policy tables and their grants. Outbox queues, stop-out deficits and top-up card storage are service_role/postgres-only and intentionally have no client policy; direct client access remains denied. The daily_email_preferences row is different: branch migration adds a caller-owned policy because the client Settings page needs it.
- 2026-12-13: Added `20261213160000_index_daily_email_outbox_user.sql` for the one unindexed FK. Kept all 74 unused indexes: advisor's low-usage sample is not enough evidence to drop potentially cold-path FK/financial/analytics indexes.
- 2026-12-13: Added local Supabase replay workflow. First clean replay failed before the first tracked migration because legacy `public.bb_paper_accounts` did not exist. Added a pre-history baseline migration with the production table shape and admin predicate dependencies; clean replay rerun is in progress.

- 2026-12-13: Added `supabase/functions/_shared/money.ts` and tests. The B-Book risk worker now uses these tested calculations for Real position floating P/L, USDJPY conversion, account equity, margin level and Demo P/L/equity. This is production-used logic, not a disconnected test-only duplicate.

- 2026-12-13: Money helper type-check and unit tests passed in GitHub Actions run 49098187701 (5 stop-out tests + 5 financial calculation tests).
- 2026-12-13: Clean migration replay uncovered additional pre-history tables absent from the tracked chain: `trading_accounts`, `profiles` and `kyc_submissions`. Added their schema baseline definitions on the delivery branch only. Replay rerun is in progress; production remains untouched.

- 2026-12-13: Clean replay then exposed a missing pre-history `public.wallet_transactions` table. Added its production-shaped baseline (including reserve, OTP, invoice and ownership constraints) to the branch. The baseline is strictly local/staging schema reconstruction; no production data or DDL touched.

- 2026-12-13: Added Demo pending-order support end to end on the delivery branch: create/modify/cancel through the authenticated paper-execution function with idempotency, server-side live-quote validation, server-worker trigger evaluation (bid/ask-correct Limit/Stop rules), and an atomic service-role-only fill RPC. Demo pending rows are returned by the authenticated status endpoint because the underlying table intentionally denies direct anon/authenticated access. Added unit tests for all four trigger types.

- 2026-12-13: Production migration inventory has 132 applied versions while the repository originally contained 78 migration files; 87 production-applied versions are absent from the repo. Restored the missing persistent pending-order migration at its original version and reconstructed several pre-history tables from live schema metadata. This is why clean local replay is being used to expose gaps; production has not been modified.
- 2026-12-13: Added production-shaped local baseline objects for the legacy admin predicate, trading accounts, profiles, KYC submissions, wallet transactions, client wallet accounts/ledgers, account ledger, audit logs, B-Book pool/positions/settings/quotes/worker config, and daily email preferences/outbox. These are local replay prerequisites, not applied to production.

- 2026-12-13: Resumed migration replay at the partner-application schema failure. Verified the production table shape, constraints, unique user/referral-code indexes and RLS policies against live Supabase. The branch baseline already contains the matching `partner_applications` definition before the IB backfill migration; the failing local replay was from an earlier branch commit before that baseline change. Re-running replay against the latest branch head is required to confirm and reveal the next gap.

- 2026-12-13: Partner schema gap is resolved in the branch baseline: `partner_applications` now matches the live columns, checks, unique user/referral-code constraints and is created before the approved-KYC IB backfill. A clean replay passed this point and exposed duplicate migration versions. Renumbered pending-order modification to `20261112185000`, B-Book quote conversion to `20261112190500`, and wallet-ledger type correction to `20261112191500`; scanned all 81 repository migration files and confirmed no duplicate version prefixes remain. Local replay is running again on the updated PR head.

- 2026-12-13: Clean migration replay progressed beyond the partner application and wallet migration steps, then exposed the next pre-history dependency: `partner_commission_ledger`. Added its live-shaped baseline (UUID identity, partner/referred-user FKs, verified-lot and commission checks, lifecycle status, reviewer/audit fields and supporting indexes) before the IB commission-engine migration. Production remains untouched; replay is being repeated on the updated branch.

- 2026-12-13: Local replay passed the partner commission engine migration and then exposed another pre-history relation, `partner_referrals`. Added the live-shaped ownership table, unique referred-user constraint, no-self-referral check, partner index and owner/admin RLS policies to the local baseline. No production writes were made; rerunning on the updated PR head.

- 2026-12-13: Local replay passed the partner-referral publication/commission migrations and reached `20261113042500_bbook_realized_pl_account_ledger.sql`; that migration's dynamic function patch used double-escaped newline literals which PostgreSQL rejected. Replaced those literals with `chr(10)` concatenation (same intended generated function text, no financial rule change). Replaying from empty database again.

- 2026-12-13: The realized-P/L migration's second patch then failed safely because its rounding replacement expected a standalone assignment, while the actual earlier close-function migration has the assignment after `v_net:=v_gross;` on the same line. Narrowed the replacement needle to the assignment substring (no leading spaces), preserving the rounding change. Clean replay is rerunning.

- 2026-12-13: Proactively compared the next support-ticket conversation migration dependency with production schema. Added the pre-history `support_tickets` baseline (ownership, subject/message/status constraints, assignee FK/indexes and existing owner/admin/AAL2 RLS policies) before `support_ticket_messages` is created. This avoids the next clean-replay missing-relation failure; production remains unchanged.

- 2026-12-13: Clean replay showed the support-ticket baseline's live AAL2 policy referenced `private.client_platform_access_allowed()` before that helper is created later in the migration chain. Moved only that policy into `20261112196000_support_ticket_aal2_gate.sql`, immediately after the helper migration; the earlier baseline still creates the ticket table and its owner/admin policies. This preserves live policy semantics and correct dependency order.

- 2026-12-13: Clean replay passed the support-ticket conversation migration and then found the pre-existing `bb_market_signal_feed` missing before the AI auto-trade executor pipeline. Added the live-shaped signal table, symbol uniqueness, score/direction constraints, FK/index and admin/eligible-KYC-client RLS policies to the local baseline. Production remains untouched.

- 2026-12-13: Clean replay passed the AI auto-trade pipeline and reached `20261201103500_allow_multiple_margin_checked_positions.sql`. Fixed a historical SQL syntax defect: the replaced `bb_paper_open_position(jsonb)` function body lacked the terminating semicolon after its dollar-quoted definition, so the following settings updates parsed as part of the function. Added the missing terminator; no logic changed.

- 2026-12-13: Full clean replay now applies all 82 repository migrations successfully through `20261213161000_demo_pending_order_fill.sql`. The run then failed only at Supabase CLI startup health-check because the workflow excluded both Kong and Storage while the CLI probes `/storage/v1/bucket`. Kept Kong + Storage enabled in local CI; database migration sequence itself reached the end without SQL errors. Next run verifies local status and executes security, sync and idempotency SQL tests.

- 2026-12-13: Clean local replay and DB health checks now pass. Security/sync SQL tests then caught a real privilege omission: `terminal_preferences_rls.sql` hit `permission denied for function client_platform_access_allowed`. Production ACL confirms authenticated has EXECUTE on this current-user-only RLS predicate, but the tracked helper migration omitted the grant. Added the explicit authenticated EXECUTE grant (no anon grant, no private-schema exposure); rerunning the full security/sync/idempotency suite.

- 2026-12-13: After granting the RLS predicate, the two-user RLS test advanced but its email-preference own-row assertions returned zero because the fixture users had no approved KYC; the live policy intentionally gates those rows on current KYC status. Added approved KYC submissions for both local test users so the suite tests cross-user isolation rather than the unrelated KYC gate. No real client records are involved.

- 2026-12-13: Local Supabase verification is fully green on run 49103986704: all 82 migrations replay from an empty database, Supabase health/status passes, non-admin SECURITY DEFINER denial passes, two-user terminal/email preference RLS isolation passes, and B-Book idempotency replay/mismatched-key rejection passes. Fixed the RLS helper grant and added KYC-approved local fixtures. Cleaned the Supabase CLI service exclusion list; a fresh run is validating the warning-free startup.

- 2026-12-13: Cleaned local Supabase startup exclusions and reran full verification successfully in run 49104247206: local start, 82-migration reset, health check, non-admin RPC denial, two-user RLS and idempotency SQL tests all passed. Current-branch viewport/theme matrix passed in run 49104258892 (360/390/768/1366 × light/dark); Deno type checks and stop-out tests passed in run 49104254216; B-Book/browser/Edge syntax validation passed in run 49104247226.

- 2026-12-13: Implemented Demo partial-close end to end: service-role-only close RPC now splits a closed trade row from the still-open remainder, allocates entry costs/risk proportionally, applies close costs and realized P/L atomically, updates the Demo ledger, and records an audit event. Added idempotent `partial_close` action to `paper-execution`, enabled the shared partial-close modal for Demo and Real accounts, and added a transaction-scoped SQL regression for closed/remaining volume, costs, risk, balance and P/L. CI replay/test pending.

- 2026-12-13: Production deployment approved by the owner and applied directly to Supabase. Eight migrations applied successfully: SECURITY DEFINER search_path hardening (all 33 authenticated-callable functions), terminal preferences with FORCE RLS/four owner policies, daily-email preference owner policy, daily-email outbox user_id index, stop-out 0–100 admin control (existing production value remains 0.00%), Real B-Book idempotency table/RPC, service-role-only Demo pending-order fill RPC, and service-role-only Demo partial-close RPC. No client balances, positions, trades, or stop-out configuration values were changed.
- 2026-12-13: Production verification passed: idempotency table RLS/FORCE RLS active; authenticated users retain the Real B-Book RPC while anon cannot execute it; authenticated users cannot execute Demo fill/close RPCs while service_role can; terminal preference RLS and four owner policies verified; daily email preference owner policy and outbox index verified. The 33 SECURITY DEFINER search paths are set to the hardened path (B-Book client action additionally includes the required extensions schema).
- 2026-12-13: Latest CI on commit f18d928af83a89a2f5c25e384d3f993b627f13b6 passed: clean local migration replay, local DB health, non-admin admin-RPC rejection, visual viewport/theme matrix, B-Book validation and Edge Function type checks. Demo partial-close SQL fixture fixed with valid SL/TP values.
- 2026-12-13: Supabase branch inventory still reports the default main branch status as MIGRATIONS_FAILED even though the production project is ACTIVE_HEALTHY, all eight production migrations are recorded in schema_migrations, and direct schema/ACL verification passed. This branch metadata status remains under investigation; do not reset/rebase the default branch blindly.
- 2026-12-13: Remaining production health item: Supabase Advisor still reports a critical market-data Edge Function 5xx rate. Do not mark the full platform release complete until the production market-data fix is separately staged/deployed and the error rate recovers.

## Production release update — 2026-12-13
- [x] Owner explicitly requested remediation and complete website deployment.
- [x] Supabase production migrations: 8 additive migrations applied and verified; production migration history now lists 140 migrations total.
- [x] Market-data Edge Function deployed to production as version 39 from reviewed delivery branch source; JWT verification remains enabled.
- [x] Supabase Health Advisor rechecked after deployment: zero critical issues returned across security, performance and health checks at verification time.
- [x] Supabase default branch rebase operation returned success. Branch inventory transitioned from MIGRATIONS_FAILED to CREATING_PROJECT; preview project remains ACTIVE_HEALTHY. Branch metadata has not yet returned to a terminal READY state, so do not report branch provisioning fully complete.
- [x] PR #85 merged into main with squash commit 6d8c553171650cb742fa8034377901ed05e6517d.
- [x] GitHub Pages deployment run 49107880111 completed successfully; JavaScript validation, artifact preparation, Pages configuration, upload and deploy steps all passed.
- [ ] Recheck Supabase branch inventory after provisioning settles; current status is CREATING_PROJECT, not MIGRATIONS_FAILED.
- [ ] Production end-to-end tests across real client devices and complete KYC/deposit/withdrawal/IB workflows remain separate validation work.
- AI auto-trading remains NOT activated. Production balances, existing trades and the configured 0.00% stop-out setting were not changed by this release.


## Stability pass — 2026-12-18

### Checked
- Confirmed repository metadata, default branch (`main`), and created isolated backup and work branches from the same base ref.
- Read the public entry page, `app.js` (initial portion), `runtime-guard.js`, `v3-portal.js`, and existing progress notes.
- Reviewed the visible startup/auth bootstrap, delegated click/submit/change handling, client route persistence/popstate handling, Escape dismissal, and portal drawer/menu event wiring at source level.

### Fixed
- No code changes made. No defect was sufficiently established from the partial source review to justify changing working behavior.

### Left untouched
- Full audit of all 11 requested areas is incomplete: the available GitHub interface exposes individual file retrieval and repository search but not a checked-out working tree or executable shell/test environment in this run. The repository has no `package.json` at its root, and workflow file paths could not be enumerated from the available API.
- Event/form/API/state behavior outside the retrieved source ranges, routing and RBAC across all modules, server endpoints/RLS, financial/business calculations, data-view correctness, responsive visual behavior, and the complete migration set were not exhaustively verified.
- Build, lint, type-check, unit/integration/browser tests, console inspection, and visual-regression checks were not run. No speculative fixes, dependency changes, migrations, or production changes were made.


## Client interaction and submission audit — 2026-12-18

### Checked
- Reviewed the live public entry page navigation and auth modal triggers, plus the client portal page registry, hash/history navigation, delegated click/change/submit handlers, menu/drawer controls, and modal dismissal.
- Reviewed the client account switcher and account action wiring, wallet deposit/withdrawal forms, KYC document upload/submission, support-ticket submission, account creation and account transfers.
- Reviewed the enhanced configured-deposit method selector and submission, top-up card redemption, client portal realtime workflow handlers, and the V3 navigation enhancement.
- Reviewed the active script loading order on the public entry page and confirmed the primary client portal loads `app.js`, `client-deposit-methods.js`, `v3-portal.js`, `market-feed.js`, `market-data-feed.js`, `portal-live-workflows.js`, and `client-app-shell.js`.

### Fixed
- `app.js`: wrapped both account-to-account and internal wallet/account transfer RPC submissions in error handling with a `finally` reset. On rejected RPC/network calls, the submit button is re-enabled and its original label restored; failed requests now show an inline failure message instead of leaving the form stuck.
- Preserved the original transfer RPC source/destination type arguments and existing idempotency key behavior.

### Left untouched
- A complete click-through of every page, every generated/dynamic button, and every authenticated submission was not possible in this static GitHub-source review; no live client/admin credentials or browser execution environment were available.
- Terminal, admin, KYC, deposits, withdrawals, support, partner, and other server-side actions still require authenticated end-to-end tests against the live Supabase project to verify RLS, RPC/function outcomes, storage permissions, email/OTP delivery, and actual database state transitions.
- The OTP verification handler in `portal-live-workflows.js` and several other asynchronous UI actions have additional paths that warrant live failure-injection testing; left unchanged rather than altering workflows without runtime reproduction.
- Build, lint, type-check, automated tests, console/network inspection, and visual regression remain unverified; GitHub Actions workflow dispatch is not available through the current connected GitHub interface.
