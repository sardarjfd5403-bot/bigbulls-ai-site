import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
const ALLOWED_ORIGINS = new Set(["https://bigbullsglobalmarket.is-an.ai","https://localhost","http://localhost","capacitor://localhost","ionic://localhost"]);
const cors = {"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const corsFor=(origin:string|null)=>({...cors,"Access-Control-Allow-Origin":origin&&ALLOWED_ORIGINS.has(origin)?origin:"https://bigbullsglobalmarket.is-an.ai"});
const reply=(body:unknown,status=200,origin:string|null=null)=>new Response(JSON.stringify(body),{status,headers:{...corsFor(origin),"Content-Type":"application/json","Cache-Control":"no-store"}});
const norm=(s:string)=>s.toUpperCase().replaceAll("/","");
const contract=(s:string)=>["EURUSD","GBPUSD","USDJPY"].includes(s)?100000:s==="XAUUSD"?100:1;
const allowed=new Set(["EURUSD","GBPUSD","USDJPY","XAUUSD","BTCUSDT","ETHUSDT","BNBUSDT","SOLUSDT","XRPUSDT","DOGEUSDT"]);
const num=(v:unknown)=>{const n=Number(v);if(!Number.isFinite(n))throw new Error("A valid numeric value is required.");return n;};
async function quoteFor(symbol:string,url:string,anon:string,admin:any,allowCached=true):Promise<number>{
 const s=norm(symbol);
 if(allowCached){const {data,error}=await admin.from("bb_bbook_quotes").select("mid,updated_at").eq("symbol",s).maybeSingle();const cached=Number(data?.mid),age=Date.now()-Date.parse(String(data?.updated_at||""));if(!error&&cached>0&&Number.isFinite(age)&&age>=-5000&&age<=12000)return cached;}
 let providerFailure="provider request timed out or returned no fresh price";
 try{
  if(s.endsWith("USDT")){
   const r=await fetch("https://data-api.binance.vision/api/v3/ticker/price?symbol="+encodeURIComponent(s),{signal:AbortSignal.timeout(3500)});
   if(!r.ok)throw new Error("Crypto quote provider returned "+r.status);
    const d=await r.json();
    if(d.available===false||d.fallback===true||d.stale===true)throw new Error("Fresh live market quote unavailable; Demo order blocked.");
    const p=Number(d.price);
    if(p>0)return p;
    throw new Error("Market data service returned an invalid price");
  }
  const provider=({EURUSD:"EUR/USD",GBPUSD:"GBP/USD",USDJPY:"USD/JPY",XAUUSD:"XAU/USD"} as Record<string,string>)[s];
  if(provider){
   const r=await fetch(url+"/functions/v1/market-data",{method:"POST",headers:{"Content-Type":"application/json",apikey:anon,Authorization:"Bearer "+anon},body:JSON.stringify({action:"quote",symbol:provider}),signal:AbortSignal.timeout(3500)});
   if(!r.ok)throw new Error("Market data service returned "+r.status);
   const d=await r.json(),p=Number(d.price);
   if(p>0)return p;
   throw new Error("Market data service returned an invalid price");
  }
  providerFailure="no live quote provider is configured for "+symbol;
 }catch(e){providerFailure=e instanceof Error?e.message:providerFailure;}
 if(allowCached){
  const {data,error}=await admin.from("bb_bbook_quotes").select("mid,updated_at").eq("symbol",s).maybeSingle();
  const price=Number(data?.mid),age=Date.now()-Date.parse(String(data?.updated_at||""));
  if(!error&&price>0&&Number.isFinite(age)&&age>=-5000&&age<=12000)return price;
 }
 throw new Error("Live quote unavailable for "+symbol+". "+providerFailure+". No order was sent; retry when the market feed reconnects.");
}
function costs(symbol:string,side:string,qty:number,mid:number){const s=norm(symbol);const bps=s==="XAUUSD"?3:s.endsWith("USDT")?8:1.2;const half=mid*bps/20000;const slip=mid*.5/10000;const fill=side==="BUY"?mid+half+slip:mid-half-slip;const size=contract(s);return {fill,spread_cost:half*qty*size,slippage:slip*qty*size,commission:s.endsWith("USDT")?mid*qty*.0005:3.5*qty};}
async function requestHash(value:unknown):Promise<string>{
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value)));
 return Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,"0")).join("");
}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("Origin");
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsFor(origin)});
 if(req.method!=="POST")return reply({error:"POST required."},405,origin);
 try{
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||Deno.env.get("SUPABASE_SECRET_KEY");
  if(!url||!anon||!service)return reply({error:"Server execution credentials are not configured."},503,origin);
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!token)return reply({error:"Authentication required."},401,origin);
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+token}}});
  const {data:authData,error:authError}=await auth.auth.getUser(token);if(authError||!authData.user)return reply({error:"Invalid or expired session."},401,origin);
  const user=authData.user,admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const body=await req.json().catch(()=>({})),action=String(body.action||"status"),accountId=body.account_id?String(body.account_id):null,mode=String(body.account_mode||(accountId?"":"demo"));
  const {data:isAdmin,error:adminErr}=await auth.rpc("is_bigbulls_admin");if(adminErr)throw adminErr;
  const targetUserId=isAdmin===true&&body.user_id?String(body.user_id):user.id;
  if(!["demo","real"].includes(mode))return reply({error:"Unsupported account mode."},400,origin);
  let account:any=null;
  if(accountId){const {data,error}=await admin.from("trading_accounts").select("id,user_id,account_mode,status,currency,archived_at,deleted_at").eq("id",accountId).eq("user_id",targetUserId).maybeSingle();if(error)throw error;account=data;if(!account||account.account_mode!==mode||account.status!=="approved"||account.archived_at||account.deleted_at)return reply({error:"Approved account not found or account access is restricted."},403,origin);}
  else if(mode!=="demo")return reply({error:"A linked approved account is required."},400,origin);
  if(mode==="real"&&isAdmin!==true){const {data:kyc,error}=await auth.from("kyc_submissions").select("status").eq("user_id",user.id).eq("status","approved").maybeSingle();if(error)throw error;if(!kyc)return reply({error:"Real-account test execution requires approved KYC.",code:"KYC_APPROVAL_REQUIRED"},403,origin);}
  const {data:settings,error:settingsErr}=await admin.from("bb_execution_settings").select("paper_execution_enabled,demo_execution_enabled,global_halt,max_leverage").eq("singleton",true).single();if(settingsErr)throw settingsErr;
  if(settings.global_halt||!settings.paper_execution_enabled||(mode==="demo"&&!settings.demo_execution_enabled))return reply({error:"Paper execution is currently disabled by the administrator.",code:"EXECUTION_HALTED"},423,origin);
  const {error:insertErr}=await admin.from("bb_paper_execution_accounts").insert({account_id:accountId,user_id:targetUserId,account_mode:mode});if(insertErr&&insertErr.code!=="23505")throw insertErr;
  let lq=admin.from("bb_paper_execution_accounts").select("*").eq("user_id",targetUserId).eq("account_mode",mode);lq=accountId?lq.eq("account_id",accountId):lq.is("account_id",null);
  const {data:ledger,error:ledgerErr}=await lq.single();if(ledgerErr)throw ledgerErr;
  let idempotencyKey:string|null=null;
  let completeIdempotency:((response:any)=>Promise<Response>)|null=null;
  if(accountId&&["open","close","partial_close","modify","pending","cancel_pending","modify_pending","set_balance","auto_toggle","stop"].includes(action)){
   idempotencyKey=String(body.idempotency_key||"");
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey))return reply({error:"A valid idempotency key is required for this account mutation."},400,origin);
   const fingerprint={...body};delete fingerprint.idempotency_key;
   const hash=await requestHash({action,account_id:accountId,payload:fingerprint});
   const inserted=await admin.from("bb_execution_idempotency").insert({
    user_id:user.id,idempotency_key:idempotencyKey,action,account_id:accountId,
    request_hash:hash,status:"processing"
   }).select("idempotency_key").maybeSingle();
   if(inserted.error?.code==="23505"){
    const existing=await admin.from("bb_execution_idempotency").select("request_hash,status,response")
     .eq("user_id",user.id).eq("idempotency_key",idempotencyKey).maybeSingle();
    if(existing.error)throw existing.error;
    if(!existing.data||existing.data.request_hash!==hash)return reply({error:"Idempotency key was already used for a different request."},409,origin);
    if(existing.data.status==="completed")return reply(existing.data.response,200,origin);
    return reply({error:"This request is still being processed. Refresh the account ledger before retrying."},409,origin);
   }
   if(inserted.error)throw inserted.error;
   completeIdempotency=async(response:any)=>{
    const {error}=await admin.from("bb_execution_idempotency").update({
     status:"completed",response,completed_at:new Date().toISOString()
    }).eq("user_id",user.id).eq("idempotency_key",idempotencyKey);
    if(error)throw error;
    return reply(response,200,origin);
   };
  }
  if(action==="status"||action==="refresh"){
   const [{data:trades,error},{data:pendingOrders,error:pendingError}]=await Promise.all([
    admin.from("bb_paper_execution_trades").select("*").eq("paper_account_id",ledger.id).eq("user_id",targetUserId).order("opened_at",{ascending:false}).limit(500),
    admin.from("bb_execution_pending_orders").select("*").eq("paper_account_id",ledger.id).eq("user_id",targetUserId).eq("account_mode","demo").eq("status","PENDING").order("created_at",{ascending:false}).limit(500)
   ]);if(error)throw error;if(pendingError)throw pendingError;
   const prices:Record<string,number>={};await Promise.all(([...new Set((trades||[]).filter((t:any)=>t.status==="OPEN").map((t:any)=>t.symbol))] as string[]).map(async s=>{try{prices[s]=await quoteFor(s,url,anon,admin,true);}catch{}}));
   let floatingTotal=0,marginUsed=0;const leverage=Math.max(1,Number(settings.max_leverage||100));
   for(const t of (trades||[]).filter((x:any)=>x.status==="OPEN")){const mid=prices[t.symbol];if(!(mid>0))continue;const symbol=norm(t.symbol),qty=Number(t.quantity),size=contract(symbol);const floating=(t.side==="BUY"?mid-Number(t.entry_price):Number(t.entry_price)-mid)*qty*size;t.mark_price=mid;t.unrealized_pnl=floating;floatingTotal+=floating;marginUsed+=(symbol==="USDJPY"?qty*size:mid*qty*size)/leverage;}
   const balance=Number(ledger.virtual_balance||0),equity=balance+floatingTotal;
   return reply({account:{id:accountId,account_mode:mode,currency:account?.currency||"USD"},execution:{mode:"PAPER",label:"Paper execution · testing only",broker_routing:false,paper_enabled:true},ledger,trades:trades||[],pending_orders:pendingOrders||[],prices,metrics:{balance,equity,floating_pnl:floatingTotal,margin:marginUsed,free_margin:Math.max(0,equity-marginUsed),leverage},generated_at:new Date().toISOString()},200,origin);
  }
  if(action==="open"){
   const source=String(body.source||"MANUAL");if(source.toUpperCase().startsWith("AI")&&ledger.auto_enabled!==true)return reply({error:"AI automation is not enabled for this account.",code:"AUTO_DISABLED"},423,origin);
   const symbol=norm(String(body.symbol||"")),side=String(body.side||"").toUpperCase(),quantity=num(body.quantity),sl=body.stop_loss==null||body.stop_loss===""?null:num(body.stop_loss),tp=body.take_profit==null||body.take_profit===""?null:num(body.take_profit);
   if(!allowed.has(symbol))return reply({error:"Instrument is not enabled for this paper engine."},400,origin);if(!["BUY","SELL"].includes(side)||quantity<=0)return reply({error:"Invalid side or quantity."},400,origin);
   const mid=await quoteFor(symbol,url,anon,admin,true),c=costs(symbol,side,quantity,mid),trailing=body.trailing_distance==null?0:num(body.trailing_distance);
   if(sl!=null&&((side==="BUY"&&sl>=c.fill)||(side==="SELL"&&sl<=c.fill)))return reply({error:"Stop loss must be beyond the current market price."},400,origin);
   if(tp!=null&&((side==="BUY"&&tp<=c.fill)||(side==="SELL"&&tp>=c.fill)))return reply({error:"Take profit must be beyond the current market price."},400,origin);
   const {data,error}=await admin.rpc("bb_paper_open_position",{p:{user_id:user.id,account_id:accountId,paper_account_id:ledger.id,account_mode:mode,symbol,side,quantity,fill_price:c.fill,stop_loss:sl,take_profit:tp,spread_cost:c.spread_cost,commission:c.commission,slippage:c.slippage,source:source.slice(0,80)}});if(error)throw error;
   if(trailing>0&&data?.trade?.id){const {error:e}=await admin.from("bb_paper_execution_trades").update({trailing_distance:trailing}).eq("id",data.trade.id).eq("paper_account_id",ledger.id);if(e)throw e;}
   const response={success:true,...data,quote:mid,execution:{mode:"PAPER",broker_routing:false}};return completeIdempotency?await completeIdempotency(response):reply(response,200,origin);
  }
  if(action==="pending"){
   if(mode!=="demo"||!accountId)return reply({error:"A linked Demo account is required for pending orders."},400,origin);
   const symbol=norm(String(body.symbol||"")),side=String(body.side||"").toUpperCase(),quantity=num(body.quantity),orderType=String(body.order_type||"").toUpperCase(),target=num(body.target_price);
   const sl=body.stop_loss==null||body.stop_loss===""?null:num(body.stop_loss),tp=body.take_profit==null||body.take_profit===""?null:num(body.take_profit);
   if(!allowed.has(symbol)||!["BUY","SELL"].includes(side)||quantity<=0||!["BUY_LIMIT","SELL_LIMIT","BUY_STOP","SELL_STOP"].includes(orderType))return reply({error:"Invalid Demo pending order parameters."},400,origin);
   if((orderType.startsWith("BUY")&&side!=="BUY")||(orderType.startsWith("SELL")&&side!=="SELL"))return reply({error:"Pending order side and type do not match."},400,origin);
   const market=await quoteFor(symbol,url,anon,admin,false);
   const validTarget=orderType==="BUY_LIMIT"?target<market:orderType==="SELL_LIMIT"?target>market:orderType==="BUY_STOP"?target>market:target<market;
   if(!(target>0)||!validTarget)return reply({error:"Pending target price is on the wrong side of the live market."},400,origin);
   if(sl!=null&&((side==="BUY"&&sl>=target)||(side==="SELL"&&sl<=target)))return reply({error:"Stop loss is on the wrong side of the pending entry."},400,origin);
   if(tp!=null&&((side==="BUY"&&tp<=target)||(side==="SELL"&&tp>=target)))return reply({error:"Take profit is on the wrong side of the pending entry."},400,origin);
   const {data,error}=await admin.from("bb_execution_pending_orders").insert({user_id:targetUserId,account_id:accountId,paper_account_id:ledger.id,account_mode:"demo",symbol,side,order_type:orderType,quantity,target_price:target,stop_loss:sl,take_profit:tp}).select("*").single();
   if(error)throw error;const response={success:true,order:data,execution:{mode:"PAPER",broker_routing:false}};return completeIdempotency?await completeIdempotency(response):reply(response,200,origin);
  }
  if(action==="cancel_pending"){
   const orderId=String(body.order_id||"");const {data,error}=await admin.from("bb_execution_pending_orders").update({status:"CANCELLED",updated_at:new Date().toISOString()}).eq("id",orderId).eq("paper_account_id",ledger.id).eq("user_id",targetUserId).eq("account_mode","demo").eq("status","PENDING").select("id,status").maybeSingle();
   if(error)throw error;if(!data)return reply({error:"Pending Demo order not found or no longer pending."},404,origin);
   const response={success:true,order:data};return completeIdempotency?await completeIdempotency(response):reply(response,200,origin);
  }
  if(action==="modify_pending"){
   const orderId=String(body.order_id||"");const {data:order,error}=await admin.from("bb_execution_pending_orders").select("id,symbol,side,order_type").eq("id",orderId).eq("paper_account_id",ledger.id).eq("user_id",targetUserId).eq("account_mode","demo").eq("status","PENDING").maybeSingle();
   if(error)throw error;if(!order)return reply({error:"Pending Demo order not found or no longer pending."},404,origin);
   const target=num(body.target_price),sl=body.stop_loss==null||body.stop_loss===""?null:num(body.stop_loss),tp=body.take_profit==null||body.take_profit===""?null:num(body.take_profit);
   const market=await quoteFor(order.symbol,url,anon,admin,false),side=String(order.side).toUpperCase(),type=String(order.order_type).toUpperCase();
   const validTarget=type==="BUY_LIMIT"?target<market:type==="SELL_LIMIT"?target>market:type==="BUY_STOP"?target>market:target<market;
   if(!(target>0)||!validTarget)return reply({error:"Pending target price is on the wrong side of the live market."},400,origin);
   if(sl!=null&&((side==="BUY"&&sl>=target)||(side==="SELL"&&sl<=target)))return reply({error:"Stop loss is on the wrong side of the pending entry."},400,origin);
   if(tp!=null&&((side==="BUY"&&tp<=target)||(side==="SELL"&&tp>=target)))return reply({error:"Take profit is on the wrong side of the pending entry."},400,origin);
   const {data,error:updateError}=await admin.from("bb_execution_pending_orders").update({target_price:target,stop_loss:sl,take_profit:tp,updated_at:new Date().toISOString()}).eq("id",orderId).eq("status","PENDING").select("id,target_price,stop_loss,take_profit").maybeSingle();
   if(updateError)throw updateError;if(!data)return reply({error:"Pending Demo order changed while updating; refresh and retry."},409,origin);
   const response={success:true,order:data};return completeIdempotency?await completeIdempotency(response):reply(response,200,origin);
  }
  if(action==="close"){
   const tradeId=String(body.trade_id||"");const {data:trade,error}=await admin.from("bb_paper_execution_trades").select("id,symbol,side,quantity").eq("id",tradeId).eq("paper_account_id",ledger.id).eq("user_id",targetUserId).eq("status","OPEN").maybeSingle();if(error)throw error;if(!trade)return reply({error:"Open paper position not found."},404,origin);
   const mid=await quoteFor(trade.symbol,url,anon,admin,true),c=costs(trade.symbol,trade.side==="BUY"?"SELL":"BUY",Number(trade.quantity),mid);
   const {data,error:closeErr}=await admin.rpc("bb_paper_close_position",{p:{user_id:user.id,paper_account_id:ledger.id,trade_id:trade.id,exit_price:c.fill,spread_cost:c.spread_cost,commission:c.commission,slippage:c.slippage,reason:String(body.reason||"MANUAL CLOSE").slice(0,100)}});if(closeErr)throw closeErr;const response={success:true,...data,quote:mid,execution:{mode:"PAPER",broker_routing:false}};return completeIdempotency?await completeIdempotency(response):reply(response,200,origin);
  }
  if(action==="partial_close"){
    if(mode!=="demo"||!accountId)return reply({error:"A linked Demo account is required for partial close."},400,origin);
    const tradeId=String(body.trade_id||""),closeQuantity=num(body.close_quantity);
    const {data:trade,error:tradeError}=await admin.from("bb_paper_execution_trades")
     .select("id,symbol,side,quantity")
     .eq("id",tradeId).eq("paper_account_id",ledger.id).eq("user_id",targetUserId).eq("status","OPEN").maybeSingle();
    if(tradeError)throw tradeError;
    if(!trade)return reply({error:"Open Demo position not found."},404,origin);
    if(!(closeQuantity>0&&closeQuantity<Number(trade.quantity))||!Number.isFinite(closeQuantity))
     return reply({error:"Partial close volume must be greater than zero and smaller than the open volume."},400,origin);
    const mid=await quoteFor(trade.symbol,url,anon,admin,true);
    const c=costs(trade.symbol,trade.side==="BUY"?"SELL":"BUY",closeQuantity,mid);
    const {data,error:closeError}=await admin.rpc("bb_paper_close_position",{p:{
     user_id:targetUserId,paper_account_id:ledger.id,trade_id:trade.id,exit_price:c.fill,
     close_quantity:closeQuantity,spread_cost:c.spread_cost,commission:c.commission,
     slippage:c.slippage,reason:String(body.reason||"CLIENT PARTIAL CLOSE").slice(0,100)
    }});
    if(closeError)throw closeError;
    const response={success:true,...data,quote:mid,execution:{mode:"PAPER",broker_routing:false}};
    return completeIdempotency?await completeIdempotency(response):reply(response,200,origin);
  }
  if(action==="modify"){
   const tradeId=String(body.trade_id||"");const {data:trade,error}=await admin.from("bb_paper_execution_trades").select("id,side,mark_price,entry_price").eq("id",tradeId).eq("paper_account_id",ledger.id).eq("status","OPEN").maybeSingle();if(error)throw error;if(!trade)return reply({error:"Open paper position not found."},404,origin);
   const sl=body.stop_loss==null||body.stop_loss===""?null:num(body.stop_loss),tp=body.take_profit==null||body.take_profit===""?null:num(body.take_profit),current=Number(trade.mark_price||trade.entry_price);
   if(sl!=null&&((trade.side==="BUY"&&sl>=current)||(trade.side==="SELL"&&sl<=current)))return reply({error:"Invalid stop loss."},400,origin);if(tp!=null&&((trade.side==="BUY"&&tp<=current)||(trade.side==="SELL"&&tp>=current)))return reply({error:"Invalid take profit."},400,origin);
   const {error:updateErr}=await admin.from("bb_paper_execution_trades").update({stop_loss:sl,take_profit:tp}).eq("id",tradeId).eq("paper_account_id",ledger.id).eq("status","OPEN");if(updateErr)throw updateErr;const response={success:true};return completeIdempotency?await completeIdempotency(response):reply(response,200,origin);
  }
  if(action==="set_balance"){
   if(mode!=="demo"||!accountId)return reply({error:"Demo account ID is required for virtual balance changes."},400,origin);
   const operation=String(body.operation||"topup").toLowerCase(),amount=Number(body.amount),note=String(body.note||"Client demo balance adjustment").trim().slice(0,240);
   if(!["set","topup"].includes(operation)||!Number.isFinite(amount)||amount<0||amount>100000000||(operation==="topup"&&amount<=0))return reply({error:"Enter a valid demo balance amount."},400,origin);
   const {data,error}=await admin.rpc("bb_paper_adjust_demo_balance",{p_actor_id:user.id,p_user_id:targetUserId,p_account_id:accountId,p_operation:operation,p_amount:amount,p_note:note});if(error)throw error;return completeIdempotency?await completeIdempotency(data):reply(data,200,origin);
  }
  if(action==="auto_toggle"||action==="stop"){
   const enabled=action==="auto_toggle"&&body.enabled===true;const {error}=await admin.from("bb_paper_execution_accounts").update({auto_enabled:enabled,emergency_stop:action==="stop"||!enabled,updated_at:new Date().toISOString()}).eq("id",ledger.id).eq("user_id",targetUserId);if(error)throw error;const response={success:true,auto_enabled:enabled,emergency_stop:action==="stop"};return completeIdempotency?await completeIdempotency(response):reply(response,200,origin);
  }
  return reply({error:"Unsupported action."},400,origin);
 }catch(e){console.error("paper-execution:",e);return reply({error:e instanceof Error?e.message:"Paper execution error."},400,origin);}
});