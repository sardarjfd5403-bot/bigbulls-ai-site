(()=>{"use strict";
const esc=v=>String(v??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function enhance(){
 const host=document.querySelector("#admin-transactions");if(!host)return;
 host.querySelectorAll(".bb-finance-request").forEach(card=>{
  if(card.dataset.cashierEnhanced==="1")return;card.dataset.cashierEnhanced="1";
  const proof=card.querySelector('a[href*="token="],a[href*="sign"]');
  if(proof&&/\.(png|jpe?g|webp)(\?|$)/i.test(proof.href)){const img=document.createElement("img");img.src=proof.href;img.alt="Payment receipt preview";img.loading="lazy";img.style.cssText="display:block;max-width:190px;max-height:150px;object-fit:contain;margin:8px 0;border:1px solid #dbeafe;border-radius:10px";proof.before(img);}
  const id=card.querySelector("[data-review],[data-complete-withdrawal]")?.dataset.review||card.querySelector("[data-review]")?.dataset.review||card.querySelector("[data-complete-withdrawal]")?.dataset.completeWithdrawal;
  if(!id)return;
  const hold=document.createElement("button");hold.type="button";hold.textContent="Hold";hold.style.cssText="margin:6px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#174ea6;font-weight:800";
  hold.addEventListener("click",async()=>{const reason=prompt("Hold reason (minimum 4 characters):","");if(reason===null||reason.trim().length<4){alert("A clear hold reason is required.");return;}hold.disabled=true;try{const c=window.__bbSupabaseClient;if(!c)throw new Error("Secure connection unavailable");const a=await c.rpc("admin_hold_cashier_tx",{p_transaction_id:id,p_reason:reason.trim()});if(a.error)throw a.error;card.insertAdjacentHTML("beforeend",'<small style="display:block;color:#0b5cff">On hold: '+esc(reason.trim())+'</small>');hold.remove();}catch(e){alert("Hold failed: "+(e.message||"Unknown error"));hold.disabled=false;}});
  card.append(hold);
 });
}
new MutationObserver(enhance).observe(document.documentElement,{childList:true,subtree:true});
document.addEventListener("DOMContentLoaded",enhance);setTimeout(enhance,1000);
})();