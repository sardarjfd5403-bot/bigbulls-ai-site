(()=>{"use strict";
const esc=v=>String(v??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function enhance(){
 const host=document.querySelector("#admin-transactions");if(!host)return;
 host.querySelectorAll(".admin-transaction").forEach(card=>{
  if(card.dataset.cashierEnhanced==="1")return;card.dataset.cashierEnhanced="1";
  const proof=card.querySelector('a[href*="token="],a[href*="sign"]');
  if(proof&&/\.(png|jpe?g|webp)(\?|$)/i.test(proof.href)){const img=document.createElement("img");img.src=proof.href;img.alt="Payment receipt preview";img.loading="lazy";img.style.cssText="display:block;max-width:190px;max-height:150px;object-fit:contain;margin:8px 0;border:1px solid #dbeafe;border-radius:10px";proof.before(img);}
  const id=card.querySelector("[data-review],[data-complete-withdrawal]")?.dataset.review||card.querySelector("[data-review]")?.dataset.review||card.querySelector("[data-complete-withdrawal]")?.dataset.completeWithdrawal;
  if(!id)return;
  const hold=document.createElement("button");hold.type="button";hold.dataset.holdCashier=id;hold.textContent="Hold";hold.style.cssText="margin:6px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#174ea6;font-weight:800";
  hold.addEventListener("click",()=>{
   if(card.querySelector(".bb-cashier-hold-form"))return;
   const form=document.createElement("form");form.className="bb-cashier-hold-form";form.style.cssText="display:grid;gap:8px;margin:10px 0;padding:12px;border:1px solid #dbeafe;border-radius:10px;background:#f8fbff";
   form.innerHTML='<label>Hold reason (minimum 4 characters)<textarea name="reason" minlength="4" maxlength="500" rows="2" required placeholder="Explain why this transaction is being held"></textarea></label><div style="display:flex;gap:8px"><button type="submit">Confirm hold</button><button type="button" data-cancel>Cancel</button></div><p data-status class="notice" aria-live="polite"></p>';
   card.append(form);form.querySelector("[data-cancel]").addEventListener("click",()=>form.remove());
   form.addEventListener("submit",async e=>{e.preventDefault();const reason=String(form.elements.reason.value||"").trim(),submit=form.querySelector('button[type="submit"]'),status=form.querySelector("[data-status]");if(reason.length<4){status.textContent="A clear hold reason is required.";return;}hold.disabled=true;submit.disabled=true;status.textContent="Submitting audited hold…";try{const c=window.__bbSupabaseClient;if(!c)throw new Error("Secure connection unavailable");const a=await c.rpc("admin_hold_cashier_tx",{p_transaction_id:id,p_reason:reason});if(a.error)throw a.error;status.textContent="Transaction placed on hold and audited.";card.querySelectorAll("[data-review],[data-complete-withdrawal]").forEach(b=>b.disabled=true);card.insertAdjacentHTML("beforeend",'<small style="display:block;color:#0b5cff">On hold: '+esc(reason)+'</small>');hold.remove();}catch(err){status.textContent="Hold failed: "+(err.message||"Unknown error");submit.disabled=false;hold.disabled=false;}});
  });
  card.append(hold);
 });
}
new MutationObserver(enhance).observe(document.documentElement,{childList:true,subtree:true});
document.addEventListener("DOMContentLoaded",enhance);setTimeout(enhance,1000);
})();