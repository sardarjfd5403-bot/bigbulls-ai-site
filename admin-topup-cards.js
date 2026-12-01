(()=>{"use strict";
const ROOT="bb-topup-card-admin";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const db=()=>window.__bbSupabaseClient||window.bigbullsSupabase||null;
let busy=false,latest=null;
function cardMarkup(c){return '<div class="bbtc-visual"><div class="bbtc-brand"><span class="bbtc-mark">B</span><span>BIGBULLS<br><small>CREDIT CARD</small></span><b>USD</b></div><div class="bbtc-chip"></div><div class="bbtc-number">'+esc(c.card_number||"•••• •••• •••• "+(c.last_four||""))+'</div><div class="bbtc-bottom"><span>VALID THRU<br><b>'+esc(c.expiry||((String(c.expiry_month||"").padStart(2,"0")+"/"+String(c.expiry_year||"").slice(-2))))+'</b></span><span>VALUE<br><b>$'+Number(c.amount_usd||0).toFixed(2)+'</b></span></div></div>';}
const css=`
#bb-topup-card-admin{margin:16px 0;padding:18px;border:1px solid #dce6f5;border-radius:18px;background:#fff;color:#14243b}
#bb-topup-card-admin h3{margin:0;font-size:18px;font-weight:800}
#bb-topup-card-admin .bbtc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:14px 0}
#bb-topup-card-admin label{font-size:12px;font-weight:700;display:block}
#bb-topup-card-admin input,#bb-topup-card-admin select{display:block;width:100%;margin-top:5px;padding:10px;border:1px solid #cbd7e8;border-radius:9px;background:#fff;color:#15243a}
#bb-topup-card-admin button{border:0;border-radius:9px;padding:10px 14px;background:#0066ff;color:#fff;font-weight:800;cursor:pointer}
#bb-topup-card-admin button:disabled{opacity:.55}
#bb-topup-card-admin .bbtc-muted{font-size:12px;color:#64748b}
#bb-topup-card-admin .bbtc-visual{width:min(100%,420px);min-height:225px;border-radius:20px;padding:22px;color:#fff;background:linear-gradient(135deg,#fafdff 0%,#dceaff 45%,#0066ff 100%);border:1px solid #c4d9ff;box-shadow:0 14px 35px #0b3f8a22;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;color:#102c58}
#bb-topup-card-admin .bbtc-brand{display:flex;align-items:center;gap:9px;font-weight:900;letter-spacing:.7px}
#bb-topup-card-admin .bbtc-brand small{font-size:10px;letter-spacing:2px}
#bb-topup-card-admin .bbtc-brand>b{margin-left:auto;color:#0066ff}
#bb-topup-card-admin .bbtc-mark{display:grid;place-items:center;width:35px;height:35px;border-radius:10px;background:#0066ff;color:white;font-size:22px}
#bb-topup-card-admin .bbtc-chip{width:44px;height:32px;border-radius:7px;background:linear-gradient(135deg,#fff,#b5c8e7);border:1px solid #8fa9d1;margin-top:18px}
#bb-topup-card-admin .bbtc-number{font:700 19px ui-monospace,monospace;letter-spacing:2px;margin:18px 0}
#bb-topup-card-admin .bbtc-bottom{display:flex;justify-content:space-between;font-size:10px;letter-spacing:1px}
#bb-topup-card-admin .bbtc-bottom b{font-size:14px;letter-spacing:1px}
#bb-topup-card-admin .bbtc-result{margin:14px 0;padding:14px;border:1px solid #b9d3ff;border-radius:14px;background:#f4f8ff}
#bb-topup-card-admin .bbtc-secret{font:700 16px ui-monospace,monospace;letter-spacing:1px;word-break:break-word}
#bb-topup-card-admin .bbtc-table{width:100%;border-collapse:collapse;font-size:12px}
#bb-topup-card-admin .bbtc-table td,#bb-topup-card-admin .bbtc-table th{padding:9px;border-bottom:1px solid #e6edf7;text-align:left}
`;
function style(){if(document.getElementById("bbtc-style"))return;const s=document.createElement("style");s.id="bbtc-style";s.textContent=css;document.head.append(s);}
async function load(){
 const client=db(),host=document.getElementById(ROOT);if(!client||!host)return;
 const status=host.querySelector("[data-bbtc-status]"),list=host.querySelector("[data-bbtc-list]"),sel=host.querySelector("[name=client]");
 const role=await client.rpc("is_bigbulls_admin");if(role.error||role.data!==true){status.textContent="Admin access required.";return;}
 const [users,cards]=await Promise.all([client.rpc("admin_list_users"),client.rpc("admin_list_topup_cards")]);
 if(users.error){status.textContent="Could not load client list: "+users.error.message;return;}
 const current=sel.value;
 sel.innerHTML='<option value="">Select client…</option>'+(users.data||[]).filter(u=>!u.is_admin).map(u=>'<option value="'+esc(u.user_id)+'">'+esc(u.full_name||u.email)+' · '+esc(u.email)+'</option>').join("");
 if(current)sel.value=current;
 if(cards.error){status.textContent="Cards loaded with an error: "+cards.error.message;return;}
 const rows=cards.data||[];
 status.textContent=rows.length+" issued cards · card secrets are never shown again after initial generation.";
 list.innerHTML=rows.length?'<div style="overflow:auto"><table class="bbtc-table"><thead><tr><th>Client</th><th>Value</th><th>Card</th><th>Expiry</th><th>Status</th><th>Created</th></tr></thead><tbody>'+rows.map(c=>'<tr><td>'+esc((users.data||[]).find(u=>u.user_id===c.assigned_user_id)?.email||c.assigned_user_id)+'</td><td>$'+Number(c.amount_usd).toFixed(2)+'</td><td>•••• '+esc(c.last_four)+'</td><td>'+String(c.expiry_month).padStart(2,"0")+'/'+String(c.expiry_year).slice(-2)+'</td><td>'+esc(c.status)+'</td><td>'+new Date(c.created_at).toLocaleString()+'</td></tr>').join("")+'</tbody></table></div>':'<p class="bbtc-muted">No top-up cards created yet.</p>';
}
function downloadCard(c){
 const canvas=document.createElement("canvas");canvas.width=1200;canvas.height=680;const x=canvas.getContext("2d");
 const g=x.createLinearGradient(0,0,1200,680);g.addColorStop(0,"#fafdff");g.addColorStop(.5,"#dceaff");g.addColorStop(1,"#0066ff");
 x.fillStyle=g;x.beginPath();x.roundRect(25,25,1150,630,55);x.fill();x.strokeStyle="#b9d2fa";x.lineWidth=5;x.stroke();
 x.fillStyle="#0066ff";x.beginPath();x.roundRect(85,80,90,90,20);x.fill();x.fillStyle="#fff";x.font="bold 64px Arial";x.fillText("B",112,147);
 x.fillStyle="#102c58";x.font="bold 42px Arial";x.fillText("BIGBULLS",205,118);x.font="bold 25px Arial";x.fillText("CREDIT CARD",205,158);x.fillStyle="#0066ff";x.font="bold 34px Arial";x.fillText("USD",1000,125);
 x.fillStyle="#fff";x.beginPath();x.roundRect(90,225,120,80,15);x.fill();x.strokeStyle="#8fa9d1";x.stroke();
 x.fillStyle="#102c58";x.font="bold 57px monospace";x.fillText(c.card_number.replace(/(.{4})/g,"$1 ").trim(),90,410);
 x.font="24px Arial";x.fillText("VALID THRU",95,500);x.font="bold 34px Arial";x.fillText(c.expiry,95,550);
 x.font="24px Arial";x.fillText("CARD SECURITY CODE",600,500);x.font="bold 34px Arial";x.fillText(c.cvv,600,550);
 x.font="24px Arial";x.fillText("TOP-UP VALUE",930,500);x.font="bold 38px Arial";x.fillText("$"+Number(c.amount_usd).toFixed(2),930,550);
 x.font="20px Arial";x.fillText("ONE-TIME REDEMPTION · BIGBULLS CLIENT ACCOUNT ONLY",95,610);
 const a=document.createElement("a");a.download="BIGBULLS-CREDIT-CARD-"+c.card_number.slice(-4)+".png";a.href=canvas.toDataURL("image/png");a.click();
}
function mount(){
 const pane=document.querySelector("#bb-admin-shell [data-pane='finance']");if(!pane||document.getElementById(ROOT))return;
 style();const host=document.createElement("section");host.id=ROOT;host.innerHTML='<div style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap"><div><h3>BIGBULLS CREDIT CARD · Top-up Generator</h3><p class="bbtc-muted">Admin-issued, one-time USD vouchers for approved Real accounts. This is a closed-loop BIGBULLS top-up voucher, not a Visa/Mastercard bank card.</p></div><button type="button" data-bbtc-refresh>Refresh cards</button></div><form data-bbtc-form><div class="bbtc-grid"><label>Assign to client<select name="client" required><option value="">Loading clients…</option></select></label><label>Top-up value (USD)<input name="amount" type="number" min=".01" max="1000000" step=".01" placeholder="100" required></label><label>Expiry validity<select name="months"><option value="1">1 month</option><option value="3">3 months</option><option value="6" selected>6 months</option><option value="12">12 months</option><option value="24">24 months</option><option value="36">36 months</option></select></label><label>Admin note (optional)<input name="note" maxlength="250" placeholder="Client order / WhatsApp reference"></label></div><button type="submit">Generate one-time card</button><span class="bbtc-muted" data-bbtc-status style="margin-left:10px">Loading secure client list…</span></form><div data-bbtc-result></div><div style="margin-top:18px"><h3>Issued card register</h3><div data-bbtc-list></div></div>';
 pane.prepend(host);host.querySelector("[data-bbtc-refresh]").addEventListener("click",load);
 host.querySelector("[data-bbtc-form]").addEventListener("submit",async e=>{
  e.preventDefault();if(busy)return;busy=true;const f=e.currentTarget,b=f.querySelector('button[type=submit]'),status=host.querySelector("[data-bbtc-status]"),out=host.querySelector("[data-bbtc-result]"),d=new FormData(f);
  b.disabled=true;b.textContent="Generating…";out.innerHTML="";
  try{const client=db();const role=await client.rpc("is_bigbulls_admin");if(role.error||role.data!==true)throw new Error("Admin access required.");
   const r=await client.rpc("admin_create_topup_card",{p_user_id:String(d.get("client")),p_amount_usd:Number(d.get("amount")),p_valid_months:Number(d.get("months")),p_admin_note:String(d.get("note")||"")});
   if(r.error)throw r.error;latest=r.data;const c=latest;
   out.innerHTML='<div class="bbtc-result"><b>Card generated · copy or download now. Secret values will not be available again.</b>'+cardMarkup(c)+'<div class="bbtc-grid"><div><span class="bbtc-muted">Card number</span><div class="bbtc-secret">'+esc(c.card_number)+'</div></div><div><span class="bbtc-muted">CVV</span><div class="bbtc-secret">'+esc(c.cvv)+'</div></div><div><span class="bbtc-muted">Expiry</span><div class="bbtc-secret">'+esc(c.expiry)+'</div></div><div><span class="bbtc-muted">Top-up value</span><div class="bbtc-secret">$'+Number(c.amount_usd).toFixed(2)+'</div></div></div><button type="button" data-bbtc-download>Download card PNG</button><button type="button" data-bbtc-copy style="margin-left:8px">Copy card details</button><p class="bbtc-muted">Send the PNG and security details privately to the assigned client. The client can redeem this card once on an approved Real account.</p></div>';
   out.querySelector("[data-bbtc-download]").addEventListener("click",()=>downloadCard(c));
   out.querySelector("[data-bbtc-copy]").addEventListener("click",async()=>{const txt="BIGBULLS CREDIT CARD\nCard number: "+c.card_number+"\nCVV: "+c.cvv+"\nExpiry: "+c.expiry+"\nValue: $"+Number(c.amount_usd).toFixed(2);await navigator.clipboard.writeText(txt);});
   status.textContent="Card created successfully. Download and share it securely.";f.reset();await load();
  }catch(err){status.textContent=err.message||"Card generation failed.";}finally{busy=false;b.disabled=false;b.textContent="Generate one-time card";}
 });
 void load();
}
const obs=new MutationObserver(mount);obs.observe(document.documentElement,{childList:true,subtree:true});if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount);else mount();
})();