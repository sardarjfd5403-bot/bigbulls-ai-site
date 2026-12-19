(()=>{"use strict";
const $=s=>document.querySelector(s);
let client=null,channel=null,busy=false,lastAdmin=false;
const esc=v=>String(v??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const note=(s,bad)=>'<div class="notice'+(bad?' error':'')+'">'+esc(s)+'</div>';
const prettyDetails=o=>{if(!o||typeof o!=="object"||Array.isArray(o))return "";return Object.entries(o).filter(([,v])=>v!==null&&v!==undefined&&String(v).trim()!=="").map(([k,v])=>'<div><span>'+esc(k.replace(/[_-]+/g," ").replace(/\b\w/g,x=>x.toUpperCase()))+'</span><code>'+esc(typeof v==="object"?JSON.stringify(v):v)+'</code></div>').join("");};
const style=document.createElement("style");
style.textContent=".bb-payout-destination{display:grid;gap:7px;margin:12px 0;padding:13px;border:1px solid #9fc3ff;border-radius:12px;background:#f2f7ff}.bb-payout-destination strong{color:#0757b7;font-size:11px;letter-spacing:.06em}.bb-payout-destination span{font-size:11px;color:#52657d}.bb-payout-destination code{display:block;white-space:normal;overflow-wrap:anywhere;padding:10px;background:#fff;border:1px solid #dbe7f7;border-radius:8px;color:#14243b;font-size:12px}.bb-payout-destination button{justify-self:start;border:0;border-radius:8px;padding:8px 12px;background:#0066ff;color:#fff;font-weight:800}.bb-payout-details{display:grid;gap:8px;margin-top:8px}.bb-payout-details>div{display:grid;gap:4px;padding:8px;border:1px solid #dbe7f7;border-radius:8px;background:#fff}.bb-payout-details span{font-size:10px;font-weight:800;color:#52657d}.bb-payout-details code{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;color:#14243b}.bb-finance-history{display:grid;gap:5px;margin:8px 0}.bb-finance-history small{padding:6px;border-radius:6px;background:#f8fbff}";
if(!document.getElementById("bb-payout-destination-style")){style.id="bb-payout-destination-style";document.head.append(style);}
async function signedProof(path){if(!path)return null;const r=await client.storage.from("payment-proofs").createSignedUrl(path,300);return r.data?.signedUrl||null;}
async function refresh(){
 if(busy)return;client=window.__bbSupabaseClient||client;if(!client)return;
 const host=$("#admin-transactions");if(!host||!document.querySelector("#app-shell:not([hidden])"))return;
 busy=true;
 try{
  const auth=await client.auth.getUser();if(auth.error||!auth.data.user)return;
  const admin=await client.rpc("is_bigbulls_admin");if(admin.error||admin.data!==true){lastAdmin=false;return;}lastAdmin=true;
  const {data,error}=await client.from("wallet_transactions").select("*").in("status",["pending","otp_pending","processing"]).order("created_at",{ascending:true});
  if(error){host.innerHTML=note("Finance Desk could not read wallet requests: "+error.message,true)+'<button type="button" data-bb-finance-refresh>Retry finance queue</button>';return;}
  const accountIds=[...new Set((data||[]).map(x=>x.account_id).filter(Boolean))],userIds=[...new Set((data||[]).map(x=>x.user_id).filter(Boolean))];
  const [ar,pr,kr]=await Promise.all([
   accountIds.length?client.from("trading_accounts").select("id,account_number,display_name,account_type,account_mode,platform,server_name").in("id",accountIds):Promise.resolve({data:[],error:null}),
   userIds.length?client.from("profiles").select("id,full_name,email,phone,country").in("id",userIds):Promise.resolve({data:[],error:null}),
   userIds.length?client.from("kyc_submissions").select("user_id,status,reviewed_at,created_at").in("user_id",userIds).order("created_at",{ascending:false}):Promise.resolve({data:[],error:null})
  ]);
  if(ar.error)throw ar.error;if(pr.error)throw pr.error;if(kr.error)throw kr.error;
  const accounts=new Map((ar.data||[]).map(a=>[a.id,a])),profiles=new Map((pr.data||[]).map(p=>[p.id,p])),kycs=new Map();
  for(const k of (kr.data||[]))if(!kycs.has(k.user_id))kycs.set(k.user_id,k);
  const rows=await Promise.all((data||[]).map(async x=>{
   const payout=x.kind==="withdrawal",processing=x.status==="processing",otp=x.status==="otp_pending";
   const profile=profiles.get(x.user_id),kyc=kycs.get(x.user_id),account=x.account_id?accounts.get(x.account_id):null;
   const meta=x.client_metadata&&typeof x.client_metadata==="object"?x.client_metadata:{};
   const ip=meta.ip_address||meta.ip||meta.client_ip||"Not captured by request gateway";
   const device=meta.device_model||meta.device||meta.user_agent||"Not captured";
   const clientLabel=[profile?.full_name,profile?.email,profile?.phone,profile?.country].filter(Boolean).join(" · ")||"Profile details unavailable";
   const accountLabel=x.account_id?(account?("Trading Account #"+(account.account_number||"—")+" · "+(account.display_name||account.account_type||account.account_mode||"Real/Demo")+" · "+(account.platform||account.server_name||"BIGBULLS")):("Trading Account · "+x.account_id)):"Main Wallet";
   const amount='Requested amount: $'+Number(x.amount_usd||0).toFixed(2)+' · Crypto payout: '+esc(x.amount_crypto||"—")+' '+esc(x.asset||"")+' · '+(x.created_at?new Date(x.created_at).toLocaleString():"");
   const history=await client.from("wallet_transactions").select("kind,amount_usd,status,created_at,asset,network").eq("user_id",x.user_id).order("created_at",{ascending:false}).limit(6);
   const historyMarkup=history.error?'<small>Client history unavailable: '+esc(history.error.message)+'</small>':(history.data||[]).map(h=>'<small>'+esc(String(h.kind||"").toUpperCase())+' · $'+Number(h.amount_usd||0).toFixed(2)+' · '+esc(h.status)+' · '+esc(new Date(h.created_at).toLocaleString())+' · '+esc(h.asset||"")+'/'+esc(h.network||"")+'</small>').join("");
   const proof=await signedProof(x.proof_path);
   const detailMarkup=prettyDetails(x.withdrawal_details),destination=String(x.destination_address||"").trim();
   const destinationCard=payout?'<section class="bb-payout-destination"><strong>CLIENT PAYOUT DESTINATION</strong><span>Method: '+esc(x.withdrawal_method_label||x.withdrawal_method||"Legacy / unspecified")+' · Asset: '+esc(x.asset||"—")+' · Network: '+esc(x.network||"—")+'</span>'+(detailMarkup?'<div class="bb-payout-details">'+detailMarkup+'</div>':'')+'<span>Legacy destination field</span><code>'+esc(destination||"Not provided in legacy field")+'</code>'+(destination?'<button type="button" data-copy-payout="'+esc(x.id)+'">Copy legacy address</button>':'')+'</section>':'<small>Deposit TXID: '+esc(x.tx_hash||"—")+'</small>';
   const proofLink=proof?'<a href="'+esc(proof)+'" target="_blank" rel="noopener">View payment proof</a>':(x.proof_path?'<small>Payment proof unavailable</small>':"");
   const actions=otp?'<small>Awaiting client email OTP verification.</small><button type="button" data-review="'+esc(x.id)+'" data-status="rejected">Reject unverified request</button>':processing?'<button type="button" data-complete-withdrawal="'+esc(x.id)+'">Confirm payout sent</button>':'<button type="button" data-review="'+esc(x.id)+'" data-status="approved" '+(payout&&!destination?'disabled':'')+'>Approve / process</button><button type="button" data-review="'+esc(x.id)+'" data-status="rejected">Reject</button>';
   return '<article class="admin-transaction bb-finance-request"><b>'+esc(String(x.kind||"").toUpperCase())+' · '+esc(x.asset)+' / '+esc(x.network)+' · '+esc(String(x.status||"").toUpperCase())+'</b><small>Invoice '+esc(x.invoice_id||x.id)+'</small><small>Client: '+esc(clientLabel)+' · ID '+esc(x.user_id)+'</small><small>Client IP: '+esc(ip)+'</small><small>Device / Browser: '+esc(device)+'</small><small>KYC: '+esc(kyc?.status||"No KYC record")+(kyc?.reviewed_at?" · Reviewed "+esc(new Date(kyc.reviewed_at).toLocaleString()):"")+'</small><small>Trading account: '+esc(accountLabel)+'</small><small>'+amount+'</small><details><summary>Client transaction history (latest 6)</summary><div class="bb-finance-history">'+historyMarkup+'</div></details>'+destinationCard+proofLink+actions+(x.rejection_reason?'<small>Rejection: '+esc(x.rejection_reason)+'</small>':"")+'</article>';
  }));
  host.innerHTML='<div class="bb-finance-queue-head"><b>Live wallet requests · '+rows.length+'</b><button type="button" data-bb-finance-refresh>Refresh queue</button></div>'+(rows.join("")||note("No pending deposits or withdrawals."));
 }catch(e){const host=$("#admin-transactions");if(host)host.innerHTML=note("Finance Desk refresh failed: "+(e?.message||"Unknown error"),true)+'<button type="button" data-bb-finance-refresh>Retry finance queue</button>';}
 finally{busy=false;}
}
function start(){client=window.__bbSupabaseClient||client;if(!client)return;if(!channel&&client.channel){channel=client.channel("bb-admin-finance-queue").on("postgres_changes",{event:"*",schema:"public",table:"wallet_transactions"},()=>{if($("#admin-transactions"))refresh();}).subscribe();}}
document.addEventListener("click",e=>{
 const t=e.target instanceof Element?e.target:null;if(!t)return;
 if(t.closest('[data-bb-tab="finance"]'))setTimeout(refresh,120);
 if(t.closest("[data-bb-finance-refresh]")){e.preventDefault();refresh();}
 const copy=t.closest("[data-copy-payout]");
 if(copy){e.preventDefault();const id=copy.dataset.copyPayout;client=window.__bbSupabaseClient||client;if(!client)return;client.from("wallet_transactions").select("destination_address").eq("id",id).maybeSingle().then(({data,error})=>{if(error||!data?.destination_address){const host=$("#admin-transactions");if(host)host.innerHTML=note("Payout address is unavailable.",true);return;}navigator.clipboard?.writeText(data.destination_address).then(()=>{copy.textContent="Address copied";}).catch(()=>{copy.textContent="Copy unavailable";});});}
});
document.addEventListener("click",e=>{
 const target=e.target instanceof Element?e.target:null;if(!target)return;
 const review=target.closest("[data-review]"),complete=target.closest("[data-complete-withdrawal]"),button=review||complete;
 if(!button||button.disabled)return;
 e.preventDefault();client=window.__bbSupabaseClient||client;if(!client)return;
 const id=String(review?review.dataset.review:complete.dataset.completeWithdrawal||"");if(!id)return;
 const card=button.closest(".admin-transaction")||button.closest("article")||button.parentElement;
 if(!card||card.querySelector(".bb-finance-action-form"))return;
 const status=review?String(review.dataset.status||""):"";
 if(review&&!["approved","rejected"].includes(status))return;
 const form=document.createElement("form");form.className="bb-finance-action-form";
 form.style.cssText="display:grid;gap:9px;margin:12px 0;padding:12px;border:1px solid #cfe0f7;border-radius:10px;background:#f7faff";
 form.innerHTML=review
  ?'<label>Admin note '+(status==="rejected"?"(required)":"(optional)")+'<textarea name="note" rows="3" maxlength="1000" '+(status==="rejected"?'required minlength="4"':"")+' placeholder="'+(status==="rejected"?"Enter the rejection reason":"Add an optional review note")+'"></textarea></label>'
  :'<label>Confirmed payout TXID / payment reference<input name="reference" minlength="5" maxlength="180" required placeholder="Enter the confirmed payment reference"></label>';
 form.insertAdjacentHTML("beforeend",'<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="submit" class="portal-primary">Confirm action</button><button type="button" data-cancel class="portal-secondary">Cancel</button></div><p data-action-status class="notice" aria-live="polite"></p>');
 card.appendChild(form);
 form.querySelector("[data-cancel]").addEventListener("click",()=>form.remove());
 form.addEventListener("submit",async ev=>{
  ev.preventDefault();const submit=form.querySelector('button[type="submit"]'),statusNode=form.querySelector("[data-action-status]");
  const noteText=String(form.elements.note?.value||"").trim(),payoutReference=String(form.elements.reference?.value||"").trim();
  if(review&&status==="rejected"&&noteText.length<4){statusNode.textContent="Enter a rejection reason of at least 4 characters.";return;}
  if(!review&&payoutReference.length<5){statusNode.textContent="Enter a payout reference of at least 5 characters.";return;}
  button.disabled=true;submit.disabled=true;statusNode.textContent="Verifying administrator session and submitting…";
  try{
   const auth=await client.auth.getUser();if(auth.error||!auth.data.user)throw new Error("Your admin session has expired. Sign in again.");
   const role=await client.rpc("is_bigbulls_admin");if(role.error)throw role.error;if(role.data!==true)throw new Error("Administrator permission required.");
   const result=review?(status==="approved"?await client.rpc("admin_approve_cashier_tx",{p_transaction_id:id,p_note:noteText||null}):await client.rpc("admin_reject_cashier_tx",{p_transaction_id:id,p_reason:noteText})):await client.rpc("admin_complete_withdrawal",{p_transaction_id:id,p_payout_reference:payoutReference});
   if(result.error)throw result.error;
   form.remove();const host=$("#admin-transactions");if(host)host.innerHTML=note(review?(status==="approved"?"Wallet request approved / withdrawal reserved.":"Wallet request rejected and audited."):"Withdrawal payout marked completed and reconciled.",false);await refresh();
  }catch(err){statusNode.textContent="Finance action failed: "+(err?.message||"Unknown error");submit.disabled=false;button.disabled=false;}
 });
});
document.addEventListener("DOMContentLoaded",()=>{start();setTimeout(refresh,700);});
const observer=new MutationObserver(()=>{if(window.__bbSupabaseClient){start();if($("#admin-transactions")&&!lastAdmin)refresh();}});
observer.observe(document.documentElement,{childList:true,subtree:true});
setInterval(()=>{if($("#admin-transactions")&&document.querySelector("#app-shell:not([hidden])"))refresh();},30000);
})();