import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const cors = {
  "Access-Control-Allow-Origin": "https://bigbullsglobalmarket.is-an.ai",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY");
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    if (!url || !anon || !service || !token) return reply({ error: "Authenticated admin session required" }, 401);

    // Verify the caller's JWT and admin role using the caller-scoped client.
    const caller = createClient(url, anon, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await caller.auth.getUser(token);
    if (userError || !userData.user) return reply({ error: "Invalid or expired session" }, 401);
    const { data: isAdmin, error: roleError } = await caller.rpc("is_bigbulls_admin");
    if (roleError || isAdmin !== true) return reply({ error: "Admin permission required" }, 403);

    const adminDb = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: config, error: configError } = await adminDb.from("bb_bbook_worker_config")
      .select("enabled,worker_secret").eq("singleton", true).single();
    if (configError || !config) return reply({ error: "Risk worker configuration unavailable" }, 503);
    if (config.enabled !== true) return reply({ error: "Risk worker is paused. Enable it before running a scan." }, 409);
    if (!config.worker_secret) return reply({ error: "Risk worker secret is not configured" }, 503);

    const workerResponse = await fetch(url + "/functions/v1/bbook-worker", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-bbook-secret": config.worker_secret },
      body: "{}",
      signal: AbortSignal.timeout(120000),
    });
    const workerBody = await workerResponse.json().catch(() => ({ error: "Risk worker returned invalid JSON" }));
    if (!workerResponse.ok || workerBody.ok !== true || workerBody.paused === true) {
      return reply({ error: workerBody.error || workerBody.message || "Risk worker did not complete", worker: workerBody }, workerResponse.status || 502);
    }

    const details = {
      source: "admin_manual_run",
      processed: workerBody.processed ?? 0,
      closed: workerBody.closed ?? 0,
      pending_filled: workerBody.pending_filled ?? 0,
      pending_rejected: workerBody.pending_rejected ?? 0,
      margin_call_accounts: workerBody.margin_call_accounts ?? 0,
      errors: workerBody.errors ?? 0,
      generated_at: workerBody.generated_at ?? new Date().toISOString(),
    };
    const { error: auditError } = await adminDb.from("admin_audit_logs").insert({
      actor_user_id: userData.user.id,
      action: "BBOOK_RISK_WORKER_MANUAL_RUN",
      entity_type: "bbook_worker_config",
      entity_id: "singleton",
      details,
    });
    if (auditError) return reply({ error: "Risk scan completed but audit-log write failed", details }, 500);
    const { error: tradeAuditError } = await adminDb.from("bb_trade_audit_events").insert({
      actor_user_id: userData.user.id,
      event_type: "BBOOK_RISK_WORKER_MANUAL_RUN",
      entity_type: "bbook_worker_config",
      details,
    });
    if (tradeAuditError) return reply({ error: "Risk scan completed but trade activity log write failed", details }, 500);
    return reply({ success: true, worker: workerBody, activity: details });
  } catch (error) {
    console.error("admin-run-risk-worker:", error);
    return reply({ error: error instanceof Error ? error.message : "Manual risk scan failed" }, 500);
  }
});
