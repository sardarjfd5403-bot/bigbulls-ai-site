import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
import { normalizeStopOutThreshold, shouldContinueStopOut, shouldFinalizeStopOut, shouldTriggerStopOut } from "../_shared/risk.ts";
import { calculateEquity, calculateMarginLevel, calculatePositionPnl } from "../_shared/money.ts";
import { shouldTriggerPendingOrder } from "../_shared/pending.ts";

const cors = {
  "Access-Control-Allow-Origin": "https://bigbullsglobalmarket.is-an.ai",
  "Access-Control-Allow-Headers": "content-type, x-bbook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const SYMBOLS = new Set(["EURUSD","GBPUSD","USDJPY","XAUUSD","BTCUSDT","ETHUSDT","BNBUSDT","SOLUSDT","XRPUSDT","DOGEUSDT"]);
const normalize = (v: unknown) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const marketOpen = (symbol: string, now = new Date(), holidays: Set<string> = new Set()) => {
  if (symbol.endsWith("USDT") || ["BTCUSD","ETHUSD","BNBUSD","SOLUSD","XRPUSD","DOGEUSD"].includes(symbol)) return true;
  const day = now.getUTCDay();
  return day >= 1 && day <= 5 && !holidays.has(now.toISOString().slice(0,10));
};
const category = (s: string) => s === "XAUUSD" ? "XAUUSD" : s.endsWith("USDT") ? "CRYPTO" : "FX";

const paperContract = (s: string) => ["EURUSD","GBPUSD","USDJPY"].includes(s) ? 100000 : s === "XAUUSD" ? 100 : 1;
function paperCosts(symbol: string, side: string, qty: number, mid: number) {
  const s = normalize(symbol);
  const bps = s === "XAUUSD" ? 3 : s.endsWith("USDT") ? 8 : 1.2;
  const halfSpread = mid * bps / 20000;
  const slipPrice = mid * 0.5 / 10000;
  const adverse = halfSpread + slipPrice;
  const fill = side === "BUY" ? mid + adverse : mid - adverse;
  const size = paperContract(s);
  return {
    fill,
    spread_cost: halfSpread * qty * size,
    slippage: slipPrice * qty * size,
    commission: s.endsWith("USDT") ? mid * qty * 0.0005 : 3.5 * qty,
  };
}

async function getQuote(symbol: string, settings: any, url: string, anon: string) {
  if (!SYMBOLS.has(symbol)) throw new Error("Unsupported B-Book symbol: " + symbol);
  let mid = 0, provider = "";
  if (symbol.endsWith("USDT")) {
    const r = await fetch("https://data-api.binance.vision/api/v3/ticker/price?symbol=" + encodeURIComponent(symbol), { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error("Crypto reference feed unavailable (" + r.status + ")");
    mid = Number((await r.json()).price);
    provider = "Binance Spot Reference";
  } else {
    const map: Record<string,string> = { EURUSD:"EUR/USD", GBPUSD:"GBP/USD", USDJPY:"USD/JPY", XAUUSD:"XAU/USD" };
    const r = await fetch(url + "/functions/v1/market-data", {
      method: "POST",
      headers: { "Content-Type":"application/json", apikey:anon, Authorization:"Bearer " + anon },
      body: JSON.stringify({ action:"quote", symbol:map[symbol] }),
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw new Error("Market reference feed unavailable (" + r.status + ")");
    const quote = await r.json();
    if (quote.available === false || quote.fallback === true || quote.stale === true || quote.marketState === "closed") {
      throw new Error("Fresh live market quote unavailable; stop-out marking paused rather than using a cached or closed-market price.");
    }
    mid = Number(quote.price);
    provider = "BiQuote Live Reference";
  }
  if (!(mid > 0) || !Number.isFinite(mid)) throw new Error("Invalid reference price for " + symbol);
  const spreads = settings.spread_bps || {};
  const bps = Math.max(0, Math.min(100, Number(spreads[category(symbol)] ?? 2)));
  const half = bps / 20000;
  return { symbol, mid, bid:mid*(1-half), ask:mid*(1+half), spread_bps:bps, provider, quote_time:new Date().toISOString() };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers:cors });
  if (req.method !== "POST") return json({ error:"POST required" },405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY");
    const anon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    if (!url || !service || !anon) return json({ error:"Server credentials are not configured" },503);
    const db = createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
    const suppliedSecret = req.headers.get("x-bbook-secret") || "";
    const { data:config, error:configError } = await db.from("bb_bbook_worker_config").select("*").eq("singleton",true).single();
    if (configError || !config) return json({ error:"B-Book worker configuration unavailable" },503);
    if (!config.enabled) return json({ ok:true, paused:true, message:"B-Book risk worker is paused" });
    if (!suppliedSecret || suppliedSecret !== config.worker_secret) return json({ error:"Worker authentication failed" },401);

    const { data:settings, error:settingsError } = await db.from("bb_bbook_settings").select("*").eq("singleton",true).single();
    if (settingsError || !settings) throw settingsError || new Error("B-Book settings unavailable");
    const { data: holidayRows, error: holidayError } = await db.from("market_holidays").select("holiday_date").eq("is_closed",true).eq("market_scope","GLOBAL");
    if (holidayError) throw holidayError;
    const holidayDates = new Set<string>((holidayRows || []).map((row:any) => String(row.holiday_date).slice(0,10)));
    const isMarketOpen = (symbol:string, now=new Date()) => marketOpen(symbol,now,holidayDates);

    const { data:openRows, error:positionsError } = await db.from("bb_bbook_positions")
      .select("*").eq("status","OPEN").order("opened_at",{ascending:true}).limit(5000);
    if (positionsError) throw positionsError;
    const { data:pendingRows, error:pendingError } = await db.from("bb_bbook_pending_orders")
      .select("*").eq("status","PENDING").order("created_at",{ascending:true}).limit(5000);
    if (pendingError) throw pendingError;
    const open = openRows || [];
    const pending = pendingRows || [];
    const quotes: Record<string,any> = {};
    const errors: string[] = [];
    let closed = 0, processed = 0, pendingFilled = 0, pendingRejected = 0;

    const symbols = [...new Set([...open,...pending].map((p:any)=>normalize(p.symbol)).filter((s:string)=>isMarketOpen(s)))];
    await Promise.all(symbols.map(async (symbol) => {
      try {
        const q = await getQuote(symbol,settings,url,anon);
        quotes[symbol] = q;
        const { error } = await db.from("bb_bbook_quotes").upsert({
          symbol:q.symbol,mid:q.mid,bid:q.bid,ask:q.ask,spread_bps:q.spread_bps,
          provider:q.provider,quote_time:q.quote_time,updated_at:new Date().toISOString()
        });
        if (error) throw error;
      } catch (error) {
        errors.push(symbol + ": " + (error instanceof Error ? error.message : "quote error"));
      }
    }));

    // Persisted pending orders are evaluated against server-side reference quotes.
    // The database trigger RPC atomically converts a hit order into a B-Book position.
    for (const order of pending) {
      const orderSymbol = normalize(order.symbol);
      if (!isMarketOpen(orderSymbol)) continue;
      const q = quotes[orderSymbol];
      if (!q) continue;
      const result = await db.rpc("bb_bbook_trigger_pending_order", {
        p_order_id:order.id,p_mid:q.mid,p_bid:q.bid,p_ask:q.ask,p_spread_cost:0
      });
      if (result.error) {
        errors.push("Pending " + order.id + ": " + result.error.message);
      } else if (result.data?.status === "FILLED") {
        pendingFilled++;
        processed++;
      } else if (result.data?.status === "REJECTED") {
        pendingRejected++;
        errors.push("Pending " + order.id + ": " + (result.data.error || "Order rejected"));
      }
    }

    for (const p of open) {
      const positionSymbol = normalize(p.symbol);
      if (!isMarketOpen(positionSymbol)) continue;
      const q = quotes[positionSymbol];
      if (!q) continue;
      const exit = p.side === "BUY" ? q.bid : q.ask;
      const floating = calculatePositionPnl({
        side:p.side,entryPrice:Number(p.entry_price),exitPrice:exit,
        quantity:Number(p.quantity),contractSize:Number(p.contract_size),
        conversionRate:p.symbol==="USDJPY"?exit:1
      });
      const hitSl = p.stop_loss != null && (p.side === "BUY" ? exit <= Number(p.stop_loss) : exit >= Number(p.stop_loss));
      const hitTp = p.take_profit != null && (p.side === "BUY" ? exit >= Number(p.take_profit) : exit <= Number(p.take_profit));
      if (hitSl || hitTp) {
        const result = await db.rpc("bb_bbook_close_position",{p:{
          user_id:p.user_id,position_id:p.id,exit_price:exit,bid:q.bid,ask:q.ask,
          reason:hitSl ? "STOP LOSS · SERVER RISK WORKER" : "TAKE PROFIT · SERVER RISK WORKER"
        }});
        if (result.error) errors.push("Close " + p.id + ": " + result.error.message);
        else closed++;
      } else {
        const result = await db.from("bb_bbook_positions").update({
          mark_price:q.mid,bid_price:q.bid,ask_price:q.ask,floating_pnl:floating
        }).eq("id",p.id).eq("status","OPEN");
        if (result.error) errors.push("Mark " + p.id + ": " + result.error.message);
      }
      processed++;
    }

    const { data:remainingRows, error:remainingError } = await db.from("bb_bbook_positions")
      .select("*").eq("status","OPEN").order("opened_at",{ascending:true}).limit(5000);
    if (remainingError) throw remainingError;
    const remaining = remainingRows || [];
    const accountIds = [...new Set(remaining.map((p:any)=>p.account_id))];
    const marginCalls: string[] = [];
    if (accountIds.length) {
      const { data:accounts, error:accountsError } = await db.from("trading_accounts")
        .select("id,balance,credit_bonus").in("id",accountIds);
      if (accountsError) throw accountsError;
      for (const account of accounts || []) {
        const accountPositions = remaining.filter((p:any)=>p.account_id===account.id);
        const floating = accountPositions.reduce((n:number,p:any)=>n+Number(p.floating_pnl||0),0);
        const margin = accountPositions.reduce((n:number,p:any)=>n+Number(p.margin_used||0),0);
        const equity = calculateEquity(Number(account.balance||0),Number(account.credit_bonus||0),floating);
        const level = calculateMarginLevel(equity,margin);
        if (margin>0 && level<=Number(settings.margin_call_level_pct||100)) marginCalls.push(account.id);
        const stopOutThreshold = normalizeStopOutThreshold(settings.stop_out_level_pct);
        const stopOutTriggered = shouldTriggerStopOut({
          positionCount:accountPositions.length,margin,equity,marginLevel:level,threshold:stopOutThreshold
        });
        if (stopOutTriggered) {
          let currentLevel = level;
          let currentMargin = margin;
          let currentEquity = equity;
          let stopOutActive = true;
          for (const p of [...accountPositions].sort((a:any,b:any)=>Number(a.floating_pnl)-Number(b.floating_pnl))) {
            if (!stopOutActive) break;
            const symbol = normalize(p.symbol);
            if (!isMarketOpen(symbol)) continue;
            let q = quotes[symbol];
            if (!q) {
              try { q = await getQuote(symbol,settings,url,anon); quotes[symbol]=q; }
              catch (error) { errors.push("Stop-out quote " + p.id + ": " + (error instanceof Error ? error.message : "quote unavailable")); continue; }
            }
            const exit = p.side==="BUY" ? q.bid : q.ask;
            const result = await db.rpc("bb_bbook_close_position",{p:{
              user_id:p.user_id,position_id:p.id,exit_price:exit,bid:q.bid,ask:q.ask,
              reason:"MARGIN STOP OUT · SERVER RISK WORKER"
            }});
            if (result.error) {
              errors.push("Stop-out " + p.id + ": " + result.error.message);
              continue;
            }
            closed++;
            const [{data:accountAfter,error:accountAfterError},{data:positionsAfter,error:positionsAfterError}] = await Promise.all([
              db.from("trading_accounts").select("balance,credit_bonus").eq("id",account.id).single(),
              db.from("bb_bbook_positions").select("margin_used,floating_pnl").eq("account_id",account.id).eq("status","OPEN")
            ]);
            if (accountAfterError) throw accountAfterError;
            if (positionsAfterError) throw positionsAfterError;
            currentMargin = (positionsAfter||[]).reduce((n:number,row:any)=>n+Number(row.margin_used||0),0);
            const currentFloating = (positionsAfter||[]).reduce((n:number,row:any)=>n+Number(row.floating_pnl||0),0);
            currentEquity = Number(accountAfter.balance||0)+Number(accountAfter.credit_bonus||0)+currentFloating;
            currentLevel = calculateMarginLevel(currentEquity,currentMargin);
            stopOutActive = shouldContinueStopOut({
              positionCount:positionsAfter?.length||0,margin:currentMargin,equity:currentEquity,
              marginLevel:currentLevel,threshold:stopOutThreshold
            });
          }
          // Only zero-wash after all positions are closed AND equity is still non-positive.
          // A percentage-triggered liquidation that restores margin level must retain the client's balance.
          if (shouldFinalizeStopOut(currentMargin,currentEquity)) {
            const finalized = await db.rpc("bb_bbook_finalize_stopout_account",{p_account_id:account.id});
            if (finalized.error) errors.push("Stop-out finalize " + account.id + ": " + finalized.error.message);
            else if (!finalized.data?.ok) errors.push("Stop-out finalize " + account.id + ": " + (finalized.data?.reason || "not finalized"));
          }
        }
      }
    }


    // DEMO paper positions are persisted in the same Supabase ledger used by the APK and web terminal.
    // This 15-second server worker keeps them marked while clients are offline and enforces equity-zero stop-out.
    const [{ data:demoRows, error:demoRowsError },{ data:demoPendingRows, error:demoPendingError }] = await Promise.all([
      db.from("bb_paper_execution_trades").select("*").eq("account_mode","demo").eq("status","OPEN").order("opened_at",{ascending:true}).limit(5000),
      db.from("bb_execution_pending_orders").select("*").eq("account_mode","demo").eq("status","PENDING").order("created_at",{ascending:true}).limit(5000)
    ]);
    if (demoRowsError) throw demoRowsError;
    if (demoPendingError) throw demoPendingError;
    const demoOpen = demoRows || [];
    const demoPending = demoPendingRows || [];
    const demoSymbols = [...new Set([...demoOpen,...demoPending].map((t:any)=>normalize(t.symbol)).filter((s:string)=>isMarketOpen(s)))];
    await Promise.all(demoSymbols.map(async (symbol) => {
      if (quotes[symbol]) return;
      try { quotes[symbol] = await getQuote(symbol,settings,url,anon); }
      catch (error) { errors.push("Demo quote " + symbol + ": " + (error instanceof Error ? error.message : "quote error")); }
    }));
    // Demo pending orders are filled atomically by a service-role-only RPC:
    // the row lock, paper trade creation and status transition share one transaction.
    for (const order of demoPending) {
      const symbol=normalize(order.symbol);
      if(!isMarketOpen(symbol))continue;
      const q=quotes[symbol];
      if(!q||!(Number(q.bid)>0)||!(Number(q.ask)>0))continue;
      const side=String(order.side).toUpperCase() as "BUY"|"SELL",type=String(order.order_type).toUpperCase() as "BUY_LIMIT"|"SELL_LIMIT"|"BUY_STOP"|"SELL_STOP";
      const hit=shouldTriggerPendingOrder(type,side,Number(q.bid),Number(q.ask),Number(order.target_price));
      if(!hit)continue;
      const c=paperCosts(symbol,side,Number(order.quantity),Number(q.mid));
      const result=await db.rpc("bb_paper_trigger_pending_order",{
        p_order_id:order.id,p_fill_price:c.fill,p_spread_cost:c.spread_cost,
        p_commission:c.commission,p_slippage:c.slippage
      });
      if(result.error){errors.push("Demo pending "+order.id+": "+result.error.message);continue;}
      if(result.data?.status==="FILLED"){pendingFilled++;processed++;}
      else if(result.data?.status==="REJECTED"){pendingRejected++;errors.push("Demo pending "+order.id+": "+(result.data.error||"Order rejected"));}
    }

    const demoFreshIds = new Set<string>();
    for (const trade of demoOpen) {
      const symbol = normalize(trade.symbol);
      if (!isMarketOpen(symbol)) continue;
      const q = quotes[symbol];
      if (!q || !(Number(q.mid)>0)) continue;
      const mid = Number(q.mid), side = String(trade.side).toUpperCase(), qty = Number(trade.quantity);
      const floating = calculatePositionPnl({
        side:side as "BUY"|"SELL",entryPrice:Number(trade.entry_price),exitPrice:mid,
        quantity:qty,contractSize:paperContract(symbol)
      });
      const sl = trade.stop_loss==null ? null : Number(trade.stop_loss);
      const tp = trade.take_profit==null ? null : Number(trade.take_profit);
      const hitSl = sl!=null && sl>0 && (side==="BUY" ? mid<=sl : mid>=sl);
      const hitTp = tp!=null && tp>0 && (side==="BUY" ? mid>=tp : mid<=tp);
      if (hitSl || hitTp) {
        const c = paperCosts(symbol,side==="BUY"?"SELL":"BUY",qty,mid);
        const result = await db.rpc("bb_paper_close_position",{p:{
          user_id:trade.user_id,paper_account_id:trade.paper_account_id,trade_id:trade.id,
          exit_price:c.fill,spread_cost:c.spread_cost,commission:c.commission,slippage:c.slippage,
          reason:hitSl ? "STOP LOSS · SERVER RISK WORKER" : "TAKE PROFIT · SERVER RISK WORKER"
        }});
        if (result.error) errors.push("Demo close " + trade.id + ": " + result.error.message);
        else { closed++; demoFreshIds.add(String(trade.id)); }
      } else {
        const result = await db.from("bb_paper_execution_trades").update({mark_price:mid,unrealized_pnl:floating})
          .eq("id",trade.id).eq("paper_account_id",trade.paper_account_id).eq("status","OPEN");
        if (result.error) errors.push("Demo mark " + trade.id + ": " + result.error.message);
        else demoFreshIds.add(String(trade.id));
      }
      processed++;
    }

    const { data:demoRemainingRows, error:demoRemainingError } = await db.from("bb_paper_execution_trades")
      .select("*").eq("account_mode","demo").eq("status","OPEN").order("opened_at",{ascending:true}).limit(5000);
    if (demoRemainingError) throw demoRemainingError;
    const demoRemaining = demoRemainingRows || [];
    const demoPaperIds = [...new Set(demoRemaining.map((t:any)=>t.paper_account_id).filter(Boolean))];
    if (demoPaperIds.length) {
      const { data:demoLedgers, error:demoLedgerError } = await db.from("bb_paper_execution_accounts")
        .select("id,user_id,account_id,account_mode,virtual_balance").eq("account_mode","demo").in("id",demoPaperIds);
      if (demoLedgerError) throw demoLedgerError;
      for (const ledger of demoLedgers || []) {
        const positions = demoRemaining.filter((t:any)=>t.paper_account_id===ledger.id);
        if (!positions.length || !positions.every((t:any)=>demoFreshIds.has(String(t.id)))) continue;
        const floating = positions.reduce((n:number,t:any)=>n+Number(t.unrealized_pnl||0),0);
        const equity = calculateEquity(Number(ledger.virtual_balance||0),0,floating);
        if (equity > 0) continue;
        // Stop out the entire Demo account only when account equity has reached zero.
        for (const trade of [...positions].sort((a:any,b:any)=>Number(a.unrealized_pnl)-Number(b.unrealized_pnl))) {
          const symbol = normalize(trade.symbol), q = quotes[symbol];
          if (!q || !isMarketOpen(symbol)) continue;
          const side = String(trade.side).toUpperCase(), qty = Number(trade.quantity), mid = Number(q.mid);
          const c = paperCosts(symbol,side==="BUY"?"SELL":"BUY",qty,mid);
          const result = await db.rpc("bb_paper_close_position",{p:{
            user_id:trade.user_id,paper_account_id:ledger.id,trade_id:trade.id,
            exit_price:c.fill,spread_cost:c.spread_cost,commission:c.commission,slippage:c.slippage,
            reason:"MARGIN STOP OUT"
          }});
          if (result.error) errors.push("Demo stop-out " + trade.id + ": " + result.error.message);
          else { closed++; }
        }
        const { data:stillOpen, error:stillOpenError } = await db.from("bb_paper_execution_trades")
          .select("id").eq("paper_account_id",ledger.id).eq("status","OPEN");
        if (stillOpenError) throw stillOpenError;
        if (!(stillOpen||[]).length) {
          const { data:afterClose, error:afterCloseError } = await db.from("bb_paper_execution_accounts")
            .select("virtual_balance").eq("id",ledger.id).single();
          if (afterCloseError) throw afterCloseError;
          const beforeWash = Number(afterClose.virtual_balance||0);
          if (beforeWash < 0) {
            const wash = Math.abs(beforeWash);
            const { error:washError } = await db.from("bb_paper_execution_accounts")
              .update({virtual_balance:0,updated_at:new Date().toISOString()}).eq("id",ledger.id);
            if (washError) throw washError;
            const { error:auditError } = await db.from("bb_trade_audit_events").insert({
              account_id:ledger.account_id,user_id:ledger.user_id,event_type:"PAPER_MARGIN_STOP_OUT",
              account_mode:"demo",entity_type:"paper_account",entity_id:ledger.id,
              details:{equity_at_trigger:equity,virtual_balance_before_wash:beforeWash,zero_balance_wash:wash,reason:"Equity reached zero"}
            });
            if (auditError) errors.push("Demo stop-out audit " + ledger.id + ": " + auditError.message);
          }
        }
      }
    }

    const lastError = errors.length ? errors.slice(0,10).join(" | ").slice(0,1800) : null;
    const { error:updateError } = await db.from("bb_bbook_worker_config").update({
      last_run_at:new Date().toISOString(),last_error:lastError,last_processed:processed,
      last_closed:closed,margin_call_accounts:marginCalls,updated_at:new Date().toISOString()
    }).eq("singleton",true);
    if (updateError) throw updateError;
    return json({ok:true,processed,closed,pending_filled:pendingFilled,pending_rejected:pendingRejected,margin_call_accounts:marginCalls.length,errors:errors.length,generated_at:new Date().toISOString()});
  } catch (error) {
    console.error("bbook-worker:",error);
    return json({error:error instanceof Error ? error.message : "B-Book worker failed"},500);
  }
});