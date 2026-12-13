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
- [ ] Re-run and verify current CI evidence before declaring complete.

## 2. Full terminal
- [x] Responsive mobile navigation and positions UI are present in PR #84.
- [ ] Replace custom canvas chart with TradingView Lightweight Charts.
- [ ] Complete indicators, drawing tools, timeframe/symbol controls and SL/TP overlays.
- [ ] Complete market/limit/stop/stop-limit order workflows and validation.
- [ ] Complete modify, partial close, close-all, pending and history flows across Real and Demo.
- [ ] Verify all layouts and dialogs at 360, 390, 768 and 1366 px in light/dark themes.

## 3. Server-side sync
- [x] Existing account/session API and realtime pathways inspected in PR #84 scope.
- [ ] Server-authoritative sync for balances, orders, positions, history, notifications, favourites and settings.
- [ ] Server-side idempotency and duplicate-order protection.
- [ ] Offline/stale quote safeguards and cross-device integration tests.

## 4. Client portal and back-office
- [ ] Complete responsive client portal workflows.
- [ ] Complete back-office workflows and role-gated actions.
- [ ] Replace remaining prompt/alert/confirm interactions with validated accessible dialogs.
- [ ] End-to-end regression tests for KYC, deposits, withdrawals, transfers, IB and account management.

## 5. Security audit
- [ ] Enumerate and inspect all 33 SECURITY DEFINER functions individually (definition, auth checks, grants, search_path, call sites).
- [ ] Add tests proving a normal authenticated client cannot execute admin actions or access another user's data.
- [ ] Fix confirmed authorization/grant/search_path defects with narrowly scoped migrations.
- [ ] Review pg_net schema placement and leaked-password protection.
- [ ] Re-run Supabase security/performance/health advisors; document intentionally retained warnings with rationale.

## 6. Configurable stop-out
- [ ] Add configurable settings without activating a percentage until the owner supplies it.
- [ ] Add deterministic calculation and regression tests for thresholds, partial liquidation and edge cases.

## 7. Automated tests
- [ ] Money/accounting invariants and rounding tests.
- [ ] Security/RLS/RPC privilege tests.
- [ ] Sync/idempotency/concurrency tests.
- [ ] Terminal browser tests and screenshot artifacts.
- [ ] Record commands, outputs, and known gaps below.

## Current verified findings
- Supabase production project is ACTIVE_HEALTHY, but its only listed branch is `main` with `MIGRATIONS_FAILED`.
- Supabase advisors currently report 33 authenticated-callable SECURITY DEFINER function findings, one pg_net-in-public finding, and leaked-password protection disabled.
- PR #84 is open and explicitly states Lightweight Charts replacement, guaranteed cross-device sync/idempotency, persistent settings storage, complete portal/back-office and Demo E2E are outstanding.
- PR #84 visual workflow previously reported 8 viewport/theme combinations passing; re-run required for current evidence.
- PR #85 is a separate review-only security PR; it is not merged and does not constitute the complete 33-function audit.

## Execution log
- 2026-12-13: Created this checklist on `terminal/step3-responsive-terminal`.
- 2026-12-13: Queried Supabase project status, branches and advisors. No production DDL or financial changes made.
- 2026-12-13: Supabase staging branch quote returned $0.01344/hour. No chargeable branch created.
