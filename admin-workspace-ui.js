/* BIGBULLS Admin Workspace UI enhancer. Presentation only; no database calls or action rewrites. */
(()=>{"use strict";
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const labelFor=h=>{const t=(h.textContent||"").toLowerCase();if(/account|client|trading account/.test(t))return ["Clients & Accounts","♙"];if(/cashier|payment|treasury|wallet|withdraw|deposit/.test(t))return ["Finance & Treasury","▤"];if(/kyc|verification|compliance/.test(t))return ["KYC & Compliance","✓"];if(/partner|ib management|commission|payout/.test(t))return ["IB & Partners","⇄"];if(/support|ticket/.test(t))return ["Support Desk","?"];if(/echo|product|package|licens/.test(t))return ["Products & Licensing","◇"];if(/demo|dealing|execution|order/.test(t))return ["Dealing & Execution","⌁"];if(/platform|control/.test(t))return ["Platform Controls","⚙"];if(/market|signal/.test(t))return ["Market Intelligence","⌁"];return [(h.textContent||"").trim().replace(/\s+/g," ").slice(0,30),"•"];};
function enhance(){
 const page=$("#client-page");if(!page)return;
 const marker=page.querySelector("#admin-client-accounts,.admin-overview,#bb-admin-users-panel");
 if(!marker){page.classList.remove("bb-admin-redesign");const old=page.querySelector(".bb-admin-quicknav");if(old)old.remove();return;}
 page.classList.add("bb-admin-redesign");
 if(!page.querySelector(".bb-admin-quicknav")){
  const heads=$$(".admin-section-heading",page).filter(h=>!h.closest("#bb-admin-quicknav"));
  const items=[];heads.forEach((h,i)=>{const target=h.nextElementSibling;if(!target)return;if(!target.id)target.id="bb-admin-section-"+i;const [label,ico]=labelFor(h);if(!items.some(x=>x.id===target.id))items.push({id:target.id,label,ico});});
  const nav=document.createElement("nav");nav.className="bb-admin-quicknav";nav.setAttribute("aria-label","Admin workspace shortcuts");
  nav.innerHTML=items.map(x=>'<button type="button" data-admin-target="'+x.id+'"><span>'+x.ico+'</span>'+x.label+'</button>').join("");
  const overview=page.querySelector(".admin-overview");if(overview)overview.insertAdjacentElement("afterend",nav);else page.insertBefore(nav,page.firstChild);
  nav.addEventListener("click",e=>{const b=e.target.closest("[data-admin-target]");if(!b)return;const target=document.getElementById(b.dataset.adminTarget);if(target)target.scrollIntoView({behavior:"smooth",block:"start"});});
 }
}
let queued=false;const schedule=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;enhance();});};
const start=()=>{const root=document.body||document.documentElement;new MutationObserver(schedule).observe(root,{childList:true,subtree:true});schedule();};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();