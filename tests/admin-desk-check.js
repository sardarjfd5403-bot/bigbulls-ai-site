const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = process.cwd();
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const index = read("index.html");
const shell = read("admin-backoffice-shell.js");
const portal = read("app-deposit-v1.js");
const topups = read("admin-topup-cards.js");
const methods = read("admin-cashier-methods.js");
const migration = read("supabase/migrations/20261219072025_admin_bbook_manual_worker_rpc.sql");
const edge = read("supabase/functions/admin-run-risk-worker/index.ts");
const cashierActions = read("admin-cashier-actions.js");
assert.ok(!cashierActions.includes("prompt("), "Cashier holds must use inline forms, not browser prompts");

const rpcSources = [portal, cashierActions, topups, methods, shell, migration];
for (const [moduleName, source] of [["Admin Desk", shell], ["Client portal", portal], ["Cashier actions", cashierActions], ["Top-up cards", topups], ["Cashier methods", methods]]) {
  assert.ok(!/\\b(?:mockData|fakeData|dummyData|sampleData)\\b/i.test(source), moduleName + " contains a mock-data fallback");
}

for (const rpc of [
  "is_bigbulls_admin","admin_list_users","admin_set_user_role",
  "admin_approve_cashier_tx","admin_reject_cashier_tx","admin_hold_cashier_tx",
  "admin_complete_withdrawal","admin_review_wallet_transaction",
  "admin_list_topup_cards","admin_create_topup_card",
  "admin_adjust_account_balance","admin_review_trading_account","manage_client_trading_account",
  "admin_review_kyc_submission","admin_list_partner_referrals","admin_set_partner_ib_role",
  "admin_adjust_partner_wallet","admin_update_partner_commission_rate","admin_set_partner_status",
  "admin_review_partner_payout","admin_review_partner_application","admin_update_support_ticket",
  "admin_broadcast_client_notice","bb_bbook_admin_status","bb_bbook_admin_control",
  "admin_review_product_order","bb_bbook_adjust_liquidity"
]) assert.ok(rpcSources.some((source) => source.includes(rpc)), "RPC not connected in admin code: " + rpc);


assert.doesNotMatch(index, /admin-backoffice-shell\.js/);
assert.doesNotMatch(index, /admin-cashier-(?:methods|actions)\.js/);
assert.doesNotMatch(index, /admin-topup-cards\.js/);
const clientApp = read("app-deposit-v1.js");
assert.doesNotMatch(clientApp, /Admin Panel/);
assert.match(clientApp, /isAdminStandalone\(\)/);
assert.match(clientApp, /location\.replace\("\/"\)/);
const standalone = read("admin.html");
assert.match(standalone, /__BB_ADMIN_STANDALONE__/);
assert.match(standalone, /app-deposit-v1\.js/);
assert.doesNotMatch(index, /admin-workspace-ui\.(?:js|css)/);
assert.doesNotMatch(index, /admin-finance-queue\.js/);
assert.doesNotMatch(index, /admin-topup-cards\.js/);
assert.doesNotMatch(index, /admin-cashier-methods\.js/);
assert.ok(methods.includes("cashier_methods"), "Live cashier methods module missing");
assert.doesNotMatch(index, /admin-cashier-actions\.js/);
assert.ok(cashierActions.includes("hold.dataset.holdCashier=id"), "Cashier hold action is not wired to live wallet transactions");
assert.ok(portal.includes("data-held=") && cashierActions.includes('card.dataset.held==="true"'), "Held transaction state is not preserved in the finance UI");
const staticIds = [...index.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1]);
assert.equal(new Set(staticIds).size, staticIds.length, "Duplicate static HTML IDs detected");
assert.equal(fs.existsSync(path.join(root, "admin-workspace-ui.js")), false);
assert.equal(fs.existsSync(path.join(root, "admin-workspace-ui.css")), false);
assert.match(index, /admin-backoffice-shell\.js[^>]*><\/script>/);
for (const label of ["Overview","Client Operations","Finance & Treasury","KYC & Compliance","IB & Partners","Support Desk","Dealing & Execution","B-Book Dealing","Products & Licensing","Platform Controls","Growth & Social"]) {
  assert.ok(shell.includes('label:"' + label + '"'), "Missing admin module: " + label);
}
for (const hook of ["data-bb-bbook-worker-run","data-bb-bbook-halt-form","data-bb-bbook-risk-log","data-bb-admin-ticker","data-kpi-clients","data-bb-sidebar-toggle"]) {
  assert.ok(shell.includes(hook), "Missing live UI hook: " + hook);
}
assert.match(migration, /IF NOT public\.is_bigbulls_admin\(\) OR v_user IS NULL/);
assert.match(migration, /p_action='global_halt'/);
assert.match(migration, /p_action='run_worker_now'/);
assert.match(migration, /net\.http_post/);
assert.ok(shell.includes('p_action:"run_worker_now"'), "Manual worker button must use the admin RPC");
assert.match(migration, /UPDATE public\.bb_execution_settings/);
assert.match(migration, /REVOKE ALL ON FUNCTION public\.bb_bbook_admin_control/);
assert.match(edge, /caller\.auth\.getUser\(token\)/);
assert.match(edge, /caller\.rpc\("is_bigbulls_admin"\)/);
assert.match(edge, /x-bbook-secret/);
assert.match(edge, /BBOOK_RISK_WORKER_MANUAL_RUN/);
assert.match(portal, /bb-commission-export/);
assert.ok(portal.includes("Preparing full ledger") && portal.includes(".range(offset,offset+999)"), "Full live commission CSV pagination is missing");
assert.ok(portal.includes("createSignedUrl"), "KYC private-document signed URL workflow missing");
assert.ok(portal.includes("bb-kyc-doc-modal") && portal.includes("data-kyc-doc-view"), "KYC document preview modal missing");
assert.ok(portal.includes("postgres_changes"), "Existing admin Realtime subscriptions missing");
assert.ok(shell.includes("functions.invoke(\"market-data\""), "Live BiQuote ticker is not connected");
assert.ok(shell.includes('viewBox="0 0 100 100"'), "Approved dual-T SVG logo missing");
assert.ok(!shell.includes("#e0a63a"), "Legacy yellow accent leaked into the admin UI");
assert.ok(shell.includes("body.bb-admin-active .client-sidebar"), "Legacy portal sidebar is not unmounted for admins");
assert.ok(shell.includes("body.bb-admin-active .terminal-head.bb-v3-head"), "Legacy portal header is not unmounted for admins");
assert.ok(shell.includes("document.getElementById(ROOT_ID)||page.closest"), "Admin Desk shell does not guard against duplicate mounting");
for (const source of [shell, cashierActions, topups, methods]) {
  assert.ok(!source.includes("prompt("), "Admin workflow still uses a browser prompt");
  assert.ok(!source.includes("alert("), "Admin workflow still uses a browser alert");
}
for (const fallback of ["??100","??500","??2","??4","??10"]) {
  assert.ok(!shell.includes(fallback), "Hardcoded B-Book settings fallback found: " + fallback);
}

assert.match(topups, /admin_list_topup_cards/);
assert.match(topups, /admin_create_topup_card/);
console.log("Admin Desk static checks passed.");
