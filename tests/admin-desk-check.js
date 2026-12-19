const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = process.cwd();
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const index = read("index.html");
const shell = read("admin-backoffice-shell.js");
const portal = read("app-deposit-v1.js");
const finance = read("admin-finance-queue.js");
const topups = read("admin-topup-cards.js");
const migration = read("supabase/migrations/20261219120000_admin_bbook_global_halt.sql");
const edge = read("supabase/functions/admin-run-risk-worker/index.ts");

assert.match(index, /admin-backoffice-shell\.js/);
assert.doesNotMatch(index, /admin-workspace-ui\.(?:js|css)/);
assert.match(index, /admin-finance-queue\.js/);
assert.match(index, /admin-topup-cards\.js/);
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
assert.match(migration, /UPDATE public\.bb_execution_settings/);
assert.match(migration, /REVOKE ALL ON FUNCTION public\.bb_bbook_admin_control/);
assert.match(edge, /caller\.auth\.getUser\(token\)/);
assert.match(edge, /caller\.rpc\("is_bigbulls_admin"\)/);
assert.match(edge, /x-bbook-secret/);
assert.match(edge, /BBOOK_RISK_WORKER_MANUAL_RUN/);
assert.match(portal, /bb-commission-export/);
assert.match(finance, /admin_approve_cashier_tx/);
assert.match(finance, /admin_reject_cashier_tx/);
assert.match(topups, /admin_list_topup_cards/);
assert.match(topups, /admin_create_topup_card/);
console.log("Admin Desk static checks passed.");
