(function(){
"use strict";
const ID="bb-cashier-methods-admin",esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const db=()=>window.__bbSupabaseClient||window.bigbullsSupabase||null;
async function mount(){
 const pane=document.querySelector("#bb-admin-shell [data-pane='finance']");
 if(!pane||document.getElementById(ID))return;
 const root=document.createElement("section");root.id=ID;root.style.cssText="margin:18px 0;padding:18px;border:1px solid #dbeafe;border-radius:16px;background:#fff;color:#0f172a";
 root.innerHTML='<header style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><h3 style="margin:0;color:#0b5cff">Cashier Rails & Deposit Addresses</h3><p style="margin:5px 0;color:#64748b;font-size:12px">Enable methods only after confirming destination details and payout handling.</p></div><button type="button" data-refresh style="background:#0b5cff;color:white;border:0;border-radius:8px;padding:9px 13px">Refresh</button></header><p data-status style="color:#64748b;font-size:12px">Loading…</p><div data-list></div>';
 pane.prepend(root);const status=root.querySelector("[data-status]"),list=root.querySelector("[data-list]");
 async function load(){
  const c=db();if(!c){status.textContent="Supabase client unavailable.";return;}
  const a=await c.rpc("is_bigbulls_admin");if(a.error||a.data!==true){status.textContent="Administrator permission required.";return;}
  const r=await c.from("cashier_methods").select("*").order("sort_order").order("display_name");
  if(r.error){status.textContent="Could not load cashier rails: "+r.error.message;return;}
  status.textContent=(r.data||[]).length+" configurable rails";
  list.innerHTML=(r.data||[]).map(m=>'<form data-id="'+esc(m.id)+'" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:9px;padding:14px 0;border-top:1px solid #e2e8f0"><div style="grid-column:1/-1;display:flex;align-items:center;gap:10px"><img src="'+esc(m.logo_url||m.fallback_icon||"/icons/payment-generic.svg")+'" onerror="this.onerror=null;this.src=\'/icons/payment-generic.svg\'" alt="" width="34" height="34" style="object-fit:contain"><b>'+esc(m.display_name)+'</b><code>'+esc(m.method_key)+'</code></div>'+
 [['display_name','Display name'],['logo_url','Original PNG URL'],['admin_deposit_address','Admin deposit address'],['admin_account_title','Account title'],['admin_iban_or_handle','IBAN / wallet handle'],['qr_payload','QR payload'],['min_amount_usd','Minimum USD'],['max_amount_usd','Maximum USD'],['fee_value','Fee value'],['instructions','Client instructions'],['notes','Admin notes']].map(([n,l])=>'<label style="display:grid;gap:4px;font-size:11px;color:#475569">'+l+'<input name="'+n+'" value="'+esc(m[n]??"")+'" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:7px"></label>').join("")+
 '<label>Category<select name="category"><option '+(m.category==="bank"?"selected":"")+' value="bank">Bank</option><option '+(m.category==="wallet"?"selected":"")+' value="wallet">Wallet</option><option '+(m.category==="crypto"?"selected":"")+' value="crypto">Crypto</option><option '+(m.category==="card"?"selected":"")+' value="card">Card</option><option '+(m.category==="international"?"selected":"")+' value="international">International</option></select></label>'+
 '<label>Network<input name="network" value="'+esc(m.network||"")+'"></label><label>Fee type<select name="fee_type"><option value="fixed" '+(m.fee_type==="fixed"?"selected":"")+' >Fixed USD</option><option value="percent" '+(m.fee_type==="percent"?"selected":"")+' >Percent</option></select></label>'+
 '<label><input type="checkbox" name="is_enabled" '+(m.is_enabled?"checked":"")+'> Enabled</label><label><input type="checkbox" name="coming_soon" '+(m.coming_soon?"checked":"")+'> Coming soon</label>'+
 '<div style="grid-column:1/-1"><button type="submit" style="background:#0b5cff;color:white;border:0;border-radius:8px;padding:9px 14px">Save '+esc(m.display_name)+'</button><small data-row-status style="margin-left:10px;color:#64748b"></small></div></form>').join("");
 }
 root.querySelector("[data-refresh]").onclick=load;
 list.addEventListener("submit",async e=>{const f=e.target.closest("form[data-id]");if(!f)return;e.preventDefault();const c=db(),v=new FormData(f),status=f.querySelector("[data-row-status]"),p={};
 for(const n of ["display_name","logo_url","admin_deposit_address","admin_account_title","admin_iban_or_handle","qr_payload","instructions","notes","category","network","fee_type"])p[n]=String(v.get(n)||"").trim()||null;
 for(const n of ["min_amount_usd","max_amount_usd","fee_value"])p[n]=String(v.get(n)||"").trim()===""?null:Number(v.get(n));
 p.is_enabled=v.has("is_enabled");p.coming_soon=v.has("coming_soon");if(p.is_enabled)p.coming_soon=false;
 const a=await c.rpc("is_bigbulls_admin");if(a.error||a.data!==true){status.textContent="Admin permission denied";return;}
 const r=await c.from("cashier_methods").update(p).eq("id",f.dataset.id);status.textContent=r.error?"Save failed: "+r.error.message:"Saved";if(!r.error)await load();
 });
 await load();
}
const observer=new MutationObserver(()=>{if(document.querySelector("#bb-admin-shell [data-pane='finance']"))mount().catch(e=>console.error(e));});
observer.observe(document.documentElement,{childList:true,subtree:true});document.addEventListener("DOMContentLoaded",()=>mount().catch(e=>console.error(e)));
})();
