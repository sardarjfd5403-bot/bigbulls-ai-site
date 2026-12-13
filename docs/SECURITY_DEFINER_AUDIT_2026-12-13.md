# BIGBULLS SECURITY DEFINER audit — 2026-12-13

## Scope and evidence

Read-only audit of production project `ztiiyulusburxjkpcfxu` using `pg_proc`, `pg_get_functiondef`, `has_function_privilege`, Supabase Security Advisor, and a transaction-scoped impersonation test. No production schema, grants, financial data, or function bodies were changed.

Supabase Advisor reports **33** public SECURITY DEFINER functions executable by `authenticated`. The exact 33 functions were enumerated individually. Every one has a configured function-level `search_path`; the configurations were not uniform. The `anon` role has no EXECUTE privilege on any of these 33.

## Per-function review register

| Function | Intended caller / guard observed | Result |
|---|---|---|
| `admin_adjust_account_balance` | Admin-only; requires non-null `auth.uid()` and `is_bigbulls_admin()`; account/balance constraints and audit ledger | Keep authenticated grant; guard present |
| `admin_adjust_partner_wallet` | Admin-only; requires auth UID and admin predicate; amount/direction validation and ledger | Keep; guard present |
| `admin_broadcast_client_notice` | Admin-only; auth UID and admin predicate; bounded content and audit log | Keep; guard present |
| `admin_complete_withdrawal` | Admin-only; admin predicate; withdrawal/account/pool reservation checks | Keep; guard present |
| `admin_create_topup_card` | Admin-only; auth UID and admin predicate; card generation/expiry/amount checks | Keep; guard present |
| `admin_list_topup_cards` | Admin-only; auth UID and admin predicate | Keep; guard present |
| `admin_list_users` | Admin-only; auth UID and admin predicate | Keep; guard present |
| `admin_review_account_transfer` | Admin-only; auth UID and admin predicate | Keep; guard present |
| `admin_review_partner_payout` | Admin-only; auth UID and admin predicate | Keep; guard present |
| `admin_review_product_order` | Admin-only; auth UID and admin predicate | Keep; guard present |
| `admin_review_trading_account` | Admin-only; auth UID and admin predicate | Keep; guard present |
| `admin_review_wallet_transaction` | Admin-only; auth UID and admin predicate | Keep; guard present |
| `admin_set_partner_status` | Admin-only; auth UID and admin predicate | Keep; guard present |
| `admin_set_user_role` | Admin-only; auth UID and admin predicate | Keep; guard present |
| `admin_update_partner_commission_rate` | Admin-only; admin predicate; no owner predicate expected for global rate settings | Keep; guard present |
| `bb_ai_set_auto_trade` | Client opt-in; auth UID and account ownership checks | Keep; owner-scoped |
| `bb_bbook_admin_control` | Admin-only; auth UID and admin predicate | Keep; guard present |
| `bb_bbook_admin_status` | Admin-only; admin predicate | Keep; guard present |
| `bb_client_bbook_action` | Client B-Book operations; auth UID and account ownership | Keep; owner-scoped |
| `bb_client_bbook_close_all` | Client close-all; auth UID and account ownership | Keep; owner-scoped |
| `client_adjust_demo_balance` | Client Demo-only adjustment; auth UID and account ownership | Keep; owner-scoped |
| `client_funds_transfer` | Client wallet/account transfer; auth UID and source/destination ownership checks | Keep; owner-scoped |
| `client_vip_bonus_status` | Client's own VIP bonus status; auth UID | Keep; owner-scoped |
| `create_client_trading_account` | Client account creation; auth UID | Keep; caller-scoped |
| `ensure_client_wallet` | Creates/loads caller wallet; auth UID | Keep; caller-scoped |
| `get_client_ai_trade_mode` | Client AI preference read; auth UID and account ownership | Keep; owner-scoped |
| `is_bigbulls_admin` | Admin predicate helper; returns boolean for current auth identity | Keep; intentional role-check helper |
| `manage_client_trading_account` | Client account management; auth UID and row ownership; Real account KYC/admin gate | Keep; owner-scoped |
| `partner_dashboard_snapshot` | Partner dashboard; auth UID and partner identity scoping | Keep; caller-scoped |
| `partner_request_payout` | Partner payout request; auth UID and own wallet | Keep; caller-scoped |
| `partner_transfer_to_real_account` | Partner wallet transfer; auth UID and destination account ownership | Keep; owner-scoped |
| `redeem_topup_card` | Client card redemption; auth UID and own active Real USD account | Keep; owner-scoped |
| `set_client_ai_trade_mode` | Client AI mode preference; auth UID and account ownership/KYC gates | Keep; owner-scoped |

## Validation performed

A transaction-scoped SQL test set the role to `authenticated`, set a non-existent UUID as the JWT subject, then invoked every authenticated-executable admin RPC with harmless test arguments. The DO block completed without raising its test-failure exception: each tested admin action rejected the ordinary non-admin identity. The transaction was rolled back. This is evidence for the admin RPC guard path; it is not a substitute for full authenticated-user integration tests with two real test users.

## Narrow hardening change prepared on feature branch

Migration `20261213150000_harden_security_definer_search_paths.sql` normalizes the function-level search path for the 33 API-callable SECURITY DEFINER functions to `pg_catalog, public, auth, pg_temp`. It does **not** revoke grants, alter bodies, or change financial behavior. In the audited production schema, anon/authenticated have USAGE but not CREATE on public, so public objects cannot be shadowed by ordinary clients. The migration has not been applied to production or staging.

## Advisor findings outside the 33-function register

- `pg_net` v0.20.4 is installed in `public` and is marked `extrelocatable=false`. Its `net.http_*` functions are used by `private.enqueue_kyc_approval_email()` and `private.dispatch_pending_kyc_emails()`. A simple `ALTER EXTENSION SET SCHEMA` is not supported. Keep this warning documented until a supported extension reinstall/migration and KYC email worker regression test are prepared; do not drop/reinstall it in production blindly.
- Leaked-password protection is disabled. Supabase documents this as an Authentication → Auth settings control (not a SQL migration). No Auth-settings write tool is connected in this session, so it remains unchanged and the warning stays visible.
- No advisor warning was suppressed or represented as fixed.

## Remaining validation

- Apply the prepared migration to an isolated Supabase staging database and rerun advisors.
- Run positive admin tests using a dedicated staging admin identity and negative tests using a normal staging client identity.
- Test client ownership isolation with two separate test users/accounts.
- Test every RPC body and financial workflow under staging; current transaction test only covers the admin-denial gate.
