(function(){
"use strict";
const SUPABASE_URL="https://ztiiyulusburxjkpcfxu.supabase.co";
const KEY="sb_publishable_5hDwqvbcUHeSJdXFHf9ugw_VPYGN4J_";
let sb=null,modal,body,shell,user=null,sessionBootstrapComplete=false,activePage="dashboard",licenseActive=false,financialChannel=null,financialChannelUserId=null,adminAccessUserId=null,adminAccessPromise=null,adminServerVerified=false,calendarEvents=[],calendarRefreshTimer=null,financialRetryTimer=null;
const pages=["seo","course-forex","course-smc","course-ict","course-vsa","dashboard","terminal","accounts","wallet","market-analysis","signals","learning","services","portfolio","orders","license","echo-system","downloads","profile","settings","support","verification","partner","economic-calendar","trading-central","admin"];
// Publish the auth entry point immediately; it must not depend on Supabase loading.
window.openAuthModal=window.openAuthModal||function(kind,event){
 if(event){event.preventDefault();event.stopPropagation();}
 const modal=document.getElementById("portal-modal"),body=document.getElementById("portal-body");
 if(!modal||!body){console.warn("BIGBULLS auth modal markup is unavailable.");return false;}
 if(typeof window.__bbOpenAuthModalImpl==="function")return window.__bbOpenAuthModalImpl(kind,event);
 body.innerHTML='<p class="eyebrow">CUSTOMER ACCOUNT</p><h2>'+(kind==="signup"?'Create your BIGBULLS profile':'Welcome back')+'</h2><p class="notice">Secure account service is connecting. Please wait a moment and try again.</p><button type="button" class="portal-secondary" data-close>Close</button>';
 modal.classList.add("show");modal.setAttribute("aria-hidden","false");document.body.classList.add("portal-open");return false;
};
const clientPageKey=id=>"bb:client:last-page:"+String(id||"");
function getSavedClientPage(id){try{const saved=sessionStorage.getItem(clientPageKey(id));return pages.includes(saved)?saved:null;}catch(_){return null;}}
function saveClientPage(id,page){try{if(id&&pages.includes(page))sessionStorage.setItem(clientPageKey(id),page);}catch(_){}}

function init(){
 modal=document.getElementById("portal-modal");body=document.getElementById("portal-body");shell=document.getElementById("app-shell");
 if(!modal||!body||!shell){console.error("Portal markup missing");return;}
 document.addEventListener("click",e=>{clickHandler(e).catch(err=>{console.error("Portal click workflow failed:",err);message("This action could not be completed: "+(err?.message||"Please retry."),true);});},true);
 document.addEventListener("click",e=>{const btn=e.target instanceof Element?e.target.closest("#bb-research-filters [data-filter]"):null;if(!btn)return;const wrap=btn.closest("#bb-research-filters"),grid=document.getElementById("bb-research-grid");if(!wrap||!grid)return;e.preventDefault();wrap.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("active",x===btn));grid.querySelectorAll(".bb-research-card").forEach(card=>{card.hidden=btn.dataset.filter!=="all"&&card.dataset.category!==btn.dataset.filter;});},true);
 document.addEventListener("popstate",event=>{if(!user)return;const statePage=event.state?.bbClientPage;const hashPage=(location.hash.match(/^#client\/([a-z0-9-]+)$/i)||[])[1];const next=pages.includes(statePage)?statePage:pages.includes(hashPage)?hashPage:getSavedClientPage(user.id)||"accounts";showApp(next,{history:false});},false);
 document.addEventListener("click",e=>{const el=e.target instanceof Element?e.target:null;const button=el?.closest('#signup-form button[type="submit"],#login-form button[type="submit"]');if(button?.form)button.form.dataset.explicitAuthSubmit="1";},true);
 document.addEventListener("keydown",e=>{if(e.key!=="Enter"||!(e.target instanceof HTMLInputElement))return;const form=e.target.form;if(form&&["signup-form","login-form"].includes(form.id)){e.preventDefault();form.querySelector('button[type="submit"]')?.click();}},true);
 document.addEventListener("submit",e=>{submitHandler(e).catch(err=>{console.error("Portal form workflow failed:",err);const out=e.target?.querySelector?.("[data-page-message]");if(out)out.textContent="This request could not be completed: "+(err?.message||"Please retry.");else message("This request could not be completed: "+(err?.message||"Please retry."),true);});},true);
 document.addEventListener("change",e=>{kycFileChangeHandler(e).catch(err=>{console.error("Secure upload workflow failed:",err);message("Secure upload failed: "+(err?.message||"Please retry."),true);});},true);
 window.addEventListener("online",()=>{if(user&&(!financialChannel||["closed","errored"].includes(financialChannel.state)))startFinancialRealtime();});
 try{startAICarousel();}catch(err){console.warn("Optional AI carousel failed:",err);}
 if(window.supabase&&window.supabase.createClient){connectSupabase();}
 else{
  // Keep the login visible even if the primary CDN is blocked; retry through a fallback CDN.
  const fallback=document.createElement("script");
  fallback.src="https://unpkg.com/@supabase/supabase-js@2";
  fallback.onload=()=>connectSupabase();
  fallback.onerror=()=>{
   document.documentElement.classList.remove("bb-auth-boot-pending");
   console.error("Supabase SDK failed to load from both CDNs");
   message("Secure connection could not be loaded. Check your internet connection and refresh.",true);
  };
  document.head.appendChild(fallback);
 }
}
function connectSupabase(){
 if(!window.supabase||!window.supabase.createClient){
  console.error("Supabase client library is unavailable.");return;
 }
 try{if(!SUPABASE_URL||!KEY)throw new Error("Supabase URL or publishable key is missing.");sb=window.supabase.createClient(SUPABASE_URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true},global:{fetch:window.BBAuthNetworkFetch||window.fetch.bind(window)}});}catch(error){sb=null;document.documentElement.classList.remove("bb-auth-boot-pending");console.error("BIGBULLS Supabase initialization failed:",error);message("Secure account service could not initialize. Please reload the page or contact BIGBULLS support.",true);return;}
 window.__bbSupabaseClient=sb;
 document.addEventListener("keydown",e=>{
  if(e.key==="Escape"){
   closeModal();
   document.querySelectorAll(".top-menu-dropdown,.sidebar-submenu").forEach(x=>x.hidden=true);
   document.querySelectorAll("[data-menu-toggle]").forEach(x=>x.setAttribute("aria-expanded","false"));
  }
 });
 window.openPortal=openModal;window.closePortal=closeModal;
 updateHeader();
 // Keep the public landing page visible; authentication opens only when the visitor selects Login or Sign up.
 // Keep this callback synchronous to avoid waiting on the Supabase auth lock.
 sb.auth.onAuthStateChange((event,session)=>{
  if(event==="PASSWORD_RECOVERY"){location.replace("auth.html?mode=reset"+location.hash);return;}
  user=session?session.user:null;
  applyPreferredLanguage(user);
  if(!user)adminServerVerified=false;
  window.__bbAuthSession=session||null;window.__bbTerminalAuthSession=session||null;window.__bbAuthUser=user;
  updateHeader();
  if(event==="SIGNED_OUT"){window.__bbAuthSession=null;if(sessionBootstrapComplete)hideApp();}
 });
 // Restore the persisted session outside the auth callback.
 sb.auth.getSession().then(async({data,error})=>{
  if(error)throw error;
  sessionBootstrapComplete=true;
  window.__bbAuthSession=data?.session||null;window.__bbTerminalAuthSession=data?.session||null;window.__bbAuthUser=data?.session?.user||null;
  user=data?.session?.user||null;
  applyPreferredLanguage(user);
  updateHeader();
  if(user){const saved=getSavedClientPage(user.id),fromUrl=(location.hash.match(/^#client\/([a-z0-9-]+)$/i)||[])[1],owner=String(user.email||"").trim().toLowerCase()==="sardarjfd5403@gmail.com";const first=pages.includes(fromUrl)?fromUrl:owner&&["admin","seo"].includes(saved)?"accounts":saved||"dashboard";await showApp(first,{replaceHistory:true});}
  else hideApp();
  document.documentElement.classList.remove("bb-auth-boot-pending");
 }).catch(error=>{
  console.error("Unable to restore the client session:",error);
  sessionBootstrapComplete=true;user=null;updateHeader();hideApp();
  document.documentElement.classList.remove("bb-auth-boot-pending");
  console.error("Could not restore client session:",error);
 });
}

function startAICarousel(){
 const grid=document.getElementById("ai-feature-grid");if(!grid)return;
 const cards=Array.from(grid.querySelectorAll(".ai-feature-card"));if(cards.length<4)return;
 let start=0;
 const count=document.getElementById("ai-feature-count"),bar=document.getElementById("ai-feature-progress");
 const rotate=()=>{cards.forEach((card,i)=>card.classList.toggle("is-visible",i>=start&&i<start+3));if(count)count.textContent=String(start+1).padStart(2,"0")+"—"+String(Math.min(start+3,cards.length)).padStart(2,"0")+" / "+String(cards.length).padStart(2,"0");if(bar){bar.style.transition="none";bar.style.width="0%";requestAnimationFrame(()=>{bar.style.transition="width 4s linear";bar.style.width="100%";});}start=(start+3)%cards.length;};
 rotate();if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches){window.setInterval(rotate,4000);}
}
function applyPreferredLanguage(authUser){
 const preferred=authUser?.user_metadata?.preferred_language;
 if(!["en","ur","ar"].includes(preferred))return;
 document.documentElement.lang=preferred;
 document.documentElement.dir=preferred==="ur"||preferred==="ar"?"rtl":"ltr";
 const control=document.querySelector("[data-language]");
 if(control){control.dataset.language=preferred;control.textContent=preferred.toUpperCase();}
}
function updateHeader(){
 const login=document.querySelector('header button[data-open="login"],header button[data-action="logout"]');
 if(login){if(user){login.textContent="Logout";login.removeAttribute("data-open");login.setAttribute("data-action","logout");}else{login.textContent="Login";login.removeAttribute("data-action");login.setAttribute("data-open","login");}}
 const client=document.querySelector('header nav a[href="#dashboard"]');
 if(client){if(user){client.removeAttribute("data-open");client.setAttribute("data-app-open","dashboard");}else{client.removeAttribute("data-app-open");client.setAttribute("data-open","login");}}
}
function openModal(kind){
 if(kind==="buy"){
 const address="TGHzwHhJ1XULyUmf6B8zf4djkyoeh6eiYY";
 body.innerHTML='<p class="eyebrow">BIGBULLS AI · FULL PACKAGE</p><h2>Echo System · $199</h2><p class="muted">One-time package payment · USDT on TRON (TRC20) only.</p><div class="wallet-address-card"><small>OFFICIAL BIGBULLS PAYMENT ADDRESS · USDT TRC20</small><code>'+address+'</code><button type="button" data-copy-address="'+address+'">Copy USDT address</button></div><div class="notice">Send exactly 199 USDT using the TRC20 network only. Do not use ERC20, BEP20 or another network. Submit your blockchain TXID below. The order stays pending until an administrator verifies the transaction and blockchain confirmations.</div>'+
 (user?'<form id="echo-purchase-form" class="client-form"><label>Blockchain transaction ID (TXID)<input name="txid" minlength="11" required placeholder="Paste your TRON transaction hash"></label><button class="portal-primary" type="submit">Submit payment for verification</button><div data-page-message></div></form>':'<div class="notice">To submit your TXID and create an order, first log in or create your BIGBULLS client account.</div><button class="portal-primary" type="button" data-open="login">Login to continue</button><button class="portal-secondary" type="button" data-open="signup">Create account</button>')+
 '<h3>Included AI intelligence functions</h3><ul><li>Multi-timeframe chart and candle-structure analysis</li><li>Forex, Gold, Crypto and supported Indices research</li><li>SMC, VSA, liquidity, price action and trend confluence</li><li>Economic calendar and news-event sentiment monitoring</li><li>Volatility, spread and market-condition filters</li><li>AI-assisted entry, stop-loss and take-profit planning</li><li>Position sizing, exposure limits and risk controls</li><li>Trade monitoring, journal, analytics and performance reports</li><li>Automation controls, broker connectivity and emergency stop when integrations are enabled</li></ul><p class="fine">Order approval and license/download activation follow payment verification. Features requiring live data or broker connectivity become operational as those integrations are deployed.</p><button class="portal-secondary" type="button" data-close>Close</button>';
 showModal();return;
}
 if(!sb){if(kind==="signup")signupForm();else loginForm();const note=document.createElement("p");note.className="notice";note.textContent="Secure account service is still connecting. Please wait a moment before submitting.";body.prepend(note);showModal();return;}
 if(user){closeModal();showApp("dashboard");return;}
 if(kind==="signup")signupForm();else loginForm();showModal();
}
async function kycFileChangeHandler(e){
 const input=e.target;if(!(input instanceof HTMLInputElement)||input.type!=="file")return;
 const form=input.form;if(!form||!["kyc-form","account-deposit-form"].includes(form.id))return;
 e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();
 const isKyc=form.id==="kyc-form",status=form.querySelector(isKyc?"[data-kyc-file-name=\""+input.name+"\"]":"[data-deposit-file-name]"),file=input.files?.[0],button=form.querySelector('button[type="submit"]');
 const bucket=isKyc?"kyc-documents":"payment-proofs",max=isKyc?20*1024*1024:10*1024*1024;
 const fail=message=>{input.dataset.uploadedPath="";if(status){status.textContent=message;status.classList.add("error");}if(button)button.disabled=false;};
 if(!file){input.dataset.uploadedPath="";if(status){status.textContent="No file selected";status.classList.remove("error");}return;}
 const ext=String(file.name||"").split(".").pop().toLowerCase(),typed=String(file.type||"").toLowerCase(),byExt={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",pdf:"application/pdf"};
 const mime=["image/jpeg","image/png","image/webp","application/pdf"].includes(typed)?typed:(typed==="image/jpg"||typed==="image/pjpeg"?"image/jpeg":byExt[ext]||"");
 if(file.size<100*1024)return fail("File must be at least 100 KB.");
 if(file.size>max)return fail("File exceeds the "+(max/1024/1024)+" MB limit.");
 if(!mime)return fail("Use JPG, PNG, WEBP or PDF.");
 if(!sb||!user?.id)return fail("Please sign in again before uploading.");
 if(button)button.disabled=true;
 if(status){status.textContent="Uploading securely to private storage…";status.classList.remove("error");}
 try{
  const safeName=String(file.name||"document").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-110);
  const path=user.id+"/"+Date.now()+"-"+(isKyc?input.name:"deposit-proof")+"-"+safeName;
  const {error}=await sb.storage.from(bucket).upload(path,file,{contentType:mime,cacheControl:"3600",upsert:false});
  if(error)throw error;
  const previous=input.dataset.uploadedPath;input.dataset.uploadedPath=path;
  if(previous)await sb.storage.from(bucket).remove([previous]);
  if(status){status.textContent="✓ Uploaded securely · "+file.name+" · "+(file.size/1024/1024).toFixed(2)+" MB";status.classList.remove("error");}
 }catch(err){fail("Upload failed: "+(err?.message||"Storage error. Please choose the file again."));}
 finally{if(button){const pending=[...form.querySelectorAll('input[type="file"]')].some(el=>el.files?.[0]&&!el.dataset.uploadedPath);button.disabled=pending;}}
}
window.__bbOpenAuthModalImpl=function(kind,event){if(event){event.preventDefault();event.stopPropagation();}modal=modal||document.getElementById("portal-modal");body=body||document.getElementById("portal-body");shell=shell||document.getElementById("app-shell");if(!modal||!body){console.warn("Auth modal markup is unavailable.");return false;}openModal(kind==="signup"?"signup":"login");return false;};window.openAuthModal=window.__bbOpenAuthModalImpl;
function showModal(){modal.classList.add("show");modal.setAttribute("aria-hidden","false");document.body.classList.add("portal-open");}
function closeModal(){modal.classList.remove("show");modal.setAttribute("aria-hidden","true");document.body.classList.remove("portal-open");}
function signupForm(){body.innerHTML='<p class="eyebrow">CUSTOMER ACCOUNT</p><h2>Create your BIGBULLS profile</h2><form id="signup-form"><label>Full name<input name="full_name" autocomplete="name" required></label><label>Email<input name="email" type="email" autocomplete="email" required></label><div class="form-two"><label>Country<input name="country" autocomplete="country-name" placeholder="Country" required></label><label>Phone number<input name="phone" type="tel" autocomplete="tel" placeholder="+ country code"></label></div><label>Account type<select name="account_type"><option>Individual</option><option>Corporate</option></select></label><label>Referral code (optional)<input name="referral_code"></label><label>Password<input name="password" type="password" minlength="8" autocomplete="new-password" required></label><label class="check-line"><input type="checkbox" name="terms" required> I agree to the Terms, Privacy Policy and risk disclosure.</label><button class="portal-primary" type="submit">Create account</button></form><div data-msg></div><button class="copy-wallet" data-auth-view="login">Already registered? Login</button>';const referral=new URLSearchParams(location.search).get("ref");const referralInput=body.querySelector('#signup-form [name="referral_code"]');if(referral&&referralInput)referralInput.value=referral.trim().toUpperCase();}
function loginForm(){body.innerHTML='<p class="eyebrow">CUSTOMER ACCOUNT</p><h2>Welcome back</h2><form id="login-form"><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><label class="check-line"><input type="checkbox" name="remember" checked> Remember me on this device</label><button class="portal-primary" type="submit">Secure login</button></form><div data-msg></div><button class="copy-wallet" data-auth-view="signup">Create account</button><button class="copy-wallet" data-action="forgot">Forgot password?</button>';}
function message(t,bad){let el=body.querySelector("[data-msg]");if(!el){el=document.createElement("div");el.dataset.msg="";body.append(el);}el.className="notice auth-message"+(bad?" error":"");el.textContent=t;}
function bbActionDialog(options){
 return new Promise(resolve=>{
  const previous=body.innerHTML,wasOpen=modal.classList.contains("show"),previousFocus=document.activeElement;
  const root=document.createElement("section");root.className="bb-dialog-panel";root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");
  const title=document.createElement("h2");title.className="bb-dialog-title";title.textContent=options.title||"BIGBULLS confirmation";
  const description=document.createElement("p");description.className="bb-dialog-description";description.textContent=String(options.message||"");
  root.append(title,description);
  let control=null;
  const form=document.createElement("form");form.className="bb-dialog-form";
  if(options.type==="prompt"||options.type==="select"){
   control=options.type==="select"?document.createElement("select"):(options.multiline?document.createElement("textarea"):document.createElement("input"));
   if(options.type==="select"){
    (options.choices||[]).forEach(choice=>{const option=document.createElement("option");option.value=choice.value;option.textContent=choice.label;control.append(option);});
   }else if(!options.multiline)control.type="text";
   control.className="bb-dialog-input";control.value=options.value==null?"":String(options.value);
   control.setAttribute("aria-label",options.label||"Your response");
   if(options.placeholder)control.placeholder=options.placeholder;
   form.append(control);
  }
  const actions=document.createElement("div");actions.className="bb-dialog-actions";
  const cancel=document.createElement("button");cancel.type="button";cancel.className="bb-dialog-secondary";cancel.textContent=options.cancelText||"Cancel";cancel.dataset.bbDialogCancel="1";
  const confirm=document.createElement("button");confirm.type=options.type==="prompt"||options.type==="select"?"submit":"button";confirm.className="bb-dialog-primary";confirm.textContent=options.confirmText||(options.type==="alert"?"Continue":options.type==="confirm"?"Confirm":"Save");
  actions.append(cancel,confirm);form.append(actions);root.append(form);body.replaceChildren(root);
  let finished=false;
  const finish=value=>{
   if(finished)return;finished=true;modal.dataset.bbDialogActive="false";body.innerHTML=previous;
   if(wasOpen)showModal();else closeModal();
   if(previousFocus?.isConnected&&typeof previousFocus.focus==="function")setTimeout(()=>previousFocus.focus(),0);
   resolve(value);
  };
  cancel.addEventListener("click",()=>finish(options.type==="confirm"?false:null));
  form.addEventListener("submit",event=>{event.preventDefault();finish(options.type==="prompt"||options.type==="select"?control.value:true);});
  if(options.type!=="prompt"&&options.type!=="select")confirm.addEventListener("click",()=>finish(options.type==="confirm"?true:undefined));
  root.addEventListener("keydown",event=>{
   if(event.key==="Escape"){event.preventDefault();event.stopPropagation();finish(options.type==="confirm"?false:null);}
  });
  modal.dataset.bbDialogActive="true";showModal();
  setTimeout(()=>{if(control)control.focus();else confirm.focus();},0);
 });
}
function bbPrompt(text,defaultValue="",options={}){return bbActionDialog({type:"prompt",title:options.title||"Enter details",message:text,value:defaultValue,multiline:!!options.multiline,placeholder:options.placeholder||""});}
function bbChoose(text,value,options={}){return bbActionDialog({type:"select",title:options.title||"Choose an option",message:text,value,choices:options.choices||[]});}
function bbConfirm(text,options={}){return bbActionDialog({type:"confirm",title:options.title||"Please confirm",message:text,confirmText:options.confirmText||"Confirm",cancelText:"Cancel"});}
function bbAlert(text,options={}){return bbActionDialog({type:"alert",title:options.title||"BIGBULLS",message:text,confirmText:"Continue",cancelText:"Close"});}
window.bbPrompt=bbPrompt;window.bbChoose=bbChoose;window.bbConfirm=bbConfirm;window.bbAlert=bbAlert;

function esc(v){return String(v||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function hideApp(){
 document.body.classList.remove("bb-v3-active");
 if(financialRetryTimer){window.clearTimeout(financialRetryTimer);financialRetryTimer=null;}
 if(financialChannel&&sb){try{sb.removeChannel(financialChannel);}catch(error){console.warn("Realtime channel cleanup failed:",error);}financialChannel=null;financialChannelUserId=null;}
 window.dispatchEvent(new CustomEvent("bb:portal-signed-out"));
 ensureInstitutionalClientStyles(false);
 if(shell)shell.hidden=true;
 document.body.classList.remove("app-mode");
 activePage="landing";
 const main=document.querySelector("main"),footer=document.querySelector("footer");
 if(main)main.removeAttribute("hidden");
 if(footer)footer.removeAttribute("hidden");
 updateHeader();
 if(body)closeModal();
}
function isAdmin(){return adminServerVerified&&String(user?.email||"").trim().toLowerCase()==="sardarjfd5403@gmail.com";}
function loadAdminEnhancements(){
 if(!isAdmin()||window.__bbAdminScriptsPromise)return window.__bbAdminScriptsPromise||Promise.resolve(false);
 const files=["admin-client-management.js?v=20261213-device-theme1","admin-backoffice-shell.js?v=20261213-device-theme1","admin-finance-queue.js?v=20261213-device-theme1","admin-deposit-methods.js?v=20261213-device-theme1","admin-topup-cards.js?v=20261213-device-theme1"];
 window.__bbAdminScriptsPromise=files.reduce((chain,src)=>chain.then(()=>new Promise((resolve,reject)=>{const script=document.createElement("script");script.src=src;script.async=false;script.onload=resolve;script.onerror=()=>reject(new Error("Admin module failed to load: "+src));document.body.appendChild(script);})),Promise.resolve()).then(()=>true).catch(error=>{window.__bbAdminScriptsPromise=null;console.error("Owner admin modules could not be loaded:",error);return false;});
 return window.__bbAdminScriptsPromise;
}
function showFinancialNotice(row){
 if(!row||!["approved","rejected","processing","completed"].includes(row.status))return;
 const node=document.createElement("div");node.className="bb-financial-toast";
 const title=row.status==="approved"?"Deposit approved":row.status==="completed"?"Withdrawal completed":row.status==="processing"?"Withdrawal processing":"Request rejected";
 const heading=document.createElement("b");heading.textContent=title;
 const detail=document.createElement("span");detail.textContent=(row.invoice_id||"BIGBULLS invoice")+" · $"+Number(row.amount_usd||0).toFixed(2);
 node.append(heading,detail);
 if(row.rejection_reason){const reason=document.createElement("small");reason.textContent=row.rejection_reason;node.append(reason);}
 document.body.append(node);window.setTimeout(()=>node.remove(),9000);
}
function showAccountBalanceNotice(account){
 const node=document.createElement("div");node.className="bb-financial-toast";
 const heading=document.createElement("b");heading.textContent="Trading account balance updated";
 const detail=document.createElement("span");detail.textContent="Account #"+account.account_number+" · "+account.currency+" "+Number(account.balance||0).toFixed(2);
 node.append(heading,detail);document.body.append(node);window.setTimeout(()=>node.remove(),9000);
}
function startFinancialRealtime(){
 if(!sb||!user)return;
 // Keep one live channel per signed-in client; page navigation must not churn subscriptions.
 if(financialChannel&&financialChannelUserId===user.id&&!["closed","errored"].includes(financialChannel.state))return;
 if(financialChannel){sb.removeChannel(financialChannel);financialChannel=null;financialChannelUserId=null;}
 const channel=sb.channel("bb-financial-"+user.id);
 if(isAdmin()){
  channel.on("postgres_changes",{event:"*",schema:"public",table:"wallet_transactions"},()=>{if(activePage==="admin")loadPageData();});
  channel.on("postgres_changes",{event:"UPDATE",schema:"public",table:"trading_accounts"},()=>{if(activePage==="admin")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"bb_paper_execution_accounts"},()=>{if(activePage==="admin")loadPageData();if(activePage==="accounts")loadClientTradingAccounts();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"partner_applications"},()=>{if(activePage==="admin")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"partner_referrals"},()=>{if(activePage==="admin")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"partner_commission_ledger"},()=>{if(activePage==="admin")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"partner_wallet_accounts"},()=>{if(activePage==="admin")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"partner_payout_requests"},()=>{if(activePage==="admin")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"partner_commission_rates"},()=>{if(activePage==="admin")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"kyc_submissions"},()=>{if(activePage==="admin")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"account_transfers"},()=>{if(activePage==="admin")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"bb_paper_accounts"},()=>{if(activePage==="admin")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"bb_mt5_demo_accounts"},()=>{if(activePage==="admin")loadPageData();});
 }else{
  channel.on("postgres_changes",{event:"*",schema:"public",table:"wallet_transactions",filter:"user_id=eq."+user.id},payload=>{if(payload.eventType==="UPDATE")showFinancialNotice(payload.new);if(activePage==="accounts"){loadClientTradingAccounts();const tools=document.getElementById("bb-account-tools");if(tools?.dataset.accountTool==="transactions")showAccountTool(tools.dataset.accountId,"transactions");}if(activePage==="wallet")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"trading_accounts",filter:"user_id=eq."+user.id},payload=>{if(activePage==="accounts")loadClientTradingAccounts();if(payload.new&&payload.old&&Number(payload.new.balance)!==Number(payload.old.balance))showAccountBalanceNotice(payload.new);window.dispatchEvent(new CustomEvent("bb:account-sync"));});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"bb_bbook_positions",filter:"user_id=eq."+user.id},()=>{if(activePage==="accounts"){loadClientTradingAccounts();const tools=document.getElementById("bb-account-tools");if(tools?.dataset.accountTool==="trades")showAccountTool(tools.dataset.accountId,"trades");}window.dispatchEvent(new CustomEvent("bb:account-sync"));});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"bb_bbook_pending_orders",filter:"user_id=eq."+user.id},()=>{window.dispatchEvent(new CustomEvent("bb:account-sync"));});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"bb_paper_execution_accounts",filter:"user_id=eq."+user.id},()=>{if(activePage==="accounts")loadClientTradingAccounts();window.dispatchEvent(new CustomEvent("bb:account-sync"));});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"bb_paper_execution_trades",filter:"user_id=eq."+user.id},()=>{if(activePage==="accounts")loadClientTradingAccounts();window.dispatchEvent(new CustomEvent("bb:account-sync"));});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"account_balance_ledger",filter:"user_id=eq."+user.id},()=>{if(activePage==="accounts"){loadClientTradingAccounts();const tools=document.getElementById("bb-account-tools");if(tools?.dataset.accountTool==="transactions")showAccountTool(tools.dataset.accountId,"transactions");}window.dispatchEvent(new CustomEvent("bb:account-sync"));});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"client_wallet_ledger",filter:"user_id=eq."+user.id},()=>{if(activePage==="accounts"){const tools=document.getElementById("bb-account-tools");if(tools?.dataset.accountTool==="transactions")showAccountTool(tools.dataset.accountId,"transactions");}if(activePage==="wallet")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"partner_applications",filter:"user_id=eq."+user.id},()=>{if(activePage==="partner")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"partner_referrals",filter:"partner_user_id=eq."+user.id},()=>{if(activePage==="partner")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"partner_commission_ledger",filter:"partner_user_id=eq."+user.id},()=>{if(activePage==="partner")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"partner_wallet_accounts",filter:"partner_user_id=eq."+user.id},()=>{if(activePage==="partner")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"partner_payout_requests",filter:"partner_user_id=eq."+user.id},()=>{if(activePage==="partner")loadPageData();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"account_transfers",filter:"user_id=eq."+user.id},()=>{if(activePage==="accounts"){loadClientTradingAccounts();const tools=document.getElementById("bb-account-tools");if(tools?.dataset.accountTool==="transactions")showAccountTool(tools.dataset.accountId,"transactions");}});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"client_wallet_accounts",filter:"user_id=eq."+user.id},()=>{if(activePage==="wallet")loadPageData();refreshMainWalletHeader();});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"client_fund_transfers",filter:"user_id=eq."+user.id},()=>{if(activePage==="wallet")loadPageData();if(activePage==="accounts"){loadClientTradingAccounts();const tools=document.getElementById("bb-account-tools");if(tools?.dataset.accountTool==="transactions")showAccountTool(tools.dataset.accountId,"transactions");}});
  channel.on("postgres_changes",{event:"*",schema:"public",table:"kyc_submissions",filter:"user_id=eq."+user.id},payload=>{if(payload.new?.status==="approved"){const toast=document.createElement("div");toast.className="bb-financial-toast";toast.textContent="Account verified — client features unlocked.";document.body.append(toast);setTimeout(()=>toast.remove(),9000);}if(activePage==="verification")loadPageData();});
  channel.on("postgres_changes",{event:"INSERT",schema:"public",table:"client_notifications",filter:"user_id=eq."+user.id},()=>{loadClientNotifications();});
 }
 const subscribedUserId=user.id;
 financialChannel=channel.subscribe(status=>{
  const indicator=document.getElementById("bb-realtime-indicator");
  const label=indicator?.querySelector("span");
  if(status==="SUBSCRIBED"){
   if(indicator){indicator.dataset.state="connected";if(label)label.textContent="Live updates connected";}
   window.dispatchEvent(new CustomEvent("bb:realtime",{detail:{status}}));
  }else if(["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(status)){
   if(indicator){indicator.dataset.state="reconnecting";if(label)label.textContent="Reconnecting live updates…";}
   window.dispatchEvent(new CustomEvent("bb:realtime",{detail:{status}}));
   if(financialChannel===channel){financialChannel=null;financialChannelUserId=null;}
   if(user?.id===subscribedUserId&&!financialRetryTimer){
    financialRetryTimer=window.setTimeout(()=>{financialRetryTimer=null;if(user?.id===subscribedUserId)startFinancialRealtime();},5000);
   }
  }
 });
 financialChannelUserId=subscribedUserId;
}
async function applyReferenceClientUI(attempt=0){
 const terminal=shell&&shell.querySelector(".terminal");
 if(!terminal)return;
 const enhance=window.__bbEnhanceClientPortal;
 if(typeof enhance==="function"){
  try{
   enhance();
   if(terminal.dataset.bbReference==="yes")return;
  }catch(error){console.error("BIGBULLS reference dashboard enhancement failed:",error);}
 }
 if(attempt<12)window.setTimeout(()=>applyReferenceClientUI(attempt+1),Math.min(50*(attempt+1),300));
}
async function showApp(page,options={}){
 if(!user||!shell)return;
 // Verify the primary owner through the server before exposing admin navigation or loading admin modules.
 const ownerEmail=String(user.email||"").trim().toLowerCase()==="sardarjfd5403@gmail.com";
 adminServerVerified=false;
 if(ownerEmail){try{const gate=await sb.rpc("is_bigbulls_admin");adminServerVerified=!gate.error&&gate.data===true;}catch(error){console.warn("Owner authorization could not be verified:",error);adminServerVerified=false;}}
 const primaryOwner=isAdmin();
 adminAccessUserId=user.id;window.__bbAdminAccess=primaryOwner;adminAccessPromise=Promise.resolve(primaryOwner);
 if(primaryOwner)void loadAdminEnhancements();
 // AI analysis pages require an authenticated client with the latest KYC submission approved.
 let requested=pages.includes(page)?page:"accounts";
 if(requested==="dashboard")requested="accounts";
 // The primary owner remains in the normal Client Area and opens Admin Panel explicitly from the owner-only navigation.
 const kycProtectedPages=["echo-system","market-analysis","signals","trading-central"];
 if(kycProtectedPages.includes(requested)&&!isAdmin()){
  const {data:kyc,error:kycError}=await sb.from("kyc_submissions").select("status").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(kycError||kyc?.status!=="approved"){
   requested="verification";
   window.__bbAccessNotice=kycError?"AI access is locked because KYC status could not be verified. Please retry after checking your verification status.":kyc?.status==="pending"?"AI access is locked while your KYC is under review.":"AI access requires an approved KYC submission.";
  }else{
   window.__bbAccessNotice="";
  }
 }else{
  window.__bbAccessNotice="";
 }
 // The client portal itself remains accessible while KYC is pending.
 window.__bbUserName=user.user_metadata?.full_name||user.email?.split("@")[0]||"Client";
 window.__bbUserEmail=user.email||"";
 window.__bbUserId=user.id;
 window.__bbIsAdmin=()=>isAdmin();
 activePage=requested;
 startFinancialRealtime();
 if(activePage==="accounts")window.bbAccountMode="real";
 if((activePage==="admin"||activePage==="seo")&&!isAdmin())activePage="accounts";
 saveClientPage(user.id,activePage);
 const currentHashPage=(location.hash.match(/^#client\/([a-z0-9-]+)$/i)||[])[1];if(options.replaceHistory||!history.state?.bbClientPage||currentHashPage!==activePage){const routeUrl=new URL(location.href);routeUrl.hash="client/"+activePage;history.replaceState({...history.state,bbClientPage:activePage},"",routeUrl.pathname+routeUrl.search+routeUrl.hash);}

 shell.hidden=false;
 document.body.classList.add("app-mode");
 const main=document.querySelector("main"),footer=document.querySelector("footer");
 if(main)main.setAttribute("hidden","");
 if(footer)footer.setAttribute("hidden","");
 closeModal();

 try{
  renderApp();
  window.setTimeout(()=>refreshMainWalletHeader(),0);
  if(activePage==="terminal")delete window.__bbTerminalLaunchAccountId;
  if(window.__bbAccessNotice)message(window.__bbAccessNotice,true);
  // Apply the approved broker reference UI after the terminal has entered the DOM.
  // Retry briefly if the enhancement layer is still initializing or the browser schedules scripts late.
  applyReferenceClientUI();
  window.requestAnimationFrame(()=>applyReferenceClientUI());
  window.setTimeout(()=>applyReferenceClientUI(),80);
 }catch(error){
  console.error("Client portal render failed:",error);
  shell.innerHTML='<div class="portal-load-error" role="alert"><h2>Workspace could not be rendered</h2><p>Please refresh the page. Your sign-in session is still active.</p><p>Return to the client area from the header and try again.</p></div>';
  return;
 }
 Promise.resolve(refreshHeaderBalance()).catch(error=>console.error("Wallet balance refresh failed:",error));
 Promise.resolve(loadPageData()).catch(error=>{
  console.error("Portal data loading failed:",error);
  const host=document.getElementById("client-page");
  if(host){const note=document.createElement("div");note.className="notice error";note.setAttribute("role","alert");note.textContent="Live page data could not be loaded: "+(error?.message||"Please refresh and try again.");host.prepend(note);}
 });
 Promise.resolve(loadClientNotifications()).catch(error=>console.error("Notifications loading failed:",error));
 if(!isAdmin())window.setTimeout(()=>maybeOpenKycOnboarding(),650);
}

// Keep client navigation inside one history stack so Back/Forward restores the exact portal page.
function navigateClientPage(page){if(!user)return;const next=pages.includes(page)?page:"accounts";const routeUrl=new URL(location.href);routeUrl.hash="client/"+next;if(history.state?.bbClientPage!==next)history.pushState({...history.state,bbClientPage:next},"",routeUrl.pathname+routeUrl.search+routeUrl.hash);return showApp(next,{history:false});}
window.__bbReturnToClientArea=()=>{if(activePage!=="terminal")return;navigateClientPage("accounts");};

async function maybeOpenKycOnboarding(){
 if(!user||isAdmin()||modal?.classList.contains("show"))return;
 try{
  const {data,error}=await sb.from("kyc_submissions").select("status").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(error||data?.status==="approved"||data?.status==="pending")return;
  const key="bb:kyc-onboarding:"+user.id;
  try{if(sessionStorage.getItem(key)==="shown")return;sessionStorage.setItem(key,"shown");}catch(_){}
  body.innerHTML='<p class="eyebrow">WELCOME TO BIGBULLS</p><h2>Verify your profile</h2><p class="muted">Complete KYC to unlock Real accounts, deposits, withdrawals and restricted services. You can explore Demo while verification is pending.</p><div class="notice">Email: '+esc(user.email||"")+' · '+(user.email_confirmed_at?"Verified":"Email verification required")+'</div><button class="portal-primary" type="button" id="bb-start-kyc">Start KYC verification</button><button class="copy-wallet" type="button" data-close>Explore Demo first</button>';
  showModal();
  document.getElementById("bb-start-kyc")?.addEventListener("click",()=>{body.innerHTML=pageContent("verification",window.__bbUserName)+'<button class="copy-wallet" type="button" data-close>Close and continue with Demo</button>';});
 }catch(error){console.warn("KYC onboarding prompt unavailable:",error);}
}
async function loadClientNotifications(){
 if(!sb||!user||isAdmin())return;
 const panel=document.getElementById("client-notification-panel");if(!panel)return;
 const {data,error}=await sb.from("client_notifications").select("id,title,message,metadata,read_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(10);
 if(error){panel.innerHTML='<b>Notification Centre</b><p>Notifications are temporarily unavailable.</p>';return;}
 const labels={document_blurry:"Blurry / unreadable document",expired_document:"Expired document",name_mismatch:"Name mismatch",photo_mismatch:"Photo mismatch",missing_back:"Missing back side",address_incomplete:"Incomplete address",dob_mismatch:"Date of birth mismatch",unsupported_document:"Unsupported document",document_tampering:"Altered / damaged document",other:"Other"};
 panel.innerHTML='<b>Notification Centre</b>'+(data?.length?data.map(x=>{const reasons=x.metadata?.rejection_reasons||[];const reasonText=reasons.length?" Reasons: "+reasons.map(k=>labels[k]||k).join("; "):"";const adminNote=x.metadata?.admin_note?" Admin response: "+x.metadata.admin_note:"";return '<article class="admin-row"><span><b>'+esc(x.title)+'</b><small>'+esc(x.message+reasonText+adminNote)+' · '+new Date(x.created_at).toLocaleString()+'</small></span>'+(x.read_at?'':'<button type="button" data-notification-read="'+esc(x.id)+'">Mark read</button>')+'</article>';}).join(""):'<p>No new notifications.</p>');
}
function pageIcon(id){const paths={"dashboard":"M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z","accounts":"M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5","wallet":"M3 6h18v14H3z M3 9h18 M16 14h2","terminal":"M4 5h16v14H4z M7 9l3 3-3 3 M12 15h4","market-analysis":"M4 19V5 M4 19h17 M7 15l4-5 3 3 6-8","economic-calendar":"M4 5h16v16H4z M8 3v4 M16 3v4 M4 9h16 M8 13h3 M13 13h3","trading-central":"M12 3a9 9 0 1 0 9 9 M12 7v5l4 2 M16 3h5v5","signals":"M4 17 9 12l3 3 8-9 M15 6h5v5","portfolio":"M4 5h16v15H4z M8 9h8 M8 13h8 M8 17h5","orders":"M6 4h12v17H6z M9 8h6 M9 12h6 M9 16h6","partner":"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 M20 8v6 M17 11h6","learning":"M3 5h18v14H3z M7 9h10 M7 13h7","services":"M12 3v4 M12 17v4 M3 12h4 M17 12h4 M5.6 5.6l2.8 2.8 M15.6 15.6l2.8 2.8 M18.4 5.6l-2.8 2.8 M8.4 15.6l-2.8 2.8","echo-system":"M12 2 20 7v10l-8 5-8-5V7z M8 12h8 M12 8v8","downloads":"M12 3v12 M7 10l5 5 5-5 M4 20h16","profile":"M20 21a8 8 0 0 0-16 0 M12 12a4 4 0 1 0 0-8","settings":"M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M19 12h2 M3 12h2 M12 3v2 M12 19v2","verification":"M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11 M8 12l3 3 5-6","support":"M4 12a8 8 0 0 1 16 0v5a2 2 0 0 1-2 2h-2v-6h4 M4 13H2v4a2 2 0 0 0 2 2h2v-6z M9 20h6","admin":"M3 4h18v16H3z M7 8h10 M7 12h6 M7 16h8"};return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+(paths[id]||"M12 3 21 12 12 21 3 12z")+'"/></svg>';}
function sideNavGroup(label,items){
 return '<section class="side-group"><small>'+label+'</small>'+items.map(([id,icon,text,desc])=>'<button type="button" data-page="'+id+'" class="'+(activePage===id?"active":"")+'" aria-current="'+(activePage===id?"page":"false")+'"><span class="side-icon">'+pageIcon(id)+'</span><span class="side-copy"><b>'+text+'</b><em>'+desc+'</em></span>'+(id==="echo-system"&&!licenseActive?'<i>PRO</i>':"")+'</button>').join("")+'</section>';
}
async function refreshHeaderBalance(){
 const node=document.getElementById("header-wallet-balance");if(!node||!sb||!user)return;
 const {data,error}=await sb.from("trading_accounts").select("balance,status").eq("user_id",user.id).is("archived_at",null).is("deleted_at",null);
 if(error){console.error("Account balance sync failed:",error);node.textContent="—";return;}
 const total=(data||[]).filter(row=>row.status==="approved").reduce((sum,row)=>sum+Number(row.balance||0),0);
 node.textContent="$"+total.toFixed(2);
}

function ensureInstitutionalClientStyles(enabled){
 const id="bb-institutional-client-styles";
 let link=document.getElementById(id);
 if(enabled&&!link){
  link=document.createElement("link");
  link.id=id;link.rel="stylesheet";
  link.href="/institutional-client-portal.css?v=20261129-real-summary-only1";
  document.head.appendChild(link);
 }else if(!enabled&&link){link.remove();}
}
function renderInstitutionalClientPortal(name){
 document.body.classList.add("bb-v3-active");
 ensureInstitutionalClientStyles(true);
 const groups=[
  {label:"TRADING & ACCOUNTS",items:[["accounts","My Accounts","▦"],["terminal","BIGBULLS Terminal","⌁"],["portfolio","Portfolio Analytics","◫"],["orders","Orders & History","↗"]]},
  {label:"AI & MARKET INTELLIGENCE",items:[["signals","Live Trading Signals","⌁"],["economic-calendar","Economic Calendar","▤"],["market-analysis","Market Desk & News","◉"]]},
  {label:"CAPITAL & CASHIER",items:[["wallet","Wallet · Deposits & Withdrawals","◈"]]},
  {label:"NETWORK & ECOSYSTEM",items:[["partner","IB Partner Portal","♧"],["trading-central","Trading Central","◇"],["services","Client Services","?"],["support","Support Hub","↗"]]},
  {label:"PROFILE & SECURITY",items:[["profile","My Profile","◉"],["verification","KYC Verification","✓"],["settings","Security & Settings","⚙"],["downloads","My Downloads","↓"]]}
 ];
 if(isAdmin())groups.push({label:"ADMINISTRATION",items:[["admin","Admin Panel","⚙"]]});
 const subtitles={
  accounts:"Manage Real and Demo accounts, balances and live equity",
  terminal:"Open your authenticated BIGBULLS trading terminal",
  portfolio:"Review account performance and trading history",
  orders:"Review your actual trading and transaction records",
  signals:"Market signals and analysis from connected services",
  "economic-calendar":"Economic releases and macro event information",
  "market-analysis":"Market analysis and connected research",
  wallet:"Deposits, withdrawals, transfers and wallet history",
  partner:"Referral network, IB wallet and commission activity",
  "trading-central":"Technical analysis and professional trading tools",
  services:"Available BIGBULLS client services",
  support:"Client support and service requests",
  profile:"Personal details and account information",
  verification:"Identity verification and KYC status",
  settings:"Password and account security settings",
  downloads:"Your available platform downloads",
  admin:"Secure BIGBULLS back-office, liquidity pool and dealing controls"
 };
  const nav=groups.map((g,i)=>'<section class="bb-nav-group" data-nav-group><button type="button" class="nav-group-label bb-nav-group-toggle" data-nav-group-toggle aria-expanded="true" aria-controls="bb-nav-group-items-'+i+'"><span>'+g.label+'</span><span class="bb-nav-chevron" aria-hidden="true">⌄</span></button><div class="bb-nav-group-items" id="bb-nav-group-items-'+i+'" data-nav-group-items>'+g.items.map(item=>'<button type="button" class="nav-btn portal-nav-button '+(activePage===item[0]?"active":"")+'" data-page="'+item[0]+'"><span class="nav-left"><span class="portal-nav-icon">'+item[2]+'</span><span>'+item[1]+'</span></span></button>').join("")+'</div></section>').join("")+'<style id="bb-nav-accordion-style">.bb-institutional-portal .bb-nav-group{margin:0 0 9px}.bb-institutional-portal .bb-nav-group-toggle{width:100%;min-height:43px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;border:1px solid #75aaff;border-radius:12px;background:linear-gradient(110deg,#78b0ff 0%,#367ff0 55%,#1765df 100%);box-shadow:0 3px 10px rgba(23,101,223,.14),inset 0 1px 0 rgba(255,255,255,.24);cursor:pointer;text-align:left;font:inherit;font-size:10px;font-weight:800;letter-spacing:.055em;line-height:1.25;color:#fff;text-shadow:0 1px 1px rgba(9,54,125,.15);transition:transform .16s ease,box-shadow .16s ease,filter .16s ease}.bb-institutional-portal .bb-nav-group-toggle>span:first-child{min-width:0;flex:1;overflow-wrap:anywhere}.bb-institutional-portal .bb-nav-group-toggle:hover{filter:brightness(1.045);box-shadow:0 5px 14px rgba(23,101,223,.22);transform:translateY(-1px)}.bb-institutional-portal .bb-nav-group-toggle:focus-visible{outline:3px solid rgba(54,127,240,.28);outline-offset:2px}.bb-institutional-portal .bb-nav-chevron{width:22px;height:22px;flex:0 0 22px;display:grid;place-items:center;border-radius:7px;background:rgba(255,255,255,.18);font-size:16px;line-height:1;transition:transform .2s ease,background .2s ease;color:#fff}.bb-institutional-portal .bb-nav-group-toggle[aria-expanded="false"] .bb-nav-chevron{transform:rotate(-90deg);background:rgba(255,255,255,.26)}.bb-institutional-portal .bb-nav-group-items{display:grid;gap:3px;padding:5px 2px 3px}.bb-institutional-portal .bb-nav-group-items[hidden]{display:none}@media(max-width:420px){.bb-institutional-portal .bb-nav-group-toggle{min-height:41px;padding:10px 11px;font-size:9px;letter-spacing:.045em}}</style>';
 const initial=esc((name||"C").slice(0,1).toUpperCase());
 const email=esc(user?.email||"");
 const pageTitle=esc(title(activePage));
 const pageSub=esc(subtitles[activePage]||"Your secure BIGBULLS client workspace");
 shell.innerHTML='<div id="bb-institutional-portal" class="app-shell bb-institutional-portal">'+
  '<div id="mobile-overlay" class="sidebar-overlay hidden" data-sidebar-overlay aria-hidden="true"></div>'+
  '<aside id="sidebar" class="sidebar" aria-label="BIGBULLS client navigation"><div>'+
   '<div class="brand-box"><div class="brand-logo" data-page="accounts"><div class="logo-badge"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg></div><div><div class="brand-title">BIG<span>BULLS</span></div><div class="brand-sub">GLOBAL MARKET</div></div></div><button type="button" class="mobile-menu-btn" data-sidebar-toggle aria-label="Close navigation">×</button></div>'+
   '<div class="sidebar-cta"><button type="button" class="btn-primary" data-page="wallet">+ Deposit</button><button type="button" class="btn-outline-blue" data-page="terminal">Open Terminal ↗</button></div>'+
   '<nav class="nav-scroll" aria-label="Client workspace">'+nav+'</nav></div>'+
   '<div class="sidebar-footer"><div class="server-status"><span><span class="pulse-dot"></span>Secure client session</span><span class="mono">BIGBULLS</span></div><button type="button" class="btn-secondary" style="width:100%" data-action="logout">↗ &nbsp; Sign out</button></div></aside>'+
  '<div class="main-wrapper"><header class="topbar"><div class="topbar-left"><button type="button" class="mobile-menu-btn" data-sidebar-toggle aria-label="Open navigation"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg></button><div style="min-width:0"><div id="topbar-title" class="page-heading">'+pageTitle+'</div><div id="topbar-sub" class="page-sub">'+pageSub+'</div></div></div>'+
   '<div class="topbar-right"><span class="portal-topbar-status" id="bb-realtime-indicator" data-state="connecting"><i></i><span>Connecting live updates…</span></span><div class="equity-chip"><small>WALLET BALANCE</small><b id="header-wallet-balance">Loading…</b></div><button type="button" class="search-trigger" data-page="terminal"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><span class="hide-sm">Open Terminal</span></button>'+
   '<div class="header-pop-wrap"><button type="button" class="icon-btn" data-notification-toggle aria-expanded="false" aria-label="Notifications"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg><span class="notif-dot"></span></button><div class="header-popover" id="client-notification-panel" hidden><b>Notification Centre</b><p>Loading notifications…</p></div></div>'+
   '<div class="header-pop-wrap"><button type="button" class="profile-trigger" data-profile-toggle aria-expanded="false"><span class="profile-avatar">'+initial+'</span><span><b>'+esc(name)+'</b><small>Client account ▾</small></span></button><div class="header-popover profile-menu" id="client-profile-menu" hidden>'+(isAdmin()?'<button type="button" data-page="admin">Admin Panel</button>':'')+'<button type="button" data-page="profile">Profile details</button><button type="button" data-page="verification">KYC verification</button><button type="button" data-page="settings">Security & settings</button><button type="button" data-action="logout">Sign out</button></div></div></div></header>'+
   '<main class="content-container"><div id="client-page">'+pageContent(activePage,name)+'</div></main>'+
  '</div></div>';
 const root=document.getElementById("bb-institutional-portal");
 if(root&&!root.dataset.bbPortalShellEvents){
  root.dataset.bbPortalShellEvents="1";
  root.addEventListener("click",e=>{
   const target=e.target instanceof Element?e.target:null;if(!target)return;
    const groupToggle=target.closest("[data-nav-group-toggle]");if(groupToggle){const expanded=groupToggle.getAttribute("aria-expanded")==="true";groupToggle.setAttribute("aria-expanded",String(!expanded));const items=groupToggle.parentElement?.querySelector("[data-nav-group-items]");if(items)items.hidden=expanded;return;}
   if(target.closest("[data-sidebar-toggle]")){
    const side=root.querySelector("#sidebar"),overlay=root.querySelector("[data-sidebar-overlay]");
    const open=!side?.classList.contains("open");side?.classList.toggle("open",open);overlay?.classList.toggle("hidden",!open);overlay?.setAttribute("aria-hidden",String(!open));return;
   }
   if(target.closest("[data-sidebar-overlay]")){
    root.querySelector("#sidebar")?.classList.remove("open");const overlay=root.querySelector("[data-sidebar-overlay]");overlay?.classList.add("hidden");overlay?.setAttribute("aria-hidden","true");return;
   }
   if(target.closest("[data-page]")){root.querySelector("#sidebar")?.classList.remove("open");const overlay=root.querySelector("[data-sidebar-overlay]");overlay?.classList.add("hidden");overlay?.setAttribute("aria-hidden","true");}
  });
 }
}
function renderApp(){

 const meta=user.user_metadata||{},name=meta.full_name||user.email?.split("@")[0]||"Client";
 renderInstitutionalClientPortal(name);return;
 ensureInstitutionalClientStyles(false);
 const groups=[
 {id:"profile",label:"Profile details",icon:"◉",items:[["profile","Profile information","Manage your personal details"],["verification","KYC verification","Identity verification and status"],["settings","Security & settings","Password and account security"],["downloads","Downloads","Your available platform files"]]},
 {id:"accounts",label:"Accounts",icon:"▣",columns:[{title:"TRADING ACCOUNTS",items:[["accounts","Real Account","Live trading account"],["accounts","Demo Account","Practice account"]]},{title:"FUNDING",items:[["wallet","Deposit","Add funds to your account"],["wallet","Withdrawal","Request a withdrawal"],["wallet","Funds Transfer","Move funds between accounts"]]},{title:"ACTIVITY & SERVICES",items:[["wallet","Transactions","Review account transactions"],["wallet","Wallet & Payments","Payment methods and wallet"],["services","Client Services","Get help with your account"]]}]},
 {id:"trading",label:"Trading",icon:"⌁",columns:[{title:"EXECUTION",items:[["terminal","PRO Terminal","Trading terminal and charts"]]},{title:"INSIGHTS",items:[["portfolio","Portfolio","View trading portfolio"],["signals","Signals","Market signal centre"],["market-analysis","Market Desk","Market analysis and research"]]},{title:"TOOLS & HISTORY",items:[["trading-central","Trading Central","Technical research tools"],["orders","Orders History","Review your orders"],["wallet","Trading Wallet","Wallet and funding overview"]]}]},
 {id:"economic",label:"Economic",icon:"▤",items:[["economic-calendar","News & Economic Calendar","Economic releases and event schedule"]]},
 {id:"ib-partner",label:"IB Partner",icon:"♧",items:[["partner","IB Partner Dashboard","Partner overview and referrals"]]}
 ];
 if(isAdmin())groups.push({id:"admin",label:"Admin",icon:"⚙",items:[["admin","Admin Panel","Platform administration"],["seo","SEO & Growth AI","Private website growth control"]]});
 const active=activePage==="profile"||activePage==="verification"||activePage==="settings"||activePage==="downloads"?"profile":activePage==="accounts"||activePage==="wallet"||activePage==="services"?"accounts":activePage==="terminal"||activePage==="portfolio"||activePage==="signals"||activePage==="market-analysis"||activePage==="trading-central"||activePage==="orders"?"trading":activePage==="economic-calendar"?"economic":activePage==="partner"?"ib-partner":activePage==="admin"||activePage==="seo"?"admin":"";
 const link=([page,label,desc])=>'<button type="button" class="sidebar-sub-link '+(activePage===page?"active":"")+'" data-page="'+page+'"><b>'+label+'</b><small>'+desc+'</small></button>';
 const sidebar='<aside class="client-sidebar" aria-label="Client navigation"><div class="sidebar-user"><span class="sidebar-avatar">'+esc((name||"C").slice(0,1).toUpperCase())+'</span><span><b>'+esc(name)+'</b><small>PERSONAL AREA</small></span></div><nav class="client-nav sidebar-nav" aria-label="Main menu"><button type="button" class="sidebar-main-link '+(activePage==="dashboard"?"active":"")+'" data-page="dashboard"><span>⌂</span><b>Home Dashboard</b></button>'+groups.map(g=>'<section class="sidebar-group '+(active===g.id?"is-active":"")+'"><button type="button" class="sidebar-main-link '+(active===g.id?"active":"")+'" data-menu-toggle="'+g.id+'" aria-expanded="'+(active===g.id||(g.id==="admin"&&isAdmin()))+'"><span>'+g.icon+'</span><b>'+g.label+'</b><i>⌄</i></button><div class="sidebar-submenu" data-menu-dropdown="'+g.id+'" '+(active===g.id||(g.id==="admin"&&isAdmin())?'':'hidden')+'>'+(g.columns?g.columns.map(c=>'<div class="sidebar-subgroup"><h4>'+c.title+'</h4>'+c.items.map(link).join("")+'</div>').join(""):g.items.map(link).join(""))+'</div></section>').join("")+'</nav><button class="sidebar-logout" type="button" data-action="logout">↗ &nbsp; Sign out</button></aside>';
 shell.innerHTML='<div class="terminal"><header class="terminal-head"><a class="terminal-brand" href="#" data-page="dashboard"><span class="mark">B</span><span>BIGBULLS <b>FX</b><small>PERSONAL AREA</small></span></a><div class="terminal-head-right"><div class="header-balance"><small>WALLET BALANCE</small><b id="header-wallet-balance">Loading…</b><em>Trading equity sync pending</em></div><div class="header-pop-wrap"><button class="header-icon-btn" type="button" data-notification-toggle aria-expanded="false" aria-label="Notifications">♧<i></i></button><div class="header-popover" id="client-notification-panel" hidden><b>Notification Centre</b><p>No new notifications.</p><small>Account and transaction updates will appear here when notification services are connected.</small></div></div><div class="header-pop-wrap"><button class="profile-trigger" type="button" data-profile-toggle aria-expanded="false"><span class="profile-avatar">'+esc((name||"C").slice(0,1).toUpperCase())+'</span><span><b>'+esc(name)+'</b><small>Personal Area ▾</small></span></button><div class="header-popover profile-menu" id="client-profile-menu" hidden><button type="button" data-page="profile">Profile details</button><button type="button" data-page="settings">Settings & security</button><button type="button" data-page="verification">KYC verification</button><button type="button" data-page="downloads">Downloads</button><button type="button" data-action="logout">Log out</button></div></div></div></header><div class="terminal-layout">'+sidebar+'<main class="terminal-main"><div class="terminal-page-head"><div><small>BIGBULLS FX MARKET / PERSONAL AREA</small><h2>'+title(activePage)+'</h2></div><span class="terminal-session"><i></i> Secure session</span></div><div id="client-page">'+pageContent(activePage,name)+'</div></main></div><footer class="terminal-footer"><span>BIGBULLS FX MARKET</span><span>Client services · Risk-first trading</span><button data-action="logout">Sign out</button></footer></div>';
}
function title(p){return ({"course-forex":"Forex Mastery","course-smc":"Smart Money Concepts","course-ict":"ICT Trading Blueprint","course-vsa":"Volume Spread Analysis",dashboard:"Dashboard",terminal:"BIGBULLS PRO Trading Terminal",accounts:"Trading Accounts",wallet:"Wallet & Payments",profile:"My Profile",services:"Services","market-analysis":"Market Analysis",signals:"Live Signals",learning:"Learning Centre", "copy-trading":"Copy Trading",portfolio:"Portfolio",orders:"Orders",license:"License","echo-system":"Echo System",downloads:"Downloads",settings:"Settings",support:"Support",verification:"KYC Verification",partner:"IB / Partner Area","economic-calendar":"Economic Calendar","trading-central":"Trading Central",admin:"Admin Control Panel",seo:"SEO & Growth Intelligence"})[p]||"Dashboard";}
function stat(label,value,sub){return '<div class="client-stat"><small>'+label+'</small><b>'+value+'</b><span>'+sub+'</span></div>';}
function tile(id,icon,heading,desc,tag){return '<button class="service-tile" data-page="'+id+'"><span>'+icon+'</span><b>'+heading+'</b><small>'+desc+'</small><i>'+tag+' →</i></button>';}
const BB_COURSES={
 forex:{id:"forex",route:"course-forex",short:"FOREX",title:"BIGBULLS Forex Mastery",level:"Beginner → Advanced",intro:"Learn how the currency market works, how orders are executed and how to build a risk-first trading routine.",modules:[
 ["Forex market foundations","Understand currency pairs, base/quote currencies, majors, minors, crosses and why exchange rates move.","A currency pair compares two currencies. EUR/USD = 1.0850 means one euro is worth 1.0850 US dollars. If EUR/USD rises, EUR is strengthening relative to USD.","fx"],
 ["Pips, lots and position size","Calculate pip movement, contract size, pip value and the exposure created by each lot size.","For most non-JPY pairs, one pip is 0.0001. A 20-pip move on 0.10 lot is not the same cash result on every account currency; calculate contract and pip value first.","risk"],
 ["Spread, commission and swaps","Identify bid/ask spread, commission, overnight financing, slippage and total trading costs.","If EUR/USD bid is 1.0849 and ask is 1.0851, spread is 2 pips. Price must move beyond costs before a position reaches net break-even.","cost"],
 ["Leverage, margin and stop-out","Understand margin, free margin, margin level and how leverage magnifies both gains and losses.","Leverage changes required margin; it does not reduce market risk. A 1% adverse move on a $10,000 notional position is about $100 before costs.","risk"],
 ["Order types and execution","Use market, limit, stop, stop-loss and take-profit orders correctly.","A buy limit is placed below current price; a buy stop is placed above it. Always check the broker's execution and gap rules.","orders"],
 ["Sessions and economic news","Plan around Asia, London and New York sessions, scheduled releases and volatility.","Before CPI or central-bank decisions, spreads and slippage can widen. Define a no-trade window and maximum risk before the release.","sessions"],
 ["Candles, trend and chart structure","Read OHLC candles, swing highs/lows, support/resistance and multi-timeframe context.","A higher high followed by a higher low can indicate an uptrend, but wait for a defined trigger and invalidation level rather than buying every green candle.","chart"],
 ["Build a complete trading plan","Create setup rules, position sizing, journaling, demo practice and review routines.","Write down market, timeframe, entry trigger, stop, target, risk percentage and conditions that cancel the setup. Test at least a meaningful sample before live use.","plan"]
 ]},
 smc:{id:"smc",route:"course-smc",short:"SMC",title:"BIGBULLS Smart Money Concepts",level:"Intermediate → Advanced",intro:"Study structure, liquidity, displacement, order blocks and fair value gaps as a complete evidence-based framework.",modules:[
 ["Market structure: BOS & CHoCH","Map swing highs and lows, break of structure and change of character without over-labelling noise.","A bullish BOS is a decisive break above a meaningful prior swing high. A CHoCH is an early shift against the prior structure; neither guarantees continuation.","structure"],
 ["Liquidity pools","Locate equal highs/lows, buy-side liquidity, sell-side liquidity and obvious stop clusters.","Equal highs can attract buy stops above them; equal lows can attract sell stops beneath them. Treat these as areas of interest, not guaranteed targets.","liquidity"],
 ["Liquidity sweep & inducement","Distinguish a sweep and rejection from a genuine breakout; require follow-through.","Price trades above equal highs, then closes back below and displaces down. That is a possible buy-side sweep; wait for structure confirmation before considering a short.","sweep"],
 ["Order blocks","Identify the last opposing candle before displacement and define invalidation and mitigation.","A bullish order-block candidate is the final down candle before a strong bullish displacement that breaks structure. The zone is invalidated if price decisively trades through its defined low.","ob"],
 ["Fair Value Gaps","Read three-candle imbalances, midpoint and mitigation in market context.","A bullish FVG exists when candle 3 low is above candle 1 high. The gap is the untraded interval; a revisit is not automatically an entry signal.","fvg"],
 ["Premium, discount & equilibrium","Use a dealing range midpoint to frame location and avoid chasing extended price.","For a range from 1.0800 to 1.0900, equilibrium is 1.0850. Below is discount and above is premium for that range; direction still needs independent confirmation.","range"],
 ["Supply, demand & breaker zones","Compare zones, failed order blocks and breaker concepts with structure.","A failed bullish block that price breaks through may later act as resistance on a retest. Define the exact zone and invalidation before testing it.","breaker"],
 ["Multi-timeframe alignment","Build higher-timeframe bias, intermediate context and lower-timeframe execution rules.","Use H4 for broad dealing range, H1 for structure and M5 for trigger. If the timeframes conflict, reduce risk or wait rather than forcing alignment.","mtf"],
 ["SMC execution model & review","Combine liquidity, displacement, retracement, stop placement and journaling into one repeatable model.","Example checklist: HTF location → liquidity taken → displacement/MSS → retrace into FVG/OB → stop beyond invalidation → target opposing liquidity. Backtest with costs.","model"]
 ]},
 ict:{id:"ict",route:"course-ict",short:"ICT",title:"BIGBULLS ICT Trading Blueprint",level:"Intermediate → Advanced",intro:"Learn time-and-price concepts, liquidity delivery, dealing ranges, PD arrays and structured session models.",modules:[
 ["ICT framework & terminology","Understand the time-and-price approach and distinguish concepts from fixed trading rules.","Start with a defined dealing range and liquidity objective. ICT terms describe a framework; they do not remove uncertainty or replace testing.","framework"],
 ["Liquidity & draw on liquidity","Map internal/external range liquidity, previous highs/lows and likely objectives.","Mark previous day high/low and current range extremes. A draw on liquidity is a hypothesis to test, not a promise that price must reach it.","liquidity"],
 ["Dealing range & PD arrays","Study premium/discount, FVGs, order blocks, breakers and mitigation blocks.","Mark the swing low and swing high of the chosen range, then its 50% equilibrium. Only compare PD arrays that fit the larger context.","range"],
 ["Displacement & market structure shift","Recognise impulsive repricing and a meaningful shift in short-term structure.","A strong candle closing through a prior swing with range expansion can support an MSS thesis. A wick through a level alone is weaker evidence.","structure"],
 ["Kill zones & session timing","Understand London/New York session windows and adjust for daylight-saving changes.","Session windows are time filters, not signals. Convert the reference timezone correctly and avoid trading simply because a kill zone has started.","sessions"],
 ["Daily bias & higher-timeframe context","Use previous day/week levels, opening prices and range context to prepare scenarios.","Write bullish and bearish scenarios before the session. Include the price level that invalidates each scenario and the condition for no trade.","bias"],
 ["ICT entry models","Study sweep, displacement, FVG retracement and clear invalidation as a sequence.","A sample model: sweep a prior low → bullish displacement → MSS → retrace into bullish FVG → stop below sweep low. Require your own tested filters.","entry"],
 ["Silver Bullet & session setups","Learn model prerequisites, time filters, context and when to stand aside.","The time window alone is not an edge. Record the setup, pair, volatility, spread and whether all prerequisites were present before scoring the trade.","model"],
 ["Backtesting & execution discipline","Measure sample size, expectancy, drawdown, spread and slippage without curve fitting.","Track wins, losses, average R, max drawdown and rule adherence. Keep in-sample and out-of-sample periods separate.","testing"]
 ]},
 vsa:{id:"vsa",route:"course-vsa",short:"VSA",title:"BIGBULLS Volume Spread Analysis",level:"Beginner → Advanced",intro:"Learn to interpret volume, candle spread and close location through effort-versus-result and market background.",modules:[
 ["VSA foundations","Read volume, candle range, close location and the effort-versus-result principle.","Volume shows activity, spread shows price range and close location shows where price finished. Read all three together and compare with the background.","basics"],
 ["Volume and spread relationship","Compare current activity with recent bars and identify wide/narrow spreads.","High volume with a narrow spread can suggest opposing activity or absorption, but the next bars and location determine whether the clue matters.","volume"],
 ["Stopping volume & climactic action","Study high activity near extremes and require confirmation.","A high-volume bar near support may indicate demand absorbing supply. Wait for a successful test or bullish follow-through before forming a trade idea.","stopping"],
 ["No Demand & No Supply","Recognise low-activity tests in the correct trend and location.","A narrow up bar on low volume after weakness can be a no-demand clue. It is meaningful only with bearish background and confirmation.","nodemand"],
 ["Upthrusts & springs","Study failed breakouts, rejection, shakeouts and follow-through.","An upthrust pushes above resistance but closes back in its range. A spring dips below support and recovers. Context and later confirmation are essential.","spring"],
 ["Effort versus result","Spot high effort with limited progress and possible absorption.","If volume expands sharply but price makes little upward progress near resistance, supply may be meeting demand. Do not infer direction from one bar alone.","effort"],
 ["Trend & background analysis","Read sequences, trend condition and support/resistance before interpreting a signal bar.","Ask what happened in the previous 20–50 bars, where price is in the range and whether supply/demand is dominant. Background comes first.","background"],
 ["VSA with structure & liquidity","Combine volume clues with support/resistance, market structure and liquidity.","A low-volume test after a downside sweep at higher-timeframe support is more interesting than the same candle in the middle of a range.","confluence"],
 ["Build and test a VSA strategy","Write objective rules and measure expectancy after spread, commission and slippage.","For every setup capture background, signal bar, next-bar confirmation, entry, stop, target and result in R. Tick volume differs by broker in OTC forex.","testing"]
 ]}
};
function courseDiagram(type){
 const common='<defs><linearGradient id="bbChartBg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#172b43"/><stop offset="1" stop-color="#0b1422"/></linearGradient></defs><rect width="720" height="300" rx="18" fill="url(#bbChartBg)"/><g stroke="#31465e" stroke-width="1" opacity=".7"><path d="M30 55H690M30 105H690M30 155H690M30 205H690M30 255H690"/><path d="M100 25V275M200 25V275M300 25V275M400 25V275M500 25V275M600 25V275"/></g>';
 const candles=[[70,210,35,25],[120,180,40,28],[170,190,30,24],[220,130,55,32],[270,150,40,30],[320,90,65,36],[370,115,38,28],[420,75,50,30],[470,95,38,26],[520,55,58,34],[570,72,40,28],[620,38,55,32]];
 const bars=candles.map((c,i)=>'<g><path d="M'+(c[0]+12)+' '+(c[1]-c[2]/2)+'V'+(c[1]+c[2]/2)+'" stroke="'+(i%3===0?'#ef7272':'#54d6a0')+'" stroke-width="2"/><rect x="'+c[0]+'" y="'+(c[1]-c[3]/2)+'" width="24" height="'+c[3]+'" rx="3" fill="'+(i%3===0?'#ef7272':'#54d6a0')+'"/></g>').join('');
 let overlay='';
 if(type==="structure")overlay='<path d="M55 225L185 185L315 150L445 105L620 42" fill="none" stroke="#3b82f6" stroke-width="3" stroke-dasharray="8 6"/><text x="455" y="88" fill="#3b82f6" font-size="15">BOS</text>';
 if(type==="liquidity"||type==="sweep")overlay='<path d="M35 65H685" stroke="#3b82f6" stroke-width="2" stroke-dasharray="8 6"/><text x="42" y="52" fill="#3b82f6" font-size="15">BUY-SIDE LIQUIDITY</text><path d="M510 35L560 75L610 115" fill="none" stroke="#ff8b8b" stroke-width="3"/>';
 if(type==="ob")overlay='<rect x="200" y="135" width="170" height="48" rx="5" fill="#54d6a0" opacity=".2" stroke="#54d6a0" stroke-width="2"/><text x="210" y="165" fill="#8ce8c1" font-size="15">BULLISH ORDER BLOCK</text>';
 if(type==="fvg")overlay='<rect x="280" y="105" width="165" height="50" rx="5" fill="#62b8ff" opacity=".2" stroke="#62b8ff" stroke-width="2"/><text x="300" y="135" fill="#9bd3ff" font-size="15">FAIR VALUE GAP</text>';
 if(type==="range")overlay='<rect x="40" y="75" width="640" height="150" fill="#3b82f6" opacity=".06" stroke="#3b82f6" stroke-dasharray="7 6"/><path d="M40 150H680" stroke="#3b82f6" stroke-width="2" stroke-dasharray="5 5"/><text x="45" y="140" fill="#3b82f6" font-size="14">EQUILIBRIUM 50%</text>';
 if(type==="volume"||type==="effort"||type==="stopping"||type==="nodemand")overlay='<g fill="#62b8ff" opacity=".7"><rect x="90" y="238" width="20" height="34"/><rect x="150" y="220" width="20" height="52"/><rect x="210" y="190" width="20" height="82"/><rect x="270" y="230" width="20" height="42"/><rect x="330" y="170" width="20" height="102"/><rect x="390" y="215" width="20" height="57"/><rect x="450" y="185" width="20" height="87"/><rect x="510" y="225" width="20" height="47"/><rect x="570" y="200" width="20" height="72"/></g><text x="35" y="290" fill="#9bd3ff" font-size="12">ILLUSTRATIVE VOLUME HISTOGRAM</text>';

 if(type==="fx"||type==="chart"||type==="entry"||type==="plan")overlay='<path d="M45 230L135 190L225 205L315 130L405 145L495 80L600 100L670 42" fill="none" stroke="#3b82f6" stroke-width="4"/><text x="45" y="35" fill="#3b82f6" font-size="15">PRICE STRUCTURE · EXAMPLE</text>';
 if(type==="risk")overlay='<rect x="90" y="65" width="540" height="170" rx="8" fill="#ed6677" opacity=".08" stroke="#ed6677" stroke-width="2"/><path d="M90 105H630M90 195H630" stroke="#ed6677" stroke-width="2" stroke-dasharray="7 5"/><text x="100" y="95" fill="#ff9aaa" font-size="15">STOP / INVALIDATION</text><text x="100" y="220" fill="#ff9aaa" font-size="15">RISK ZONE</text>';
 if(type==="cost")overlay='<rect x="115" y="85" width="210" height="110" rx="9" fill="#62b8ff" opacity=".15" stroke="#62b8ff" stroke-width="2"/><text x="145" y="125" fill="#9bd3ff" font-size="17">BID 1.0849</text><text x="145" y="165" fill="#9bd3ff" font-size="17">ASK 1.0851</text><path d="M335 140H585" stroke="#3b82f6" stroke-width="3"/><text x="395" y="125" fill="#3b82f6" font-size="16">2 PIP SPREAD</text>';
 if(type==="orders")overlay='<path d="M70 80H650M70 150H650M70 225H650" stroke="#3b82f6" stroke-width="2" stroke-dasharray="7 6"/><text x="80" y="68" fill="#3b82f6" font-size="15">BUY STOP</text><text x="80" y="138" fill="#3b82f6" font-size="15">MARKET PRICE</text><text x="80" y="213" fill="#3b82f6" font-size="15">BUY LIMIT</text>';
 if(type==="sessions")overlay='<rect x="65" y="60" width="175" height="165" fill="#62b8ff" opacity=".12"/><rect x="250" y="60" width="210" height="165" fill="#ed6677" opacity=".16"/><rect x="470" y="60" width="180" height="165" fill="#3b82f6" opacity=".13"/><text x="95" y="85" fill="#9bd3ff" font-size="16">ASIA</text><text x="290" y="85" fill="#ff9aaa" font-size="16">LONDON</text><text x="510" y="85" fill="#3b82f6" font-size="16">NEW YORK</text>';
 if(type==="breaker"||type==="framework"||type==="bias"||type==="mtf")overlay='<rect x="80" y="85" width="190" height="125" fill="#62b8ff" opacity=".12" stroke="#62b8ff" stroke-width="2"/><rect x="450" y="85" width="190" height="125" fill="#ed6677" opacity=".12" stroke="#ed6677" stroke-width="2"/><path d="M270 145H445" stroke="#3b82f6" stroke-width="3" stroke-dasharray="8 5"/><text x="105" y="115" fill="#9bd3ff" font-size="15">HIGHER TF</text><text x="475" y="115" fill="#ff9aaa" font-size="15">LOWER TF</text>';
 if(type==="model"||type==="testing"||type==="confluence")overlay='<g fill="#ed6677"><rect x="75" y="85" width="120" height="125" rx="8" opacity=".22"/><rect x="225" y="85" width="120" height="125" rx="8" opacity=".3"/><rect x="375" y="85" width="120" height="125" rx="8" opacity=".38"/><rect x="525" y="85" width="120" height="125" rx="8" opacity=".46"/></g><g fill="#fff" font-size="14"><text x="95" y="150">CONTEXT</text><text x="247" y="150">SIGNAL</text><text x="398" y="150">ENTRY</text><text x="548" y="150">REVIEW</text></g><path d="M195 148H220M345 148H370M495 148H520" stroke="#3b82f6" stroke-width="3"/>';
 if(type==="spring")overlay='<path d="M40 120H680" stroke="#3b82f6" stroke-width="2" stroke-dasharray="8 5"/><path d="M410 110L460 210L510 155L570 115L630 65" fill="none" stroke="#54d6a0" stroke-width="4"/><text x="430" y="238" fill="#8ce8c1" font-size="15">SPRING & RECOVERY</text>';
 if(type==="background")overlay='<path d="M50 220L130 195L210 210L290 165L370 175L450 125L530 145L650 90" fill="none" stroke="#62b8ff" stroke-width="3"/><rect x="65" y="55" width="580" height="190" fill="none" stroke="#3b82f6" stroke-dasharray="7 5"/><text x="80" y="45" fill="#3b82f6" font-size="15">READ THE BACKGROUND FIRST</text>';
 if(type==="nodemand")overlay+='<text x="450" y="70" fill="#3b82f6" font-size="15">LOW VOLUME TEST</text>';
 return '<svg class="course-chart-svg" viewBox="0 0 720 300" role="img" aria-label="Illustrative trading chart">'+common+'<g>'+bars+'</g>'+overlay+'</svg>';
}
function courseLessonView(course,index){
 const m=course.modules[index];if(!m)return "";
 return '<section class="course-lesson-panel"><div class="course-lesson-kicker">MODULE '+String(index+1).padStart(2,"0")+' / '+course.modules.length+'</div><h2>'+m[0]+'</h2><p class="course-lesson-intro">'+m[1]+'</p><div class="course-visual-card"><div class="course-visual-head"><b>BIGBULLS CHART LAB</b><span>ILLUSTRATIVE · NOT LIVE MARKET DATA</span></div>'+courseDiagram(m[3])+'<div class="course-visual-caption">Concept diagram · use this to understand the idea, then verify it on historical charts.</div></div><div class="course-explain-card"><span>CORE CONCEPT</span><p>'+m[2]+'</p></div><div class="course-practice-card"><b>YOUR PRACTICE TASK</b><p>Open a demo chart, find two historical examples of this concept, mark the level and invalidation, then save a screenshot in your trading journal. Do not risk real money while learning.</p></div><div class="course-lesson-actions"><button type="button" class="course-nav-btn" data-course-prev="'+index+'" '+(index===0?'disabled':'')+'>← Previous</button><span>Module '+(index+1)+' of '+course.modules.length+'</span><button type="button" class="course-nav-btn primary" data-course-next="'+index+'" '+(index===course.modules.length-1?'disabled':'')+'>Next module →</button></div></section>';
}

function courseModuleEmblem(type,index){
 const palettes={structure:["#ff5368","#8d172e"],liquidity:["#48c9e8","#145b83"],sweep:["#3b82f6","#173d70"],ob:["#e75d72","#711d3c"],fvg:["#7b8cff","#303d91"],range:["#60a5fa","#1e3a8a"],breaker:["#dc667f","#69233e"],mtf:["#56c7a8","#145c50"],model:["#ed6c75","#761f32"],fx:["#ed5266","#761a2c"],risk:["#3b82f6","#1e3a8a"],cost:["#57c9dc","#155b75"],orders:["#9c8cff","#49368a"],sessions:["#60a5fa","#1e3a8a"],chart:["#5ccead","#17624e"],plan:["#d77bba","#6e285e"],framework:["#60a5fa","#1e3a8a"],bias:["#e56d78","#79233b"],entry:["#5ec4e8","#185d82"],testing:["#a78bfa","#4c3988"],basics:["#5bc9ae","#155e50"],volume:["#65b8ed","#174d7c"],stopping:["#60a5fa","#1e3a8a"],nodemand:["#9a8cf5","#45368a"],spring:["#e86b7e","#74203a"],effort:["#5dc7b4","#155c50"],background:["#7da5ec","#304b87"],confluence:["#d78bca","#6e3267"]};
 const colors=palettes[type]||["#ed5266","#761a2c"],id="bbem"+index;
 let glyph='<path d="M26 55L49 33L70 53L50 75Z" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M49 33V10M26 55V31M70 53V29" stroke="#fff" stroke-width="3" opacity=".7"/>';
 if(["structure","chart","fx","entry"].includes(type))glyph='<path d="M15 69L29 56L40 61L55 36L68 44L84 18" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M72 18H84V30" fill="none" stroke="#fff" stroke-width="4"/>';
 if(["liquidity","sweep","spring","breaker"].includes(type))glyph='<path d="M14 30H82M14 70H82" stroke="#fff" stroke-width="3" stroke-dasharray="5 4"/><path d="M48 15L67 43L49 70" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>';
 if(["ob","fvg","range","mtf","framework","bias"].includes(type))glyph='<rect x="18" y="20" width="62" height="48" rx="7" fill="none" stroke="#fff" stroke-width="4"/><path d="M18 44H80M49 20V68" stroke="#fff" stroke-width="3"/><path d="M25 58L40 46L54 51L72 30" fill="none" stroke="#fff" stroke-width="3"/>';
 if(["volume","stopping","nodemand","effort","background","confluence"].includes(type))glyph='<path d="M18 72V49H29V72M39 72V27H50V72M60 72V12H71V72M80 72V39H91V72" fill="#fff" opacity=".95"/>';
 if(["risk","cost","orders","sessions","plan","testing"].includes(type))glyph='<circle cx="50" cy="46" r="31" fill="none" stroke="#fff" stroke-width="4"/><path d="M50 24V47L67 58" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>';
 return '<svg class="module-3d-emblem" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="'+id+'a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+colors[0]+'"/><stop offset="1" stop-color="'+colors[1]+'"/></linearGradient><linearGradient id="'+id+'b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".48"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path d="M50 5L91 27V74L50 96L9 74V27Z" fill="#050a12" opacity=".5" transform="translate(0 3)"/><path d="M50 4L91 26V72L50 94L9 72V26Z" fill="url(#'+id+'a)" stroke="#ffffff" stroke-opacity=".48" stroke-width="2"/><path d="M50 4L91 26L50 49L9 26Z" fill="url(#'+id+'b)"/><path d="M50 49V94L9 72V26Z" fill="#080d19" opacity=".16"/>'+glyph+'</svg>';
}

function coursePage(key,index=0){
 const course=BB_COURSES[key];if(!course)return '<div class="notice">Course not found. Return to Learning Centre.</div>';
 const safeIndex=Math.max(0,Math.min(index,course.modules.length-1));
 const moduleCards=course.modules.map((m,i)=>'<button type="button" class="course-module-card '+(i===safeIndex?'active':'')+'" data-course-module="'+i+'"><span class="module-card-number">MODULE '+String(i+1).padStart(2,'0')+'</span>'+courseModuleEmblem(m[3],i)+'<b>'+m[0]+'</b><small>'+m[1]+'</small><span class="module-card-open">OPEN LESSON <i>↗</i></span></button>').join('');
 return '<div class="course-page-top"><button class="course-back-btn" type="button" data-page="learning">← ALL COURSES</button><span class="free-tag">FREE · SELF PACED</span></div><div class="course-hero course-hero-premium"><div><span class="course-hero-kicker">BIGBULLS FX MARKET · PROFESSIONAL STUDY ROOM</span><h1>'+course.title+'</h1><p>'+course.intro+'</p><div class="course-hero-tags"><span>'+course.level+'</span><span>'+course.modules.length+' interactive modules</span><span>Illustrated chart labs</span></div></div><div class="course-hero-mark">'+course.short+'</div></div><div class="course-module-heading"><div><span>YOUR LEARNING PATH</span><h2>Explore the modules</h2><p>Select any 3D module card to open its lesson and chart example.</p></div><div class="course-module-count">'+course.modules.length+' <small>LESSONS</small></div></div><div class="course-module-grid">'+moduleCards+'</div><div id="course-lesson-view">'+courseLessonView(course,safeIndex)+'</div><div class="course-disclaimer">EDUCATIONAL CONTENT ONLY · Examples are illustrative, not live market data or trade signals. Validate concepts with historical data, realistic costs and strict risk controls.</div>';
}

function pageContent(p,name){
 if(p==="seo")return isAdmin()?"<style>.bb-seo-page{display:block}.bb-seo-control-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px}.bb-seo-control-head>div{flex:1 1 100%;margin-bottom:8px}.bb-seo-page .client-panel{border:1px solid #e5edf7;border-radius:18px;box-shadow:0 10px 28px rgba(20,55,100,.045)}.bb-seo-page button,.bb-seo-page input,.bb-seo-page select,.bb-seo-page textarea{border-radius:12px}.bb-seo-chart-wrap{background:#fff;border:1px solid #e5edf7;border-radius:18px;padding:16px;margin:14px 0}.bb-seo-chart-head{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}.bb-seo-chart-head small{color:#64748b}.bb-seo-bars{display:grid;gap:10px}.bb-seo-bar-row{display:grid;grid-template-columns:minmax(90px,180px) 1fr 70px;align-items:center;gap:10px;font-size:12px}.bb-seo-bar-track{height:10px;background:#edf3fb;border-radius:99px;overflow:hidden}.bb-seo-bar-track i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#60a5fa)}.bb-seo-bar-row b{text-align:right;font-variant-numeric:tabular-nums}@media(max-width:600px){.bb-seo-bar-row{grid-template-columns:85px 1fr 48px;font-size:10px}}</style><div id=\"bb-seo-admin-panel\" class=\"admin-client-block bb-seo-page\"><div class=\"bb-seo-head bb-seo-control-head\"><div><small>AI SEO & GROWTH CONTROL</small><h3>Website Growth Intelligence</h3><p>Live site events, client activity, SEO content and verified business metrics.</p></div><button type=\"button\" id=\"bb-seo-refresh\" class=\"bb-exec-halt\">Refresh data</button><button type=\"button\" id=\"bb-seo-run-audit\" class=\"bb-exec-halt\">Run SEO audit</button><button type=\"button\" id=\"bb-gsc-sync\" class=\"bb-exec-halt\">Sync Google Search Console</button></div><div id=\"bb-seo-status\" class=\"notice\">Loading verified data from Supabase…</div><section class=\"client-panel\"><h3>Google Search Console · Organic Search</h3><p>28-day clicks, impressions, click-through rate, average position and top queries. Search Console sync is admin-only.</p><div id=\"bb-gsc-summary\" class=\"bb-seo-metrics\"><div class=\"bb-seo-metric\">Waiting for Search Console sync</div></div><div id=\"bb-gsc-queries\"></div><div class=\"bb-seo-chart-wrap\"><div class=\"bb-seo-chart-head\"><b>Search visibility snapshot</b><small>Top query impressions vs clicks · latest synced data</small></div><div id=\"bb-gsc-chart\" class=\"bb-seo-bars\"><p class=\"fine\">Sync Search Console to populate the chart.</p></div></div></section><div id=\"bb-seo-metrics\" class=\"bb-seo-metrics\"></div><section class=\"client-panel\"><h3>Top pages by visits · 30 days</h3><div id=\"bb-seo-top-pages\"></div></section><section class=\"client-panel\"><h3>Public page SEO health · live audit</h3><p>5-minute technical checks · page score out of 100</p><div id=\"bb-seo-health-chart\" class=\"bb-seo-bars\"></div></section><div class=\"bb-seo-grid\"><section class=\"client-panel\"><h3>AI & Publishing Controls</h3><label class=\"bb-seo-toggle\"><input type=\"checkbox\" id=\"bb-seo-ai-enabled\"> AI optimization enabled</label><label class=\"bb-seo-toggle\"><input type=\"checkbox\" id=\"bb-seo-publishing-enabled\"> Publishing enabled</label><label class=\"bb-seo-toggle\"><input type=\"checkbox\" id=\"bb-seo-auto-publish\"> Auto-publish approved website insights <small>Publishes generated educational articles to the Insights page, within the daily limit.</small></label><label class=\"bb-seo-toggle\"><input type=\"checkbox\" id=\"bb-growth-monitoring\"> Run SEO health checks every 5 minutes (AI research is quota-aware)</label><label class=\"bb-seo-toggle\"><input type=\"checkbox\" id=\"bb-social-drafts\" checked> Generate social captions, hashtags & banners</label><label>Maximum daily posts<input id=\"bb-seo-max-posts\" type=\"number\" min=\"0\" max=\"5\" value=\"1\"></label><button type=\"button\" id=\"bb-seo-save-settings\" class=\"portal-primary\">Save SEO settings</button></section><section class=\"client-panel\"><h3>Autonomous Growth Engine</h3><p>Every 5 minutes the scheduler checks SEO health and queued work; Gemini research and content generation run on a quota-aware cadence, then stores the next SEO strategy. New social creative is generated only when there is a useful content gap; website publishing obeys the daily limit.</p><button type=\"button\" id=\"bb-growth-run-now\" class=\"portal-primary\">Run growth cycle now</button><div id=\"bb-growth-status\" class=\"notice\">Growth engine status will appear here.</div><h4>Recent growth strategies</h4><div id=\"bb-growth-runs\"></div><h4>Generated social posts · Hashtags · Banners</h4><div id=\"bb-growth-posts\"></div></section><section class=\"client-panel\"><h3>Keyword Research Tracker</h3><form id=\"bb-seo-keyword-form\" class=\"client-form\"><label>Keyword<input name=\"keyword\" required maxlength=\"180\" placeholder=\"forex trading platform\"></label><label>Search intent<select name=\"intent\"><option value=\"informational\">Informational</option><option value=\"commercial\">Commercial</option><option value=\"navigational\">Navigational</option><option value=\"transactional\">Transactional</option></select></label><label>Target page<input name=\"target_path\" value=\"/\" maxlength=\"500\"></label><button class=\"portal-primary\">Save keyword</button></form><div id=\"bb-seo-keywords\"></div></section></div><section class=\"client-panel\"><h3>Create SEO content card</h3><p>Generate an SEO article draft with Gemini, review it, then publish manually while publishing is enabled.</p><button type=\"button\" id=\"bb-seo-generate-content\" class=\"portal-primary\">Generate draft with Gemini AI</button><form id=\"bb-seo-card-form\" class=\"client-form\"><label>Title<input name=\"title\" required maxlength=\"180\"></label><label>Slug<input name=\"slug\" required maxlength=\"180\" placeholder=\"forex-market-insights\"></label><div class=\"form-two\"><label>Focus keyword<input name=\"focus_keyword\" maxlength=\"180\"></label><label>Target page<input name=\"page_path\" value=\"/insights.html\" maxlength=\"500\"></label></div><label>Short description<textarea name=\"excerpt\" rows=\"2\" maxlength=\"400\"></textarea></label><label>Article content<textarea name=\"content\" rows=\"7\" required maxlength=\"30000\"></textarea></label><button class=\"portal-primary\">Save SEO card draft</button></form><div id=\"bb-seo-cards\"></div></section><div class=\"bb-seo-grid\"><section class=\"client-panel\"><h3>Page SEO Audit Records</h3><form id=\"bb-seo-page-form\" class=\"client-form\"><label>Page path<input name=\"path\" required value=\"/\"></label><label>Page title<input name=\"page_title\" maxlength=\"180\"></label><label>Meta description<textarea name=\"meta_description\" rows=\"2\" maxlength=\"320\"></textarea></label><div class=\"form-two\"><label>Focus keyword<input name=\"focus_keyword\"></label><label>SEO score (0–100)<input name=\"seo_score\" type=\"number\" min=\"0\" max=\"100\" value=\"0\"></label></div><button class=\"portal-primary\">Save page audit</button></form><div id=\"bb-seo-pages\"></div></section><section class=\"client-panel\"><h3>AI Admin Intelligence</h3><p>Ask questions about recorded deposits, withdrawals, registrations, orders, traders and website growth. Answers use database facts only.</p><form id=\"bb-seo-assistant-form\" class=\"client-form\"><label>Your question<textarea name=\"question\" rows=\"3\" required placeholder=\"Aaj kitne deposits aur withdrawals aaye?\"></textarea></label><button class=\"portal-primary\">Ask Admin Intelligence</button></form><div id=\"bb-seo-assistant-answer\" class=\"notice\">Ready for a business question.</div></section></div></div>":'<section class="client-panel"><h3>Access restricted</h3><p>Administrator permission is required.</p></section>';
 if(p==="course-forex")return coursePage("forex");
 if(p==="course-smc")return coursePage("smc");
 if(p==="course-ict")return coursePage("ict");
 if(p==="course-vsa")return coursePage("vsa");
 if(p==="dashboard")return '<div class="welcome-row"><div><h3>Welcome back, '+esc(name)+'</h3><p>Your brokerage services, wallet and trading tools in one terminal.</p></div><span class="client-status">● CUSTOMER ACCOUNT</span></div><div class="client-stats">'+stat("ACCOUNT STATUS","ACTIVE","Secure sign-in connected")+stat("WALLET BALANCE","$0.00","Wallet ledger setup pending")+stat("TRADING ACCOUNTS","0","Create your first account")+'</div><div class="market-strip"><div><small>MARKET DESK</small><b><i></i> DATA CONNECTION PENDING</b></div><span>FOREX</span><span>GOLD</span><span>CRYPTO</span><span>INDICES</span><span class="market-pulse">● MONITORING</span></div><h3 class="client-section-title">Your brokerage services</h3><div class="service-grid">'+tile("accounts","▤","Trading Accounts","Create and manage platform accounts","Free")+tile("wallet","◇","Wallet & Payments","Deposit and withdrawal workspace","Free")+tile("market-analysis","⌁","Market Desk","Multi-asset market workspace","Free")+tile("signals","↗","Live Signals","Signal feed and trade ideas","Open")+tile("learning","▣","Learning Centre","Lessons, sessions and resources","Free")+tile("services","✧","Client Services","Account and customer services","Explore")+tile("portfolio","◫","Portfolio","Account performance overview","Open")+'</div>';
 if(p==="accounts")return '<section class="bb-accounts-page accounts-workspace" aria-label="My trading accounts">'+
 '<header class="bb-accounts-heading"><div><span class="bb-accounts-eyebrow">BIGBULLS GLOBAL MARKET · ACCOUNT CENTRE</span><h2>My Accounts</h2><p>Manage your Real and Demo trading accounts, balances and funding actions.</p></div><button type="button" class="bb-accounts-new-btn" data-account-wizard>＋ Open New Account</button></header>'+
 '<div class="bb-accounts-summary bb-real-summary-only" aria-live="polite"><article><small>TOTAL REAL ACCOUNTS BALANCE</small><b id="bb-accounts-real-balance">—</b><span>Combined balance of active approved Real accounts</span></article><article><small>ACTIVE REAL ACCOUNTS</small><b id="bb-accounts-active-count">—</b><span>Approved, non-archived Real accounts</span></article></div>'+
 '<nav class="bb-account-tabs bb-account-filter-tabs" role="tablist" aria-label="Account type filters"><button type="button" class="active" data-account-mode="real" role="tab" aria-selected="true">REAL <span id="count-real">0</span></button><button type="button" data-account-mode="demo" role="tab" aria-selected="false">DEMO <span id="count-demo">0</span></button><button type="button" data-account-mode="archived" role="tab" aria-selected="false">ARCHIVED <span id="count-archived">0</span></button></nav>'+
 '<div class="bb-accounts-list-head"><div><span class="bb-accounts-eyebrow">YOUR PORTFOLIO</span><h3 id="bb-account-list-title">Real Accounts</h3></div><span class="bb-accounts-platform">BIGBULLS TRADING PLATFORM</span></div>'+
 '<div id="my-trading-accounts" class="bb-accounts-grid"><div class="bb-accounts-loading">Loading secure account records…</div></div>'+
 '<section id="bb-account-tools" class="client-panel bb-account-tools" hidden></section>'+
 '</section>';
 if(p==="wallet")return '<div class="client-stats">'+stat("MAIN USD WALLET",'<span id="bb-main-wallet-balance">$0.00</span>',"Instant transfer available")+stat("PENDING DEPOSITS","—","Admin review")+stat("PENDING WITHDRAWALS","—","Admin review")+stat("WALLET STATUS","SECURE","Approval controlled")+'</div><div class="wallet-actions"><button class="wallet-action active" data-wallet-tab="deposit">＋ Deposit</button><button class="wallet-action" data-wallet-tab="withdraw">↗ Withdraw</button><button class="wallet-action" data-wallet-tab="history">▤ History</button><button class="wallet-action" data-wallet-tab="transfer">⇄ Internal Transfer</button></div><section class="client-panel" id="wallet-content"><h3>Deposit cryptocurrency</h3><div id="crypto-wallet-picker">Loading admin wallet addresses…</div></section>';
 if(p==="terminal")return '<style>.bb-terminal-frame{display:block;width:100%;height:100dvh;min-height:100dvh;border:0;border-radius:0;background:#f8fafc}.bb-terminal-frame-wrap{position:fixed;inset:0;z-index:70;width:100vw;height:100dvh;overflow:hidden;border:0;border-radius:0;background:#f8fafc}</style><div class="bb-terminal-frame-wrap"><iframe class="bb-terminal-frame" src="terminal.html?v=20261218-cross-origin-diagnostics1'+(window.__bbTerminalLaunchAccountId?'&account_id='+encodeURIComponent(window.__bbTerminalLaunchAccountId):'')+'" title="Trading workspace" loading="eager" allow="clipboard-read; clipboard-write" referrerpolicy="same-origin"></iframe></div>'; if(p==="economic-calendar")return '<style>.bb-calendar-panel{padding:clamp(14px,2vw,24px);border:1px solid #dce8f8;background:linear-gradient(145deg,rgba(255,255,255,.96),rgba(241,247,255,.9));border-radius:22px;box-shadow:0 14px 38px rgba(24,65,125,.07)}.bb-calendar-hero{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:18px}.bb-calendar-hero h3{margin:7px 0;color:#102b50;font-size:clamp(23px,3vw,31px)}.bb-calendar-hero p{margin:0;color:#647895;max-width:700px}.bb-calendar-kicker{font-size:10px;font-weight:850;letter-spacing:.13em;color:#2670d8}.bb-calendar-live{display:inline-flex;align-items:center;gap:7px;padding:8px 11px;border-radius:99px;background:#eaf4ff;color:#1763c6;font-size:11px;font-weight:800}.bb-calendar-live i{width:7px;height:7px;border-radius:50%;background:#16a36a;box-shadow:0 0 0 4px rgba(22,163,106,.12)}.bb-calendar-toolbar{display:flex;align-items:end;gap:10px;flex-wrap:wrap;padding:13px;background:rgba(232,241,253,.72);border:1px solid #e1ebf8;border-radius:15px;margin-bottom:16px}.bb-calendar-toolbar label{display:grid;gap:5px;color:#526985;font-size:11px;font-weight:750;min-width:145px;flex:1}.bb-calendar-toolbar select{width:100%;border:1px solid #d6e2f1;background:#fff;color:#173456;border-radius:10px;padding:10px;font:inherit}.bb-calendar-toolbar #bb-calendar-status{flex:1 1 100%;font-size:11px;color:#6b7f98}.bb-calendar-toolbar button{min-height:39px}.bb-calendar-events{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.bb-cal-event{min-width:0;padding:16px;border:1px solid rgba(192,211,237,.85);border-left:4px solid #25a66a;border-radius:16px;background:rgba(255,255,255,.76);box-shadow:0 8px 22px rgba(25,58,101,.045);backdrop-filter:blur(12px);transition:transform .18s ease,box-shadow .18s ease}.bb-cal-event:hover{transform:translateY(-2px);box-shadow:0 12px 28px rgba(25,58,101,.09)}.bb-cal-high{border-left-color:#e04454}.bb-cal-medium{border-left-color:#e5a11b}.bb-cal-low{border-left-color:#20a56a}.bb-cal-holiday{border-left-color:#7290b5}.bb-cal-event-top,.bb-cal-country,.bb-cal-meta,.bb-cal-bottom{display:flex;align-items:center;justify-content:space-between;gap:10px}.bb-cal-country{justify-content:flex-start}.bb-cal-flag{font-size:26px;line-height:1}.bb-cal-country b,.bb-cal-country small{display:block}.bb-cal-country b{font-size:12px;color:#17385f}.bb-cal-country small{font-size:10px;color:#8293a9;margin-top:2px}.bb-cal-impact{font-size:9px;font-weight:900;letter-spacing:.07em;padding:6px 8px;border-radius:99px;white-space:nowrap}.bb-cal-impact-high{background:#fff0f1;color:#c92f43}.bb-cal-impact-medium{background:#fff7e5;color:#a76b00}.bb-cal-impact-low{background:#e9f8f0;color:#12804d}.bb-cal-impact-holiday{background:#eef3f9;color:#58708e}.bb-cal-event h4{font-size:15px;line-height:1.4;color:#173456;margin:14px 0 9px}.bb-cal-meta{justify-content:flex-start;flex-wrap:wrap;color:#72849c;font-size:10px}.bb-cal-bottom{align-items:flex-end;margin-top:14px;padding-top:12px;border-top:1px solid #edf2f8}.bb-cal-countdown-wrap small,.bb-cal-values small,.bb-cal-detail-grid small{display:block;color:#8293a8;font-size:9px;font-weight:800;letter-spacing:.06em}.bb-cal-countdown{display:block;color:#155fbd;font-size:17px;font-variant-numeric:tabular-nums;margin-top:4px}.bb-cal-values{display:flex;gap:12px;flex-wrap:wrap}.bb-cal-values b{display:block;color:#284765;font-size:11px;margin-top:4px}.bb-cal-details{margin-top:13px;border-top:1px solid #edf2f8;padding-top:10px}.bb-cal-details summary{display:flex;justify-content:space-between;cursor:pointer;list-style:none;color:#1766c5;font-size:11px;font-weight:800}.bb-cal-details summary::-webkit-details-marker{display:none}.bb-cal-details[open] summary span{transform:rotate(45deg)}.bb-cal-detail-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:13px}.bb-cal-detail-grid b{display:block;color:#294967;font-size:11px;margin-top:4px;overflow-wrap:anywhere}.bb-cal-detail-note{font-size:10px;line-height:1.5;color:#8291a4;margin:13px 0 0}.bb-calendar-source{margin:16px 2px 0;color:#8190a4;font-size:10px;line-height:1.6}.bb-calendar-source a{color:#1766c5}.bb-calendar-events{display:flex;flex-direction:column;gap:7px}.bb-cal-event{position:relative;width:100%;padding:9px 12px 9px 48px;border-radius:10px;box-shadow:none;backdrop-filter:none;border-left-width:3px;background:rgba(255,255,255,.82)}.bb-cal-event:hover{transform:none;box-shadow:0 3px 10px rgba(25,58,101,.06)}.bb-cal-number{position:absolute;left:11px;top:11px;width:25px;height:25px;display:grid;place-items:center;border-radius:7px;background:#eaf2ff;color:#1766c5;font-size:12px;font-weight:900;font-variant-numeric:tabular-nums}.bb-cal-event-top{gap:8px}.bb-cal-flag{font-size:19px}.bb-cal-country b{font-size:11px}.bb-cal-country small{font-size:9px}.bb-cal-impact{padding:4px 7px;font-size:8px}.bb-cal-event h4{font-size:13px;line-height:1.3;margin:5px 0 4px}.bb-cal-meta{font-size:9px;gap:8px}.bb-cal-bottom{margin-top:7px;padding-top:7px;align-items:center;gap:8px}.bb-cal-countdown{font-size:13px;margin-top:2px}.bb-cal-countdown-wrap small,.bb-cal-values small{font-size:8px}.bb-cal-values{gap:10px}.bb-cal-values b{font-size:10px;margin-top:2px}.bb-cal-details{margin-top:7px;padding-top:6px}.bb-cal-details summary{font-size:10px}.bb-cal-detail-grid{gap:8px;margin-top:9px}.bb-calendar-events .empty-state{padding:20px}@media(max-width:760px){.bb-calendar-events{grid-template-columns:1fr}.bb-cal-detail-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.bb-cal-bottom{align-items:flex-start;flex-direction:column}.bb-cal-values{width:100%;justify-content:space-between}}@media(max-width:390px){.bb-cal-event{padding:13px}.bb-cal-impact{font-size:8px}.bb-cal-values{gap:7px}.bb-cal-detail-grid{gap:10px}}.bb-calendar-events{gap:4px}.bb-cal-event{display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:20px 17px;align-items:center;column-gap:8px;row-gap:1px;min-height:0;padding:4px 8px 4px 43px;border-radius:8px}.bb-cal-number{left:9px;top:50%;width:23px;height:23px;transform:translateY(-50%);font-size:11px}.bb-cal-event-top{display:contents}.bb-cal-country{grid-column:1;grid-row:1;gap:5px;align-items:center}.bb-cal-flag{font-size:18px;line-height:1}.bb-cal-country b{font-size:9px;line-height:1}.bb-cal-country small{display:none}.bb-cal-impact{grid-column:3;grid-row:1;padding:3px 6px;font-size:7px;line-height:1;letter-spacing:.03em}.bb-cal-event h4{grid-column:2;grid-row:1;min-width:0;margin:0;font-size:10px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bb-cal-meta{display:none}.bb-cal-bottom{display:contents}.bb-cal-countdown-wrap{grid-column:1/3;grid-row:2;display:flex;align-items:center;gap:6px;min-width:0}.bb-cal-countdown-wrap small{font-size:7px;white-space:nowrap}.bb-cal-countdown{display:inline-block;margin:0;font-size:10px;line-height:1.1;white-space:nowrap}.bb-cal-release-status{grid-column:3;grid-row:2;justify-self:end;font-size:8px;line-height:1;color:#61758e;font-weight:800;white-space:nowrap;max-width:100px;overflow:hidden;text-overflow:ellipsis}.bb-cal-values{display:none}.bb-cal-details{grid-column:1/4;margin:2px 0 0;padding-top:3px}.bb-cal-details summary{font-size:9px}.bb-cal-detail-grid{grid-column:1/4;gap:6px;margin-top:6px}.bb-cal-detail-grid b{font-size:9px}.bb-cal-detail-grid small{font-size:8px}@media(max-width:760px){.bb-cal-event{grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:20px 17px;padding:4px 7px 4px 40px}.bb-cal-release-status{max-width:88px}.bb-cal-detail-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:390px){.bb-cal-event{padding:4px 6px 4px 38px;column-gap:6px}.bb-cal-flag{font-size:16px}.bb-cal-country b{font-size:8px}.bb-cal-event h4{font-size:9px}.bb-cal-impact{font-size:6px;padding:3px 4px}.bb-cal-countdown{font-size:9px}.bb-cal-release-status{font-size:7px;max-width:72px}}</style><div class="page-intro"><span class="free-tag">LIVE MACRO DATA · LOCAL TIME</span><h3>Economic Calendar</h3><p>Track upcoming economic releases, central-bank decisions and market-moving events across major currencies.</p></div><div class="client-panel bb-calendar-panel"><div class="bb-calendar-hero"><div><span class="bb-calendar-kicker">BIGBULLS MARKET INTELLIGENCE</span><h3>Global Economic Events</h3><p>Country flags, impact levels, release countdowns and event figures in one clear calendar.</p></div><span class="bb-calendar-live"><i></i> LIVE FEED</span></div><div class="bb-calendar-toolbar"><label>Date range<select id="bb-calendar-range"><option value="week" selected>Today · Next 7 days</option><option value="month">Forward · Next 1 month</option><option value="quarter">Forward · Next 3 months</option><option value="history">Backward · Previous 5 months</option></select></label><label>Impact<select id="bb-calendar-impact"><option value="all">All impact levels</option><option value="high">High impact</option><option value="medium">Medium impact</option><option value="low">Low impact</option><option value="holiday">Market holidays</option></select></label><label>Currency<select id="bb-calendar-currency"><option value="ALL">All currencies</option><option>USD</option><option>EUR</option><option>GBP</option><option>JPY</option><option>AUD</option><option>NZD</option><option>CAD</option><option>CHF</option><option>CNY</option></select></label><button type="button" class="portal-primary" id="bb-calendar-refresh">↻ Refresh</button><span id="bb-calendar-status">Connecting to calendar…</span></div><div id="bb-calendar-events" class="bb-calendar-events">Loading live economic events…</div><p class="bb-calendar-source">Source: <a href="https://showmytrades.com/tools/economic-calendar" target="_blank" rel="noopener">ShowMyTrades Economic Calendar</a>. Times are converted to your device timezone. Figures and details are displayed only when supplied by the live feed; schedules can change.</p></div>';
 if(p==="trading-central")return '<style>.bb-research-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap}.bb-research-head h3{margin:7px 0;color:#15365d}.bb-research-head p{color:#687f9c;max-width:760px}.bb-research-filters{display:flex;gap:8px;flex-wrap:wrap;margin:15px 0}.bb-research-filters button{border:1px solid #d7e5f6;background:#fff;color:#28527e;border-radius:20px;padding:8px 13px;font-size:11px;font-weight:800;cursor:pointer}.bb-research-filters button.active{background:#e8f2ff;border-color:#7eafea;color:#075dc4}.bb-research-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px}.bb-research-card{border:1px solid #dce7f5;background:rgba(255,255,255,.88);border-radius:14px;padding:15px;display:flex;flex-direction:column;gap:9px}.bb-research-card small{color:#7186a0;font-size:10px;font-weight:800;letter-spacing:.07em}.bb-research-card h4{margin:0;color:#18385e;font-size:15px}.bb-research-card p{margin:0;color:#637a96;font-size:12px;line-height:1.55}.bb-research-card a{color:#1266c4;font-size:11px;font-weight:850;text-decoration:none;margin-top:auto}.bb-research-note{font-size:10px;color:#778aa2;line-height:1.6;margin-top:14px}@media(max-width:520px){.bb-research-grid{grid-template-columns:1fr}}</style><div class="page-intro"><span class="free-tag">PUBLIC MARKET RESEARCH</span><h3>Trading Central · Market Research</h3><p>Multi-market analyst commentary, currency outlooks and forecast resources from free public research publishers.</p></div><div class="client-panel"><div class="bb-research-head"><div><span class="bb-calendar-kicker">BIGBULLS MARKET INTELLIGENCE</span><h3>Global Research Desk</h3><p>Browse forex majors and crosses, precious metals, energy, indices and digital assets. Every source opens its original publisher page.</p></div><span class="bb-calendar-live"><i></i> PUBLIC SOURCES</span></div><div class="bb-research-filters" id="bb-research-filters"><button class="active" data-filter="all">All Markets</button><button data-filter="forex">Forex</button><button data-filter="metals">Metals</button><button data-filter="energy">Energy</button><button data-filter="indices">Indices</button><button data-filter="crypto">Crypto</button></div><div class="bb-research-grid" id="bb-research-grid"><article class="bb-research-card" data-category="forex"><small>FOREX · CURRENCY FORECASTS</small><h4>FXStreet Forex Forecast Poll</h4><p>Public expert sentiment and one-week, one-month and quarterly outlooks across major currency pairs, including EUR/USD, GBP/USD, JPY crosses and more. Sentiment poll, not a trade signal.</p><a href="https://www.fxstreet.com/rates-charts/forecast" target="_blank" rel="noopener">Open currency forecasts ↗</a></article><article class="bb-research-card" data-category="forex"><small>FOREX · TECHNICAL LEVELS</small><h4>FXStreet Rates & Technical Levels</h4><p>Public currency market overview with technical levels, pivots, moving averages, highs and lows for major pairs.</p><a href="https://www.fxstreet.com/rates-charts" target="_blank" rel="noopener">View forex technical levels ↗</a></article><article class="bb-research-card" data-category="forex"><small>FOREX · LIVE ANALYSIS</small><h4>FXStreet Latest Forex Research</h4><p>Latest analyst commentary and macro-driven coverage across USD, EUR, GBP, JPY, AUD, NZD, CAD and CHF.</p><a href="https://www.fxstreet.com/" target="_blank" rel="noopener">Read latest forex analysis ↗</a></article><article class="bb-research-card" data-category="metals"><small>METALS · GOLD & SILVER</small><h4>Kitco Precious Metals Research</h4><p>Gold and silver market news, expert commentary and precious-metals market outlook.</p><a href="https://www.kitco.com/" target="_blank" rel="noopener">Open Kitco research ↗</a></article><article class="bb-research-card" data-category="metals"><small>METALS · FUNDAMENTALS</small><h4>World Gold Council</h4><p>Gold market data, demand trends, central-bank activity and long-term research. Fundamental research, not short-term price targets.</p><a href="https://www.gold.org/goldhub/research" target="_blank" rel="noopener">Explore gold research ↗</a></article><article class="bb-research-card" data-category="energy"><small>ENERGY · OIL & GAS</small><h4>U.S. EIA Energy Analysis</h4><p>Public energy outlooks, oil and gas market fundamentals, inventory data and forecasts.</p><a href="https://www.eia.gov/outlooks/" target="_blank" rel="noopener">View energy outlooks ↗</a></article><article class="bb-research-card" data-category="indices"><small>INDICES · GLOBAL MACRO</small><h4>Investing.com Market Analysis</h4><p>Public market commentary and analysis covering global indices, equities, currencies and commodities.</p><a href="https://www.investing.com/analysis/" target="_blank" rel="noopener">Browse market analysis ↗</a></article><article class="bb-research-card" data-category="crypto"><small>CRYPTO · DIGITAL ASSETS</small><h4>CoinDesk Markets</h4><p>Latest public crypto market research, Bitcoin and Ethereum coverage, and digital-asset macro commentary.</p><a href="https://www.coindesk.com/markets/" target="_blank" rel="noopener">Read crypto market research ↗</a></article></div><p class="bb-research-note">Free public research directory. BIGBULLS links to original publisher pages and does not republish their articles. Availability, update frequency and reuse rights are controlled by each publisher. Forecasts and sentiment are informational only, not guaranteed signals or investment advice.</p></div>';

 if(p==="market-analysis")return '<div class="market-strip large"><div><small>MARKET DATA STATUS</small><b><i></i> BINANCE CRYPTO + TWELVE DATA FX · CONNECTING</b></div><span class="market-pulse">CRYPTO · 15 SEC / FX · 60 SEC</span></div><div class="page-intro"><h3>Live Crypto Market</h3><p>Public Binance spot-market quotes. Prices are exchange spot data, not broker CFD quotes or executable trading prices.</p></div><div class="bb-crypto-grid" id="bb-crypto-market-grid">Connecting to public market data…</div><div class="client-panel"><h3>Forex & Gold Market</h3><p>Authenticated Twelve Data feed. 1-minute candle data, refreshed every 60 seconds within the provider quota.</p><div id="bb-fx-status" class="fine">Twelve Data · Waiting for secure provider setup</div><div class="bb-crypto-grid" id="bb-fx-market-grid">Waiting for Twelve Data Edge Function and API key setup…</div><p class="fine">Provider data is indicative market research, not broker CFD execution pricing. US30 / NAS100 are not included in this free-feed integration.</p></div>'
 if(p==="signals")return '<style>.bb-signal-center{display:grid;gap:16px}.bb-signal-center .signal-head{background:linear-gradient(120deg,#0e1b31,#173d70);color:#fff;border-radius:20px;padding:24px;display:flex;align-items:center;justify-content:space-between;gap:18px}.bb-signal-center .signal-head p{color:#d5e3f7;max-width:760px}.bb-signal-center .signal-head h3{color:#fff;font-size:clamp(22px,3vw,30px);margin:10px 0}.bb-signal-center .signal-ticker{display:flex;gap:14px;align-items:center;flex-wrap:wrap;background:#fff;border:1px solid #e3eaf4;border-radius:14px;padding:13px 16px}.bb-signal-center .bb-brain-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.bb-signal-center .bb-brain-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.bb-signal-center .bb-brain-summary article{background:#fff;border:1px solid #e3eaf4;border-radius:14px;padding:15px}.bb-signal-center .bb-brain-summary small{display:block;color:#718096;font-size:10px;font-weight:800;letter-spacing:.08em}.bb-signal-center .bb-brain-summary b{display:block;color:#172b48;font-size:18px;margin-top:5px}.bb-signal-center .bb-brain-signals{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:12px}.bb-signal-center .bb-live-card{margin:0;border-radius:16px;box-shadow:0 8px 24px rgba(20,42,75,.05)}.bb-signal-center .bb-backtest-panel{border-radius:16px}@media(max-width:680px){.bb-signal-center .bb-brain-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.bb-signal-center .signal-head{padding:18px;align-items:flex-start}}</style><div class="bb-signal-center"><div class="signal-head"><div><span class="live-indicator"><i></i> BIGBULLS AI MARKET BRAIN</span><h3>AI Signals & Market Intelligence</h3><p>Multi-timeframe research across trend, candle structure, SMC-style liquidity, VSA where volume is available, and strategy confluence.</p></div><div class="signal-orbit"><span>BB</span></div></div><div class="signal-ticker"><span>MARKET WATCH</span><b>EURUSD</b><b>GBPUSD</b><b>USDJPY</b><b>XAUUSD</b><span id="bb-brain-status" class="ticker-wait">ENGINE INITIALISING <i></i></span></div><div class="bb-brain-toolbar"><div><b>TOP PAIRS WATCHLIST</b><small>Research signals only · no orders are sent</small></div><button type="button" id="bb-brain-refresh" class="portal-secondary">Refresh analysis</button></div><div id="bb-brain-summary" class="bb-brain-summary"><article><small>ENGINE</small><b>CONNECTING</b></article><article><small>MARKETS SCANNED</small><b>—</b></article><article><small>ACTIVE SETUPS</small><b>—</b></article><article><small>LAST SCAN</small><b>—</b></article></div><div id="bb-brain-signals" class="bb-brain-signals"><div class="empty-state">Connecting BIGBULLS AI Market Brain…</div></div><section class="client-panel bb-backtest-panel"><div class="bb-brain-toolbar"><div><h3>Strategy Backtest Snapshot</h3><small>EMA trend strategy on historical 5-minute candles · estimated spread/slippage included</small></div></div><div id="bb-brain-backtests" class="bb-backtests"><div class="empty-state">Waiting for historical candle data…</div></div></section><div class="notice">Signals are analytical research, not financial advice or guaranteed outcomes. WAIT is valid when evidence is insufficient. Backtest results are historical simulations and do not predict future performance. Live auto-trading is disabled.</div></div>';
 if(p==="learning")return `
<div class="page-intro"><span class="free-tag">100% FREE · ALL CLIENTS</span><h3>BIGBULLS Learning Centre</h3><p>Four structured learning paths from beginner to advanced. Open any course and study the modules at your own pace.</p></div>
<div class="learning-grid learning-grid-pro">
<article class="learning-course forex-course"><div class="course-top"><span class="course-index">01</span><span class="course-level">BEGINNER → ADVANCED</span></div><div class="course-icon">FX</div><h3>BIGBULLS Forex Mastery</h3><p>Forex market foundations, currency pairs, pips, spreads, leverage, order types, sessions and a complete trading routine.</p><div class="course-meta"><span>8 modules</span><span>Free course</span></div><button type="button" class="course-open-btn" data-course-open="forex">Open Forex course →</button><details class="course-syllabus"><summary>Open course curriculum <b>＋</b></summary><ol>
<li><b>Forex market fundamentals</b><small>What is forex, base and quote currency, majors, minors, crosses and how prices move.</small></li>
<li><b>Pips, lots and contract size</b><small>Calculate pip value, micro/mini/standard lots and understand profit and loss.</small></li>
<li><b>Spread, commission and swaps</b><small>Bid/ask, variable spread, trading costs, overnight swap and slippage.</small></li>
<li><b>Leverage, margin and stop out</b><small>Used/free margin, margin level, liquidation risk and why high leverage magnifies losses.</small></li>
<li><b>Orders and execution</b><small>Market, limit, stop, stop-loss, take-profit and pending-order execution.</small></li>
<li><b>Sessions and economic calendar</b><small>Asian, London and New York sessions, overlap, news impact and event preparation.</small></li>
<li><b>Chart reading essentials</b><small>Candlesticks, timeframes, trend, support/resistance and basic market structure.</small></li>
<li><b>Build a beginner trading plan</b><small>Choose one setup, define entry/exit rules, journal trades and practise on demo.</small></li>
</ol></details></article>
<article class="learning-course smc-course"><div class="course-top"><span class="course-index">02</span><span class="course-level">INTERMEDIATE → ADVANCED</span></div><div class="course-icon">SMC</div><h3>BIGBULLS Smart Money Concepts</h3><p>Institutional market structure concepts, liquidity, order blocks, fair value gaps, premium/discount and trade models.</p><div class="course-meta"><span>9 modules</span><span>Free course</span></div><button type="button" class="course-open-btn" data-course-open="smc">Open SMC course →</button><details class="course-syllabus"><summary>Open course curriculum <b>＋</b></summary><ol>
<li><b>Market structure framework</b><small>Swing highs/lows, BOS, CHoCH and distinguishing continuation from reversal.</small></li>
<li><b>Liquidity fundamentals</b><small>Buy-side and sell-side liquidity, equal highs/lows, stops and liquidity pools.</small></li>
<li><b>Liquidity sweeps and inducement</b><small>Identify stop runs, false breaks and the context needed before considering a reversal.</small></li>
<li><b>Order blocks</b><small>Understand bullish/bearish order-block zones, displacement, mitigation and invalidation.</small></li>
<li><b>Fair Value Gaps</b><small>Imbalance, three-candle FVG, consequent encroachment and gap mitigation.</small></li>
<li><b>Premium, discount and equilibrium</b><small>Use dealing ranges and the 50% equilibrium to frame location, not predict direction.</small></li>
<li><b>Supply, demand and breaker blocks</b><small>Compare zone-based methods, breaker concepts and failed structure areas.</small></li>
<li><b>Multi-timeframe alignment</b><small>Higher-timeframe bias, lower-timeframe confirmation and avoiding conflicting signals.</small></li>
<li><b>SMC trade model and review</b><small>Build a repeatable checklist, define invalidation, risk, target and journal evidence.</small></li>
</ol></details></article>
<article class="learning-course ict-course"><div class="course-top"><span class="course-index">03</span><span class="course-level">INTERMEDIATE → ADVANCED</span></div><div class="course-icon">ICT</div><h3>BIGBULLS ICT Trading Blueprint</h3><p>Time and price concepts, dealing ranges, kill zones, PD arrays, liquidity delivery and structured ICT-style models.</p><div class="course-meta"><span>9 modules</span><span>Free course</span></div><button type="button" class="course-open-btn" data-course-open="ict">Open ICT course →</button><details class="course-syllabus"><summary>Open course curriculum <b>＋</b></summary><ol>
<li><b>ICT methodology overview</b><small>Core terminology, time-and-price framework and how to test concepts objectively.</small></li>
<li><b>Liquidity and draw on liquidity</b><small>External/internal range liquidity, previous highs/lows and likely liquidity objectives.</small></li>
<li><b>Dealing range and PD arrays</b><small>Premium/discount, FVG, order blocks, breakers and mitigation blocks in context.</small></li>
<li><b>Displacement and market structure shift</b><small>Recognise impulsive repricing, MSS and the difference between a move and confirmation.</small></li>
<li><b>Kill zones and trading sessions</b><small>London and New York timing concepts, session windows and timezone adjustment.</small></li>
<li><b>Daily bias and higher-timeframe analysis</b><small>Previous day/week levels, opening prices, range context and scenario planning.</small></li>
<li><b>ICT entry models</b><small>Study liquidity sweep plus displacement, FVG retracement and model invalidation.</small></li>
<li><b>Silver Bullet and session setups</b><small>Understand the model rules, time filters, prerequisites and when to stand aside.</small></li>
<li><b>Backtest and execution discipline</b><small>Record screenshots, sample size, spread, slippage, win rate and expectancy without curve fitting.</small></li>
</ol></details></article>
<article class="learning-course vsa-course"><div class="course-top"><span class="course-index">04</span><span class="course-level">BEGINNER → ADVANCED</span></div><div class="course-icon">VSA</div><h3>BIGBULLS Volume Spread Analysis</h3><p>Read volume, candle spread and close location to study supply, demand, effort versus result and market context.</p><div class="course-meta"><span>9 modules</span><span>Free course</span></div><button type="button" class="course-open-btn" data-course-open="vsa">Open VSA course →</button><details class="course-syllabus"><summary>Open course curriculum <b>＋</b></summary><ol>
<li><b>VSA foundations</b><small>Volume, candle range, close position and the effort-versus-result principle.</small></li>
<li><b>Volume and spread relationship</b><small>Compare current activity with recent bars and interpret wide/narrow spreads.</small></li>
<li><b>Professional activity clues</b><small>Study stopping volume, buying/selling climax and high-volume tests with context.</small></li>
<li><b>No Demand and No Supply</b><small>Recognise low-activity bars and require the correct trend and confirmation.</small></li>
<li><b>Upthrusts and springs</b><small>Study failed breakouts, rejection, shakeouts and follow-through evidence.</small></li>
<li><b>Effort versus result</b><small>Spot high effort with limited progress, absorption clues and possible opposing pressure.</small></li>
<li><b>Trend and background analysis</b><small>Read the background first, compare sequences and avoid interpreting one candle alone.</small></li>
<li><b>VSA with structure and levels</b><small>Combine volume clues with support/resistance, liquidity and higher-timeframe context.</small></li>
<li><b>Build and test a VSA strategy</b><small>Write objective rules, log examples and measure expectancy after costs.</small></li>
</ol></details></article>
</div>
<div class="client-panel learning-note"><h3>BIGBULLS Study Method</h3><p>Study modules in order, mark key terms, capture chart examples and practise on a demo account. Each course is educational: no guaranteed profits, signals or personal financial advice. Forex/CFD volume may be broker tick volume rather than a centralised market-wide volume feed.</p><div class="learning-badges"><span>Self-paced learning</span><span>No course fee</span><span>Demo practice recommended</span><span>Risk-first approach</span></div></div>` ;
 if(p==="services")return '<h3 class="client-section-title">Free client services</h3><div class="service-grid">'+tile("accounts","▤","Account Management","Trading account profile and requests","Free")+tile("wallet","◇","Wallet Management","Deposit, withdrawal and ledger workspace","Free")+tile("learning","▣","Learning Sessions","Education and scheduled sessions","Free")+tile("market-analysis","⌁","Market Desk","Market research workspace","Free")+tile("signals","↗","Signals","Live feed status and signal stream","Open")+tile("support","?","Client Support","Support and service requests","Free")+'</div><div class="notice">Free account services are available in the portal. Broker execution, live market data and payment processing require secure provider integrations.</div>';
  if(p==="portfolio")return '<style id="bb-portfolio-pro-style">#bb-portfolio-pro{display:grid;gap:18px;color:#17243b}#bb-portfolio-pro .portfolio-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding:22px 24px;border:1px solid #e5ecf5;border-radius:18px;background:linear-gradient(120deg,#fff 0%,#f3f7ff 100%);box-shadow:0 8px 24px rgba(20,48,88,.05)}#bb-portfolio-pro .portfolio-heading h3{font-size:22px;line-height:1.2;margin:7px 0;color:#14243d}#bb-portfolio-pro .portfolio-heading p{font-size:12px;line-height:1.6;color:#718096;margin:0;max-width:680px}#bb-portfolio-pro .portfolio-eyebrow{font-size:9px;font-weight:800;letter-spacing:.14em;color:#1765df}#bb-portfolio-pro .portfolio-live{font-size:10px;font-weight:700;color:#16845b;white-space:nowrap}#bb-portfolio-pro #portfolio-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0}#bb-portfolio-pro .client-stat{min-width:0;padding:17px 18px;border:1px solid #e7edf5;border-radius:16px;background:#fff;box-shadow:0 5px 18px rgba(20,48,88,.045)}#bb-portfolio-pro .client-stat small{display:block;font-size:9px;letter-spacing:.09em;font-weight:800;color:#7b8ba3}#bb-portfolio-pro .client-stat b{display:block;font-size:25px;line-height:1.2;margin:12px 0 7px;color:#172943;font-weight:800;letter-spacing:-.04em}#bb-portfolio-pro .client-stat span{font-size:10px;color:#8492a6}#bb-portfolio-pro .client-stat:nth-child(2){background:linear-gradient(145deg,#075bd8,#2678f4);border-color:#075bd8}#bb-portfolio-pro .client-stat:nth-child(2) small,#bb-portfolio-pro .client-stat:nth-child(2) span{color:#dbeafe}#bb-portfolio-pro .client-stat:nth-child(2) b{color:#fff}#bb-portfolio-pro .portfolio-section{padding:18px 20px;border:1px solid #e6ecf4;border-radius:17px;background:#fff;box-shadow:0 6px 20px rgba(20,48,88,.04)}#bb-portfolio-pro .portfolio-section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}#bb-portfolio-pro .portfolio-section h4{font-size:13px;font-weight:800;color:#1c2d46;margin:0}#bb-portfolio-pro .portfolio-section-head span{font-size:9px;color:#8795a8;font-weight:700;letter-spacing:.08em}#bb-portfolio-pro .portfolio-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 14px;border:1px solid #edf1f6;border-radius:12px;background:#fbfcfe;margin-top:8px}#bb-portfolio-pro .portfolio-row:first-child{margin-top:0}#bb-portfolio-pro .portfolio-row-main{min-width:0}#bb-portfolio-pro .portfolio-row strong{display:block;font-size:12px;color:#20324c;font-weight:750;overflow-wrap:anywhere}#bb-portfolio-pro .portfolio-row small{display:block;margin-top:5px;font-size:10px;line-height:1.5;color:#8492a6;overflow-wrap:anywhere}#bb-portfolio-pro .portfolio-row-value{font-size:12px;font-weight:800;color:#1b2d47;white-space:nowrap}#bb-portfolio-pro .portfolio-row-value.negative{color:#d14c5b}#bb-portfolio-pro .portfolio-row-value.positive{color:#159568}#bb-portfolio-pro .portfolio-empty{padding:22px;text-align:center;color:#8a97a9;font-size:11px;background:#f8fafd;border:1px dashed #dce5ef;border-radius:12px}@media(max-width:760px){#bb-portfolio-pro #portfolio-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}#bb-portfolio-pro .client-stat{padding:14px}#bb-portfolio-pro .client-stat b{font-size:22px;margin:9px 0 5px}#bb-portfolio-pro .portfolio-heading{padding:17px;align-items:flex-start;flex-direction:column}#bb-portfolio-pro .portfolio-section{padding:15px 13px}#bb-portfolio-pro .portfolio-row{padding:11px 10px}}@media(max-width:360px){#bb-portfolio-pro .client-stat b{font-size:19px}}</style><div id="bb-portfolio-pro"><header class="portfolio-heading"><div><span class="portfolio-eyebrow">ACCOUNT PERFORMANCE</span><h3>Portfolio overview</h3><p>Track approved account balances, open positions and floating performance in one place.</p></div><span class="portfolio-live">● ACCOUNT SUMMARY</span></header><div id="portfolio-stats"><div class="client-stat"><small>APPROVED ACCOUNTS</small><b>—</b><span>Loading account records</span></div><div class="client-stat"><small>TOTAL BALANCE</small><b>—</b><span>Approved account balances</span></div><div class="client-stat"><small>OPEN POSITIONS</small><b>—</b><span>Simulation positions</span></div><div class="client-stat"><small>FLOATING P/L</small><b>—</b><span>Simulation ledger</span></div></div><section class="portfolio-section"><div class="portfolio-section-head"><h4>Trading accounts</h4><span>YOUR ACCOUNTS</span></div><div id="portfolio-accounts"><div class="portfolio-empty">Loading accounts…</div></div></section><section class="portfolio-section"><div class="portfolio-section-head"><h4>Open positions</h4><span>POSITION MONITOR</span></div><div id="portfolio-positions"><div class="portfolio-empty">Loading positions…</div></div></section><p style="font-size:9px;line-height:1.5;color:#8b98a9;margin:0 3px">Position figures include simulated DEMO execution records. REAL dealing remains subject to Admin readiness controls.</p></div>';
 if(p==="orders")return '<style id="bb-mt5-history-style">#bb-mt5-history{display:grid;gap:14px;color:#172943}#bb-mt5-history .mh-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}#bb-mt5-history .mh-head h3{margin:0;font-size:20px}#bb-mt5-history .mh-head p{margin:5px 0 0;color:#718096;font-size:11px}#bb-mt5-history .mh-filter{display:flex;align-items:end;gap:9px;flex-wrap:wrap;padding:13px;background:#f5f8fd;border:1px solid #e2eaf5;border-radius:13px}#bb-mt5-history label{display:grid;gap:5px;font-size:10px;font-weight:750;color:#60728b}#bb-mt5-history input{min-width:130px;padding:9px 10px;border:1px solid #d9e3f0;border-radius:8px;background:#fff;color:#20324c}#bb-mt5-history button{border:0;border-radius:8px;background:#1265df;color:#fff;font-weight:750;padding:10px 16px;cursor:pointer}#bb-mt5-history .mh-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}#bb-mt5-history .mh-stat{padding:13px;border:1px solid #e4ebf4;border-radius:12px;background:#fff}#bb-mt5-history .mh-stat small{display:block;color:#78879b;font-size:9px;font-weight:800;letter-spacing:.06em}#bb-mt5-history .mh-stat b{display:block;margin-top:7px;font-size:18px;color:#1b2e49}#bb-mt5-history .mh-stat span{font-size:9px;color:#8491a3}#bb-mt5-history .mh-section{border:1px solid #e4ebf4;border-radius:13px;background:#fff;overflow:hidden}#bb-mt5-history .mh-section-head{padding:13px 15px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #edf1f6}#bb-mt5-history .mh-section-head b{font-size:13px}#bb-mt5-history .mh-section-head small{font-size:9px;color:#7d8ba0}#bb-mt5-history .mh-scroll{overflow:auto}#bb-mt5-history table{width:100%;border-collapse:collapse;min-width:760px;font-size:11px}#bb-mt5-history th{padding:10px;text-align:left;background:#f8fafd;color:#77869a;font-size:9px;letter-spacing:.04em;white-space:nowrap}#bb-mt5-history td{padding:11px 10px;border-top:1px solid #eef2f7;white-space:nowrap;color:#34465f}#bb-mt5-history .mh-buy{color:#07865d;font-weight:800}#bb-mt5-history .mh-sell{color:#d04c59;font-weight:800}#bb-mt5-history .mh-positive{color:#07865d;font-weight:800}#bb-mt5-history .mh-negative{color:#d04c59;font-weight:800}#bb-mt5-history .mh-empty{padding:22px;text-align:center;color:#8a97a9;font-size:11px}@media(max-width:650px){#bb-mt5-history .mh-stats{grid-template-columns:repeat(2,minmax(0,1fr))}#bb-mt5-history .mh-stat b{font-size:16px}}</style><div id="bb-mt5-history"><div class="mh-head"><div><h3>Trading History</h3><p>Account statement · Closed trades, deposits and withdrawals</p></div><span class="lock-label">PERSONAL STATEMENT</span></div><div class="mh-filter" style="align-items:center"><label style="min-width:240px">Trading account<select id="mh-account" style="min-width:240px;padding:10px;border:1px solid #d9e3f0;border-radius:8px;background:#fff;color:#20324c"><option>Loading accounts…</option></select></label><span style="font-size:10px;color:#6d7f96">Select one Demo or Real account to view only its records.</span></div><div class="mh-filter"><label>From date<input type="date" id="mh-from"></label><label>To date<input type="date" id="mh-to"></label><button type="button" id="mh-apply">Apply filter</button><button type="button" id="mh-week" style="background:#e7f0ff;color:#145fc5">Last 7 days</button></div><div class="mh-stats"><div class="mh-stat"><small>TOTAL DEPOSITS</small><b id="mh-deposits">—</b><span>Selected period</span></div><div class="mh-stat"><small>TOTAL WITHDRAWALS</small><b id="mh-withdrawals">—</b><span>Selected period</span></div><div class="mh-stat"><small>NET PROFIT / LOSS</small><b id="mh-pnl">—</b><span>Closed trade results</span></div><div class="mh-stat"><small>CLOSED TRADES</small><b id="mh-count">—</b><span>Selected period</span></div></div><section class="mh-section"><div class="mh-section-head"><b>Closed positions</b><small>TRADE STATEMENT</small></div><div id="mh-trades" class="mh-scroll"><div class="mh-empty">Loading trade history…</div></div></section><section class="mh-section"><div class="mh-section-head"><b>Trading orders</b><small>ORDER REQUEST LOG</small></div><div id="client-trading-orders"><div class="mh-empty">Loading orders…</div></div></section><section class="mh-section"><div class="mh-section-head"><b>Product orders</b><small>PAYMENT / PRODUCT RECORDS</small></div><div id="client-product-orders"><div class="mh-empty">Loading product orders…</div></div></section><section class="mh-section"><div class="mh-section-head"><b>Cash transactions</b><small>DEPOSITS & WITHDRAWALS</small></div><div id="mh-cash"><div class="mh-empty">Loading transactions…</div></div></section></div>';
 if(p==="license")return '<div class="client-panel"><h3>Product license</h3><div id="client-license-status">Checking your license…</div></div>';
 if(p==="echo-system")return '<div class="notice">This page is not available in the client portal.</div>';
 if(p==="downloads")return '<div class="client-panel"><h3>My Downloads</h3><p>Private download links are available only for active licenses.</p><div id="client-downloads-status">Checking package access…</div></div>';
  if(p==="settings")return '<style id="bb-settings-pro-style">#bb-settings-pro{display:grid;gap:16px;color:#172943}#bb-settings-pro .settings-hero{padding:21px 22px;border:1px solid #e4ebf5;border-radius:18px;background:linear-gradient(120deg,#fff,#f2f7ff);box-shadow:0 7px 22px rgba(20,48,88,.05)}#bb-settings-pro .settings-hero small{font-size:9px;letter-spacing:.13em;font-weight:800;color:#1765df}#bb-settings-pro .settings-hero h3{font-size:21px;margin:7px 0 5px;color:#14243d}#bb-settings-pro .settings-hero p{font-size:12px;color:#718096;margin:0;line-height:1.55}#bb-settings-pro .settings-tabs{display:flex;gap:8px;padding:6px;border:1px solid #e5ebf3;border-radius:14px;background:#f5f8fc}#bb-settings-pro .settings-tabs button{flex:1;border:0;border-radius:10px;padding:11px 8px;background:transparent;color:#65758d;font-size:12px;font-weight:750}#bb-settings-pro .settings-tabs button.active{background:#fff;color:#075fdc;box-shadow:0 3px 12px rgba(24,56,100,.1)}#bb-settings-pro #settings-content{padding:20px;border:1px solid #e5ebf3;border-radius:17px;background:#fff;box-shadow:0 7px 22px rgba(20,48,88,.045)}#bb-settings-pro #settings-content h3{font-size:15px;color:#1b2d47;margin:0 0 6px}#bb-settings-pro #settings-content>p{font-size:11px;color:#78879b;line-height:1.55;margin:0 0 16px}#bb-settings-pro .client-form{gap:13px}#bb-settings-pro .client-form label:not(.bb-preference-row){font-size:11px;font-weight:700;color:#586b84}#bb-settings-pro .client-form input:not([type=checkbox]){border:1px solid #dfe7f1;border-radius:10px;padding:12px;background:#fbfcfe}#bb-settings-pro .bb-settings-security{padding:16px;border:1px solid #e7edf5;border-radius:14px;background:#fbfcff;margin:14px 0}#bb-settings-pro .bb-settings-security p{font-size:11px;color:#74839a;overflow-wrap:anywhere}#bb-settings-pro .bb-preference-group{padding:15px;border:1px solid #e6edf5;border-radius:14px;background:#fbfcff;margin:14px 0}#bb-settings-pro .bb-preference-group h4{font-size:12px;color:#1d3555;margin:0 0 10px}#bb-settings-pro .bb-preference-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:13px 12px;border:1px solid #e8edf4;border-radius:11px;background:#fff;margin:8px 0;cursor:pointer}#bb-settings-pro .bb-preference-row span{display:grid;gap:4px;min-width:0}#bb-settings-pro .bb-preference-row b{font-size:11px;color:#263b57}#bb-settings-pro .bb-preference-row small{font-size:10px;line-height:1.45;color:#8290a3}#bb-settings-pro .bb-preference-row input[type=checkbox]{width:19px;height:19px;accent-color:#0865e8;flex:0 0 19px}#bb-settings-pro .portal-primary{border-radius:11px;min-height:44px;font-weight:750}@media(max-width:480px){#bb-settings-pro .settings-hero{padding:17px}#bb-settings-pro #settings-content{padding:15px}#bb-settings-pro .bb-preference-group{padding:11px}#bb-settings-pro .bb-preference-row{padding:11px 9px}}</style><div id="bb-settings-pro"><header class="settings-hero"><small>ACCOUNT PROTECTION</small><h3>Security & Preferences</h3><p>Manage your profile, protect account access and control how BIGBULLS keeps you informed.</p></header><div class="settings-tabs"><button class="active" data-settings-tab="profile">Profile</button><button data-settings-tab="security">Security</button><button data-settings-tab="preferences">Preferences</button></div><div class="client-panel" id="settings-content"><h3>Manage profile</h3><p>Keep your account information up to date.</p><form id="profile-form" class="client-form"><label>Full name<input name="full_name" value="'+esc(user.user_metadata?.full_name||"")+'" required></label><label>Email address<input value="'+esc(user.email||"")+'" disabled></label><button class="portal-primary">Save profile</button></form><div data-page-message></div></div></div>';
 if(p==="profile")return '<div class="client-panel"><h3>Personal information</h3><p>Identity status: <strong id="client-kyc-profile-status">Unverified</strong></p><form id="profile-form" class="client-form"><label>Full name<input name="full_name" value="'+esc(user.user_metadata?.full_name||"")+'" required></label><label>Email address<input value="'+esc(user.email||"")+'" disabled></label><button class="portal-primary">Save profile</button></form><div data-page-message></div></div>';
 if(p==="verification")return '<div class="page-intro"><span class="free-tag">IDENTITY VERIFICATION</span><h3>Complete your KYC profile</h3><p>Submit your details and identity documents through private KYC storage. Only you and authorized administrators can access the files.</p></div><div class="kyc-status-row"><span class="lock-label" id="kyc-current-status">STATUS: LOADING</span><span class="client-status">● PRIVATE DOCUMENT STORAGE</span><span class="client-status">KYC reviewed by BIGBULLS Global Market Verification Department</span></div><div class="client-panel"><form class="client-form" id="kyc-form" method="post" enctype="multipart/form-data" autocomplete="off" novalidate><div class="form-two"><label>First name<input name="first_name" autocomplete="given-name" placeholder="Enter your first name" required></label><label>Last name<input name="last_name" autocomplete="family-name" placeholder="Enter your last name" required></label></div><div class="form-two"><label>Date of birth<input type="date" name="dob" placeholder="Select your date of birth" aria-label="Select your date of birth" required><small>Select your date of birth</small></label><label class="bb-kyc-country-field">Country of residence<input name="country" list="bb-kyc-country-options" value="'+esc(user.user_metadata?.country||"") +'" autocomplete="country-name" placeholder="Search or select your country" maxlength="80" required><datalist id="bb-kyc-country-options"><option value="Afghanistan"></option><option value="Albania"></option><option value="Algeria"></option><option value="Andorra"></option><option value="Angola"></option><option value="Antigua and Barbuda"></option><option value="Argentina"></option><option value="Armenia"></option><option value="Australia"></option><option value="Austria"></option><option value="Azerbaijan"></option><option value="Bahamas"></option><option value="Bahrain"></option><option value="Bangladesh"></option><option value="Barbados"></option><option value="Belarus"></option><option value="Belgium"></option><option value="Belize"></option><option value="Benin"></option><option value="Bhutan"></option><option value="Bolivia"></option><option value="Bosnia and Herzegovina"></option><option value="Botswana"></option><option value="Brazil"></option><option value="Brunei"></option><option value="Bulgaria"></option><option value="Burkina Faso"></option><option value="Burundi"></option><option value="Cabo Verde"></option><option value="Cambodia"></option><option value="Cameroon"></option><option value="Canada"></option><option value="Central African Republic"></option><option value="Chad"></option><option value="Chile"></option><option value="China"></option><option value="Colombia"></option><option value="Comoros"></option><option value="Congo"></option><option value="Costa Rica"></option><option value="Côte d’Ivoire"></option><option value="Croatia"></option><option value="Cuba"></option><option value="Cyprus"></option><option value="Czechia"></option><option value="Democratic Republic of the Congo"></option><option value="Denmark"></option><option value="Djibouti"></option><option value="Dominica"></option><option value="Dominican Republic"></option><option value="Ecuador"></option><option value="Egypt"></option><option value="El Salvador"></option><option value="Equatorial Guinea"></option><option value="Eritrea"></option><option value="Estonia"></option><option value="Eswatini"></option><option value="Ethiopia"></option><option value="Fiji"></option><option value="Finland"></option><option value="France"></option><option value="Gabon"></option><option value="Gambia"></option><option value="Georgia"></option><option value="Germany"></option><option value="Ghana"></option><option value="Greece"></option><option value="Grenada"></option><option value="Guatemala"></option><option value="Guinea"></option><option value="Guinea-Bissau"></option><option value="Guyana"></option><option value="Haiti"></option><option value="Honduras"></option><option value="Hungary"></option><option value="Iceland"></option><option value="India"></option><option value="Indonesia"></option><option value="Iran"></option><option value="Iraq"></option><option value="Ireland"></option><option value="Italy"></option><option value="Jamaica"></option><option value="Japan"></option><option value="Jordan"></option><option value="Kazakhstan"></option><option value="Kenya"></option><option value="Kiribati"></option><option value="Kuwait"></option><option value="Kyrgyzstan"></option><option value="Laos"></option><option value="Latvia"></option><option value="Lebanon"></option><option value="Lesotho"></option><option value="Liberia"></option><option value="Libya"></option><option value="Liechtenstein"></option><option value="Lithuania"></option><option value="Luxembourg"></option><option value="Madagascar"></option><option value="Malawi"></option><option value="Malaysia"></option><option value="Maldives"></option><option value="Mali"></option><option value="Malta"></option><option value="Marshall Islands"></option><option value="Mauritania"></option><option value="Mauritius"></option><option value="Mexico"></option><option value="Micronesia"></option><option value="Moldova"></option><option value="Monaco"></option><option value="Mongolia"></option><option value="Montenegro"></option><option value="Morocco"></option><option value="Mozambique"></option><option value="Myanmar"></option><option value="Namibia"></option><option value="Nauru"></option><option value="Nepal"></option><option value="Netherlands"></option><option value="New Zealand"></option><option value="Nicaragua"></option><option value="Niger"></option><option value="Nigeria"></option><option value="North Korea"></option><option value="North Macedonia"></option><option value="Norway"></option><option value="Oman"></option><option value="Pakistan"></option><option value="Palau"></option><option value="Palestine"></option><option value="Panama"></option><option value="Papua New Guinea"></option><option value="Paraguay"></option><option value="Peru"></option><option value="Philippines"></option><option value="Poland"></option><option value="Portugal"></option><option value="Qatar"></option><option value="Romania"></option><option value="Russia"></option><option value="Rwanda"></option><option value="Saint Kitts and Nevis"></option><option value="Saint Lucia"></option><option value="Saint Vincent and the Grenadines"></option><option value="Samoa"></option><option value="San Marino"></option><option value="Sao Tome and Principe"></option><option value="Saudi Arabia"></option><option value="Senegal"></option><option value="Serbia"></option><option value="Seychelles"></option><option value="Sierra Leone"></option><option value="Singapore"></option><option value="Slovakia"></option><option value="Slovenia"></option><option value="Solomon Islands"></option><option value="Somalia"></option><option value="South Africa"></option><option value="South Korea"></option><option value="South Sudan"></option><option value="Spain"></option><option value="Sri Lanka"></option><option value="Sudan"></option><option value="Suriname"></option><option value="Sweden"></option><option value="Switzerland"></option><option value="Syria"></option><option value="Taiwan"></option><option value="Tajikistan"></option><option value="Tanzania"></option><option value="Thailand"></option><option value="Timor-Leste"></option><option value="Togo"></option><option value="Tonga"></option><option value="Trinidad and Tobago"></option><option value="Tunisia"></option><option value="Türkiye"></option><option value="Turkmenistan"></option><option value="Tuvalu"></option><option value="Uganda"></option><option value="Ukraine"></option><option value="United Arab Emirates"></option><option value="United Kingdom"></option><option value="United States"></option><option value="Uruguay"></option><option value="Uzbekistan"></option><option value="Vanuatu"></option><option value="Vatican City"></option><option value="Venezuela"></option><option value="Vietnam"></option><option value="Yemen"></option><option value="Zambia"></option><option value="Zimbabwe"></option><option value="Kosovo"></option></datalist><small>Start typing to search. Select a country from the list.</small></label></div><label>CNIC / ID card number<input name="document_number" autocomplete="off" placeholder="e.g. 12345-1234567-1" required></label><label>Residential address<input name="address" placeholder="House, street, city and postal code" required></label><label>Document type<select name="document_type" required><option value="CNIC">CNIC / National ID</option><option value="Passport">Passport</option><option value="Driving License">Driving License</option></select></label><div class="form-two"><label>Document front (required)<input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" name="document_front" required><small data-kyc-file-name="document_front">No file selected</small></label><label>Document back (CNIC / Driving License required)<input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" name="document_back"><small data-kyc-file-name="document_back">No file selected</small></label></div><div class="notice">Accepted files: JPG, PNG, WEBP or PDF. Each document must be at least 100 KB and no larger than 20 MB. Upload only genuine documents belonging to you.</div><button class="portal-primary" type="submit">Submit KYC securely</button><div data-page-message role="status" aria-live="polite"></div></form><div id="kyc-history" class="wallet-history"></div></div>';
 if(p==="partner")return '<div class="partner-dashboard-hero"><div><span class="free-tag">BIGBULLS PARTNER WORKSPACE</span><h3>Grow your introducing business</h3><p>Track clients, Sub-IB hierarchy, verified deposits, REAL trading lots and earned commission.</p></div><span class="client-status" id="partner-current-status">● LOADING STATUS</span></div><div class="partner-kpi-grid"><article class="client-panel"><small>AVAILABLE IB WALLET</small><b id="partner-wallet-balance">USD 0.00</b><span>Available for transfer or payout</span></article><article class="client-panel"><small>TOTAL EARNED REWARDS</small><b id="partner-total-earned">USD 0.00</b><span>Lifetime commission</span></article><article class="client-panel"><small>ACTIVE REFERRED CLIENTS</small><b id="partner-active-clients">0</b><span id="partner-referred-count">0 total referrals</span></article><article class="client-panel"><small>TOTAL TRADED LOTS</small><b id="partner-total-lots">0.00</b><span>BIGBULLS closed volume only</span></article></div><section class="client-panel partner-network-panel"><div class="partner-network-heading"><div><span class="free-tag">MASTER IB · FOUR LEVELS</span><h3>IB Network Performance</h3><p>Live performance of your Sub-IBs and their clients.</p></div><span id="partner-network-role" class="client-status">NETWORK STATUS</span></div><div id="partner-network-summary" class="partner-network-summary">Loading network totals…</div><div class="partner-network-columns"><div><h4>Sub-IB hierarchy</h4><div id="partner-network-ibs">Loading Sub-IB records…</div></div><div><h4>Sub-IB client activity</h4><div id="partner-network-clients">Loading client activity…</div></div></div></section><div class="client-panel"><h3>Partner application</h3><form class="client-form" id="partner-form"><label>Partner type<select name="partner_type"><option>IB</option><option>Educator</option><option>Content Creator</option><option>Other</option></select></label><label>Business / academy name<input name="business_name" maxlength="160"></label><label>Website or social profile<input name="website_or_social" type="url" placeholder="https://"></label><label>Approximate audience size<input name="audience_size" type="number" min="0"></label><label>Relevant experience<textarea name="experience" rows="3" maxlength="2000"></textarea></label><button class="portal-primary">Submit partner application</button><div data-page-message></div></form></div><div class="partner-dashboard-grid"><article class="client-panel"><span class="free-tag">01 / REFERRAL TOOLS</span><h3>Your BigBulls referral link</h3><div id="partner-referral-link" class="referral-preview">Available after partner approval.</div><div id="partner-referral-qr" class="partner-referral-qr"></div><div class="partner-action-row"><button type="button" data-partner-share>Share link</button><button type="button" data-partner-copy-code>Copy referral code</button></div><small id="partner-tier-rate">Commission tier and rate load after approval.</small></article><article class="client-panel"><span class="free-tag">02 / IB WALLET</span><h3>Move or withdraw commission</h3><form id="partner-transfer-form" class="client-form"><label>Transfer to Real trading account<select name="account_id" id="partner-transfer-account" required><option value="">Loading approved Real accounts…</option></select></label><label>Amount (USD)<input name="amount" type="number" min="0.01" step="0.01" required></label><button class="portal-primary">Instant transfer to account</button><div data-page-message></div></form><form id="partner-payout-form" class="client-form"><label>Payout method<select name="payout_method"><option value="crypto">Crypto</option><option value="bank">Bank transfer</option><option value="other">Other</option></select></label><label>Amount (USD)<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Destination details<input name="destination" maxlength="500" required placeholder="Wallet address or bank payout details"></label><button class="portal-primary">Request withdrawal</button><div data-page-message></div></form><div id="partner-payout-history"></div></article><article class="client-panel"><span class="free-tag">03 / DIRECT REFERRALS</span><h3>Clients & Sub-IB recruitment</h3><p class="fine">Master IBs and approved Sub-IBs can promote direct referred clients up to network level 4.</p><div id="partner-referrals">Loading referrals…</div></article><article class="client-panel"><span class="free-tag">04 / COMMISSION HISTORY</span><h3>Trade rebate ledger</h3><div id="partner-commissions">Loading commission records…</div></article></div>'; if(p==="admin")return isAdmin()?'<section class="client-panel" id="bb-admin-users-panel"><h3>Administrator access</h3><p>Only existing registered accounts can be promoted. New administrators must sign out and sign in again after promotion. The primary owner cannot be removed.</p><form id="bb-admin-user-form" class="client-form"><label>Registered account email<input name="email" type="email" required maxlength="254" placeholder="user@example.com"></label><button class="portal-primary" type="submit">Grant admin access</button><div data-page-message></div></form><div id="bb-admin-user-list" class="notice">Loading administrator list…</div></section><section class="client-panel" id="bb-admin-market-publisher"><div class="admin-section-heading"><h3>AI Market Signals · Publishing Control</h3><span>ADMIN ONLY · KYC-GATED CLIENT FEED</span></div><p>Run the Market Brain scan, review its output and publish the latest research snapshot to the client Signals page. Published snapshots expire automatically.</p><button type="button" id="bb-admin-market-run" class="portal-primary">Run AI Market Brain & Publish to Client Signals</button><div id="bb-admin-market-status" class="notice">No new scan has been published from this control yet.</div></section><div class="admin-overview"><div><small>ADMIN WORKSPACE</small><h3>Operations control centre</h3><p>Manage customer requests and platform setup from one secure workspace.</p></div><span class="admin-secure">● ADMIN ROLE VERIFIED</span></div><div class="admin-metrics"><div><small>PAYMENT REVIEW</small><b>Manual verification</b><span>Blockchain checks required</span></div><div><small>PRODUCT ACCESS</small><b>License gated</b><span>Private download remains locked</span></div><div><small>MARKET DATA</small><b>Twelve Data + Binance</b><span>Edge feed responding · cached quotes</span></div><div><small>BROKER EXECUTION</small><b>Paper engine enabled</b><span>Demo simulation only · no broker routing</span></div></div><div class="admin-section-heading"><h3>Client & trading account control</h3><span>ADMIN ONLY · BALANCE LEDGER</span></div><div class="client-panel"><p>Only Admin can edit account balances. Every change is logged.</p><div id="admin-client-accounts">Loading client accounts…</div></div><div class="admin-section-heading"><h3>Payment wallet configuration</h3><span>ADMIN ONLY</span></div><div class="client-panel"><p>Set the receiving address and exact network. Clients will only see wallets marked active.</p><form id="admin-wallet-form" class="client-form"><div class="form-two"><label>Asset<select name="asset"><option>USDT</option><option>BTC</option><option>ETH</option><option>BNB</option><option>SOL</option><option>LTC</option></select></label><label>Network<input name="network" placeholder="TRC20 / ERC20 / BEP20 / Bitcoin" required></label></div><label>Wallet address<input name="address" required></label><label>Display label<input name="label" placeholder="Official deposit wallet"></label><button class="portal-primary">Save / update wallet</button></form><div data-page-message></div><div id="admin-wallet-list"></div></div><div class="admin-section-heading"><h3>Pending payment requests</h3><span>VERIFY TXID BEFORE APPROVAL</span></div><div class="client-panel"><button type="button" class="portal-primary" data-wallet-queue-refresh>Refresh deposit / withdrawal requests</button><div id="admin-transactions">Loading payment queue…</div></div><div class="admin-section-heading"><h3>Echo System order approvals</h3><span>VERIFY TRC20 TXID BEFORE LICENSE ISSUE</span></div><div class="client-panel"><div id="admin-product-orders">Loading product orders…</div></div><div class="admin-section-heading"><h3>Private Echo System package</h3><span>ADMIN UPLOAD · LICENSED DOWNLOADS ONLY</span></div><div class="client-panel"><form id="admin-package-form" class="client-form"><label>Upload the current Echo System ZIP package (maximum 100 MB)<input type="file" name="package" accept=".zip,application/zip,application/x-zip-compressed" required></label><button class="portal-primary" type="submit">Upload / replace private package</button><div data-page-message></div></form><p class="fine">After upload, active licensed customers receive a short-lived private download link.</p></div><div class="admin-section-heading"><h3>Portal account requests & internal transfers</h3><span>MANUAL REVIEW · NO BROKER LOGIN</span></div><div class="client-panel"><div id="admin-account-requests">Loading account queue…</div></div><div class="admin-section-heading"><h3>KYC verification centre</h3><span>PRIVATE DOCUMENT REVIEW</span></div><div class="client-panel"><button type="button" class="portal-primary" data-kyc-refresh>Refresh KYC submissions</button><div id="admin-kyc-queue">Loading KYC submissions…</div></div><div class="admin-section-heading"><h3>Partner application queue</h3><span>APPROVAL ISSUES REFERRAL CODE</span></div><div class="client-panel"><div id="admin-partner-queue">Loading partner applications…</div></div><section class="client-panel" id="admin-ib-management"><div class="admin-section-heading"><h3>IB Management & Network Control</h3><span>SUPER ADMIN · LIVE CONTROL DESK</span></div><p>Manage every registered IB and Master IB from this page. Promote or downgrade partner roles, manage tiers and access, review wallet balances, adjust IB wallets with an audit note, and process payout requests.</p><div class="admin-section-heading"><h3>Master IB assignment</h3><span>INSTANT ROLE CONTROL</span></div><form id="admin-ib-role-form" class="client-form"><label>IB partner User ID<input name="partner_user_id" required placeholder="Paste IB partner UUID"></label><label>Partner role<select name="ib_role"><option value="master">Master IB — independent network root</option><option value="normal">Normal IB</option></select></label><button class="portal-primary" type="submit">Apply IB role</button><div data-page-message role="status" aria-live="polite"></div></form><div class="admin-section-heading"><h3>Commission & tier settings</h3><span>USD PER CLOSED REAL LOT</span></div><div id="admin-ib-rates">Loading IB commission tiers…</div><div class="admin-section-heading"><h3>All IBs & Master IBs</h3><span>ROLE · REFERRALS · WALLET · PERFORMANCE</span></div><div id="admin-ib-partners">Loading complete IB register…</div><div class="admin-section-heading"><h3>Admin IB wallet adjustment</h3><span>AUDITED CREDIT / DEBIT</span></div><form id="admin-ib-adjust-form" class="client-form"><label>Partner User ID<input name="partner_user_id" required placeholder="IB partner UUID"></label><div class="form-two"><label>Direction<select name="direction"><option value="credit">Credit wallet</option><option value="debit">Debit wallet</option></select></label><label>Amount USD<input name="amount" type="number" min="0.01" step="0.01" required></label></div><label>Audit note<textarea name="note" rows="2" minlength="4" maxlength="500" required placeholder="Reason for wallet adjustment"></textarea></label><button class="portal-primary" type="submit">Save wallet adjustment</button><div data-page-message role="status" aria-live="polite"></div></form><div class="admin-section-heading"><h3>IB payout requests</h3><span>FINANCE REVIEW</span></div><div id="admin-ib-payouts">Loading IB payout requests…</div></section><div class="admin-section-heading"><h3>Customer Support Desk</h3><span>ADMIN REPLY · STATUS CONTROL</span></div><div class="client-panel"><button type="button" class="portal-primary" data-support-queue-refresh>Refresh support tickets</button><div id="admin-support-queue">Loading support tickets…</div></div><div class="admin-section-heading"><h3>Legacy manual commission statement records</h3><span>REVIEW ONLY · ADMIN</span></div><div class="client-panel"><p>Legacy statement entries are retained for reconciliation. Use the IB Control Desk wallet adjustment for manual wallet credits or debits; automatic B-Book rebates are credited by the trade-close hook.</p><form id="admin-commission-form" class="client-form"><label>Approved partner user ID<input name="partner_user_id" required placeholder="Partner user UUID"></label><label>Referred client user ID (optional)<input name="referred_user_id" placeholder="Referred client UUID"></label><div class="form-two"><label>Verified lots<input name="verified_lots" type="number" min="0" step="0.01" value="0" required></label><label>Commission (USD)<input name="commission_usd" type="number" min="0.01" step="0.01" required></label></div><label>Broker statement / source reference<input name="source_reference" maxlength="160" required></label><label>Admin note<textarea name="admin_note" rows="2" maxlength="1000"></textarea></label><button class="portal-primary" type="submit">Record commission</button><div data-page-message></div></form><div id="admin-commission-ledger">Loading commission ledger…</div></div><div class="admin-section-heading"><h3>Legacy Demo Account Monitor</h3><span>ADMIN ONLY · SIMULATED ACCOUNT STATE</span></div><div class="client-panel"><p>Review each customer’s demo balance, open positions, floating P/L snapshot and closed trade history. Legacy demo records; new DEMO fills are managed by the BigBulls paper ledger.</p><div id="admin-demo-accounts">Loading demo accounts…</div></div><div class="admin-section-heading"><h3>Other platform controls</h3><span>BACKEND PHASE</span></div><div class="admin-control-grid"><article><b>Echo System licensing</b><p>Manual TXID review, license issuance and private ZIP delivery are connected. Admin must verify payment before approval.</p><span>MANUAL REVIEW ACTIVE</span></article><article><b>KYC review centre</b><p>Private document storage and Admin review/status updates are connected.</p><span>CONNECTED</span></article><article><b>IB / Partner operations</b><p>Referral attribution is active. Verified lot-based commissions and payouts still require broker-side data integration.</p><span>BROKER DATA REQUIRED</span></article><article><b>Website theme & content</b><p>Public site layout and brand theme are version-controlled in the GitHub repository.</p><span>GITHUB CONTROLLED</span></article></div>' : '<div class="notice error">Admin access restricted.</div>';
 if(p==="support")return '<div class="page-intro"><span class="free-tag">CLIENT CARE</span><h3>Customer Support</h3><p>Send a secure support ticket and follow replies from the BIGBULLS team.</p></div><div class="client-panel"><form id="support-ticket-form" class="client-form"><label>Subject<input name="subject" maxlength="160" required placeholder="How can we help?"></label><label>Category<select name="category"><option value="account">Account</option><option value="payments">Payments & wallet</option><option value="trading">Trading</option><option value="verification">KYC / verification</option><option value="technical">Technical issue</option><option value="other">Other</option></select></label><label>Message<textarea name="message" rows="5" minlength="10" maxlength="5000" required placeholder="Describe the issue and include any relevant reference number."></textarea></label><button class="portal-primary" type="submit">Submit support ticket</button><div data-page-message role="status" aria-live="polite"></div></form></div><section class="client-panel"><h3>Your support tickets</h3><div id="client-support-tickets">Loading your tickets…</div></section>';
 return '<div class="client-panel">Page not found.</div>';
}

async function renderMainWalletWithdrawal(){
 const box=document.getElementById("wallet-content");if(!box||!sb||!user)return;
 box.innerHTML='<span class="free-tag">MAIN WALLET · PAYOUT</span><h3>Withdraw from Main Wallet</h3><p>Requests are verified by email OTP and paid manually by Admin after review.</p>'+cashierBuildMarker()+'<div class="notice" id="bb-main-wallet-withdraw-balance">Loading available balance…</div><div id="bb-main-wallet-withdraw-form-state">Loading payment methods…</div>';
 const [wallet,rails,holds]=await Promise.all([sb.rpc("ensure_client_wallet"),sb.from("cashier_methods").select("id,method_key,display_name,category,asset,network,logo_url,fallback_icon,is_enabled,coming_soon,sort_order").order("sort_order").order("display_name"),sb.from("wallet_transactions").select("amount_usd").eq("user_id",user.id).is("account_id",null).eq("kind","withdrawal").in("status",["pending","otp_pending","processing"])]);
 const status=document.getElementById("bb-main-wallet-withdraw-form-state");if(!status)return;
 if(wallet.error||rails.error||holds.error){status.innerHTML='<div class="notice">Wallet withdrawal setup unavailable: '+esc(wallet.error?.message||rails.error?.message||holds.error?.message||"Please retry.")+'</div>';return;}
 const available=Math.max(0,Number(wallet.data||0)-(holds.data||[]).reduce((n,x)=>n+Number(x.amount_usd||0),0));
 const balance=document.getElementById("bb-main-wallet-withdraw-balance");if(balance)balance.textContent="Available Main Wallet balance: $"+available.toFixed(2);
 mountCashierRegistryPicker(status,rails.data||[],m=>{
  status.innerHTML='<div class="bb-main-wallet-selected-method" style="border:1px solid #dbe5f2;border-radius:14px;padding:14px;background:#fff"><p><b>'+esc(m.display_name)+'</b> · '+esc(m.asset||"USD")+' / '+esc(m.network||m.category)+'</p><form id="bb-main-wallet-withdrawal-form" class="client-form"><input type="hidden" name="method_id" value="'+esc(m.id)+'"><label>Withdrawal amount (USD)<input name="amount_usd" type="number" min="1" max="'+available.toFixed(2)+'" step=".01" required></label><label>Amount in '+esc(m.asset||"crypto")+'<input name="amount_crypto" type="number" min="0.00000001" step="any" required></label><label>Receiving address / account details<input name="destination_address" minlength="5" maxlength="220" required></label><button class="portal-primary" type="submit">Continue to email OTP</button><div data-page-message role="status" aria-live="polite"></div></form></div>';
 });
}
async function renderWalletTransfer(){
 const box=document.getElementById("wallet-content");if(!box||!sb||!user)return;
 box.innerHTML='<span class="free-tag">FINANCE HUB</span><h3>Instant internal transfer</h3><p>Move USD instantly between your Main Wallet and your own active Real trading accounts. No Admin approval is needed for internal movements.</p><div id="wallet-transfer-form-state">Loading secure wallet and accounts…</div>';
 const results=await Promise.all([sb.rpc("ensure_client_wallet"),sb.from("kyc_submissions").select("status").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1).maybeSingle(),sb.from("trading_accounts").select("id,account_number,display_name,account_type,currency,account_mode,balance,status,archived_at,deleted_at").eq("user_id",user.id).eq("status","approved").eq("currency","USD").eq("account_mode","real").is("archived_at",null).is("deleted_at",null).order("created_at")]);
 const walletBalance=results[0].data,walletError=results[0].error,kyc=results[1].data,kycError=results[1].error,accounts=results[2].data,accountError=results[2].error;
 const state=document.getElementById("wallet-transfer-form-state");if(!state)return;
 if(walletError||accountError||kycError){state.innerHTML='<div class="notice">Wallet data could not be loaded. '+esc(walletError?.message||accountError?.message||kycError?.message||"Please retry.")+'</div>';return;}
 const balance=Number(walletBalance||0),rows=accounts||[];
 if(kyc?.status!=="approved"&&!isAdmin()){state.innerHTML='<div class="notice">Complete KYC and wait for Admin approval to unlock internal fund transfers. Your wallet remains viewable.</div>';return;}
 const walletOption='<option value="wallet">Main USD Wallet · $'+balance.toFixed(2)+'</option>';
 const accountValue=a=>'account|'+a.id;
 const accountOption=a=>'<option value="'+esc(accountValue(a))+'">'+esc(a.display_name||a.account_type||"Trading account")+' · #'+esc(a.account_number||"—")+' · $'+Number(a.balance||0).toFixed(2)+'</option>';
 state.innerHTML='<form id="transfer-form" class="client-form"><label>From<select name="from_account" required>'+walletOption+rows.map(accountOption).join("")+'</select></label><label>To<select name="to_account" required></select></label><div class="bb-transfer-quick"><span>Quick amount</span><button type="button" data-transfer-percent="25">25%</button><button type="button" data-transfer-percent="50">50%</button><button type="button" data-transfer-percent="100">MAX</button></div><label>Transfer amount (USD)<input name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00"></label><small id="bb-transfer-available">Available: $'+balance.toFixed(2)+'</small><button class="portal-primary" type="submit">Confirm Instant Transfer</button><div data-page-message role="status" aria-live="polite"></div></form><div class="notice">Transfers are processed atomically. Both balances and the audit ledger update together. Real USD accounts only; Demo/paper balances stay separate.</div>';
 const form=state.querySelector("#transfer-form"),from=form.elements.from_account,to=form.elements.to_account,amount=form.elements.amount,available=state.querySelector("#bb-transfer-available");
 const parsed=v=>v==="wallet"?{type:"wallet",id:null}:{type:"account",id:v.split("|")[1]};
 const getBalance=v=>v==="wallet"?balance:Number(rows.find(a=>a.id===v.split("|")[1])?.balance||0);
 const update=()=>{const src=parsed(from.value),max=getBalance(from.value),dests=src.type==="wallet"?rows.map(accountOption).join(""):walletOption+rows.filter(a=>a.id!==src.id).map(accountOption).join("");to.innerHTML=dests||'<option value="">No eligible destination</option>';amount.max=String(max);available.textContent="Available: $"+max.toFixed(2);};
 from.addEventListener("change",update);update();
 state.querySelectorAll("[data-transfer-percent]").forEach(btn=>btn.addEventListener("click",()=>{amount.value=(getBalance(from.value)*Number(btn.dataset.transferPercent)/100).toFixed(2);}));
}
async function refreshPaperTerminal(forceQuotes=false){
 const host=document.getElementById("bb-paper-trades");if(!host||!sb||!user)return;
 const status=document.getElementById("bb-paper-status"),message=document.getElementById("bb-paper-message");
 try{
  const result=await sb.functions.invoke("paper-execution",{body:{action:"refresh",account_mode:"demo"}});
  if(result.error||result.data?.error)throw new Error(result.data?.error||result.error?.message||"Paper engine unavailable.");
  const data=result.data||{},ledger=data.ledger||{},trades=Array.isArray(data.trades)?data.trades:[];
  const open=trades.filter(x=>x.status==="OPEN");
  const floating=open.reduce((n,x)=>n+Number(x.unrealized_pnl||0),0);
  const balance=Number(ledger.virtual_balance||0),equity=balance+floating;
  const summary=document.getElementById("bb-paper-account-summary");
  if(summary)summary.textContent="Virtual balance $"+balance.toFixed(2)+" · Equity $"+equity.toFixed(2)+" · Floating P/L "+(floating>=0?"+":"")+"$"+floating.toFixed(2)+" · Daily realized $"+Number(ledger.daily_realized||0).toFixed(2);
  if(status)status.textContent="PAPER ENGINE ONLINE · "+open.length+" OPEN";
  host.innerHTML=trades.length?trades.map(t=>'<tr><td><b>'+esc(t.symbol)+'</b></td><td>'+esc(t.side)+'</td><td>'+Number(t.quantity||0).toFixed(2)+'</td><td>'+Number(t.entry_price||0).toFixed(5)+'</td><td>'+Number(t.mark_price||t.entry_price||0).toFixed(5)+'</td><td style="color:'+(Number(t.status==="OPEN"?t.unrealized_pnl:t.realized_pnl)>=0?"#047857":"#b91c1c")+'">'+(t.status==="OPEN"?Number(t.unrealized_pnl||0):Number(t.realized_pnl||0)).toFixed(2)+'</td><td>'+Number(t.stop_loss||0).toFixed(5)+' / '+(t.take_profit==null?"—":Number(t.take_profit).toFixed(5))+'</td><td>'+(t.status==="OPEN"?'<button type="button" data-paper-close="'+esc(t.id)+'" style="padding:6px 9px;border-radius:7px;background:#fee2e2;color:#991b1b">Close</button>':esc(t.status))+'</td></tr>').join(""):'<tr><td colspan="8">No trades yet. Use the order ticket to open your first simulated position.</td></tr>';
  if(message){message.className="bb-paper-muted";message.dataset.kind="";message.textContent="Last synced "+new Date(data.generated_at||Date.now()).toLocaleTimeString()+" · Quotes are indicative and may be delayed by provider limits."; }
  const now=Date.now();
  if(forceQuotes||!window.__bbQuotesUpdatedAt||now-window.__bbQuotesUpdatedAt>55000){
   const q=await sb.functions.invoke("market-data",{body:{}});
   const grid=document.getElementById("bb-live-quotes");
   if(grid){
    if(q.error||q.data?.error){grid.innerHTML='<div class="bb-paper-quote">Twelve Data unavailable: '+esc(q.data?.error||q.error?.message||"Provider error")+'</div>';}
    else{
     const names={"EUR/USD":"EURUSD","GBP/USD":"GBPUSD","USD/JPY":"USDJPY","XAU/USD":"XAUUSD","NDX":"NASDAQ 100"};
     grid.innerHTML=(q.data?.quotes||[]).map(x=>'<div class="bb-paper-quote"><small>'+esc(names[x.symbol]||x.symbol)+' · TWELVE DATA</small><b>'+(Number.isFinite(Number(x.close))?Number(x.close).toLocaleString("en-US",{maximumFractionDigits:5}):"—")+'</b><small style="color:'+(Number(x.percent_change)>=0?"#047857":"#b91c1c")+'">'+(x.percent_change==null?"—":Number(x.percent_change).toFixed(2)+"%")+' · '+esc(x.datetime||"Latest quote")+'</small></div>').join("")||'<div class="bb-paper-quote">No quotes returned.</div>';
     window.__bbQuotesUpdatedAt=now;
    }
   }
  }
 }catch(error){
  if(status)status.textContent="PAPER ENGINE ERROR";
  if(message){message.textContent=error.message||"Unable to load paper execution.";message.className="bb-paper-error";message.dataset.kind="error";}
  host.innerHTML='<tr><td colspan="8">Paper engine unavailable. Check the Edge Function and account settings.</td></tr>';
 }
}
function initPaperTerminalEvents(){
 if(window.__bbPaperEventsAttached)return;
 window.__bbPaperEventsAttached=true;
 document.addEventListener("submit",async function(e){
  const form=e.target;if(!(form instanceof HTMLFormElement)||form.id!=="bb-paper-order-form")return;
  e.preventDefault();
  const d=new FormData(form),side=String(e.submitter?.value||d.get("side")||"").toUpperCase();
  const symbol=String(d.get("symbol")||""),quantity=Number(d.get("quantity")),sl=Number(d.get("stop_loss")),tpRaw=String(d.get("take_profit")||"");
  const buttons=Array.from(form.querySelectorAll("button[type=submit]")),message=document.getElementById("bb-paper-message");
  if(!["BUY","SELL"].includes(side)||!(quantity>0)||!(sl>0)){if(message)message.textContent="Select BUY or SELL, a valid volume and a stop-loss price.";return;}
  buttons.forEach(b=>b.disabled=true);
  if(message){message.className="bb-paper-muted";message.dataset.kind="";message.textContent="Submitting simulated "+side+" order…";}
  try{
   const result=await sb.functions.invoke("paper-execution",{body:{action:"open",account_mode:"demo",symbol,side,quantity,stop_loss:sl,take_profit:tpRaw?Number(tpRaw):null,source:"MANUAL"}});
   if(result.error||result.data?.error)throw new Error(result.data?.error||result.error?.message||"Order rejected.");
   if(message){message.className="bb-paper-success";message.dataset.kind="success";message.textContent="Simulated "+side+" position opened at "+Number(result.data?.trade?.entry_price||result.data?.trade?.fill_price||result.data?.quote||0).toFixed(5)+". No broker order was sent.";}
   form.querySelector('[name="stop_loss"]').value="";
   form.querySelector('[name="take_profit"]').value="";
   await refreshPaperTerminal(true);
  }catch(error){if(message){message.className="bb-paper-error";message.dataset.kind="error";message.textContent=error.message||"Order could not be submitted.";}}
  finally{buttons.forEach(b=>b.disabled=false);}
 });
 document.addEventListener("click",async function(e){
  const target=e.target instanceof Element?e.target:null;if(!target)return;
  if(target.closest("[data-paper-refresh]")){await refreshPaperTerminal(true);return;}
  const close=target.closest("[data-paper-close]");if(close){
   close.disabled=true;
   const message=document.getElementById("bb-paper-message");
   try{
    const result=await sb.functions.invoke("paper-execution",{body:{action:"close",account_mode:"demo",trade_id:close.dataset.paperClose,reason:"MANUAL CLOSE"}});
    if(result.error||result.data?.error)throw new Error(result.data?.error||result.error?.message||"Close failed.");
    if(message){message.className="bb-paper-success";message.dataset.kind="success";message.textContent="Position closed and paper ledger updated.";}
    await refreshPaperTerminal(true);
   }catch(error){if(message){message.className="bb-paper-error";message.dataset.kind="error";message.textContent=error.message||"Unable to close position.";}}
   finally{close.disabled=false;}
  }
 });
 document.addEventListener("change",function(e){
  const target=e.target;if(!(target instanceof HTMLSelectElement))return;
  if(target.id==="bb-paper-symbol"){
   const map={EURUSD:"FX:EURUSD",GBPUSD:"FX:GBPUSD",USDJPY:"FX:USDJPY",XAUUSD:"OANDA:XAUUSD",BTCUSDT:"BINANCE:BTCUSDT",ETHUSDT:"BINANCE:ETHUSDT"};
   const button=document.querySelector('[data-term-symbol="'+map[target.value]+'"]');if(button)button.click();
  }
 });
}

async function loadAdminUsers(){
 const box=document.getElementById("bb-admin-user-list");if(!box||!sb||!isAdmin())return;
 const {data,error}=await sb.rpc("admin_list_users");
 if(error){box.textContent="Could not load administrator list: "+error.message;return;}
 const rows=Array.isArray(data)?data:[];
 box.innerHTML='<div class="bb-paper-table-wrap"><table class="bb-paper-table"><thead><tr><th>Email</th><th>Access</th><th>Role</th><th>Action</th></tr></thead><tbody>'+rows.map(u=>'<tr><td>'+esc(u.email)+'</td><td>'+(u.is_admin?'<b style="color:#047857">Admin</b>':'Client')+'</td><td>'+(u.is_root?'Primary owner':'Standard')+'</td><td>'+(u.is_admin&&!u.is_root&&user?.email?.toLowerCase()==="sardarjfd5403@gmail.com"?'<button type="button" class="copy-wallet" data-admin-remove="'+esc(u.email)+'">Remove admin</button>':'—')+'</td></tr>').join("")+'</tbody></table></div>';
}
async function loadPageData(){
 if(!sb||!user)return;
 if(activePage==="admin"){await loadAdminUsers();}if(activePage==="seo"){await loadSeoAdminPanel();}
 if(activePage==="terminal"){initPaperTerminalEvents();await refreshPaperTerminal();if(!window.__bbPaperRefreshTimer)window.__bbPaperRefreshTimer=setInterval(()=>{if(activePage==="terminal")refreshPaperTerminal();},15000);return;}
 if(activePage==="economic-calendar"){
  const box=document.getElementById("bb-calendar-events");if(!box)return;
  const status=document.getElementById("bb-calendar-status");if(status)status.textContent="Refreshing live event feed…";
  const {data,error}=await sb.functions.invoke("economic-calendar",{body:{}});
  if(error||!data||data.error){if(status)status.textContent="Calendar feed unavailable";box.innerHTML='<div class="notice error">'+esc(error?.message||data?.error||"Calendar provider unavailable")+'</div>';return;}
  calendarEvents=Array.isArray(data.events)?data.events:[];
  if(status)status.textContent=calendarEvents.length+" events · Updated "+new Date(data.generated_at||Date.now()).toLocaleString();
  const flagByCurrency={USD:["🇺🇸","United States"],EUR:["🇪🇺","Eurozone"],GBP:["🇬🇧","United Kingdom"],JPY:["🇯🇵","Japan"],AUD:["🇦🇺","Australia"],NZD:["🇳🇿","New Zealand"],CAD:["🇨🇦","Canada"],CHF:["🇨🇭","Switzerland"],CNY:["🇨🇳","China"]};
  const renderCalendar=()=>{
   const impact=document.getElementById("bb-calendar-impact")?.value||"all",currency=document.getElementById("bb-calendar-currency")?.value||"ALL",range=document.getElementById("bb-calendar-range")?.value||"week";
   const now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate()),tomorrow=new Date(today.getTime()+86400000),weekEnd=new Date(today.getTime()+7*86400000),oneMonth=new Date(today),threeMonths=new Date(today),fiveMonthsBack=new Date(today);
   oneMonth.setMonth(oneMonth.getMonth()+1);threeMonths.setMonth(threeMonths.getMonth()+3);fiveMonthsBack.setMonth(fiveMonthsBack.getMonth()-5);
   const rows=calendarEvents.filter(e=>{const t=new Date(Number(e.timestamp)*1000),level=String(e.impact||"low").toLowerCase();const inRange=range==="today"?t>=today&&t<tomorrow:range==="tomorrow"?t>=tomorrow&&t<new Date(tomorrow.getTime()+86400000):range==="week"?t>=today&&t<weekEnd:range==="month"?t>=today&&t<oneMonth:range==="quarter"?t>=today&&t<threeMonths:range==="history"?t>=fiveMonthsBack&&t<today:t>=today&&t<weekEnd;return inRange&&(impact==="all"||level===impact)&&(currency==="ALL"||String(e.currency).toUpperCase()===currency);}).sort((x,y)=>Number(x.timestamp)-Number(y.timestamp));
   box.innerHTML=rows.length?rows.map((e,index)=>{
    const code=String(e.currency||"").toUpperCase(),country=flagByCurrency[code]||["🌐","International"],level=["high","medium","low","holiday"].includes(String(e.impact).toLowerCase())?String(e.impact).toLowerCase():"low",date=new Date(Number(e.timestamp)*1000),when=date.toLocaleString(undefined,{weekday:"short",month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit"}),tz=Intl.DateTimeFormat().resolvedOptions().timeZone||"Local time";
    return '<article class="bb-cal-event bb-cal-'+esc(level)+'"><span class="bb-cal-number">'+(index+1)+'</span><div class="bb-cal-event-top"><div class="bb-cal-country"><span class="bb-cal-flag" aria-label="'+esc(country[1])+'">'+country[0]+'</span><span><b>'+esc(code)+'</b><small>'+esc(country[1])+'</small></span></div><span class="bb-cal-impact bb-cal-impact-'+esc(level)+'">'+(level==="high"?"HIGH IMPACT":level==="medium"?"MEDIUM IMPACT":level==="holiday"?"HOLIDAY":"LOW IMPACT")+'</span></div><h4>'+esc(e.title)+'</h4><div class="bb-cal-meta"><span>◷ '+esc(when)+'</span><span>⌖ '+esc(tz)+'</span></div><div class="bb-cal-bottom"><div class="bb-cal-countdown-wrap"><small>'+(Number(e.timestamp)*1000>Date.now()?"TIME UNTIL RELEASE":"EVENT STATUS")+'</small><b class="bb-cal-countdown" data-ts="'+Number(e.timestamp)+'">'+(Number(e.timestamp)*1000>Date.now()?"Calculating…":"Released")+'</b></div><span class="bb-cal-release-status">'+esc(e.status||(Number(e.timestamp)*1000>Date.now()?"Scheduled":"Released"))+'</span><div class="bb-cal-values"><span><small>PREVIOUS</small><b>'+esc(e.previous||"—")+'</b></span><span><small>FORECAST</small><b>'+esc(e.forecast||"—")+'</b></span><span><small>ACTUAL</small><b>'+esc(e.actual||"—")+'</b></span></div></div><details class="bb-cal-details"><summary>More details <span>＋</span></summary><div class="bb-cal-detail-grid"><div><small>Currency / Region</small><b>'+esc(code)+' · '+esc(country[1])+'</b></div><div><small>Impact level</small><b>'+esc(level.toUpperCase())+'</b></div><div><small>Event date & time</small><b>'+esc(when)+'</b></div><div><small>Release period</small><b>'+esc(e.period||"Not provided")+'</b></div><div><small>Confidence</small><b>'+esc(e.confidence||"Not provided")+'</b></div><div><small>Release status</small><b>'+esc(e.status||"Scheduled")+'</b></div><div><small>Previous</small><b>'+esc(e.previous||"Not released")+'</b></div><div><small>Forecast</small><b>'+esc(e.forecast||"Not provided")+'</b></div><div><small>Actual</small><b>'+esc(e.actual||"Pending")+'</b></div></div><p class="bb-cal-detail-note">Values and event information are shown as supplied by the calendar feed. Market reaction can differ from expectations.</p></details></article>';
   }).join(""):'<div class="empty-state">No events match these filters. Try another date, currency or impact level.</div>';
   updateCalendarCountdowns();
  };
  const updateCalendarCountdowns=()=>{document.querySelectorAll(".bb-cal-countdown[data-ts]").forEach(node=>{const ms=Number(node.dataset.ts)*1000-Date.now();if(ms<=0){node.textContent="Released";return;}const total=Math.floor(ms/1000),days=Math.floor(total/86400),hours=Math.floor(total%86400/3600),minutes=Math.floor(total%3600/60),seconds=total%60;node.textContent=(days?days+"d ":"")+(hours?hours+"h ":"")+(minutes?minutes+"m ":"")+seconds+"s";});};
  ["bb-calendar-impact","bb-calendar-currency","bb-calendar-range"].forEach(id=>{const el=document.getElementById(id);if(el)el.onchange=renderCalendar;});
  const refresh=document.getElementById("bb-calendar-refresh");if(refresh)refresh.onclick=()=>loadPageData();
  renderCalendar();
  if(calendarRefreshTimer)clearInterval(calendarRefreshTimer);
  calendarRefreshTimer=setInterval(()=>{if(activePage==="economic-calendar"&&document.getElementById("bb-calendar-events"))loadPageData();},15*60*1000);
  if(window.__bbCalendarCountdownTimer)clearInterval(window.__bbCalendarCountdownTimer);
  window.__bbCalendarCountdownTimer=setInterval(()=>{if(activePage==="economic-calendar")updateCalendarCountdowns();},1000);
  return;
 }
 if(activePage==="wallet"){
  const picker=document.getElementById("crypto-wallet-picker");
  if(picker){
   const {data:registry,error}=await sb.from("cashier_methods").select("id,method_key,display_name,category,asset,network,admin_deposit_address,admin_account_title,admin_iban_or_handle,qr_payload,logo_url,fallback_icon,instructions,min_amount_usd,max_amount_usd,is_enabled,coming_soon,sort_order").order("sort_order").order("display_name");
   if(error){picker.textContent="Cashier registry unavailable: "+error.message;return;}
   const methods=(registry||[]).map(m=>({...m,address:m.admin_deposit_address||m.admin_iban_or_handle||"",label:m.display_name,method_type:m.category==="crypto"?"crypto":m.category==="card"?"card":"fiat"}));
   window.__bbMainWalletCashierMethods=methods;
   picker.innerHTML='<div>'+cashierBuildMarker()+'<h3>Deposit to Main Wallet</h3><div id="bb-main-wallet-method-picker"></div><div id="bb-main-wallet-deposit-detail"></div></div>';
   mountCashierRegistryPicker(picker.querySelector("#bb-main-wallet-method-picker"),methods,m=>{
    const detail=picker.querySelector("#bb-main-wallet-deposit-detail"),address=String(m.address||"").trim(),qrPayload=String(m.qr_payload||address).trim();
    detail.innerHTML='<section style="border:1px solid #dbe5f2;border-radius:14px;padding:14px;background:#fff"><div style="display:flex;align-items:center;gap:10px"><img src="'+esc(m.logo_url||m.fallback_icon||"/icons/payment-generic.svg")+'" alt="" style="width:36px;height:36px;object-fit:contain" onerror="this.onerror=null;this.src=\'/icons/payment-generic.svg\'"><b>'+esc(m.display_name)+'</b><span style="margin-left:auto;color:#08784e;font-weight:800;font-size:10px">LIVE</span></div>'+(address?'<div style="display:flex;gap:12px;align-items:center;margin:12px 0"><div class="deposit-qr" data-main-wallet-qr></div><code style="overflow-wrap:anywhere">'+esc(address)+'</code><button type="button" data-copy-address="'+esc(address)+'">Copy</button></div>':'<p class="notice">Admin receiving address is not configured.</p>')+(m.instructions?'<p>'+esc(m.instructions)+'</p>':'')+'<form id="wallet-form" class="client-form"><input type="hidden" name="kind" value="deposit"><input type="hidden" name="wallet_id" value="'+esc(m.id)+'"><label>Amount (USD)<input name="amount_usd" type="number" min="'+esc(m.min_amount_usd||1)+'" '+(m.max_amount_usd!=null?'max="'+esc(m.max_amount_usd)+'"':'')+' step=".01" required></label><label>Amount in '+esc(m.asset||"crypto")+'<input name="amount_crypto" type="number" min=".00000001" step="any" required></label><label>Blockchain TXID<input name="tx_hash" minlength="11" required></label><button class="portal-primary" type="submit">Submit deposit for Admin verification</button><div data-page-message role="status" aria-live="polite"></div></form></section>';
    const qr=detail.querySelector("[data-main-wallet-qr]");if(qr&&qrPayload)renderDepositQr(qr,qrPayload);
   });
  }
  const {data:mainWalletBalance,error:walletBalanceError}=await sb.rpc("ensure_client_wallet");
  if(walletBalanceError)console.error("Main wallet balance query failed:",walletBalanceError);
  const walletTotal=Number(mainWalletBalance||0);
  const statValue=document.getElementById("bb-main-wallet-balance");if(statValue)statValue.textContent="$"+walletTotal.toFixed(2);
  const headerBalance=document.getElementById("header-wallet-balance");if(headerBalance)headerBalance.textContent="$"+walletTotal.toFixed(2);
  const {data:history}=await sb.from("wallet_transactions").select("id,kind,asset,network,amount_usd,status,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(8);
  const content=document.getElementById("wallet-content");
  if(content&&history){let box=content.querySelector(".wallet-history");if(box)box.remove();box=document.createElement("div");box.className="wallet-history";box.innerHTML="<h3>Recent wallet activity</h3>"+(history.length?history.map(x=>'<div class="admin-row"><span>'+esc(x.kind)+' · '+esc(x.asset)+' / '+esc(x.network)+'</span><b>
 
async function loadSeoAdminPanel(){
 const root=document.getElementById("bb-seo-admin-panel");if(!root||!sb||!user||!isAdmin())return;
 const invoke=async(action,payload)=>{const r=await sb.functions.invoke("seo-admin",{body:Object.assign({action},payload||{})});if(r.error)throw r.error;if(r.data&&r.data.error)throw new Error(r.data.error);return r.data;};
 const status=root.querySelector("#bb-seo-status");
 try{
  const d=await invoke("dashboard"),seo=d.seo||{},settings=seo.settings||{},traffic=d.traffic||{},clients=d.clients||{},finance=d.finance||{},trading=d.trading||{};
  status.textContent="Verified database snapshot · "+new Date(d.generated_at).toLocaleString()+" · "+d.note;
  const metrics=[["Page views · 24h",traffic.page_views_24h],["Page views · 7d",traffic.page_views_7d],["Page views · 30d",traffic.page_views_30d],["Unique sessions · 30d",traffic.unique_sessions_30d],["Clicks · 30d",traffic.clicks_30d],["New clients · 24h",clients.registrations_24h],["Deposits · 24h",finance.deposit_requests_24h],["Withdrawals · 24h",finance.withdrawal_requests_24h],["Pending orders · 24h",trading.pending_orders_24h],["Filled orders · 24h",trading.filled_orders_24h],["Open positions",trading.active_positions]];
  root.querySelector("#bb-seo-metrics").innerHTML=metrics.map(x=>'<div class="bb-seo-metric"><small>'+esc(x[0])+'</small><b>'+Number(x[1]||0).toLocaleString()+'</b></div>').join("");
  root.querySelector("#bb-seo-top-pages").innerHTML=(traffic.top_pages_30d||[]).map(p=>'<div class="admin-row"><span>'+esc(p.path)+'</span><b>'+Number(p.views||0).toLocaleString()+' views</b></div>').join("")||'<p class="fine">No page-view events recorded yet. Tracking starts when this site branch is deployed.</p>';
  const healthChart=root.querySelector("#bb-seo-health-chart");if(healthChart){const rows=(seo.pages||[]).slice().sort((a,b)=>Number(b.seo_score||0)-Number(a.seo_score||0));healthChart.innerHTML=rows.length?rows.map(p=>'<div class="bb-seo-bar-row"><span title="'+esc(p.path)+'">'+esc(p.path)+'</span><div class="bb-seo-bar-track"><i style="width:'+Math.max(0,Math.min(100,Number(p.seo_score||0)))+'%"></i></div><b>'+Number(p.seo_score||0)+'/100</b></div>').join(""):'<p class="fine">Run the first 5-minute audit to populate page scores.</p>';}
  const integrations=d.integrations||{};
  const gsc=d.search_console||{};
  root.querySelector("#bb-gsc-summary").innerHTML=[
   ["Clicks · 28 days",gsc.clicks_28d||0],
   ["Impressions · 28 days",gsc.impressions_28d||0],
   ["CTR · 28 days",(Number(gsc.ctr_28d||0)*100).toFixed(2)+"%"],
   ["Average position",gsc.average_position_28d==null?"—":Number(gsc.average_position_28d).toFixed(1)]
  ].map(x=>'<div class="bb-seo-metric"><small>'+esc(x[0])+'</small><b>'+esc(x[1])+'</b></div>').join("");
  root.querySelector("#bb-gsc-queries").innerHTML=(gsc.top_queries||[]).slice(0,8).map(q=>'<div class="admin-row"><span>'+esc(q.dimension_value)+'</span><b>'+Number(q.clicks||0).toLocaleString()+' clicks · '+Number(q.impressions||0).toLocaleString()+' impressions · pos '+Number(q.average_position||0).toFixed(1)+'</b></div>').join("")||'<p class="fine">No Google search data stored yet. Add the service-account secret, grant property access, then sync.</p>';
  const chart=root.querySelector("#bb-gsc-chart");if(chart){const rows=(gsc.top_queries||[]).slice(0,6),max=Math.max(1,...rows.map(x=>Number(x.impressions||0)));chart.innerHTML=rows.length?rows.map(x=>'<div class="bb-seo-bar-row"><span title="'+esc(x.dimension_value)+'">'+esc(String(x.dimension_value).slice(0,22))+'</span><div class="bb-seo-bar-track"><i style="width:'+Math.max(2,Number(x.impressions||0)/max*100)+'%"></i></div><b>'+Number(x.clicks||0).toLocaleString()+' clicks</b></div>').join(""):'<p class="fine">No Search Console query data yet. Sync Google Search Console.</p>';}
  status.textContent+=" · AI provider: "+(integrations.gemini_model_configured?"Gemini key configured":"Gemini key missing")+" · Search Console property: "+(integrations.search_console_connected?"marked connected":"not connected")+" · GSC service account: "+(integrations.google_service_account_configured?"configured":"missing")+" · Monitor: 5 min · Gemini research: quota-aware 90 min";
  root.querySelector("#bb-seo-ai-enabled").checked=settings.ai_enabled===true;
  root.querySelector("#bb-seo-ai-enabled").disabled=!integrations.gemini_model_configured;
  root.querySelector("#bb-seo-publishing-enabled").checked=settings.publishing_enabled===true;
  root.querySelector("#bb-seo-auto-publish").checked=settings.auto_publish_enabled===true;
  root.querySelector("#bb-seo-auto-publish").disabled=!integrations.gemini_model_configured;
  root.querySelector("#bb-growth-monitoring").checked=settings.growth_monitoring_enabled===true;
  root.querySelector("#bb-growth-monitoring").disabled=!integrations.gemini_model_configured;
  root.querySelector("#bb-social-drafts").checked=settings.social_drafts_enabled!==false;
  root.querySelector("#bb-social-drafts").disabled=!integrations.gemini_model_configured;
  root.querySelector("#bb-seo-max-posts").value=Number(settings.max_daily_posts||3);
  root.querySelector("#bb-seo-keywords").innerHTML=(seo.keywords||[]).map(k=>'<div class="admin-row"><span><b>'+esc(k.keyword)+'</b><small>'+esc(k.intent)+' · '+esc(k.target_path||"/")+'</small></span><em>'+esc(k.status)+'</em></div>').join("")||'<p class="fine">No tracked keywords yet. Search volume and ranking remain blank until Search Console/provider data is connected.</p>';
  root.querySelector("#bb-seo-cards").innerHTML=(seo.cards||[]).map(c=>'<div class="admin-row"><span><b>'+esc(c.title)+'</b><small>'+esc(c.slug)+' · '+esc(c.focus_keyword||"No focus keyword")+' · '+esc(c.status)+'</small></span>'+(c.status==="draft"?'<button type="button" data-seo-publish="'+esc(c.id)+'">Publish</button>':"")+'</div>').join("")||'<p class="fine">No SEO cards created yet.</p>';
  root.querySelector("#bb-seo-pages").innerHTML=(seo.pages||[]).map(p=>'<div class="admin-row"><span><b>'+esc(p.path)+'</b><small>'+esc(p.page_title||"Untitled")+' · '+esc(p.focus_keyword||"No keyword")+'</small></span><b>'+Number(p.seo_score||0)+'/100</b></div>').join("")||'<p class="fine">No page audit records yet.</p>';
  root.querySelector("#bb-seo-save-settings").onclick=async()=>{const b=root.querySelector("#bb-seo-save-settings");b.disabled=true;try{await invoke("save_settings",{ai_enabled:root.querySelector("#bb-seo-ai-enabled").checked,publishing_enabled:root.querySelector("#bb-seo-publishing-enabled").checked,auto_publish_enabled:root.querySelector("#bb-seo-auto-publish").checked,growth_monitoring_enabled:root.querySelector("#bb-growth-monitoring").checked,growth_interval_minutes:5,social_drafts_enabled:root.querySelector("#bb-social-drafts").checked,max_daily_posts:Number(root.querySelector("#bb-seo-max-posts").value||1)});status.textContent="SEO and growth settings saved.";await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-keyword-form").onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget,b=f.querySelector("button");b.disabled=true;try{await invoke("save_keyword",Object.fromEntries(new FormData(f)));f.reset();await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-generate-content").onclick=async()=>{const f=root.querySelector("#bb-seo-card-form"),b=root.querySelector("#bb-seo-generate-content");const title=f.elements.title.value.trim(),keyword=f.elements.focus_keyword.value.trim();if(!title||!keyword){status.textContent="Enter an article title and focus keyword first.";return;}b.disabled=true;status.textContent="Gemini is researching and drafting SEO content…";try{const r=await invoke("generate_seo_draft",{title,focus_keyword:keyword,page_path:f.elements.page_path.value});f.elements.slug.value=r.card.slug;f.elements.excerpt.value=r.card.excerpt;f.elements.content.value=r.card.content;status.textContent="Gemini draft created and saved. Review facts and wording before publishing.";}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-card-form").onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget,b=f.querySelector("button");b.disabled=true;try{await invoke("save_card",Object.fromEntries(new FormData(f)));f.reset();await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-page-form").onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget,b=f.querySelector("button");b.disabled=true;try{const data=Object.fromEntries(new FormData(f));data.seo_score=Number(data.seo_score||0);await invoke("save_page",data);await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelectorAll("[data-seo-publish]").forEach(b=>b.onclick=async()=>{b.disabled=true;try{await invoke("publish_card",{id:b.dataset.seoPublish});await loadSeoAdminPanel();}catch(e){status.textContent=e.message;b.disabled=false;}});
  const growthStatus=root.querySelector("#bb-growth-status");
  const refreshGrowth=async()=>{
   const response=await sb.functions.invoke("growth-engine",{body:{action:"dashboard"}});
   if(response.error)throw response.error;
   const data=response.data||{};
   const runs=data.runs||[],posts=data.posts||[];
   growthStatus.textContent=(data.settings?.growth_monitoring_enabled?"5-minute SEO checks ENABLED":"SEO checks PAUSED")+" · Last run: "+(data.settings?.last_growth_run_at?new Date(data.settings.last_growth_run_at).toLocaleString():"not run yet")+" · Latest cycle: "+(runs[0]?.status||"none");
   root.querySelector("#bb-growth-runs").innerHTML=runs.map(x=>'<div class="admin-row"><span><b>'+esc(x.status.toUpperCase())+'</b><small>'+new Date(x.started_at).toLocaleString()+' · '+esc(x.error||x.summary||"No strategy returned")+'</small></span></div>').join("")||'<p class="fine">No growth cycles recorded yet.</p>';
   root.querySelector("#bb-growth-posts").innerHTML=posts.map(x=>'<article class="admin-transaction">'+(x.banner_url?'<a href="'+esc(x.banner_url)+'" target="_blank" rel="noopener"><img src="'+esc(x.banner_url)+'" alt="Generated BIGBULLS banner" style="width:100%;max-width:520px;border-radius:12px"></a>':"")+'<b>'+esc(x.title)+'</b><p>'+esc(x.caption)+'</p><p>'+esc((x.hashtags||[]).join(" "))+'</p><small>'+esc(x.status)+' · '+new Date(x.created_at).toLocaleString()+'</small>'+(x.target_url?'<p><a href="'+esc(x.target_url)+'" target="_blank" rel="noopener">Open related article</a></p>':"")+'</article>').join("")||'<p class="fine">No AI social creatives generated yet.</p>';
  };
  try{await refreshGrowth();}catch(e){growthStatus.textContent="Growth engine unavailable: "+(e.message||String(e));}
  root.querySelector("#bb-growth-run-now").onclick=async()=>{const b=root.querySelector("#bb-growth-run-now");b.disabled=true;growthStatus.textContent="AI is checking traffic, keywords and SEO opportunities…";try{const r=await sb.functions.invoke("growth-engine",{body:{action:"run"}});if(r.error)throw r.error;if(r.data?.error)throw new Error(r.data.error);growthStatus.textContent=r.data?.skipped?"Cycle skipped: "+r.data.reason:"Growth cycle completed · "+(r.data?.strategy||"Strategy saved");await refreshGrowth();await loadSeoAdminPanel();}catch(e){growthStatus.textContent="Growth cycle failed: "+(e.message||String(e));}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-refresh").onclick=()=>loadSeoAdminPanel();
  root.querySelector("#bb-gsc-sync").onclick=async()=>{const b=root.querySelector("#bb-gsc-sync");b.disabled=true;status.textContent="Connecting to Google Search Console and importing the latest available 28-day data…";try{const r=await invoke("sync_search_console");status.textContent="Search Console sync successful · "+r.page_rows+" pages · "+r.query_rows+" queries · "+r.start_date+" to "+r.end_date;await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-run-audit").onclick=async()=>{const b=root.querySelector("#bb-seo-run-audit");b.disabled=true;status.textContent="Auditing live website pages…";try{const r=await invoke("audit_pages");status.textContent="SEO audit completed for "+r.results.length+" pages. Average score: "+Math.round(r.results.reduce((n,p)=>n+p.seo_score,0)/r.results.length)+"/100.";await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-assistant-form").onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget,b=f.querySelector("button"),out=root.querySelector("#bb-seo-assistant-answer");b.disabled=true;out.textContent="Checking recorded database facts…";try{const r=await invoke("assistant",{question:new FormData(f).get("question")});out.textContent=r.answer+(r.ai_model?"":" AI provider key is not configured; live factual snapshot is shown in the dashboard.");}catch(e){out.textContent=e.message;}finally{b.disabled=false;}};
 }catch(e){status.textContent="SEO dashboard unavailable: "+(e.message||String(e));}
}

if(activePage==="admin"&&isAdmin()){
  loadSeoAdminPanel();
  const [profiles,allAccounts,adminUsersResult]=await Promise.all([
   sb.from("profiles").select("id,full_name,email,country,phone,created_at").order("full_name"),
   sb.from("trading_accounts").select("id,user_id,account_mode,account_number,display_name,account_type,currency,balance,status,archived_at,deleted_at").is("deleted_at",null).order("created_at",{ascending:false}),
   sb.rpc("admin_list_users")
  ]);
  // Use the authenticated admin directory (auth.users) for unmasked addresses.
  // profiles.email may be privacy-masked for partner-facing dashboard compatibility.
  const adminEmailMap=new Map((adminUsersResult.data||[]).map(x=>[x.user_id,String(x.email||"").trim()]).filter(x=>x[1]));
  const {data:adminDemoLedgers,error:adminDemoLedgerError}=await sb.from("bb_paper_execution_accounts").select("account_id,user_id,virtual_balance").eq("account_mode","demo");
  const adminDemoBalanceByAccount=new Map((adminDemoLedgers||[]).map(x=>[x.account_id,Number(x.virtual_balance||0)]));
  const {data:paperAccounts,error:paperAccountsError}=await sb.from("bb_paper_accounts").select("user_id,account_state,updated_at").order("updated_at",{ascending:false});
  const {data:mt5DemoRows,error:mt5DemoError}=await sb.from("bb_mt5_demo_accounts").select("account_id,user_id,account_state,updated_at").order("updated_at",{ascending:false});
  const {data:commissionRows,error:commissionRowsError}=await sb.from("partner_commission_ledger").select("*").order("created_at",{ascending:false}).limit(100);
  const [ibAppsResult,ibWalletsResult,ibRefsResult,ibRatesResult,ibPayoutsResult]=await Promise.all([
   sb.from("partner_applications").select("user_id,partner_type,status,referral_code,tier,ib_role,created_at,reviewed_at").order("created_at",{ascending:false}),
   sb.from("partner_wallet_accounts").select("partner_user_id,available_balance,total_earned,total_paid,total_transferred"),
   sb.rpc("admin_list_partner_referrals"),
   sb.from("partner_commission_rates").select("tier,commission_per_lot,enabled,updated_at").order("tier"),
   sb.from("partner_payout_requests").select("*").order("created_at",{ascending:false}).limit(100)
  ]);
  const ibApps=ibAppsResult.data||[],ibWallets=ibWalletsResult.data||[],ibRefs=ibRefsResult.data||[],ibRates=ibRatesResult.data||[],ibPayouts=ibPayoutsResult.data||[];
  const clientBox=document.getElementById("admin-client-accounts");
  if(clientBox){
   let dossierPanel=document.getElementById("bb-client-dossier-panel");
   if(!dossierPanel){dossierPanel=document.createElement("section");dossierPanel.id="bb-client-dossier-panel";dossierPanel.className="admin-client-block";clientBox.parentElement.insertBefore(dossierPanel,clientBox);}
   dossierPanel.innerHTML='<div class="bb-exec-admin-head"><div><small>PRIVATE CLIENT RECORDS</small><h3>Client Dossier / Digital File</h3><p>Search by Client File ID or Trading Account Number.</p></div><span class="bb-exec-status ready">ADMIN ONLY</span></div><div class="bb-dossier-search"><input id="bb-dossier-lookup" inputmode="numeric" placeholder="Enter Client File ID / Account Number"><button type="button" id="bb-dossier-open" class="bb-exec-halt">Open Client File</button></div><div id="bb-dossier-result">Each registered client receives a separate backend dossier.</div>';
   const dossierButton=dossierPanel.querySelector("#bb-dossier-open");
   dossierButton.onclick=async()=>{
    const lookup=dossierPanel.querySelector("#bb-dossier-lookup").value.trim(),out=dossierPanel.querySelector("#bb-dossier-result");
    if(!lookup){out.textContent="Enter a Client File ID or Trading Account Number.";return;}
    dossierButton.disabled=true;out.textContent="Loading secure client file…";
    const response=await sb.functions.invoke("trading-gateway",{body:{action:"client_dossier",lookup}});
    dossierButton.disabled=false;
    const d=response.data;
    if(response.error||!d?.profile){out.textContent=d?.error||response.error?.message||"Client file unavailable.";return;}
    const p=d.profile;
    const section=(heading,items,render)=>'<h4>'+heading+' ('+items.length+')</h4>'+(items.length?items.map(render).join(""):'<p class="fine">No records yet.</p>');
    const row=(left,right,sub)=>'<div class="admin-row"><span><b>'+left+'</b><small>'+sub+'</small></span><b>'+right+'</b></div>';
    out.innerHTML='<div class="bb-dossier-profile"><div><small>CLIENT FILE · BB-'+esc(d.dossier?.dossier_number||"—")+'</small><h3>'+esc(p.full_name||"Client")+'</h3><p>'+esc(p.email||"")+' · '+esc(p.phone||"")+' · '+esc(p.country||"")+'</p><p>UUID: '+esc(p.id)+' · '+esc(p.status||"")+'</p></div><span class="bb-exec-status ready">'+esc(d.dossier?.folder_status||"ACTIVE")+'</span></div>'+
    section("Trading Accounts",d.accounts,x=>row("#"+esc(x.account_number)+" · "+esc((x.account_mode||"").toUpperCase()),esc(x.currency)+" "+Number(x.balance||0).toFixed(2),esc(x.account_type||"")+" · "+esc(x.status||"")))+
    section("Wallet / Deposit / Withdrawal Ledger",d.wallet_transactions,x=>row(esc(x.kind)+" · "+esc(x.asset)+" · "+esc(x.status),"$"+Number(x.amount_usd||0).toFixed(2),esc(x.tx_hash||"No TX hash")+" · "+new Date(x.created_at).toLocaleString()))+
    section("Payment Submissions",d.payment_submissions,x=>row(esc(x.status),esc(x.txid||""),new Date(x.submitted_at).toLocaleString()))+
    section("Orders",d.orders,x=>row(esc(x.symbol)+" · "+esc(x.side)+" · "+esc(x.order_type),esc(x.quantity)+" @ "+esc(x.requested_price??"Market"),esc(x.status)+" · "+new Date(x.created_at).toLocaleString()))+
    section("Positions",d.positions,x=>{const pipSize=/^(XAUUSD|XAU\/USD|GOLD)$/i.test(String(x.symbol||"").replaceAll("_",""))?0.1:null,entry=Number(x.entry_price),mark=Number(x.mark_price),side=String(x.side||"").toUpperCase(),pips=pipSize&&Number.isFinite(entry)&&Number.isFinite(mark)?((side==="BUY"||side==="LONG")?mark-entry:entry-mark)/pipSize:null;return row(esc(x.symbol)+" · "+esc(x.side)+" · "+esc(x.status),esc(x.quantity)+" · P/L "+Number(x.unrealized_pnl||x.realized_pnl||0).toFixed(2), "Opened "+new Date(x.opened_at).toLocaleString()+(pips===null?"":" · "+(pips>=0?"+":"")+pips.toFixed(0)+" pips"));})+
    section("Fills / Executions",d.fills,x=>row(esc(x.symbol)+" · "+esc(x.side),esc(x.quantity)+" @ "+esc(x.fill_price),new Date(x.filled_at).toLocaleString()))+
    section("Audit Trail",d.audit_events,x=>row(esc(x.event_type),esc(x.account_mode||""),esc(x.entity_type||"")+" · "+new Date(x.created_at).toLocaleString()));
   };
  }
  if(clientBox){
   let executionPanel=document.getElementById("bb-execution-admin-status");
   if(!executionPanel){executionPanel=document.createElement("section");executionPanel.id="bb-execution-admin-status";executionPanel.className="admin-client-block";clientBox.parentElement.insertBefore(executionPanel,clientBox);}
   const {data:executionData,error:executionError}=await sb.functions.invoke("trading-gateway",{body:{action:"admin_status"}});
   if(executionError||!executionData?.execution){executionPanel.innerHTML='<b>Execution controls unavailable</b><p>'+esc(executionError?.message||"Trading gateway is unavailable.")+'</p>';}
   else{
    const ex=executionData.execution,limits=ex.risk_limits||{},checks=Object.entries(ex.readiness||{}).map(([k,v])=>'<div class="bb-exec-check"><span>'+esc(k.replaceAll("_"," "))+'</span><b class="'+(v?"ready":"blocked")+'">'+(v?"VERIFIED":"NOT VERIFIED")+'</b></div>').join("");
    executionPanel.innerHTML='<div class="bb-exec-admin-head"><div><small>BIGBULLS SERVER CONTROL</small><h3>Execution & Risk Control</h3></div><span class="bb-exec-status '+(ex.global_halt?"blocked":"ready")+'">'+(ex.global_halt?"GLOBAL HALT ACTIVE":"SERVER ONLINE")+'</span></div><div class="bb-exec-admin-grid"><div><small>Demo engine</small><b>'+(ex.demo_enabled?"AVAILABLE":"HALTED")+'</b></div><div><small>Live execution</small><b class="blocked">'+(ex.live_effective?"ENABLED":"LOCKED")+'</b></div><div><small>Trading accounts</small><b>'+Number(executionData.totals?.accounts||0)+'</b></div><div><small>Open positions</small><b>'+Number(executionData.totals?.open_positions||0)+'</b></div><div><small>Recorded orders</small><b>'+Number(executionData.totals?.orders||0)+'</b></div></div><h4>Global risk limits</h4><div class="bb-exec-admin-grid"><div><small>Risk / trade</small><b>'+Number(limits.max_risk_per_trade_pct||1).toFixed(2)+'%</b></div><div><small>Daily loss cap</small><b>'+Number(limits.max_daily_loss_pct||3).toFixed(2)+'%</b></div><div><small>Aggregate risk</small><b>'+Number(limits.max_aggregate_risk_pct||3).toFixed(2)+'%</b></div><div><small>Max open positions</small><b>'+Number(limits.max_open_positions||5)+'</b></div><div><small>Max leverage</small><b>1:'+Number(limits.max_leverage||100)+'</b></div></div><button type="button" id="bb-exec-risk-config" class="bb-exec-halt">Configure global risk limits</button><h4>Live execution readiness</h4><div class="bb-exec-checks">'+checks+'<div class="bb-exec-check"><span>Execution adapter configured</span><b class="'+(ex.adapter_ready?"ready":"blocked")+'">'+(ex.adapter_ready?"READY":"NOT CONFIGURED")+'</b></div></div><p class="bb-exec-warning">Live execution stays locked until every verification and a real execution adapter are configured. A BIGBULLS server alone does not create external liquidity, settlement or regulatory authorization.</p><button type="button" id="bb-exec-halt-toggle" class="bb-exec-halt">'+(ex.global_halt?"Resume Demo engine":"Emergency halt all execution")+'</button>';
    const riskButton=executionPanel.querySelector("#bb-exec-risk-config");
     if(riskButton)riskButton.onclick=async()=>{
      const fields=[
       ["max_risk_per_trade_pct","Maximum risk per trade (%)",limits.max_risk_per_trade_pct||1],
       ["max_daily_loss_pct","Maximum daily loss (%)",limits.max_daily_loss_pct||3],
       ["max_aggregate_risk_pct","Maximum aggregate open risk (%)",limits.max_aggregate_risk_pct||3],
       ["max_open_positions","Maximum open positions",limits.max_open_positions||5],
       ["max_leverage","Maximum leverage (e.g. 100 for 1:100)",limits.max_leverage||100]
      ];
      const next={};
      for(const [key,label,value] of fields){const raw=await bbPrompt(label,String(value),{title:"Global risk limits"});if(raw===null)return;const parsed=Number(raw);if(!Number.isFinite(parsed)){await bbAlert("Enter a valid number for "+label+".");return;}next[key]=parsed;}
      riskButton.disabled=true;
      const result=await sb.functions.invoke("trading-gateway",{body:{action:"set_global_risk",...next}});
      if(result.error){riskButton.disabled=false;await bbAlert(result.error.message);return;}
      await loadPageData();
     };
    const haltButton=executionPanel.querySelector("#bb-exec-halt-toggle");
    if(haltButton)haltButton.onclick=async()=>{const enabled=!ex.global_halt;const reason=enabled?(await bbPrompt("Reason for emergency halt","Administrator emergency stop")||"Administrator emergency stop"):"Administrator resumed Demo execution";if(enabled&&!reason)return;haltButton.disabled=true;const result=await sb.functions.invoke("trading-gateway",{body:{action:"set_global_halt",enabled,reason}});if(result.error){haltButton.disabled=false;await bbAlert(result.error.message);return;}await loadPageData();};
   }
  }
  if(clientBox){
   if(profiles.error||allAccounts.error||adminDemoLedgerError)clientBox.textContent="Client list unavailable: "+(profiles.error||allAccounts.error||adminDemoLedgerError).message;
   else{
    const accs=allAccounts.data||[];
    clientBox.innerHTML=(profiles.data||[]).map((p,index)=>{
     const owned=accs.filter(a=>a.user_id===p.id);
     const realAccounts=owned.filter(a=>String(a.account_mode||"").toLowerCase()==="real");
     const demoAccounts=owned.filter(a=>String(a.account_mode||"").toLowerCase()==="demo");
     const accountLine=(a,isDemo)=>{
      const bal=isDemo?(adminDemoBalanceByAccount.get(a.id)??Number(a.balance||0)):Number(a.balance||0);
      const archived=!!a.archived_at;
      const status=(a.status||"").toUpperCase()+(archived?" · ARCHIVED":"");
      return '<div class="bb-admin-account-line"><div class="bb-admin-account-meta"><b>#'+esc(a.account_number||"—")+'</b><span class="bb-admin-account-mode '+(isDemo?'demo':'real')+'">'+(isDemo?'DEMO':'REAL')+'</span><small>'+esc(a.account_type||"Standard")+' · '+esc(status)+'</small></div><div class="bb-admin-account-balance"><b>'+esc(a.currency||"USD")+' '+bal.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})+'</b><button type="button" class="'+(isDemo?'bb-admin-demo-adjust':'bb-admin-real-adjust')+'" '+(isDemo?'data-admin-demo-balance="'+esc(a.id)+'" data-user-id="'+esc(p.id)+'"':'data-admin-adjust="'+esc(a.id)+'"')+'>'+(isDemo?'Set / Top-up':'Adjust balance')+'</button></div></div>';
     };
     const realHtml=realAccounts.length?realAccounts.map(a=>accountLine(a,false)).join(""):'<span class="bb-admin-no-account">No Real account</span>';
     const demoHtml=demoAccounts.length?'<div class="bb-admin-demo-list"><small>DEMO ACCOUNTS</small>'+demoAccounts.map(a=>accountLine(a,true)).join("")+'</div>':'';
     return '<tr><td class="bb-admin-serial">'+String(index+1).padStart(2,"0")+'</td><td><div class="bb-admin-client-name">'+esc(p.full_name||"Client")+'</div><small class="bb-admin-client-country">'+esc([p.country,p.phone].filter(Boolean).join(" · "))+'</small></td><td><a class="bb-admin-client-email" href="mailto:'+esc(p.email||"")+'">'+esc(p.email||"Email unavailable")+'</a></td><td><div class="bb-admin-real-list">'+realHtml+'</div>'+demoHtml+'</td></tr>';
    }).join("");
    if(!(profiles.data||[]).length)clientBox.innerHTML='<div class="bb-admin-empty">No registered clients found.</div>';
    else clientBox.innerHTML='<div class="bb-admin-client-table-wrap"><table class="bb-admin-client-table"><thead><tr><th>Serial No.</th><th>Client Name</th><th>Client Email</th><th>Real Trading Accounts &amp; Balance Adjustment</th></tr></thead><tbody>'+clientBox.innerHTML+'</tbody></table></div>';
   }
  }
  const [w,t,ac,tr,kyc,partners,productOrders,supportTickets]=await Promise.all([
   sb.from("crypto_wallets").select("*").order("asset"),
   sb.from("wallet_transactions").select("*").in("status",["pending","otp_pending","processing"]).order("created_at"),
   sb.from("trading_accounts").select("*").eq("status","pending").order("created_at"),
   sb.from("account_transfers").select("*").eq("status","pending").order("created_at"),
   sb.from("kyc_submissions").select("*").order("created_at",{ascending:false}).limit(100),
   sb.from("partner_applications").select("*").eq("status","pending").order("created_at"),
   sb.from("product_orders").select("*").eq("status","pending").order("created_at"),
   sb.from("support_tickets").select("*").order("created_at",{ascending:false}).limit(100)
  ]);
  const wl=document.getElementById("admin-wallet-list");
  if(wl)wl.innerHTML=w.error?"Wallet table not ready. Run the SQL setup first.":(w.data||[]).map(x=>'<div class="admin-row"><span><b>'+esc(x.asset)+' · '+esc(x.network)+'</b><small>'+esc(x.address)+'</small></span><button data-wallet-toggle="'+esc(x.id)+'" data-active="'+String(x.active)+'">'+(x.active?"Disable":"Enable")+'</button></div>').join("")||"No wallets configured.";
  const tl=document.getElementById("admin-transactions");
  if(tl){
   if(t.error)tl.textContent="Transaction table not ready: "+t.error.message;
   else {
    const rows=await Promise.all((t.data||[]).map(async x=>{
     const proof=x.proof_path?await sb.storage.from("payment-proofs").createSignedUrl(x.proof_path,300):null;
     const processing=x.status==="processing",otpPending=x.status==="otp_pending";
     return '<div class="admin-transaction"><b>'+esc(x.kind.toUpperCase())+' · '+esc(x.asset)+' / '+esc(x.network)+' · '+esc(x.status.toUpperCase())+'</b><small>Invoice '+esc(x.invoice_id||x.id)+' · Client '+esc(x.user_id)+' · Account '+esc(x.account_id||"—")+'</small><small>Amount $'+Number(x.amount_usd||0).toFixed(2)+' · '+esc(x.amount_crypto||"")+' · '+new Date(x.created_at).toLocaleString()+'</small><small>'+(x.kind==="withdrawal"?'Receiving address / Binance ID: ':'Deposit TXID: ')+esc(x.kind==="withdrawal"?x.destination_address:x.tx_hash||"")+'</small>'+(proof?.data?.signedUrl?'<a href="'+esc(proof.data.signedUrl)+'" target="_blank" rel="noopener">View payment proof</a>':'')+(otpPending?'<small>Awaiting client email OTP verification. Admin may reject this request while it remains unverified.</small><button data-review="'+esc(x.id)+'" data-status="rejected">Reject unverified request</button>':(processing?'<button data-complete-withdrawal="'+esc(x.id)+'">Confirm payout sent</button>':'<button data-review="'+esc(x.id)+'" data-status="approved">Approve / process</button>')+(processing?'':'<button data-review="'+esc(x.id)+'" data-status="rejected">Reject</button>'))+(x.rejection_reason?'<small>Rejection: '+esc(x.rejection_reason)+'</small>':'')+'</div>';
    }));
    tl.innerHTML=rows.join("")||"No pending wallet requests.";
   }
  }
  const po=document.getElementById("admin-product-orders");
  if(po)po.innerHTML=productOrders.error?'<div class="notice error">'+esc(productOrders.error.message)+'</div>':(productOrders.data||[]).map(o=>'<div class="admin-transaction"><b>'+esc(o.product_code)+' · $'+Number(o.amount_usd||0).toFixed(2)+'</b><small>Client '+esc(o.user_id)+' · '+new Date(o.created_at).toLocaleString()+'</small><small>Payment '+esc(o.payment_method||"")+' · TXID '+esc(o.payment_reference||"Missing")+'</small><button data-product-order-review="'+esc(o.id)+'" data-status="paid">Verify payment & issue license</button><button data-product-order-review="'+esc(o.id)+'" data-status="rejected">Reject order</button></div>').join("")||"No pending Echo System orders.";
  const kq=document.getElementById("admin-kyc-queue");
   if(kq){
    if(kyc.error)kq.innerHTML='<div class="notice error">KYC queue unavailable: '+esc(kyc.error.message)+'</div>';
    else if(!kyc.data?.length)kq.textContent="No KYC submissions have been received yet.";
    else{
     const latestByClient=new Map();
     (kyc.data||[]).forEach(function(x){if(!latestByClient.has(x.user_id))latestByClient.set(x.user_id,x);});
     const clientRows=Array.from(latestByClient.values());
     const profileById=new Map((profiles.data||[]).map(function(p){return [p.id,p];}));
     const dateText=function(value){return value?new Date(value).toLocaleString():"—";};
     const rows=await Promise.all(clientRows.map(async function(x,index){
      const profile=profileById.get(x.user_id)||{};
      const front=x.document_front_path?await sb.storage.from("kyc-documents").createSignedUrl(x.document_front_path,300):null;
      const back=x.document_back_path?await sb.storage.from("kyc-documents").createSignedUrl(x.document_back_path,300):null;
      const pending=x.status==="pending";
      const name=x.legal_name||[x.first_name,x.last_name].filter(Boolean).join(" ")||profile.full_name||"Client";
      const frontLink=front?.data?.signedUrl?'<a target="_blank" rel="noopener noreferrer" href="'+esc(front.data.signedUrl)+'">View front</a>':'<span class="bb-kyc-doc-missing">Unavailable</span>';
      const backLink=back?.data?.signedUrl?'<a target="_blank" rel="noopener noreferrer" href="'+esc(back.data.signedUrl)+'">View back</a>':(x.document_back_path?'<span class="bb-kyc-doc-missing">Unavailable</span>':'<span class="bb-kyc-doc-missing">Not supplied</span>');
      const review=pending?'<div class="bb-kyc-review-controls"><label>Rejection reasons<select multiple data-kyc-reasons><option value="document_blurry">Blurry / unreadable document</option><option value="expired_document">Expired document</option><option value="name_mismatch">Name mismatch</option><option value="photo_mismatch">Photo mismatch</option><option value="missing_back">Missing back side</option><option value="address_incomplete">Incomplete address</option><option value="dob_mismatch">Date of birth mismatch</option><option value="unsupported_document">Unsupported document</option><option value="document_tampering">Altered / damaged document</option><option value="other">Other</option></select></label><label>Admin response<textarea data-kyc-admin-note rows="2" maxlength="1000" placeholder="Optional guidance for client"></textarea></label><button data-kyc-review="'+esc(x.id)+'" data-status="approved">Approve KYC</button><button data-kyc-review="'+esc(x.id)+'" data-status="rejected">Reject KYC</button></div>':'<span class="bb-kyc-status">'+esc(String(x.status||"unknown").toUpperCase())+'</span><small class="bb-kyc-reviewed">Completed: '+(x.status==="approved"?dateText(x.reviewed_at):"—")+'</small>'+(x.admin_note?'<small>Admin: '+esc(x.admin_note)+'</small>':"");
      return '<tr><td>'+(index+1)+'</td><td><b>'+esc(name)+'</b><small>'+esc(profile.email||"")+'</small><small class="bb-kyc-id">Client ID: '+esc(x.user_id)+'</small></td><td>'+dateText(profile.created_at)+'</td><td>'+esc(x.document_type||"—")+'<small>'+esc(x.document_number||"")+'</small></td><td>'+dateText(x.created_at)+'</td><td>'+frontLink+'</td><td>'+backLink+'</td><td>'+review+'</td></tr>';
     }));
     kq.innerHTML='<style>#admin-kyc-queue .bb-kyc-table-wrap{width:100%;overflow-x:auto;border:1px solid #dce5f0;border-radius:12px;background:#fff}#admin-kyc-queue table{width:100%;min-width:1050px;border-collapse:collapse;font-size:12px}#admin-kyc-queue th{background:#edf3fb;color:#24364d;text-align:left;font-weight:700;white-space:nowrap;padding:11px 10px;border-bottom:1px solid #dce5f0}#admin-kyc-queue td{padding:12px 10px;vertical-align:top;border-bottom:1px solid #e8edf4;color:#26364a}#admin-kyc-queue tbody tr:last-child td{border-bottom:0}#admin-kyc-queue td small{display:block;color:#718096;margin-top:4px;overflow-wrap:anywhere}#admin-kyc-queue a{color:#1769d2;font-weight:700;text-decoration:underline;white-space:nowrap}#admin-kyc-queue .bb-kyc-id{max-width:180px;font-size:10px}#admin-kyc-queue .bb-kyc-doc-missing{color:#8793a3}#admin-kyc-queue .bb-kyc-status{display:inline-block;padding:3px 8px;border-radius:20px;background:#eaf1fb;font-weight:700;font-size:10px}#admin-kyc-queue .bb-kyc-review-controls{min-width:190px;display:grid;gap:7px}#admin-kyc-queue .bb-kyc-review-controls label{display:grid;gap:4px;font-size:11px;color:#53647a}#admin-kyc-queue .bb-kyc-review-controls select,#admin-kyc-queue .bb-kyc-review-controls textarea{width:100%;border:1px solid #d5deea;border-radius:7px;padding:6px;background:#fff;color:#24364d}#admin-kyc-queue .bb-kyc-review-controls button{border:0;border-radius:7px;padding:7px 9px;background:#1769d2;color:#fff;font-weight:700}#admin-kyc-queue .bb-kyc-review-controls button[data-status="rejected"]{background:#b93843}</style><div class="bb-kyc-table-wrap"><table><thead><tr><th>Serial No.</th><th>Client Name</th><th>Registration Date</th><th>KYC Document</th><th>KYC Submitted</th><th>Front Document</th><th>Back Document</th><th>Review / Completion</th></tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';
    }
   }
   const pq=document.getElementById("admin-partner-queue");
   if(pq)pq.innerHTML=partners.error?"Partner queue unavailable: "+esc(partners.error.message):(partners.data||[]).map(x=>{const applicant=(profiles.data||[]).find(p=>p.id===x.user_id)||{};return '<div class="admin-transaction"><b>'+esc(x.partner_type)+' · '+esc(x.business_name||"No business name")+'</b><small>'+esc(applicant.email||"Email unavailable")+'</small><small>'+esc(x.website_or_social||"No website")+' · Audience '+esc(x.audience_size??"—")+'</small><span>Client '+esc(x.user_id)+' · '+esc(x.experience||"")+'</span><button data-partner-review="'+esc(x.id)+'" data-status="approved">Approve partner</button><button data-partner-review="'+esc(x.id)+'" data-status="rejected">Reject</button></div>';}).join("")||"No pending partner applications.";
  const supportBox=document.getElementById("admin-support-queue");
  if(supportBox){
   if(supportTickets.error)supportBox.innerHTML='<div class="notice error">'+esc(supportTickets.error.message)+'</div>';
   else{
    const cards=await Promise.all((supportTickets.data||[]).map(async ticket=>{
     const {data:messages,error:messageError}=await sb.from("support_ticket_messages").select("id,author_role,body,created_at").eq("ticket_id",ticket.id).order("created_at",{ascending:true});
     const thread=messageError?'<div class="notice error">Conversation load failed: '+esc(messageError.message)+'</div>':(messages||[]).map(m=>'<div class="notice"><b>'+(m.author_role==="admin"?"Admin":"Client")+'</b><small>'+new Date(m.created_at).toLocaleString()+'</small><p>'+esc(m.body)+'</p></div>').join("");
     return '<article class="admin-transaction"><b>'+esc(ticket.subject)+' · '+esc(String(ticket.status).toUpperCase())+'</b><small>'+esc(ticket.category)+' · Client '+esc(ticket.user_id)+' · '+new Date(ticket.created_at).toLocaleString()+'</small><p>'+esc(ticket.message)+'</p><div class="bb-support-thread">'+thread+'</div><form class="client-form" data-admin-support-message-form="'+esc(ticket.id)+'"><label>Message client<textarea name="body" rows="3" minlength="2" maxlength="5000" required placeholder="Write a helpful response to this client…"></textarea></label><button class="portal-primary" type="submit">Send message to client</button><div data-page-message role="status" aria-live="polite"></div></form><div class="bb-support-review-actions"><button type="button" data-support-review="'+esc(ticket.id)+'" data-status="open">Reopen</button><button type="button" data-support-review="'+esc(ticket.id)+'" data-status="in_progress">In progress</button><button type="button" data-support-review="'+esc(ticket.id)+'" data-status="resolved">Resolve</button><button type="button" data-support-review="'+esc(ticket.id)+'" data-status="closed">Close</button></div></article>';
    }));
    supportBox.innerHTML=cards.join("")||'<div class="empty-state">No support tickets have been submitted.</div>';
   }
  }
  const commissionBox=document.getElementById("admin-commission-ledger");
  if(commissionBox)commissionBox.innerHTML=commissionRowsError?'<div class="notice error">'+esc(commissionRowsError.message)+'</div>':(commissionRows||[]).map(x=>'<div class="admin-transaction"><b>'+esc(x.partner_user_id)+' · $'+Number(x.commission_usd||0).toFixed(2)+' · '+esc(String(x.status).toUpperCase())+'</b><small>'+Number(x.verified_lots||0).toFixed(2)+' lots · '+esc(x.source_reference||"")+(x.referred_user_id?' · Client '+esc(x.referred_user_id):"")+'</small><small>'+esc(x.admin_note||"No admin note")+'</small>'+(x.status==="pending"?'<button data-commission-status="'+esc(x.id)+'" data-status="approved">Approve commission</button>':"")+(x.status==="approved"?'<button data-commission-status="'+esc(x.id)+'" data-status="paid">Mark as paid</button>':"")+(x.status!=="paid"&&x.status!=="rejected"?'<button data-commission-status="'+esc(x.id)+'" data-status="rejected">Reject</button>':"")+(x.paid_at?'<small>Paid '+new Date(x.paid_at).toLocaleString()+'</small>':"")+'</div>').join("")||"No commission records yet.";
  const ibRatesBox=document.getElementById("admin-ib-rates");
  if(ibRatesBox){
   if(ibRatesResult.error)ibRatesBox.innerHTML='<div class="notice error">'+esc(ibRatesResult.error.message)+'</div>';
   else ibRatesBox.innerHTML='<h4>Commission rates · USD per closed Real lot</h4>'+ibRates.map(rate=>'<div class="admin-row ib-rate-row" data-ib-rate-row="'+esc(rate.tier)+'"><span><b>'+esc(rate.tier.toUpperCase())+'</b><small>Tier commission configuration</small></span><label>USD / lot <input type="number" min="0" max="1000" step="0.01" data-ib-rate-value value="'+Number(rate.commission_per_lot||0).toFixed(2)+'"></label><label><input type="checkbox" data-ib-rate-enabled '+(rate.enabled?'checked':'')+'> Enabled</label><button type="button" data-ib-rate-save="'+esc(rate.tier)+'">Save rate</button></div>').join("");
  }
  const ibPartnerBox=document.getElementById("admin-ib-partners");
  if(ibPartnerBox){
   if(ibAppsResult.error||ibWalletsResult.error||ibRefsResult.error)ibPartnerBox.innerHTML='<div class="notice error">'+esc((ibAppsResult.error||ibWalletsResult.error||ibRefsResult.error).message)+'</div>';
   else{
    const profileMap=new Map((profiles.data||[]).map(x=>[x.id,x]));
    const walletMap=new Map(ibWallets.map(x=>[x.partner_user_id,x]));
    const referralMap=new Map(),lotMap=new Map(),earnedMap=new Map();
    for(const ref of ibRefs)referralMap.set(ref.partner_user_id,(referralMap.get(ref.partner_user_id)||0)+1);
    for(const c of commissionRows||[]){if(!String(c.entry_source||"").startsWith("bbook_trade_close"))continue;lotMap.set(c.partner_user_id,(lotMap.get(c.partner_user_id)||0)+Number(c.verified_lots||0));earnedMap.set(c.partner_user_id,(earnedMap.get(c.partner_user_id)||0)+Number(c.commission_usd||0));}
    const sorted=[...ibApps].sort((x,y)=>Number(walletMap.get(y.user_id)?.total_earned||0)-Number(walletMap.get(x.user_id)?.total_earned||0));
    ibPartnerBox.innerHTML="<h4>Partner performance · "+sorted.length+" registered partners</h4>";
    for(const partner of sorted){
     const profile=profileMap.get(partner.user_id)||{},wallet=walletMap.get(partner.user_id)||{},status=partner.status||"pending";
      const partnerEmail=adminEmailMap.get(partner.user_id)||profile.full_name||"Partner email unavailable";
     const active=(allAccounts.data||[]).filter(x=>x.user_id===partner.user_id&&x.account_mode==="real"&&x.status==="approved"&&!x.archived_at&&!x.deleted_at).length;
     const row=document.createElement("div");row.className="admin-transaction ib-partner-row";row.dataset.ibCurrentStatus=status;
     const title=document.createElement("b");title.textContent=partnerEmail+" · "+status.toUpperCase()+" · "+String(partner.ib_role||"normal").toUpperCase()+" IB · "+String(partner.tier||"bronze").toUpperCase();
     const id=document.createElement("small");id.textContent=partner.user_id;
     const info=document.createElement("small");info.textContent="Code "+(partner.referral_code||"Not assigned")+" · "+(referralMap.get(partner.user_id)||0)+" referrals · "+active+" active Real accounts";
     const totals=document.createElement("small");totals.textContent="Earned $"+Number(wallet.total_earned||earnedMap.get(partner.user_id)||0).toFixed(2)+" · Available $"+Number(wallet.available_balance||0).toFixed(2)+" · "+Number(lotMap.get(partner.user_id)||0).toFixed(2)+" B-Book lots";
      const referredClientEmails=ibRefs.filter(ref=>ref.partner_user_id===partner.user_id).map(ref=>String(ref.referred_email||adminEmailMap.get(ref.referred_user_id)||"").trim()).filter(Boolean);
      const clientEmails=document.createElement("small");clientEmails.textContent="Referred client emails: "+(referredClientEmails.length?referredClientEmails.join(", "):"None recorded");
     row.append(title,id,info,clientEmails,totals);
     const actions=document.createElement("div");actions.className="partner-action-row";
     const tier=document.createElement("select");tier.dataset.ibTierSelect=partner.user_id;
     for(const name of ["bronze","silver","gold","diamond"]){const option=document.createElement("option");option.value=name;option.textContent=name.toUpperCase();option.selected=(partner.tier||"bronze")===name;tier.appendChild(option);}
     actions.appendChild(tier);
     if(status==="approved"||status==="disabled"){
      const role=document.createElement("select");role.dataset.ibPartnerRoleSelect=partner.user_id;
      for(const value of ["normal","master"]){const option=document.createElement("option");option.value=value;option.textContent=value==="master"?"MASTER IB":"NORMAL IB";option.selected=(partner.ib_role||"normal")===value;role.appendChild(option);}
      actions.appendChild(role);
      const saveRole=document.createElement("button");saveRole.type="button";saveRole.dataset.ibPartnerRoleSave=partner.user_id;saveRole.textContent="Apply IB role";actions.appendChild(saveRole);
      const saveTier=document.createElement("button");saveTier.type="button";saveTier.dataset.ibPartnerTierSave=partner.user_id;saveTier.textContent="Save tier";actions.appendChild(saveTier);
      const button=document.createElement("button");button.type="button";button.dataset.ibPartnerStatus=partner.user_id;
      button.dataset.status=status==="approved"?"disabled":"approved";button.textContent=status==="approved"?"Disable IB":"Enable IB";actions.appendChild(button);
     }else{
      const note=document.createElement("small");note.textContent="Review this application in the Partner application queue.";actions.appendChild(note);
     }
     row.appendChild(actions);ibPartnerBox.appendChild(row);
    }
    if(!sorted.length)ibPartnerBox.innerHTML+="No IB partners registered.";
   }
  }
  const ibPayoutBox=document.getElementById("admin-ib-payouts");
  if(ibPayoutBox){
   if(ibPayoutsResult.error)ibPayoutBox.innerHTML='<div class="notice error">'+esc(ibPayoutsResult.error.message)+'</div>';
   else ibPayoutBox.innerHTML=ibPayouts.filter(x=>x.status==="pending").map(x=>'<div class="admin-transaction"><b>$'+Number(x.amount||0).toFixed(2)+' · '+esc(x.payout_method.toUpperCase())+' · PENDING</b><small>Partner '+esc(x.partner_user_id)+' · '+new Date(x.created_at).toLocaleString()+'</small><small>Destination: '+esc(x.destination)+'</small><button type="button" data-ib-payout-review="'+esc(x.id)+'" data-status="paid">Confirm payout sent</button><button type="button" data-ib-payout-review="'+esc(x.id)+'" data-status="rejected">Reject & return funds</button></div>').join("")||"No pending IB payouts.";
  }
  const demoBox=document.getElementById("admin-demo-accounts");
  if(demoBox){
   if(paperAccountsError||mt5DemoError)demoBox.innerHTML='<div class="notice error">'+esc((paperAccountsError||mt5DemoError).message)+'</div>';
   else{
    const profilesById=new Map((profiles.data||[]).map(p=>[p.id,p]));
    const accountsById=new Map((allAccounts.data||[]).map(x=>[x.id,x]));
    const rows=[...(mt5DemoRows||[]).map(x=>({...x,source:"LEGACY DEMO"})),...(paperAccounts||[]).map(x=>({...x,source:"LEGACY DEMO"}))];
    demoBox.innerHTML=rows.map(row=>{
     const st=row.account_state||{},profile=profilesById.get(row.user_id)||{},account=accountsById.get(row.account_id)||{};
     const positions=Array.isArray(st.positions)?st.positions:[],pending=Array.isArray(st.pendingOrders)?st.pendingOrders:[],history=Array.isArray(st.history)?st.history:[],quotes=st.lastQuotes||{};
     const floating=positions.reduce((sum,x)=>{const key=String(x.symbol||"").replaceAll("/","").toUpperCase(),price=Number(quotes[key]);if(!Number.isFinite(price))return sum;const mult=x.symbol==="XAU/USD"?100:(["EUR/USD","GBP/USD","USD/JPY"].includes(x.symbol)?100000:1);let value=(x.side==="BUY"?price-Number(x.entry):Number(x.entry)-price)*Number(x.quantity||0)*mult;if(x.symbol==="USD/JPY"&&price>0)value/=price;return sum+value;},0);
     const equity=Number(st.balance||0)+floating;
     const recent=history.filter(x=>{const ts=Date.parse(x.closedAt||x.openedAt);return Number.isFinite(ts)&&Date.now()-ts<=180*86400000;});
     return '<article class="bb-admin-demo-account"><div class="bb-admin-demo-head"><div><b>'+esc(profile.full_name||"Client")+' · '+esc(account.display_name||("Account #"+(account.account_number||"—")))+'</b><small>'+esc(profile.email||row.user_id)+'</small><small>'+esc(row.source)+' · Last cloud sync: '+new Date(row.updated_at).toLocaleString()+'</small></div><span class="free-tag">DEMO · SIMULATED</span></div><div class="bb-admin-demo-stats"><div><small>Balance</small><b>$'+Number(st.balance||0).toFixed(2)+'</b></div><div><small>Equity snapshot</small><b>$'+equity.toFixed(2)+'</b></div><div><small>Floating P/L snapshot</small><b>'+(floating>=0?"+":"")+'$'+floating.toFixed(2)+'</b></div><div><small>Realized P/L</small><b>'+(Number(st.balance||0)-10000>=0?"+":"")+'$'+(Number(st.balance||0)-10000).toFixed(2)+'</b></div><div><small>Pending orders</small><b>'+pending.length+'</b></div><div><small>Closed trades</small><b>'+history.length+'</b></div></div><details><summary>Open positions ('+positions.length+') · Pending orders ('+pending.length+') · Trade history ('+history.length+')</summary><div class="bb-admin-demo-trades"><h4>Pending orders</h4>'+(pending.map(x=>'<p><b>'+esc(x.symbol)+' '+esc(x.orderType)+'</b> · '+esc(x.quantity)+' · Entry '+esc(x.entryPrice)+' · SL '+esc(x.sl)+' · TP '+esc(x.tp)+' · '+esc(x.status||"PENDING")+'</p>').join("")||"<p>No pending orders.</p>")+'<h4>Open positions</h4>'+(positions.map(x=>{const q=Number(quotes[String(x.symbol||"").replaceAll("/","").toUpperCase()]),mult=x.symbol==="XAU/USD"?100:(["EUR/USD","GBP/USD","USD/JPY"].includes(x.symbol)?100000:1),mark=Number.isFinite(q)?q:Number(x.entry),pl=Number.isFinite(q)?(x.side==="BUY"?q-Number(x.entry):Number(x.entry)-q)*Number(x.quantity||0)*mult:0;return '<p><b>'+esc(x.symbol)+' '+esc(x.side)+'</b> · '+esc(x.quantity)+' lots · Entry '+esc(x.entry)+' · Mark '+esc(mark)+' · Floating P/L $'+pl.toFixed(2)+' · SL '+esc(x.sl)+' · TP '+esc(x.tp)+'</p>';}).join("")||"<p>No open positions.</p>")+'<h4>Closed history · Last 6 months</h4>'+(recent.slice(0,250).map(x=>'<p>'+esc(x.symbol)+' '+esc(x.side)+' · '+new Date(x.closedAt||x.openedAt).toLocaleString()+' · P/L $'+Number(x.pnl||0).toFixed(2)+' · '+esc(x.reason||"")+'</p>').join("")||"<p>No closed trades in last 6 months.</p>")+'</div></details></article>';
    }).join("")||"No demo trading accounts have synced yet.";
   }
  }
  const ar=document.getElementById("admin-account-requests");
  if(ar)ar.innerHTML=(ac.error?'<div class="notice error">Trading accounts: '+esc(ac.error.message)+'</div>':'')+(tr.error?'<div class="notice error">Transfers: '+esc(tr.error.message)+'</div>':'')+'<h4>Trading account requests</h4>'+((ac.error?[]:ac.data||[]).map(x=>'<div class="admin-transaction"><b>'+esc(x.platform)+' · '+esc(x.account_type)+' · '+esc(x.currency)+' · '+esc(x.requested_leverage||"1:100")+'</b><small>Portal account request · Client '+esc(x.user_id)+'</small><button data-account-review="'+esc(x.id)+'" data-status="approved">Approve portal account</button><button data-account-review="'+esc(x.id)+'" data-status="rejected">Reject</button></div>').join("")||"No pending account requests.")+'<h4>Internal transfer requests</h4>'+((tr.error?[]:tr.data||[]).map(x=>'<div class="admin-transaction"><b>Transfer · $'+Number(x.amount_usd||0).toFixed(2)+'</b><small>'+esc(x.from_account)+' → '+esc(x.to_account)+' · Client '+esc(x.user_id)+'</small><button data-transfer-review="'+esc(x.id)+'" data-status="approved">Approve</button><button data-transfer-review="'+esc(x.id)+'" data-status="rejected">Reject</button></div>').join("")||"No pending transfer requests.");
 }
 if(activePage==="support"){
  const box=document.getElementById("client-support-tickets");
  if(box){
   const {data,error}=await sb.from("support_tickets").select("id,subject,category,message,status,admin_reply,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(30);
   if(error)box.innerHTML='<div class="notice error">'+esc(error.message)+'</div>';
   else{
    const cards=await Promise.all((data||[]).map(async t=>{
     const {data:messages,error:messageError}=await sb.from("support_ticket_messages").select("id,author_role,body,created_at").eq("ticket_id",t.id).order("created_at",{ascending:true});
     const thread=messageError?'<div class="notice error">Conversation could not be loaded: '+esc(messageError.message)+'</div>':(messages||[]).map(m=>'<div class="notice"><b>'+(m.author_role==="admin"?"BIGBULLS Support":"You")+'</b><small>'+new Date(m.created_at).toLocaleString()+'</small><p>'+esc(m.body)+'</p></div>').join("");
     return '<article class="admin-row"><span><b>'+esc(t.subject)+'</b><small>'+esc(t.category)+' · '+new Date(t.created_at).toLocaleString()+'</small><small>'+esc(t.message)+'</small>'+(t.admin_reply?'<small><b>Latest BIGBULLS reply:</b> '+esc(t.admin_reply)+'</small>':'')+'<div class="bb-support-thread">'+thread+'</div>'+(t.status!=="closed"?'<form class="client-form" data-support-message-form="'+esc(t.id)+'"><label>Reply to support<textarea name="body" rows="2" minlength="2" maxlength="5000" required placeholder="Write a message to BIGBULLS support…"></textarea></label><button class="portal-secondary" type="submit">Send message</button><div data-page-message role="status" aria-live="polite"></div></form>':'<small>This ticket is closed. Submit a new ticket if you need more help.</small>')+'</span><em class="status-'+esc(t.status)+'">'+esc(t.status.toUpperCase())+'</em></article>';
    }));
    box.innerHTML=cards.join("")||'<div class="empty-state">You have not submitted a support ticket yet.</div>';
   }
  }
 }
 if(activePage==="portfolio"){
  const [accounts,positions]=await Promise.all([
   sb.from("trading_accounts").select("id,account_number,account_mode,account_type,currency,balance,status,display_name").eq("user_id",user.id).is("archived_at",null).is("deleted_at",null).order("created_at",{ascending:false}),
   sb.from("bb_paper_execution_trades").select("id,symbol,side,quantity,entry_price,mark_price,unrealized_pnl,status,opened_at,execution_mode").eq("user_id",user.id).eq("status","OPEN").order("opened_at",{ascending:false}).limit(100)
  ]);
  const approved=(accounts.data||[]).filter(a=>a.status==="approved"),total=approved.reduce((n,a)=>n+Number(a.balance||0),0),open=positions.data||[],floating=open.reduce((n,p)=>n+Number(p.unrealized_pnl||0),0);
  const stats=document.getElementById("portfolio-stats");
   if(stats)stats.innerHTML='<div class="client-stat"><small>APPROVED ACCOUNTS</small><b>'+approved.length+'</b><span>Active portal accounts</span></div><div class="client-stat"><small>TOTAL BALANCE</small><b>$'+total.toFixed(2)+'</b><span>Approved account balances</span></div><div class="client-stat"><small>OPEN POSITIONS</small><b>'+open.length+'</b><span>Simulation positions</span></div><div class="client-stat"><small>FLOATING P/L</small><b>'+(floating<0?"-$":"$")+Math.abs(floating).toFixed(2)+'</b><span>Simulation ledger</span></div>';
  const accountBox=document.getElementById("portfolio-accounts");
   if(accountBox)accountBox.innerHTML=accounts.error?'<div class="notice error">'+esc(accounts.error.message)+'</div>':(accounts.data||[]).map(a=>'<div class="portfolio-row"><div class="portfolio-row-main"><strong>'+esc(a.display_name||a.account_type)+' · '+esc((a.account_mode||"").toUpperCase())+' #'+esc(a.account_number)+'</strong><small>'+esc(a.currency)+' · '+esc(a.status)+'</small></div><b class="portfolio-row-value">'+esc(a.currency)+' '+Number(a.balance||0).toFixed(2)+'</b></div>').join("")||'<div class="portfolio-empty">No trading accounts yet.</div>';
  const positionBox=document.getElementById("portfolio-positions");
   if(positionBox)positionBox.innerHTML=positions.error?'<div class="notice error">'+esc(positions.error.message)+'</div>':open.map(p=>{const pnl=Number(p.unrealized_pnl||0);return '<div class="portfolio-row"><div class="portfolio-row-main"><strong>'+esc(p.symbol)+' · '+esc(p.side)+'</strong><small>'+Number(p.quantity).toLocaleString()+' units · Entry '+Number(p.entry_price).toFixed(5)+' · Mark '+Number(p.mark_price||p.entry_price).toFixed(5)+' · '+esc(p.execution_mode||"PAPER")+'</small></div><b class="portfolio-row-value '+(pnl<0?"negative":"positive")+'">'+(pnl<0?"-$":"$")+Math.abs(pnl).toFixed(2)+'</b></div>';}).join("")||'<div class="portfolio-empty">No open positions right now.</div>';
 }
 if(activePage==="orders"){
  const accountSelect=document.getElementById("mh-account"),fromInput=document.getElementById("mh-from"),toInput=document.getElementById("mh-to");
  const now=new Date(),toDay=now.toISOString().slice(0,10),fromDate=new Date(now);fromDate.setDate(fromDate.getDate()-6);const fromDay=fromDate.toISOString().slice(0,10);
  if(fromInput&&!fromInput.value)fromInput.value=fromDay;if(toInput&&!toInput.value)toInput.value=toDay;
  const [accountsResult,demoLedgerResult]=await Promise.all([
   sb.from("trading_accounts").select("id,account_number,display_name,account_mode,account_type,currency,balance,status,archived_at,deleted_at,created_at").eq("user_id",user.id).eq("status","approved").is("archived_at",null).is("deleted_at",null).order("created_at",{ascending:false}),
   sb.from("bb_paper_execution_accounts").select("account_id,virtual_balance").eq("user_id",user.id).eq("account_mode","demo")
  ]);
  const accounts=accountsResult.data||[],ledgerMap=new Map((demoLedgerResult.data||[]).map(x=>[x.account_id,Number(x.virtual_balance||0)]));
  if(accountSelect)accountSelect.innerHTML=accountsResult.error?'<option value="">Accounts unavailable</option>':accounts.length?accounts.map(x=>'<option value="'+esc(x.id)+'">'+(String(x.account_mode).toLowerCase()==="demo"?"DEMO":"REAL")+' · '+esc(x.display_name||x.account_type||"Trading account")+' · #'+esc(x.account_number||"—")+' · '+esc(x.currency||"USD")+'</option>').join(""):'<option value="">No approved trading accounts</option>';
  if(accountSelect&&!accountSelect.dataset.proPicker){
   accountSelect.dataset.proPicker="1";
   accountSelect.style.display="none";
   const host=document.createElement("div");host.className="mh-account-picker";host.style.cssText="position:relative;min-width:260px;width:min(100%,380px);font-family:inherit";
   const modeOf=a=>String(a.account_mode||"real").toLowerCase()==="demo"?"DEMO":"REAL";
   const labelOf=a=>(a.display_name||a.account_type||"Trading account")+" · #"+(a.account_number||"—");
   const trigger=document.createElement("button");trigger.type="button";trigger.className="mh-account-trigger";trigger.style.cssText="width:100%;display:flex;align-items:center;gap:11px;text-align:left;padding:11px 13px;border:1px solid #dce6f2;border-radius:12px;background:linear-gradient(180deg,#fff,#f8fbff);color:#172943;box-shadow:0 3px 12px rgba(22,55,100,.06);cursor:pointer";
   const menu=document.createElement("div");menu.className="mh-account-menu";menu.style.cssText="display:none;position:absolute;z-index:9999;top:calc(100% + 7px);left:0;right:0;max-height:min(60vh,420px);overflow:auto;padding:6px;border:1px solid #dce6f2;border-radius:14px;background:#fff;box-shadow:0 16px 42px rgba(20,43,77,.18)";
   const paint=()=>{const a=accounts.find(x=>x.id===accountSelect.value)||accounts[0];if(!a)return;trigger.innerHTML='<span style="width:34px;height:34px;flex:0 0 34px;border-radius:10px;display:grid;place-items:center;background:'+(modeOf(a)==="DEMO"?"#edf4ff":"#eaf8f2")+';color:'+(modeOf(a)==="DEMO"?"#2868c7":"#16845e")+'"><b style="font-size:10px">'+(modeOf(a)==="DEMO"?"D":"R")+'</b></span><span style="min-width:0;flex:1"><small style="display:block;font-size:9px;letter-spacing:.09em;font-weight:800;color:#8291a5">'+modeOf(a)+' ACCOUNT</small><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;margin-top:2px">'+esc(labelOf(a))+'</b></span><span style="color:#6c7e95;font-size:13px">⌄</span>';};
   accounts.forEach(a=>{const item=document.createElement("button");item.type="button";item.style.cssText="width:100%;display:flex;align-items:center;gap:10px;padding:10px;border:0;border-radius:10px;background:transparent;text-align:left;cursor:pointer;color:#1d304b";item.innerHTML='<span style="width:32px;height:32px;flex:0 0 32px;border-radius:9px;display:grid;place-items:center;background:'+(modeOf(a)==="DEMO"?"#edf4ff":"#eaf8f2")+';color:'+(modeOf(a)==="DEMO"?"#2868c7":"#16845e")+';font-size:10px;font-weight:900">'+(modeOf(a)==="DEMO"?"D":"R")+'</span><span style="min-width:0;flex:1"><b style="display:block;font-size:11px">'+esc(modeOf(a)+" · "+(a.display_name||a.account_type||"Trading account"))+'</b><small style="display:block;color:#8291a5;font-size:10px;margin-top:3px">#'+esc(a.account_number||"—")+' · '+esc(a.currency||"USD")+'</small></span><span style="font-size:10px;color:#8a99ac">'+(a.id===accountSelect.value?"✓":"")+'</span>';item.addEventListener("mouseenter",()=>item.style.background="#f2f7ff");item.addEventListener("mouseleave",()=>item.style.background=a.id===accountSelect.value?"#f2f7ff":"transparent");item.addEventListener("click",()=>{accountSelect.value=a.id;menu.style.display="none";paint();accountSelect.dispatchEvent(new Event("change",{bubbles:true}));});menu.appendChild(item);});
   trigger.addEventListener("click",()=>{menu.style.display=menu.style.display==="block"?"none":"block";});
   document.addEventListener("click",e=>{if(!host.contains(e.target))menu.style.display="none";});
   host.append(trigger,menu);accountSelect.parentNode.insertBefore(host,accountSelect.nextSibling);paint();
  }
  if(!accounts.length){const t=document.getElementById("mh-trades");if(t)t.innerHTML='<div class="mh-empty">No approved trading accounts found.</div>';return;}
  const renderHistory=async()=>{
   const accountId=accountSelect?.value,account=accounts.find(x=>x.id===accountId);
   if(!account){const t=document.getElementById("mh-trades");if(t)t.innerHTML='<div class="mh-empty">Select a trading account.</div>';return;}
   const from=fromInput?.value||fromDay,to=toInput?.value||toDay;
   if(from>to){const n=document.getElementById("mh-trades");if(n)n.innerHTML='<div class="mh-empty">From date must be before To date.</div>';return;}
   const lo=new Date(from+"T00:00:00").toISOString(),hi=new Date(to+"T23:59:59.999").toISOString(),isDemo=String(account.account_mode).toLowerCase()==="demo";
   const tradeQuery=isDemo
    ?sb.from("bb_paper_execution_trades").select("id,account_id,symbol,side,quantity,entry_price,exit_price,status,realized_pnl,close_reason,opened_at,closed_at,execution_mode").eq("user_id",user.id).eq("account_id",accountId).eq("account_mode","demo").gte("opened_at",lo).lte("opened_at",hi).order("opened_at",{ascending:false}).limit(500)
    :sb.from("bb_bbook_positions").select("id,account_id,symbol,side,quantity,entry_price,mark_price,exit_price,realized_pnl,floating_pnl,status,close_reason,opened_at,closed_at").eq("user_id",user.id).eq("account_id",accountId).gte("opened_at",lo).lte("opened_at",hi).order("opened_at",{ascending:false}).limit(500);
   const [products,trades,cash,paper]=await Promise.all([
    sb.from("product_orders").select("*").eq("user_id",user.id).gte("created_at",lo).lte("created_at",hi).order("created_at",{ascending:false}).limit(200),
    sb.from("bb_trade_orders").select("*").eq("user_id",user.id).gte("created_at",lo).lte("created_at",hi).order("created_at",{ascending:false}).limit(300),
    sb.from("wallet_transactions").select("*").eq("user_id",user.id).gte("created_at",lo).lte("created_at",hi).order("created_at",{ascending:false}).limit(300),
    tradeQuery
   ]);
   const onlyAccount=rows=>(rows||[]).filter(x=>String(x.account_id||"")===String(accountId));
   const selectedProducts=onlyAccount(products.data),selectedOrders=onlyAccount(trades.data),cashRows=onlyAccount(cash.data),allTrades=paper.data||[];
   const closed=allTrades.filter(x=>String(x.status||"").toUpperCase()!=="OPEN"&&x.realized_pnl!=null);
   const pnl=closed.reduce((n,x)=>n+Number(x.realized_pnl||0),0),isApproved=x=>["approved","completed","success"].includes(String(x.status||"").toLowerCase());
   const deposits=cashRows.filter(x=>/deposit|top.?up|credit/i.test(String(x.kind||x.transaction_type||""))&&isApproved(x)).reduce((n,x)=>n+Number(x.amount_usd||0),0);
   const withdrawals=cashRows.filter(x=>/withdraw|payout/i.test(String(x.kind||x.transaction_type||""))&&isApproved(x)).reduce((n,x)=>n+Number(x.amount_usd||0),0);
   const money=n=>(n<0?"-$":"$")+Math.abs(n).toFixed(2),set=(id,v)=>{const e=document.getElementById(id);if(e)e.textContent=v;};
   set("mh-deposits",money(deposits));set("mh-withdrawals",money(withdrawals));set("mh-pnl",money(pnl));set("mh-count",String(closed.length));
   const heading=document.querySelector("#bb-mt5-history .mh-head p");if(heading)heading.textContent=(isDemo?"DEMO":"REAL")+" ACCOUNT · #"+(account.account_number||"—")+" · "+(account.display_name||"Trading account")+" · "+from+" to "+to;
   const tradeNode=document.getElementById("mh-trades");
   if(tradeNode)tradeNode.innerHTML=paper.error?'<div class="mh-empty">'+esc(paper.error.message)+'</div>':closed.length?'<table><thead><tr><th>SYMBOL</th><th>TYPE</th><th>VOLUME</th><th>OPEN TIME</th><th>CLOSE TIME</th><th>OPEN PRICE</th><th>CLOSE PRICE</th><th>SWAP / COMM.</th><th>PROFIT / LOSS</th></tr></thead><tbody>'+closed.map(x=>'<tr><td><b>'+esc(x.symbol)+'</b></td><td class="'+(String(x.side).toUpperCase()==="BUY"?"mh-buy":"mh-sell")+'">'+esc(String(x.side||"").toUpperCase())+'</td><td>'+Number(x.quantity||0).toLocaleString()+'</td><td>'+new Date(x.opened_at).toLocaleString()+'</td><td>'+(x.closed_at?new Date(x.closed_at).toLocaleString():"—")+'</td><td>'+Number(x.entry_price||0).toFixed(5)+'</td><td>'+(x.exit_price==null?"—":Number(x.exit_price).toFixed(5))+'</td><td>—</td><td class="'+(Number(x.realized_pnl)>=0?"mh-positive":"mh-negative")+'">'+money(Number(x.realized_pnl||0))+'</td></tr>').join("")+'</tbody></table>':'<div class="mh-empty">No closed trades for this account in the selected period.</div>';
   const tableRows=(rows,kind)=>rows.length?'<table><thead><tr><th>REFERENCE</th><th>DETAIL</th><th>DATE</th><th>AMOUNT</th><th>STATUS</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>#'+esc(String(x.id).slice(0,12))+'</td><td>'+esc(kind==="cash"?(x.kind||x.transaction_type||"Transaction")+" · "+(x.asset||""):(kind==="product"?(x.product_code||"Product"):(x.symbol+" · "+x.side+" · "+x.order_type)))+'</td><td>'+new Date(x.created_at).toLocaleString()+'</td><td>'+(kind==="product"||kind==="cash"?money(Number(x.amount_usd||0)):"—")+'</td><td>'+esc(String(x.status||"pending").toUpperCase())+'</td></tr>').join("")+'</tbody></table>':'<div class="mh-empty">No records for this account in the selected period.</div>';
   const cashNode=document.getElementById("mh-cash");if(cashNode)cashNode.innerHTML=cash.error?'<div class="mh-empty">'+esc(cash.error.message)+'</div>':tableRows(cashRows,"cash");
   const productNode=document.getElementById("client-product-orders");if(productNode)productNode.innerHTML=products.error?'<div class="mh-empty">'+esc(products.error.message)+'</div>':tableRows(selectedProducts,"product");
   const orderNode=document.getElementById("client-trading-orders");if(orderNode)orderNode.innerHTML=trades.error?'<div class="mh-empty">'+esc(trades.error.message)+'</div>':tableRows(selectedOrders,"trade");
  };
  const apply=document.getElementById("mh-apply"),week=document.getElementById("mh-week");
  if(apply&&!apply.dataset.bound){apply.dataset.bound="1";apply.addEventListener("click",renderHistory);}
  if(week&&!week.dataset.bound){week.dataset.bound="1";week.addEventListener("click",()=>{const t=new Date(),f=new Date(t);f.setDate(f.getDate()-6);if(fromInput)fromInput.value=f.toISOString().slice(0,10);if(toInput)toInput.value=t.toISOString().slice(0,10);renderHistory();});}
  if(accountSelect&&!accountSelect.dataset.bound){accountSelect.dataset.bound="1";accountSelect.addEventListener("change",renderHistory);}
  await renderHistory();
 }
 if(activePage==="license"){
  const {data,error}=await sb.from("licenses").select("license_key,status,expires_at,created_at").eq("user_id",user.id).maybeSingle();
  const box=document.getElementById("client-license-status");
  if(box)box.innerHTML=error?'<div class="notice error">'+esc(error.message)+'</div>':data?'<span class="lock-label">'+esc(data.status.toUpperCase())+'</span><p>Your BIGBULLS AI Echo System license</p><div class="wallet-address-card"><small>PRIVATE LICENSE KEY</small><code>'+esc(data.license_key)+'</code><button type="button" data-copy-address="'+esc(data.license_key)+'">Copy license key</button></div><p>Expires: '+(data.expires_at?new Date(data.expires_at).toLocaleDateString():"No expiry set")+'</p>':'<span class="lock-label">NOT ACTIVATED</span><p>No active Echo System license is linked to this account yet.</p><button class="portal-primary" data-page="echo-system">View Echo System</button>';
 }
 if(activePage==="downloads"){
  const {data:license,error}=await sb.from("licenses").select("status,download_path").eq("user_id",user.id).maybeSingle();
  const box=document.getElementById("client-downloads-status");
  if(box){
   if(error)box.innerHTML='<div class="notice error">'+esc(error.message)+'</div>';
   else if(!license||license.status!=="active")box.innerHTML='<div class="empty-state">An active Echo System license is required before downloads unlock.</div>';
   else if(!license.download_path)box.innerHTML='<div class="notice">Your license is active. The private package has not been uploaded by Admin yet.</div>';
   else{
    const {data:link,error:linkError}=await sb.storage.from("product-downloads").createSignedUrl(license.download_path,300);
    box.innerHTML=linkError?'<div class="notice">Your license is active, but the package file is not published yet.</div>':'<div class="wallet-address-card"><b>BIGBULLS AI Echo System</b><p>Private download link expires in 5 minutes.</p><a class="portal-primary" href="'+esc(link.signedUrl)+'" target="_blank" rel="noopener">Download package</a></div>';
   }
  }
 }
 if(activePage==="profile"){
  const {data}=await sb.from("kyc_submissions").select("status").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1).maybeSingle();
  const badge=document.getElementById("client-kyc-profile-status");if(badge)badge.textContent=data?.status==="approved"?"Verified":data?.status==="pending"?"Under Review":data?.status==="rejected"?"Rejected":"Unverified";
 }
 if(activePage==="verification"){
  const {data,error}=await sb.from("kyc_submissions").select("id,status,admin_note,rejection_reasons,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(5);
  const status=document.getElementById("kyc-current-status"),history=document.getElementById("kyc-history"),form=document.getElementById("kyc-form");
  const latest=data?.[0],state=latest?.status||"unverified";
  if(status)status.textContent=error?"STATUS: UNAVAILABLE":state==="approved"?"STATUS: VERIFIED":state==="pending"?"STATUS: UNDER REVIEW":state==="rejected"?"STATUS: REJECTED":"STATUS: UNVERIFIED";
   if(state==="approved"&&!error){const panel=form?.closest(".client-panel"),intro=document.querySelector("#main-content .page-intro"),statusRow=document.querySelector("#main-content .kyc-status-row");if(intro)intro.style.display="none";if(statusRow)statusRow.style.display="none";if(panel)panel.innerHTML='<style>#bb-kyc-approved{display:flex;align-items:center;gap:16px;padding:24px 22px;border:1px solid #ccebdc;border-radius:18px;background:linear-gradient(135deg,#f1fbf6,#fff);box-shadow:0 8px 24px rgba(20,80,55,.06);color:#183b2d}#bb-kyc-approved .bb-kyc-check{width:52px;height:52px;flex:0 0 52px;display:grid;place-items:center;border-radius:50%;background:#d8f5e5;color:#13834e;font-size:27px;font-weight:800}#bb-kyc-approved h3{margin:0 0 5px;font-size:18px;font-weight:800;color:#155b3b}#bb-kyc-approved p{margin:0;color:#668274;font-size:12px;line-height:1.5}#bb-kyc-approved .bb-kyc-pill{display:inline-flex;margin-top:9px;padding:5px 10px;border-radius:20px;background:#dcf7e8;color:#137747;font-size:9px;font-weight:800;letter-spacing:.08em}</style><div id="bb-kyc-approved"><div class="bb-kyc-check" aria-hidden="true">✓</div><div><h3>Identity Verified</h3><p>Your KYC verification has been successfully completed. Your account is verified with BIGBULLS Global Market.</p><span class="bb-kyc-pill">● VERIFIED</span></div></div>';}else if(form){const lock=state==="pending";Array.from(form.elements).forEach(el=>el.disabled=lock);const btn=form.querySelector("button[type=submit]");if(btn)btn.textContent=state==="pending"?"KYC under review":"Submit KYC securely";}
  const reasonLabels={document_blurry:"Blurry / unreadable document",expired_document:"Expired document",name_mismatch:"Name mismatch",photo_mismatch:"Photo mismatch",missing_back:"Missing back side",address_incomplete:"Incomplete residential address",dob_mismatch:"Date of birth mismatch",unsupported_document:"Unsupported document",document_tampering:"Altered / damaged document",other:"Other"};
  if(history)history.innerHTML=error?'<p>'+esc(error.message)+'</p>':(data||[]).map(x=>'<div class="admin-row"><span><b>KYC · '+esc(x.status==="approved"?"VERIFIED":x.status.toUpperCase())+'</b><small>'+new Date(x.created_at).toLocaleString()+(x.rejection_reasons?.length?' · '+x.rejection_reasons.map(k=>reasonLabels[k]||k).join("; "):"")+(x.admin_note?' · Admin: '+esc(x.admin_note):"")+'</small></span></div>').join("")||"No KYC submission history.";
 }
 if(activePage==="partner"||activePage==="admin"){
  if(!window.__bbIbUserRealtime&&user?.id){
   let channel=sb.channel("bb-ib-user-"+user.id);
   for(const table of ["partner_wallet_accounts","partner_wallet_ledger","partner_payout_requests","partner_commission_ledger","partner_deposit_commissions","partner_referrals","partner_applications","partner_network_events"]){
    const filter=table==="partner_referrals"?"partner_user_id=eq."+user.id:table==="partner_applications"?"user_id=eq."+user.id:"partner_user_id=eq."+user.id;
    channel=channel.on("postgres_changes",{event:"*",schema:"public",table,filter},()=>{if(activePage==="partner")loadPageData();});
   }
   window.__bbIbUserRealtime=channel.subscribe();
  }
  if(isAdmin()&&!window.__bbIbAdminRealtime){
   let adminChannel=sb.channel("bb-ib-admin-live");
   for(const table of ["partner_applications","partner_referrals","partner_commission_ledger","partner_commission_rates","partner_wallet_accounts","partner_payout_requests","partner_wallet_ledger"]){
    adminChannel=adminChannel.on("postgres_changes",{event:"*",schema:"public",table},()=>{if(activePage==="admin")loadPageData();});
   }
   window.__bbIbAdminRealtime=adminChannel.subscribe();
  }
 }
 if(activePage==="partner"){
  const [{data:application,error:applicationError},{data:snapshot,error:snapshotError}]=await Promise.all([
   sb.from("partner_applications").select("*").eq("user_id",user.id).maybeSingle(),
   sb.rpc("partner_dashboard_snapshot")
  ]);
  const status=document.getElementById("partner-current-status"),link=document.getElementById("partner-referral-link"),form=document.getElementById("partner-form");
  const partner=snapshot?.partner||null,wallet=snapshot?.wallet||{},metrics=snapshot?.metrics||{},networkSummary=snapshot?.network_summary||{},network=snapshot?.network||[],networkClients=snapshot?.network_clients||[];
  const code=partner?.status==="approved"?(partner?.referral_code||application?.referral_code||""):"";
  const approved=partner?.status==="approved";
  if(status)status.textContent=applicationError||snapshotError?"● STATUS UNAVAILABLE":application?"● "+String(application.status).toUpperCase()+" · "+String(partner?.ib_role||application.ib_role||"normal").replace("_"," ").toUpperCase()+" IB":"● NOT APPLIED";
  if(form&&application){if(application.status==="approved"||application.status==="disabled"){form.hidden=true;}else{Array.from(form.elements).forEach(el=>{if(el.name&&application[el.name]!==null&&application[el.name]!==undefined)el.value=application[el.name];});form.querySelector("button").disabled=true;form.querySelector("button").textContent="Application already submitted";}}
  const referralUrl=code?location.origin+location.pathname+"?ref="+encodeURIComponent(code):"";
  window.__bbPartnerReferralUrl=referralUrl;window.__bbPartnerReferralCode=code;
  if(link)link.innerHTML=code?'<div><small>YOUR UNIQUE CODE</small><b>'+esc(code)+'</b></div><code>'+esc(referralUrl)+'</code><button type="button" data-copy-address="'+esc(referralUrl)+'">Copy partner link</button>':application?"Referral code will appear after approval.":"Apply to receive your unique referral code.";
  const qr=document.getElementById("partner-referral-qr");if(qr&&referralUrl)renderDepositQr(qr,referralUrl);else if(qr)qr.textContent="QR code becomes available after partner approval.";
  const setText=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value;};
  setText("partner-wallet-balance","$"+Number(wallet.available_balance||0).toFixed(2));
  setText("partner-total-earned","$"+Number(wallet.total_earned||0).toFixed(2));
  setText("partner-active-clients",String(metrics.active_clients||0));
  setText("partner-referred-count",String(metrics.total_referred||0)+" total referrals");
  setText("partner-total-lots",Number(metrics.total_lots||0).toFixed(2));
  const rateBox=document.getElementById("partner-tier-rate");
  if(rateBox&&partner?.tier){
   const {data:rate}=await sb.from("partner_commission_rates").select("commission_per_lot,enabled").eq("tier",partner.tier).maybeSingle();
   rateBox.textContent=String(partner.tier).toUpperCase()+" tier · "+(rate?.enabled?"$"+Number(rate.commission_per_lot||0).toFixed(2)+" per Real lot":"commission rate currently disabled");
  }
  const refs=snapshot?.referrals||[],comm=snapshot?.commissions||[];
  const rb=document.getElementById("partner-referrals"),cb=document.getElementById("partner-commissions");
  if(rb){
   const referralRows=refs.map(x=>{
    const promote=x.can_promote_sub_ib?'<button type="button" data-partner-promote-subib="'+esc(x.user_id)+'">Promote to Sub-IB</button>':'';
    return '<div class="admin-row"><span><b>'+esc(x.masked_email||"Client")+'</b><small>Joined '+new Date(x.joined_at).toLocaleDateString()+' · '+(x.active?"Active Real client":"Not active")+' · '+esc(x.ib_role||"client")+'</small><small>Deposit '+Number(x.deposit_usd||0).toFixed(2)+' USD · '+Number(x.total_lots||0).toFixed(2)+' lots · '+Number(x.commission_usd||0).toFixed(2)+' USD earned</small></span>'+promote+'</div>';
   }).join("");
   rb.innerHTML=snapshotError?'<div class="notice error">'+esc(snapshotError.message)+'</div>':referralRows||"No referred clients recorded yet.";
  }
  if(cb)cb.innerHTML=snapshotError?'<div class="notice error">'+esc(snapshotError.message)+'</div>':comm.map(x=>'<div class="admin-row"><span><b>$'+Number(x.commission_usd||0).toFixed(2)+' · '+esc(x.symbol||"B-Book trade")+'</b><small>'+esc(x.client_ref||"Client")+' · '+esc(x.masked_email||"")+'</small><small>'+esc(x.masked_account||"Account ••••")+' · '+Number(x.lots||0).toFixed(2)+' lots · '+esc(x.status||"credited")+'</small><small>'+new Date(x.created_at).toLocaleString()+'</small></span></div>').join("")||"No Real B-Book commission records yet.";
  const networkSummaryBox=document.getElementById("partner-network-summary"),networkIbBox=document.getElementById("partner-network-ibs"),networkClientBox=document.getElementById("partner-network-clients"),networkRole=document.getElementById("partner-network-role");
  const networkEnabled=["master","sub"].includes(String(partner?.ib_role||application?.ib_role||"normal"));
  if(networkRole)networkRole.textContent=networkEnabled?(partner.ib_role==="master"?"MASTER IB":"SUB-IB"):"NORMAL IB";
  if(networkSummaryBox){
   networkSummaryBox.innerHTML=networkEnabled
    ? '<div class="partner-network-metric"><small>SUB-IBs</small><b>'+Number(networkSummary.sub_ib_count||0)+'</b></div><div class="partner-network-metric"><small>NETWORK CLIENTS</small><b>'+Number(networkSummary.client_count||0)+'</b></div><div class="partner-network-metric"><small>VERIFIED DEPOSITS</small><b>'+Number(networkSummary.deposits_usd||0).toFixed(2)+' USD</b></div><div class="partner-network-metric"><small>REAL CLOSED LOTS</small><b>'+Number(networkSummary.trading_lots||0).toFixed(2)+'</b></div><div class="partner-network-metric"><small>YOUR NETWORK COMMISSION</small><b>'+Number(networkSummary.commission_usd||0).toFixed(2)+' USD</b></div>'
    : '<div class="notice">Normal IB access is active. A Master IB or Sub-IB role is required to build a four-level network.</div>';
  }
  if(networkIbBox){
   const ibRows=network.map(x=>'<div class="partner-network-row"><div><b>'+esc(x.masked_email||x.ib_ref)+'</b><small>Level '+Number(x.level||0)+' · '+esc(x.ib_ref)+' · Parent '+esc(x.parent_ib_ref||"—")+'</small></div><div><small>'+Number(x.clients||0)+' clients · '+Number(x.child_ib_count||0)+' Sub-IBs</small><b>'+Number(x.deposits_usd||0).toFixed(2)+' USD deposits</b></div><div><small>'+Number(x.trading_lots||0).toFixed(2)+' REAL lots</small><b>'+Number(x.my_commission_usd||0).toFixed(2)+' USD to you</b></div></div>').join("");
   networkIbBox.innerHTML=!networkEnabled?'<div class="notice">No Sub-IB hierarchy is assigned to this account.</div>':ibRows||'<div class="notice">No Sub-IBs yet. Promote an approved direct referral below.</div>';
  }
  if(networkClientBox){
   const clientRows=networkClients.map(x=>'<div class="partner-network-row"><div><b>'+esc(x.client_ref||"Client")+'</b><small>Referred by '+esc(x.ib_ref||"Sub-IB")+' · Level '+Number(x.level||0)+'</small></div><div><small>Verified deposits</small><b>'+Number(x.deposits_usd||0).toFixed(2)+' USD</b></div><div><small>REAL lots</small><b>'+Number(x.trading_lots||0).toFixed(2)+'</b></div><div><small>Your commission</small><b>'+Number(x.my_commission_usd||0).toFixed(2)+' USD</b></div></div>').join("");
   networkClientBox.innerHTML=!networkEnabled?'<div class="notice">Network client analytics become available after Master IB activation.</div>':clientRows||'<div class="notice">No Sub-IB client activity yet.</div>';
  }
  const transferSelect=document.getElementById("partner-transfer-account");
  if(transferSelect){
   const {data:realAccounts,error:realAccountsError}=await sb.from("trading_accounts").select("id,account_number,display_name,balance,currency").eq("user_id",user.id).eq("account_mode","real").eq("status","approved").is("archived_at",null).is("deleted_at",null).eq("currency","USD").order("created_at",{ascending:false});
   transferSelect.innerHTML=realAccountsError?'<option value="">Accounts unavailable</option>':'<option value="">Select a Real USD account</option>'+(realAccounts||[]).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.display_name||"Real account")+' · #'+esc(x.account_number||"—")+' · $'+Number(x.balance||0).toFixed(2)+'</option>').join("");
  }
  const payoutBox=document.getElementById("partner-payout-history");
  if(payoutBox)payoutBox.innerHTML=(snapshot?.payouts||[]).map(x=>'<div class="admin-row"><span><b>$'+Number(x.amount||0).toFixed(2)+' · '+esc(x.status.toUpperCase())+'</b><small>'+esc(x.method)+' · '+new Date(x.created_at).toLocaleString()+(x.admin_note?' · '+esc(x.admin_note):"")+'</small></span></div>').join("")||"No payout requests yet.";
  for(const id of ["partner-transfer-form","partner-payout-form"]){const el=document.getElementById(id);if(el)el.hidden=!approved;}
 }if(activePage==="accounts"){ await loadClientTradingAccounts(); }
 }
async function loadClientTradingAccounts(){
 const box=document.getElementById("my-trading-accounts");if(!box||!sb||!user)return;
 box.innerHTML='<div class="bb-accounts-loading">Loading secure account records…</div>';
 const {data,error}=await sb.from("trading_accounts").select("id,account_mode,account_number,account_type,currency,balance,credit_bonus,status,display_name,server_name,platform,requested_leverage,leverage_preference,swap_free,archived_at,deleted_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false});
 if(error){box.innerHTML='<div class="bb-accounts-error">Trading accounts unavailable: '+esc(error.message)+'</div>';return;}
 const [{data:demoLedgers,error:demoLedgerError},{data:demoTrades,error:demoTradesError},{data:realPositions,error:realPositionsError}]=await Promise.all([
  sb.from("bb_paper_execution_accounts").select("account_id,virtual_balance").eq("user_id",user.id).eq("account_mode","demo"),
  sb.from("bb_paper_execution_trades").select("account_id,unrealized_pnl,status").eq("user_id",user.id).eq("account_mode","demo").eq("status","OPEN"),
  sb.from("bb_bbook_positions").select("account_id,floating_pnl,margin_used,status").eq("user_id",user.id).eq("account_mode","real").eq("status","OPEN")
 ]);
 if(demoLedgerError||demoTradesError||realPositionsError){box.innerHTML='<div class="bb-accounts-error">Account balance / equity ledger unavailable: '+esc((demoLedgerError||demoTradesError||realPositionsError).message)+'</div>';return;}
 const demoBalanceByAccount=new Map((demoLedgers||[]).map(x=>[x.account_id,Number(x.virtual_balance||0)]));
 const demoFloatingByAccount=new Map(),realFloatingByAccount=new Map(),realMarginByAccount=new Map();
 for(const trade of demoTrades||[])demoFloatingByAccount.set(trade.account_id,(demoFloatingByAccount.get(trade.account_id)||0)+Number(trade.unrealized_pnl||0));
 for(const position of realPositions||[]){realFloatingByAccount.set(position.account_id,(realFloatingByAccount.get(position.account_id)||0)+Number(position.floating_pnl||0));realMarginByAccount.set(position.account_id,(realMarginByAccount.get(position.account_id)||0)+Number(position.margin_used||0));}
 window.bbClientAccounts=(data||[]).map(x=>{
  const demo=x.account_mode==="demo",balance=demo?(demoBalanceByAccount.get(x.id)??Number(x.balance||0)):Number(x.balance||0);
  const floating=(demo?demoFloatingByAccount:realFloatingByAccount).get(x.id)||0;
  const creditBonus=demo?0:Number(x.credit_bonus||0),marginUsed=demo?null:(realMarginByAccount.get(x.id)||0);
  return {...x,balance,credit_bonus:creditBonus,floating_pnl:floating,equity:balance+creditBonus+floating,margin_used:marginUsed,free_margin:marginUsed===null?null:balance+creditBonus+floating-marginUsed,margin_level:marginUsed>0?(balance+creditBonus+floating)/marginUsed*100:null};
 });
 const all=window.bbClientAccounts,mode=window.bbAccountMode||"real";
 const realActive=all.filter(x=>x.account_mode==="real"&&x.status==="approved"&&!x.archived_at&&!x.deleted_at);
 const demoActive=all.filter(x=>x.account_mode==="demo"&&x.status==="approved"&&!x.archived_at&&!x.deleted_at);
 const money=(n,c="USD")=>esc(c)+" "+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
 const put=(id,value)=>{const node=document.getElementById(id);if(node)node.textContent=value;};
 put("bb-accounts-real-balance",money(realActive.reduce((s,x)=>s+Number(x.balance||0),0)));
 put("bb-accounts-active-count",String(realActive.length));
 put("count-real",String(all.filter(x=>x.account_mode==="real"&&!x.archived_at&&!x.deleted_at).length));
 put("count-demo",String(all.filter(x=>x.account_mode==="demo"&&!x.archived_at&&!x.deleted_at).length));
 put("count-archived",String(all.filter(x=>!!x.archived_at||!!x.deleted_at).length));
 const title=document.getElementById("bb-account-list-title");if(title)title.textContent=mode==="archived"?"Archived Accounts":mode==="real"?"Active Real Accounts":"Demo Trading Accounts";
 const rows=all.filter(x=>mode==="archived"?(!!x.archived_at||!!x.deleted_at):!x.archived_at&&!x.deleted_at&&x.account_mode===mode);
 if(!rows.length){box.innerHTML='<div class="bb-accounts-empty"><span>▦</span><h3>No '+esc(mode==="archived"?"archived":mode)+" accounts found</h3><p>Your accounts will appear here when they are created or approved.</p>"+(mode!=="archived"?'<button type="button" class="bb-accounts-btn primary" data-account-wizard>＋ Open New Account</button>':"")+'</div>';}
 else{
  box.innerHTML=rows.map(x=>{
   const isDemo=x.account_mode==="demo",isDeleted=!!x.deleted_at,isArchived=!!x.archived_at,status=isDeleted?"DELETED":isArchived?"ARCHIVED":String(x.status||"PENDING").toUpperCase(),approved=x.status==="approved"&&!isArchived&&!isDeleted;
   const badge=isDeleted?'<span class="bb-account-type archived">DELETED</span>':isArchived?'<span class="bb-account-type archived">ARCHIVED</span>':isDemo?'<span class="bb-account-type demo">DEMO ACCOUNT</span>':'<span class="bb-account-type real">REAL ACCOUNT</span>';
   const leverage=esc(x.requested_leverage||x.leverage_preference||"1:100");
   const actionButtons=approved&&!isDemo?
    '<div class="bb-account-card-actions"><button type="button" class="bb-accounts-btn primary" data-account-tool="deposit" data-account-id="'+esc(x.id)+'">Deposit</button><button type="button" class="bb-accounts-btn primary" data-account-tool="withdraw" data-account-id="'+esc(x.id)+'">Withdraw</button><button type="button" class="bb-accounts-btn primary" data-account-tool="transfer" data-account-id="'+esc(x.id)+'">Transfer</button><button type="button" class="bb-accounts-btn ghost" data-account-tool="trades" data-account-id="'+esc(x.id)+'">Trading History</button><button type="button" class="bb-accounts-btn ghost" data-account-info="'+esc(x.id)+'">Details</button><a class="bb-accounts-btn terminal" href="/terminal.html?v=20261201-margin-multiple-v7&account_id='+encodeURIComponent(x.id)+'">Open Terminal ↗</a></div>':
    approved&&isDemo?
    '<div class="bb-account-card-actions"><button type="button" class="bb-accounts-btn primary" data-demo-balance="'+esc(x.id)+'" data-demo-operation="topup">＋ Add Demo Funds</button><button type="button" class="bb-accounts-btn primary" data-demo-balance="'+esc(x.id)+'" data-demo-operation="set">Set Demo Balance</button><button type="button" class="bb-accounts-btn ghost" data-account-tool="trades" data-account-id="'+esc(x.id)+'">Trading History</button><button type="button" class="bb-accounts-btn ghost" data-account-info="'+esc(x.id)+'">Details</button><a class="bb-accounts-btn terminal" href="/terminal.html?v=20261201-margin-multiple-v7&account_id='+encodeURIComponent(x.id)+'">Open Terminal ↗</a></div>':
    '<div class="bb-account-card-actions">'+(isDeleted?'<span class="bb-account-readonly">Deleted record · history only</span>':isArchived?'<button type="button" class="bb-accounts-btn outline" data-account-action="restore" data-account-id="'+esc(x.id)+'">Restore Account</button>':'<span class="bb-account-pending">Awaiting Admin approval</span>')+'<button type="button" class="bb-accounts-btn ghost" data-account-tool="trades" data-account-id="'+esc(x.id)+'">Trading History</button><button type="button" class="bb-accounts-btn ghost" data-account-info="'+esc(x.id)+'">Details</button></div>';
   return '<article class="bb-account-card '+(isDemo?"is-demo":"is-real")+'"><div class="bb-account-card-head"><div class="bb-account-card-title"><div class="bb-account-card-tags">'+badge+'<span class="bb-account-platform">'+esc(x.platform||"BIGBULLS")+'</span><span class="bb-account-status">'+esc(status)+'</span></div><h3>'+esc(x.display_name||x.account_type||"Trading account")+'</h3><small>'+esc(x.server_name||"BIGBULLS Trading Platform")+' · '+esc(x.account_type||"Standard")+'</small></div><div class="bb-account-idbox"><small>ACCOUNT NUMBER</small><b>#'+esc(x.account_number||"—")+'</b><button type="button" data-account-info="'+esc(x.id)+'" aria-label="Account details">Details ↗</button></div></div><div class="bb-account-metrics"><div><small>'+(isDemo?"VIRTUAL BALANCE":"BALANCE")+'</small><b>'+money(x.balance,x.currency)+'</b></div><div><small>EQUITY</small><b>'+money(x.equity,x.currency)+'</b><em class="'+(Number(x.floating_pnl||0)>=0?"positive":"negative")+'">'+(Number(x.floating_pnl||0)>=0?"+":"")+money(x.floating_pnl,x.currency)+' floating</em></div><div><small>LEVERAGE</small><b>'+leverage+'</b></div><div><small>ACCOUNT STATUS</small><b>'+esc(status)+'</b></div></div>'+actionButtons+'</article>';
  }).join("");
 }
 const actionSelect=document.getElementById("bb-accounts-action-select");
 if(actionSelect){
  const previous=actionSelect.value;
  actionSelect.innerHTML='<option value="">Select a Real account</option>'+realActive.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.display_name||"Real account")+' · #'+esc(x.account_number||"—")+' · '+esc(x.currency)+' '+Number(x.balance||0).toFixed(2)+'</option>').join("");
  const selected=realActive.some(x=>x.id===previous)?previous:(realActive[0]?.id||"");
  actionSelect.value=selected;
  const syncQuick=()=>document.querySelectorAll("[data-account-quick]").forEach(button=>{button.dataset.accountId=actionSelect.value;button.disabled=!actionSelect.value;});
  actionSelect.onchange=syncQuick;syncQuick();
 }
 const tools=document.getElementById("bb-account-tools");if(tools){tools.hidden=true;tools.innerHTML="";}
}
function openAccountInfoModal(id){
 const account=(window.bbClientAccounts||[]).find(x=>String(x.id)===String(id));
 if(!account){message("Account information is unavailable. Refresh your account list and try again.",true);return;}
 const status=account.deleted_at?"DELETED":account.archived_at?"ARCHIVED":account.status==="approved"?"ACTIVE":String(account.status||"PENDING").toUpperCase();
 const rows=[
  ["Account type",account.account_type||"—"],
  ["Platform",account.platform||"—"],
  ["Leverage applied",account.requested_leverage||"1:100"],
  ["Leverage choice",account.leverage_preference||account.requested_leverage||"1:100"],
  ["Swap-free",account.swap_free?"ON":"OFF"],
  ["Currency",account.currency||"—"],
  ["Balance",(account.currency||"USD")+" "+Number(account.balance||0).toFixed(2)],
  ["Equity",(account.currency||"USD")+" "+Number(account.equity??account.balance??0).toFixed(2)],
  ["Status",status]
 ];
 const canAct=account.status==="approved"&&!account.archived_at&&!account.deleted_at;
 const canReadHistory=true;
 const isReal=String(account.account_mode||"").toLowerCase()==="real";
 const actions=(canAct?[["deposit","Deposit"],["withdraw","Withdraw"],["transfer","Transfer Funds"]]:[]).concat([["trades","Trading History"],["transactions","Transaction History"]]);
 const actionButtons=canReadHistory?'<div class="bb-account-modal-actions"><span class="accounts-kicker">ACCOUNT ACTIONS</span><div class="bb-account-action-grid">'+actions.map(([action,label])=>'<button type="button" data-account-tool="'+action+'" data-account-id="'+esc(account.id)+'"><span>'+label+'</span><span aria-hidden="true">›</span></button>').join("")+'</div>'+(!canAct?'<p class="bb-account-info-note">This account is archived or inactive. History is read-only; restore it before funding or trading.</p>':!isReal?'<p class="bb-account-info-note">Deposit, withdrawal and transfers are available on approved Real accounts. Demo balances are managed separately.</p>':'')+'</div>':'<p class="bb-account-info-note">This account has been deleted and its history is not available from the active account centre.</p>';
 body.innerHTML='<div class="bb-account-info-modal"><span class="accounts-kicker">ACCOUNT INFORMATION</span><h2>'+esc(account.display_name||account.account_type||"Trading account")+'</h2><p class="bb-account-info-number">'+esc(String(account.account_mode||"real").toUpperCase())+' ACCOUNT · #'+esc(account.account_number||"—")+'</p><div class="bb-account-info-grid">'+rows.map(([label,value])=>'<div class="bb-account-info-row"><small>'+esc(label)+'</small><b>'+esc(String(value))+'</b></div>').join("")+'</div>'+actionButtons+'<p class="bb-account-info-note">Details shown for this selected trading account only.</p></div>';
 showModal();
}
async function showAccountTool(id,action){
 const account=(window.bbClientAccounts||[]).find(x=>String(x.id)===String(id));const box=document.getElementById("bb-account-tools");if(!account||!box)return;
 box.hidden=true;box.dataset.accountId=id;box.dataset.accountTool=action;
 const heading=esc(account.display_name||account.account_type)+" · #"+esc(account.account_number);
 const showTool=(label,content)=>{body.innerHTML='<div class="bb-account-tool-modal"><span class="accounts-kicker">'+label+'</span><h2>'+heading+'</h2>'+content+'<button type="button" class="copy-wallet" data-account-info-back="'+esc(id)+'">Back to account details</button></div>';showModal();};
 if(action==="trades"){
  showTool("TRADING HISTORY",'<div id="bb-account-trading-history" class="wallet-history">Loading original execution records…</div>');
  const real=String(account.account_mode||"").toLowerCase()==="real";
  const result=real?await sb.from("bb_bbook_positions").select("id,symbol,side,quantity,entry_price,mark_price,stop_loss,take_profit,floating_pnl,realized_pnl,status,close_reason,opened_at,closed_at").eq("user_id",user.id).eq("account_id",id).order("opened_at",{ascending:false}).limit(500):await sb.from("bb_paper_execution_trades").select("id,symbol,side,quantity,entry_price,mark_price,exit_price,stop_loss,take_profit,unrealized_pnl,realized_pnl,status,close_reason,opened_at,closed_at").eq("user_id",user.id).eq("account_id",id).order("opened_at",{ascending:false}).limit(500);
  const list=document.getElementById("bb-account-trading-history");if(!list)return;
  if(result.error){list.innerHTML='<div class="notice error">Trading history unavailable: '+esc(result.error.message)+'</div>';return;}
  const trades=result.data||[];
  list.innerHTML=trades.length?trades.map(x=>{const closed=String(x.status||"").toUpperCase()!=="OPEN",pnl=Number(closed?x.realized_pnl:(x.floating_pnl??x.unrealized_pnl)||0),exit=x.exit_price??x.mark_price;return '<article class="admin-row"><span><b>'+esc(x.symbol)+' · '+esc(String(x.side||"").toUpperCase())+' · '+Number(x.quantity||0).toFixed(2)+' lots</b><small>Entry '+Number(x.entry_price||0).toFixed(5)+' · '+(closed?"Exit "+Number(exit||0).toFixed(5):"Mark "+Number(exit||0).toFixed(5))+'</small><small>'+new Date(x.opened_at).toLocaleString()+(x.closed_at?" → "+new Date(x.closed_at).toLocaleString():" · Open")+(x.close_reason?" · "+esc(x.close_reason):"")+(Number(x.stop_loss)>0?" · SL "+Number(x.stop_loss):"")+(Number(x.take_profit)>0?" · TP "+Number(x.take_profit):"")+'</small></span><b class="'+(pnl>=0?"text-bullGreen":"text-bullRed")+'">'+(pnl>=0?"+":"")+"$"+pnl.toFixed(2)+' · '+(closed?"CLOSED":"OPEN")+'</b></article>';}).join(""):'<div class="empty-state">No execution records are stored for this account yet.</div>';
  return;
 }
 if(action==="transactions"){
  showTool("TRANSACTION HISTORY",'<p>Complete deposit, withdrawal and transfer history across all your BIGBULLS accounts.</p><div id="bb-account-transactions">Loading…</div>');
  const [wallets,accountTransfers,fundTransfers,ledger,walletLedger]=await Promise.all([
   sb.from("wallet_transactions").select("id,kind,asset,network,amount_usd,status,tx_hash,invoice_id,rejection_reason,admin_note,destination_address,payout_reference,created_at,completed_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(300),
   sb.from("account_transfers").select("id,from_account,to_account,amount_usd,status,created_at,currency").eq("user_id",user.id).order("created_at",{ascending:false}).limit(300),
   sb.from("client_fund_transfers").select("id,from_type,from_account_id,to_type,to_account_id,amount,currency,status,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(300),
   sb.from("account_balance_ledger").select("id,account_id,transaction_id,entry_type,amount,balance_before,balance_after,note,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(500),
   sb.from("client_wallet_ledger").select("id,entry_type,direction,amount,balance_before,balance_after,note,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(300)
  ]);
  const list=document.getElementById("bb-account-transactions");if(!list)return;
  const failed=[wallets,accountTransfers,fundTransfers,ledger,walletLedger].find(x=>x.error);
  if(failed){list.textContent="History unavailable: "+failed.error.message;return;}
  const items=[
   ...(wallets.data||[]).map(x=>({date:x.created_at,label:x.kind.toUpperCase()+" · "+x.asset+"/"+x.network,amount:"$"+Number(x.amount_usd).toFixed(2),status:x.status,ref:x.invoice_id||x.tx_hash||x.destination_address||"",note:x.rejection_reason||x.admin_note||x.payout_reference||""})),
   ...(accountTransfers.data||[]).flatMap(x=>[
    {date:x.created_at,label:"TRANSFER OUT",amount:"-$"+Number(x.amount_usd).toFixed(2),status:x.status,ref:"To account "+x.to_account},
    {date:x.created_at,label:"TRANSFER IN",amount:"+$"+Number(x.amount_usd).toFixed(2),status:x.status,ref:"From account "+x.from_account}
   ]),
   ...(fundTransfers.data||[]).map(x=>({date:x.created_at,label:(x.from_type==="wallet"?"MAIN WALLET":"TRADING ACCOUNT")+" → "+(x.to_type==="wallet"?"MAIN WALLET":"TRADING ACCOUNT"),amount:"$"+Number(x.amount).toFixed(2)+" "+(x.currency||"USD"),status:x.status,ref:"Transfer "+x.id})),
   ...(ledger.data||[]).filter(x=>!x.transaction_id||!(wallets.data||[]).some(w=>w.id===x.transaction_id)).map(x=>({date:x.created_at,label:({admin_credit:"ADMIN BALANCE CREDIT",admin_debit:"ADMIN BALANCE DEBIT",deposit_credit:"DEPOSIT CREDIT",withdrawal_debit:"WITHDRAWAL DEBIT",trade_profit:"TRADE PROFIT",trade_loss:"TRADE LOSS",transfer_credit:"ACCOUNT TRANSFER CREDIT",transfer_debit:"ACCOUNT TRANSFER DEBIT",ib_commission_transfer:"IB COMMISSION TRANSFER"})[x.entry_type]||String(x.entry_type||"ACCOUNT LEDGER").replaceAll("_"," ").toUpperCase(),amount:(["admin_debit","withdrawal_debit","trade_loss","transfer_debit"].includes(x.entry_type)?"-":"+")+"$"+Number(x.amount).toFixed(2),status:"posted",ref:"Account "+x.account_id+" · Balance "+Number(x.balance_before).toFixed(2)+" → "+Number(x.balance_after).toFixed(2),note:x.note||""})),
   ...(walletLedger.data||[]).map(x=>({date:x.created_at,label:"MAIN WALLET · "+String(x.entry_type||"ENTRY").replaceAll("_"," ").toUpperCase(),amount:(String(x.direction||"credit").toLowerCase()==="debit"?"-":"+")+"$"+Number(x.amount).toFixed(2),status:"posted",ref:"Wallet balance "+Number(x.balance_before).toFixed(2)+" → "+Number(x.balance_after).toFixed(2),note:x.note||""}))
  ].sort((a,b)=>new Date(b.date)-new Date(a.date));
  list.innerHTML=items.length?items.map(x=>'<div class="admin-row"><span><b>'+esc(x.label)+'</b><small>'+new Date(x.date).toLocaleString()+(x.ref?' · '+esc(x.ref):'')+(x.note?' · '+esc(x.note):'')+'</small></span><b>'+esc(x.amount)+'</b><em>'+esc(x.status)+'</em></div>').join(""):'<div class="empty-state">No transactions recorded for this client yet.</div>';
  return;
 }
 if(action==="transfer"){
  if(account.account_mode!=="real"||account.currency!=="USD"){showTool("INTERNAL TRANSFER",'<div class="notice">Instant internal transfers are available for Real USD accounts. Demo balances remain in the separate paper-trading ledger.</div>');return;}
  const choices=(window.bbClientAccounts||[]).filter(x=>String(x.id)!==String(id)&&!x.archived_at&&!x.deleted_at&&x.status==="approved"&&x.account_mode==="real"&&x.currency==="USD");
  showTool("INSTANT INTERNAL TRANSFER",'<form class="client-form" id="account-transfer-form"><input type="hidden" name="from_account" value="'+esc(id)+'"><label>Destination account<select name="to_account" required>'+choices.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.display_name||x.account_type)+' · #'+esc(x.account_number)+' · USD</option>').join("")+'</select></label><label>Amount (USD)<input name="amount" type="number" min="0.01" step="0.01" required></label><button class="portal-primary" type="submit" '+(!choices.length?'disabled':'')+'>Confirm Instant Transfer</button><div data-page-message></div></form><div class="notice">Instant settlement between your own active Real USD accounts. Server checks ownership, KYC, available balance and reserved withdrawals.</div>');
  if(!choices.length)body.querySelector("[data-page-message]").textContent="No other active Real USD account is available as a destination.";
  return;
 }
 const {data:registry,error:registryError}=await sb.from("cashier_methods").select("id,method_key,display_name,category,asset,network,admin_deposit_address,admin_account_title,admin_iban_or_handle,qr_payload,logo_url,fallback_icon,instructions,min_amount_usd,max_amount_usd,fee_type,fee_value,is_enabled,coming_soon,sort_order").order("sort_order").order("display_name");
 if(registryError){showTool(action==="deposit"?"ACCOUNT FUNDING":"WITHDRAWAL METHODS",'<p>Cashier registry unavailable: '+esc(registryError.message)+'</p>');return;}
 const list=(registry||[]).map(m=>({...m,method_type:m.category==="crypto"?"crypto":m.category==="card"?"card":"fiat",label:m.display_name,address:m.admin_deposit_address||m.admin_iban_or_handle||"",destination_details:m.admin_deposit_address||m.admin_iban_or_handle||"",active_app:!!m.is_enabled&&!m.coming_soon}));
 openAccountFinancialModal(id,action,list);return;
}


function cashierBuildMarker(){
 const sha=String(window.BB_BUILD_INFO?.shortSha||"local").slice(0,7);
 const full=String(window.BB_BUILD_INFO?.sha||"local");
 return '<div class="bb-cashier-build" data-build-sha="'+esc(full)+'" style="display:flex;align-items:center;justify-content:space-between;gap:10px;background:#0066ff;color:#fff;border-radius:10px;padding:9px 12px;margin:0 0 14px;font:800 11px/1.2 Inter,Arial,sans-serif;letter-spacing:.08em"><span>CASHIER-V10</span><span style="font-weight:600;letter-spacing:.02em">BUILD '+esc(sha)+'</span></div>';
}
function mountCashierRegistryPicker(host,methods,onChoose){
 if(!host)return;
 const categories=["all",...Array.from(new Set(methods.map(m=>String(m.category||m.method_type||"other").toLowerCase())))];
 const label=x=>x==="all"?"All methods":x.replace(/[_-]+/g," ").replace(/\b\w/g,c=>c.toUpperCase());
 host.innerHTML='<div class="bb-cashier-picker"><div class="bb-cashier-tabs" role="tablist">'+categories.map((x,i)=>'<button type="button" role="tab" aria-selected="'+(i===0?'true':'false')+'" data-cashier-category="'+esc(x)+'" style="border:1px solid '+(i===0?'#0066ff':'#dbe5f2')+';background:'+(i===0?'#eef5ff':'#fff')+';color:'+(i===0?'#0057df':'#334155')+';border-radius:999px;padding:7px 11px;font-size:12px;font-weight:700">'+esc(label(x))+'</button>').join("")+'</div><input type="search" data-cashier-search placeholder="Search 33 payment methods…" aria-label="Search payment methods" style="width:100%;box-sizing:border-box;border:1px solid #dbe5f2;border-radius:10px;padding:11px 12px;margin:10px 0;background:#fff;color:#172b4d"><div data-cashier-grid style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px"></div><p data-cashier-count style="font-size:11px;color:#64748b;margin:9px 0"></p></div>';
 const grid=host.querySelector("[data-cashier-grid]"),search=host.querySelector("[data-cashier-search]"),count=host.querySelector("[data-cashier-count]");
 let category="all";
 const render=()=>{
  const term=search.value.trim().toLowerCase();
  const rows=methods.filter(m=>(category==="all"||String(m.category||m.method_type||"other").toLowerCase()===category)&&(!term||[m.display_name,m.method_key,m.asset,m.network,m.category].some(v=>String(v||"").toLowerCase().includes(term))));
  grid.innerHTML=rows.map(m=>{
   const live=!!m.is_enabled&&!m.coming_soon,logo=m.logo_url||m.fallback_icon||"/icons/payment-generic.svg";
   return '<button type="button" data-cashier-method="'+esc(m.id)+'" '+(live?'':'disabled')+' style="display:flex;align-items:center;gap:9px;text-align:left;min-width:0;border:1px solid '+(live?'#c8dafa':'#e3eaf2')+';border-radius:12px;padding:10px;background:'+(live?'#fff':'#f8fafc')+';color:#172b4d;opacity:'+(live?'1':'.78')+';cursor:'+(live?'pointer':'not-allowed')+'"><img src="'+esc(logo)+'" alt="" loading="lazy" onerror="this.onerror=null;this.src=\\'/icons/payment-generic.svg\\'" style="width:32px;height:32px;object-fit:contain;flex:0 0 32px"><span style="min-width:0;flex:1"><b style="display:block;font-size:12px;line-height:1.3">'+esc(m.display_name||m.method_key)+'</b><small style="display:block;color:#64748b;font-size:10px;margin-top:3px">'+esc([m.asset,m.network].filter(Boolean).join(" · ")||label(m.category||"method"))+'</small></span><span style="white-space:nowrap;border-radius:999px;padding:4px 6px;font-size:9px;font-weight:800;background:'+(live?'#e7f8ef':'#edf1f6')+';color:'+(live?'#08784e':'#64748b')+'">'+(live?'Live':'Coming Soon')+'</span></button>';
  }).join("")||'<div style="grid-column:1/-1;padding:18px;color:#64748b;text-align:center">No payment methods match your search.</div>';
  count.textContent=rows.length+" of "+methods.length+" payment methods · "+methods.filter(m=>m.is_enabled&&!m.coming_soon).length+" Live · "+methods.filter(m=>!m.is_enabled||m.coming_soon).length+" Coming Soon";
 };
 host.addEventListener("click",e=>{
  const tab=e.target.closest("[data-cashier-category]");
  if(tab){category=tab.dataset.cashierCategory;host.querySelectorAll("[data-cashier-category]").forEach(x=>{const active=x===tab;x.setAttribute("aria-selected",String(active));x.style.borderColor=active?"#0066ff":"#dbe5f2";x.style.background=active?"#eef5ff":"#fff";x.style.color=active?"#0057df":"#334155";});render();return;}
  const card=e.target.closest("[data-cashier-method]");
  if(card&&!card.disabled){const chosen=methods.find(m=>String(m.id)===card.dataset.cashierMethod);if(chosen)onChoose(chosen);}
 });
 search.addEventListener("input",render);
 render();
}

async function openAccountFinancialModal(accountId,action,providedMethods){
 const account=(window.bbClientAccounts||[]).find(x=>x.id===accountId);if(!account)return;
 const methods=providedMethods||[];window.bbFinancialContext={accountId,action,methods};
 if(action==="deposit"){
  body.classList.add("bb-deposit-visual");
  const liveCount=methods.filter(m=>m.is_enabled&&!m.coming_soon).length;
  body.innerHTML='<div class="bb-deposit-modal"><div class="bb-deposit-modal-head"><div><span class="bb-deposit-kicker">ACCOUNT DEPOSIT · #'+esc(account.account_number)+'</span><h2>BIGBULLS Cashier</h2><p>Choose from all configured payment methods.</p></div><button class="bb-deposit-close" type="button" data-close aria-label="Close">×</button></div>'+cashierBuildMarker()+'<div class="bb-cashier-summary" style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px"><span>'+methods.length+' methods</span><span>'+liveCount+' Live</span><span>'+(methods.length-liveCount)+' Coming Soon</span></div><div id="bb-deposit-method-list"></div><div id="bb-deposit-selected" style="margin-top:14px"></div><div class="bb-deposit-note">Deposits are credited only after payment verification and Admin approval. No OTP is required for deposits.</div></div>';
  const picker=document.getElementById("bb-deposit-method-list"),selected=document.getElementById("bb-deposit-selected");
  mountCashierRegistryPicker(picker,methods,m=>{
   const address=String(m.address||m.destination_details||m.admin_deposit_address||m.admin_iban_or_handle||"").trim();
   const qrPayload=String(m.qr_payload||address).trim();
   selected.innerHTML='<section style="border:1px solid #dbe5f2;border-radius:14px;padding:14px;background:#fff"><div style="display:flex;align-items:center;gap:10px"><img src="'+esc(m.logo_url||m.fallback_icon||"/icons/payment-generic.svg")+'" alt="" onerror="this.onerror=null;this.src=\\'/icons/payment-generic.svg\\'" style="width:38px;height:38px;object-fit:contain"><div><b>'+esc(m.display_name)+'</b><div style="font-size:11px;color:#64748b">'+esc([m.asset,m.network].filter(Boolean).join(" · "))+'</div></div><span style="margin-left:auto;color:#08784e;font-size:10px;font-weight:800">LIVE</span></div><div class="bb-cashier-progress" style="display:flex;gap:5px;margin:15px 0"><span style="flex:1;height:4px;border-radius:8px;background:#0066ff"></span><span style="flex:1;height:4px;border-radius:8px;background:#dbe5f2"></span><span style="flex:1;height:4px;border-radius:8px;background:#dbe5f2"></span><span style="flex:1;height:4px;border-radius:8px;background:#dbe5f2"></span><span style="flex:1;height:4px;border-radius:8px;background:#dbe5f2"></span></div><p style="font-size:11px;color:#64748b">STEP 1 OF 5 · PAYMENT METHOD SELECTED</p>'+(address?'<div style="display:grid;grid-template-columns:120px 1fr;gap:12px;align-items:center;margin:12px 0"><div class="deposit-qr" data-cashier-qr></div><div><small style="color:#64748b">ADMIN RECEIVING ADDRESS</small><code style="display:block;overflow-wrap:anywhere;font-size:12px">'+esc(address)+'</code><button type="button" class="bb-deposit-copy" data-copy-address="'+esc(address)+'">Copy address</button></div></div>':'<p class="notice">Admin receiving details are not configured for this method yet.</p>')+(m.instructions?'<p>'+esc(m.instructions)+'</p>':'')+'<form id="account-deposit-form" class="bb-deposit-form" method="post" enctype="multipart/form-data" autocomplete="off" novalidate><input type="hidden" name="wallet_id" value="'+esc(m.id)+'"><section data-deposit-wizard-step="2" style="margin-top:12px"><p style="font-size:11px;color:#64748b">STEP 2 OF 5 · CONFIRM RECEIVING DETAILS</p><p>Send only '+esc(m.asset||"the selected asset")+' using '+esc(m.network||"the selected network")+'.</p><button type="button" class="portal-primary" data-deposit-wizard-next="3">Confirm & continue</button></section><section data-deposit-wizard-step="3" hidden style="margin-top:12px"><p style="font-size:11px;color:#64748b">STEP 3 OF 5 · DEPOSIT AMOUNT</p><label>Amount (USD)<input name="amount_usd" type="number" min="'+esc(m.min_amount_usd||1)+'" '+(m.max_amount_usd!=null?'max="'+esc(m.max_amount_usd)+'"':'')+' step=".01" required></label><label>Amount sent in '+esc(m.asset||"crypto")+'<input name="amount_crypto" type="number" min=".00000001" step="any" required></label><button type="button" class="portal-primary" data-deposit-wizard-next="4">Continue</button></section><section data-deposit-wizard-step="4" hidden style="margin-top:12px"><p style="font-size:11px;color:#64748b">STEP 4 OF 5 · TRANSACTION PROOF</p><label>Blockchain transaction hash / TXID<input name="tx_hash" minlength="11" required placeholder="Paste your transaction hash"></label><label>Payment receipt / proof<input name="proof" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" required><small data-deposit-file-name>No file selected · JPG, PNG, WEBP or PDF · Max 10 MB</small></label><button type="button" class="portal-primary" data-deposit-wizard-next="5">Review deposit</button></section><section data-deposit-wizard-step="5" hidden style="margin-top:12px"><p style="font-size:11px;color:#64748b">STEP 5 OF 5 · REVIEW & SUBMIT</p><div class="bb-deposit-review" data-deposit-review></div><button class="portal-primary" type="submit">Submit Deposit Request</button></section><div data-page-message role="status" aria-live="polite"></div></form></section>';
   const qr=selected.querySelector("[data-cashier-qr]");if(qr&&qrPayload)renderDepositQr(qr,qrPayload);
   const form=selected.querySelector("#account-deposit-form");let step=2;
   const showStep=n=>{step=n;form.querySelectorAll("[data-deposit-wizard-step]").forEach(panel=>panel.hidden=Number(panel.dataset.depositWizardStep)!==n);const progress=selected.querySelectorAll(".bb-cashier-progress span");progress.forEach((bar,i)=>bar.style.background=i<n?"#0066ff":"#dbe5f2");};
   form.addEventListener("click",ev=>{
    const next=ev.target.closest("[data-deposit-wizard-next]");if(!next)return;
    const target=Number(next.dataset.depositWizardNext);
    if(step===3){const amount=form.elements.amount_usd,crypto=form.elements.amount_crypto;if(!amount.reportValidity()||!crypto.reportValidity())return;}
    if(step===4){const txid=form.elements.tx_hash,file=form.elements.proof;if(!txid.reportValidity()||!file.files?.length)return;if(!file.dataset.uploadedPath){const msg=form.querySelector("[data-page-message]");msg.textContent="Wait for the payment proof upload to finish before continuing.";return;}}
    if(target===5){const d=new FormData(form);form.querySelector("[data-deposit-review]").innerHTML='<p>Method: <b>'+esc(m.display_name)+'</b></p><p>USD amount: <b>'+esc(d.get("amount_usd"))+'</b></p><p>Asset amount: <b>'+esc(d.get("amount_crypto"))+' '+esc(m.asset||"")+'</b></p><p>TXID: <code style="overflow-wrap:anywhere">'+esc(d.get("tx_hash"))+'</code></p><p>Payment proof uploaded: <b>Yes</b></p>'; }
    showStep(target);
   });
   showStep(2);
  });
  showModal();return;
 }
 body.classList.remove("bb-deposit-visual");
 body.innerHTML='<div class="bb-account-tool-modal"><span class="accounts-kicker">SECURE WITHDRAWAL · #'+esc(account.account_number)+'</span><h2>BIGBULLS Cashier</h2><p>Select one of the configured withdrawal methods.</p>'+cashierBuildMarker()+'<div id="bb-withdraw-method-picker"></div></div>';
 mountCashierRegistryPicker(document.getElementById("bb-withdraw-method-picker"),methods,m=>renderWithdrawalDetails(account,m));
 showModal();
}
function renderWithdrawalDetails(account,method){
 const methodName=method.display_name||method.label||String(method.asset)+" · "+String(method.network);
 const isCrypto=String(method.method_type||"").toLowerCase()==="crypto"||!method.method_type;
 body.innerHTML=cashierBuildMarker()+'<p class="eyebrow">WITHDRAWAL DETAILS · #'+esc(account.account_number)+'</p><h2>'+esc(methodName)+'</h2><form id="account-withdrawal-form" class="client-form"><input type="hidden" name="asset" value="'+esc(method.asset)+'"><input type="hidden" name="network" value="'+esc(method.network)+'"><label>Amount (USD)<input name="amount_usd" type="number" min="1" step=".01" max="'+Number(account.balance||0).toFixed(2)+'" required></label><label>'+(isCrypto?'Amount in crypto':'Amount in payment currency')+'<input name="amount_crypto" type="number" min="0.00000001" step="any" required></label><label>Your receiving '+(isCrypto?'wallet address / Binance Pay ID':'bank account / mobile wallet / payment ID')+'<input type="text" name="destination_address" minlength="11" maxlength="180" placeholder="Enter your own payout destination" required></label><button class="portal-primary" type="submit">Submit withdrawal request</button><div data-page-message role="status" aria-live="polite"></div></form><div class="notice">Available account balance: '+esc(account.currency)+' '+Number(account.balance||0).toFixed(2)+'. Your request is recorded as pending and is paid only after Admin review.</div><button type="button" class="copy-wallet" data-financial-back>Back to methods</button>';
}
async function openAccountWizard(){
 if(!sb||!user){message("Please sign in to create an account.",true);return;}
 const [{data:kyc,error:ke},{count,error:ce}]=await Promise.all([sb.from("kyc_submissions").select("status").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1).maybeSingle(),sb.from("trading_accounts").select("id",{count:"exact",head:true}).eq("user_id",user.id).eq("account_mode","real").is("deleted_at",null).is("archived_at",null)]);
 if(ke||ce){message("KYC / account eligibility could not be checked. Please retry.",true);return;}
 const verified=isAdmin()||["approved","verified"].includes(String(kyc?.status||"").toLowerCase()),limitReached=Number(count||0)>=50,realDisabled=!verified||limitReached,initial=window.bbAccountMode==="demo"||!verified?"demo":"real";
 body.innerHTML=`<style>
 .bb-aw-head{display:flex;justify-content:space-between;align-items:center}.bb-aw-progress{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin:16px 0 20px}.bb-aw-progress span{height:5px;border-radius:8px;background:#e7edf6}.bb-aw-progress span.active{background:#0066ff}.bb-aw-step{display:none}.bb-aw-step.active{display:block}.bb-aw-choice{display:flex;align-items:center;gap:13px;width:100%;padding:15px;border:1px solid #e2eaf4;border-radius:15px;background:#fff;text-align:left;color:#172b4d;margin:10px 0;cursor:pointer}.bb-aw-choice.selected{border:2px solid #0066ff;background:#f4f8ff;padding:14px}.bb-aw-choice:disabled{opacity:.48;cursor:not-allowed}.bb-aw-icon{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:#eaf2ff;color:#0066ff;font-size:22px;flex:0 0 auto}.bb-aw-choice small{display:block;color:#718096;margin-top:4px;font-size:12px}.bb-aw-check{margin-left:auto;color:#0066ff;font-size:20px}.bb-aw-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}.bb-aw-summary{padding:14px;border:1px solid #e1eaf6;background:#f5f8fd;border-radius:14px;margin:14px 0}.bb-aw-summary div{display:flex;justify-content:space-between;gap:12px;padding:7px 0;font-size:13px}.bb-aw-summary span,.bb-aw-note{color:#718096}.bb-aw-actions{display:flex;gap:10px;margin-top:18px}.bb-aw-actions button{flex:1;min-width:0}.bb-aw-back{background:#fff!important;color:#31506f!important;border:1px solid #dce5f0!important}.bb-aw-note{font-size:12px;line-height:1.5}@media(max-width:520px){.bb-aw-fields{grid-template-columns:1fr}.bb-aw-actions{position:sticky;bottom:0;background:#fff;padding-top:10px}}
 </style>
 <div class="bb-aw-head"><div><p class="eyebrow">BIGBULLS GLOBAL MARKET · ACCOUNT CENTRE</p><h2 style="margin:3px 0">Open New Account</h2><p class="muted" style="margin:0">Create your trading account in three simple steps.</p></div><b style="color:#0066ff;font-size:12px">01 / 03</b></div>
 <div class="bb-aw-progress"><span class="active"></span><span></span><span></span></div>
 <form id="bb-account-wizard" class="client-form" data-real-disabled="${realDisabled}">
 <input type="hidden" name="account_mode" value="${initial}">
 <section class="bb-aw-step active" data-aw-step="1"><p class="eyebrow">STEP 1 · ENVIRONMENT</p><h3>Choose account environment</h3><p class="muted">Select whether you want to practice or trade with a live account.</p>
 <button type="button" class="bb-aw-choice ${initial==="demo"?"selected":""}" data-aw-mode="demo"><span class="bb-aw-icon">◈</span><span><b>Demo Account</b><small>Practice with virtual funds · No deposit required</small></span><span class="bb-aw-check">${initial==="demo"?"✓":""}</span></button>
 <button type="button" class="bb-aw-choice ${initial==="real"?"selected":""}" data-aw-mode="real" ${realDisabled?"disabled":""}><span class="bb-aw-icon" style="background:#e8f7ef;color:#15965b">↗</span><span><b>Real Account</b><small>Live trading environment · KYC approval required</small></span><span class="bb-aw-check">${initial==="real"?"✓":""}</span></button>
 ${!verified?'<div class="notice">Real account creation requires approved KYC. Demo accounts are available now. <button type="button" class="copy-wallet" data-page="verification">Complete KYC</button></div>':""}
 ${limitReached?'<div class="notice">You have reached the 50 active Real account limit.</div>':""}</section>
 <section class="bb-aw-step" data-aw-step="2"><p class="eyebrow">STEP 2 · TRADING CONFIGURATION</p><h3>Configure trading account</h3><p class="muted">Choose your available account settings.</p>
 <label>Trading account type<select name="account_type"><option value="Standard">Standard</option><option value="Pro">Pro</option><option value="Raw Spread">Raw Spread</option><option value="Zero">Zero</option></select></label>
 <div class="bb-aw-fields"><label>Leverage request<select name="leverage"><option>1:100</option><option>1:200</option><option>1:500</option><option>1:1000</option><option>1:2000</option><option>Unlimited</option></select></label><label>Account currency<select name="currency"><option value="USD">USD · US Dollar</option></select></label></div>
 <p class="bb-aw-note">Available account settings remain subject to existing BIGBULLS eligibility and server-side validation.</p></section>
 <section class="bb-aw-step" data-aw-step="3"><p class="eyebrow">STEP 3 · PERSONALIZE</p><h3>Name your account</h3><p class="muted">Add a nickname to identify this account in your dashboard.</p>
 <label>Account nickname<input name="display_name" maxlength="40" placeholder="e.g. Gold Scalping" autocomplete="off"></label><p class="bb-aw-note">Optional · Maximum 40 characters. A default name is assigned if left blank.</p>
 <div class="bb-aw-summary"><b>Account summary</b><div><span>Environment</span><b data-aw-summary="mode">${initial.toUpperCase()}</b></div><div><span>Trading type</span><b data-aw-summary="type">Standard</b></div><div><span>Leverage</span><b data-aw-summary="leverage">1:100</b></div><div><span>Currency</span><b data-aw-summary="currency">USD</b></div><div><span>Nickname</span><b data-aw-summary="name">Default name</b></div></div><p class="bb-aw-note">Your account uses the built-in BIGBULLS Terminal. No MT5 connection is required.</p></section>
 <div class="bb-aw-actions"><button type="button" class="portal-secondary bb-aw-back" data-aw-back hidden>Back</button><button type="button" class="portal-primary" data-aw-next>Continue →</button><button class="portal-primary" type="submit" data-aw-submit hidden>Create Trading Account</button></div><div data-page-message role="status" aria-live="polite"></div></form><button class="copy-wallet" type="button" data-close>Cancel</button>`;
 showModal();
}

async function manageClientAccount(id,action){
 let displayName=null;
 if(action==="rename"){displayName=await bbPrompt("Enter a new display name (1–40 characters):");if(displayName===null)return;displayName=displayName.trim();if(!displayName||displayName.length>40){await bbAlert("Name must contain 1–40 characters.");return;}}
 if(action==="delete"&&!await bbConfirm("Delete this account record from your active account view?"))return;
 if(action==="archive"&&!await bbConfirm("Archive this account?"))return;
 const {error}=await sb.rpc("manage_client_trading_account",{p_account_id:id,p_action:action,p_display_name:displayName});
 if(error){await bbAlert("Account action failed: "+error.message);return;}
 await loadClientTradingAccounts();
}
async function refreshMainWalletHeader(){
 if(!sb||!user)return;const node=document.getElementById("header-wallet-balance");if(!node)return;
 const {data,error}=await sb.rpc("ensure_client_wallet");
 if(error){node.textContent="Unavailable";console.warn("Main wallet header balance failed:",error);return;}
 node.textContent="$"+Number(data||0).toFixed(2);
}
async function renderClientPreferences(box){
 if(!box||!sb||!user)return;
 box.innerHTML='<h3>Notification preferences</h3><p class="muted">Loading your saved preferences…</p>';
 const [notifications,daily]=await Promise.all([
  sb.from("notification_preferences").select("push_enabled,deposits_withdrawals,kyc_updates,trade_updates,marketing_updates").eq("user_id",user.id).maybeSingle(),
  sb.from("daily_email_preferences").select("daily_statement_enabled,kyc_reminder_enabled,ib_marketing_enabled").eq("user_id",user.id).maybeSingle()
 ]);
 if(notifications.error||daily.error){box.innerHTML='<h3>Notification preferences</h3><p class="notice error">Preferences could not be loaded: '+esc(notifications.error?.message||daily.error?.message)+'</p>';return;}
 const n=notifications.data||{},d=daily.data||{};
 const check=(name,label,checked,description)=>'<label class="bb-preference-row"><span><b>'+label+'</b><small>'+description+'</small></span><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'></label>';
  box.innerHTML='<h3>Notification preferences</h3><p class="muted">Choose which account events can notify you. Changes apply to this signed-in account.</p><form id="client-preferences-form" class="client-form"><section class="bb-preference-group"><h4>PUSH NOTIFICATIONS</h4>'+
  check("push_enabled","Push notifications",n.push_enabled!==false,"Master switch for device push alerts. Device permission is still required.")+
  check("deposits_withdrawals","Deposits & withdrawals",n.deposits_withdrawals!==false,"Payment submissions, approvals and payout status.")+
  check("kyc_updates","KYC updates",n.kyc_updates!==false,"Verification requests, approval and rejection updates.")+
  check("trade_updates","Trading updates",n.trade_updates!==false,"Order execution, position and account trading updates.")+
  check("marketing_updates","Platform announcements",n.marketing_updates===true,"Optional product and platform announcements.")+
  '</section><section class="bb-preference-group"><h4>EMAIL PREFERENCES</h4>'+
  check("daily_statement_enabled","Daily account statement",d.daily_statement_enabled!==false,"Daily email summary of account activity.")+
  check("kyc_reminder_enabled","KYC reminders",d.kyc_reminder_enabled!==false,"Reminders when verification is incomplete.")+
  check("ib_marketing_enabled","IB marketing emails",d.ib_marketing_enabled===true,"Optional partner and Introducing Broker marketing emails.")+
  '</section><button class="portal-primary" type="submit">Save preferences</button><div data-page-message role="status" aria-live="polite"></div></form>';
}
async function loadWalletHistory(){
 const box=document.getElementById('wallet-history-list');if(!box||!sb||!user)return;
 box.textContent='Loading wallet history…';
 const [wallet,transfers]=await Promise.all([
  sb.from('wallet_transactions').select('id,kind,asset,network,amount_usd,status,tx_hash,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(50),
  sb.from('client_fund_transfers').select('id,from_type,from_account_id,to_type,to_account_id,amount,status,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(50)
 ]);
 if(wallet.error||transfers.error){box.textContent='Wallet history unavailable: '+(wallet.error?.message||transfers.error?.message);return;}
 const items=[...(wallet.data||[]).map(x=>({...x,kindLabel:x.kind+' · '+x.asset+' / '+x.network,amountValue:x.amount_usd,detail:x.tx_hash||''})),...(transfers.data||[]).map(x=>({...x,kindLabel:(x.from_type==='wallet'?'Main Wallet':'Trading account')+' → '+(x.to_type==='wallet'?'Main Wallet':'Trading account'),amountValue:x.amount,detail:'Reference '+x.id}))].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 box.innerHTML='';if(!items.length){box.textContent='No wallet activity yet.';return;}
 items.forEach(x=>{const row=document.createElement('div');row.className='admin-row';const info=document.createElement('span');const heading=document.createElement('b');heading.textContent=x.kindLabel;const detail=document.createElement('small');detail.textContent=new Date(x.created_at).toLocaleString()+(x.detail?' · '+x.detail:'');info.append(heading,detail);const amount=document.createElement('b');amount.textContent='$'+Number(x.amountValue||0).toFixed(2);const status=document.createElement('em');status.className='status-'+x.status;status.textContent=x.status;row.append(info,amount,status);box.append(row);});
}
let bbQrLibraryPromise=null;
function loadQrLibrary(url){
 if(window.QRCode)return Promise.resolve();
 if(bbQrLibraryPromise)return bbQrLibraryPromise;
 bbQrLibraryPromise=new Promise((resolve,reject)=>{
  const script=document.createElement("script");script.src=url;script.async=true;
  script.onload=()=>window.QRCode?resolve():reject(new Error("QR library unavailable"));
  script.onerror=()=>reject(new Error("QR library failed"));document.head.appendChild(script);
 }).catch(error=>{bbQrLibraryPromise=null;throw error;});
 return bbQrLibraryPromise;
}
async function renderDepositQr(node,address){
 if(!node||!address)return;
 const normalized=String(address).trim();if(!normalized)return;
 if(node.dataset.qrAddress===normalized&&node.querySelector("canvas, img, table"))return;
 node.dataset.qrAddress=normalized;node.setAttribute("aria-label","QR code for the selected Admin deposit address");
 node.classList.remove("qr-unavailable");
 if(!node.querySelector(".qr-loading"))node.innerHTML='<span class="qr-loading">Preparing secure QR…</span>';
 try{
  if(!window.QRCode){
   try{await loadQrLibrary("https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js");}
   catch(_){await loadQrLibrary("https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js");}
  }
  if(!node.isConnected||node.dataset.qrAddress!==normalized)return;
  node.replaceChildren();
  new window.QRCode(node,{text:normalized,width:192,height:192,colorDark:"#101827",colorLight:"#ffffff",correctLevel:window.QRCode.CorrectLevel.M});
  node.dataset.qrReady="true";
 }catch(error){
  if(!node.isConnected||node.dataset.qrAddress!==normalized)return;
  node.textContent="QR unavailable right now. Copy the Admin address below.";
  node.classList.add("qr-unavailable");console.error("Deposit QR generation failed:",error);
 }
}
function showSelectedWallet(wallets){const id=document.getElementById("deposit-asset")?.value,w=wallets.find(x=>String(x.id)===String(id)),box=document.getElementById("selected-wallet");if(!box||!w)return;box.innerHTML='<div class="wallet-address-card"><small>ADMIN CONTROLLED · '+esc(w.asset)+' / '+esc(w.network)+'</small><div class="deposit-qr" id="deposit-wallet-qr" aria-label="Deposit wallet QR code"></div><code>'+esc(w.address)+'</code><button type="button" data-copy-address="'+esc(w.address)+'">Copy address</button><p>'+esc(w.label||"Official deposit wallet")+'</p></div><form class="client-form" id="wallet-form"><input type="hidden" name="kind" value="deposit"><label>Amount (USD equivalent)<input name="amount_usd" type="number" min="1" step=".01" required></label><label>Amount in crypto<input name="amount_crypto" required></label><label>Blockchain TXID<input name="tx_hash" required></label><button class="portal-primary">Submit for verification</button></form><div data-page-message></div><div class="notice">Only send the selected asset on the exact network. Admin must verify the blockchain transaction before approval.</div>';renderDepositQr(document.getElementById("deposit-wallet-qr"),w.address);}
async function submitHandler(e){
 const f=e.target;if(!(f instanceof HTMLFormElement))return;
 if(f.id==="client-preferences-form"){
  e.preventDefault();
  const out=f.querySelector("[data-page-message]"),d=new FormData(f);
  const notifications={user_id:user.id,push_enabled:d.has("push_enabled"),deposits_withdrawals:d.has("deposits_withdrawals"),kyc_updates:d.has("kyc_updates"),trade_updates:d.has("trade_updates"),marketing_updates:d.has("marketing_updates"),updated_at:new Date().toISOString()};
  const daily={user_id:user.id,daily_statement_enabled:d.has("daily_statement_enabled"),kyc_reminder_enabled:d.has("kyc_reminder_enabled"),ib_marketing_enabled:d.has("ib_marketing_enabled"),updated_at:new Date().toISOString()};
  const [nResult,dResult]=await Promise.all([
   sb.from("notification_preferences").upsert(notifications,{onConflict:"user_id"}),
   sb.from("daily_email_preferences").upsert(daily,{onConflict:"user_id"})
  ]);
  if(nResult.error||dResult.error){if(out)out.textContent="Preferences were not fully saved: "+(nResult.error?.message||dResult.error?.message);return;}
  if(out)out.textContent="Your notification preferences have been saved.";
  return;
 }
 if(f.id==="signup-form"||f.id==="login-form"){
  e.preventDefault();
  if(f.dataset.explicitAuthSubmit!=="1")return;
  delete f.dataset.explicitAuthSubmit;
  const d=new FormData(f),b=f.querySelector("button");
  if(!sb){message("Account service is unavailable. Refresh the page and try again.",true);return;}
  b.disabled=true;b.textContent="Please wait…";
  try{
   if(f.id==="signup-form"){
    const {data,error}=await sb.auth.signUp({
     email:String(d.get("email")).trim(),
     password:String(d.get("password")),
     options:{emailRedirectTo:location.origin+location.pathname,data:{
      full_name:String(d.get("full_name")).trim(),
      country:String(d.get("country")||""),
      phone:String(d.get("phone")||""),
      account_type:String(d.get("account_type")||"Individual"),
      referral_code:String(d.get("referral_code")||"")
     }}
    });
    if(error)throw error;
    if(data?.session&&data?.user){
     user=data.user;
     await showApp("dashboard");
    }else{
     message("Registration submitted. Check your email and verify your address, then log in.",false);
     b.disabled=false;b.textContent="Create account";
    }
   }else{
    const {data,error}=await sb.auth.signInWithPassword({
     email:String(d.get("email")).trim(),
     password:String(d.get("password"))
    });
    if(error)throw error;
    user=data?.user||data?.session?.user||null;
    if(!user)throw new Error("Login succeeded but no active session was returned. Please try again.");
    await showApp("dashboard");
   }
  }catch(err){
   console.error("Authentication / portal opening error:",err);
   message(err?.message||"Authentication failed. Please try again.",true);
   b.disabled=false;b.textContent=f.id==="signup-form"?"Create account":"Secure login";
  }
  return;
 }

 if(f.id==="bb-admin-user-form"){
  e.preventDefault();if(!isAdmin()){message("Administrator permission required.",true);return;}
  const d=new FormData(f),email=String(d.get("email")||"").trim(),button=f.querySelector("button"),out=f.querySelector("[data-page-message]");
  button.disabled=true;button.textContent="Granting access…";
  try{const {error}=await sb.rpc("admin_set_user_role",{p_email:email,p_make_admin:true});if(error)throw error;if(out)out.textContent="Administrator access granted. Ask this user to sign out and sign in again.";f.reset();await loadAdminUsers();}
  catch(err){if(out)out.textContent=err.message||"Could not grant admin access.";}
  finally{button.disabled=false;button.textContent="Grant admin access";}
  return;
 }
 if(f.id==="echo-purchase-form"){e.preventDefault();if(!user||!sb){await bbAlert("Please log in before submitting your payment TXID.");return;}const d=new FormData(f),txid=String(d.get("txid")||"").trim(),button=f.querySelector("button[type=submit]"),out=f.querySelector("[data-page-message]");if(txid.length<11){if(out)out.textContent="Enter a valid blockchain TXID.";return;}button.disabled=true;button.textContent="Submitting order…";const {error}=await sb.from("product_orders").insert({user_id:user.id,product_code:"BIGBULLS_AI_ECHO",amount_usd:199,payment_method:"USDT_TRC20",payment_reference:txid,status:"pending"});button.disabled=false;button.textContent="Submit payment for verification";if(out)out.textContent=error?"Order submission failed: "+error.message:"Payment TXID submitted. Your order is pending admin blockchain verification.";if(!error)button.disabled=true;return;}
 if(f.id==="account-deposit-form"){
  e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();
  const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector('button[type="submit"]'),proof=d.get("proof"),ctx=window.bbFinancialContext,accountId=ctx?.accountId;
  const amountUsd=Number(d.get("amount_usd")),amountCrypto=Number(d.get("amount_crypto")),txHash=String(d.get("tx_hash")||"").trim();
  if(!accountId||!ctx||!user){if(out)out.textContent="Your secure account session expired. Refresh and sign in again.";return;}
  const account=(window.bbClientAccounts||[]).find(x=>x.id===accountId);
  if(!account||account.account_mode!=="real"||account.status!=="approved"||account.archived_at||account.deleted_at){if(out)out.textContent="Funding is available only for active, approved Real accounts.";return;}
  const selectedWalletId=String(d.get("wallet_id")||""),selectedMethod=ctx.methods.find(x=>String(x.id)===selectedWalletId);if(!selectedMethod||!selectedMethod.is_enabled||selectedMethod.coming_soon){if(out)out.textContent="This payment method is Coming Soon and cannot accept deposits yet.";return;}const minDeposit=Number(selectedMethod.min_amount_usd||1),maxDeposit=selectedMethod.max_amount_usd==null?Infinity:Number(selectedMethod.max_amount_usd);if(!(amountUsd>=minDeposit&&amountUsd<=maxDeposit)||!(amountCrypto>0)||txHash.length<11){if(out)out.textContent="Check the minimum/maximum USD amount, crypto amount and blockchain TXID for the selected network.";return;}
  if(!(proof instanceof File)||!proof.size){if(out)out.textContent="Payment proof is required. Please attach your transfer screenshot or PDF.";return;}
  const uploadedPath=f.elements.proof.dataset.uploadedPath;
  if(!uploadedPath){if(out)out.textContent="Payment proof is not uploaded yet. Wait for the secure upload to finish or select it again.";return;}
  if(button.disabled){if(out)out.textContent="Please wait for the proof upload to finish.";return;}
  button.disabled=true;button.textContent="Submitting deposit request…";
  try{
   const walletId=String(d.get("wallet_id")),w=selectedMethod;
   if(!w)throw new Error("Select a valid active Admin payment method.");
   const {data:tx,error}=await sb.from("wallet_transactions").insert({user_id:user.id,account_id:accountId,kind:"deposit",asset:w.asset,network:w.network,destination_address:w.address,amount_usd:amountUsd,amount_crypto:amountCrypto,tx_hash:txHash,proof_path:uploadedPath,status:"pending"}).select("id,invoice_id").single();
   if(error)throw error;
   body.innerHTML='<p class="eyebrow">DEPOSIT SUBMITTED</p><h2>Request received</h2><div class="notice">Invoice '+esc(tx.invoice_id)+' is pending Admin verification. Your Real account balance will update only after payment verification and approval.</div><button class="portal-primary" type="button" data-close>Close</button>';
   await loadClientTradingAccounts();
  }catch(err){
   if(out){out.classList.add("error");out.textContent="Deposit request failed: "+(err?.message||"Please check the details and try again.");}
   button.disabled=false;button.textContent="Submit deposit request";
  }
  return;
 }
 if(f.id==="account-withdrawal-form"){
  e.preventDefault();
  const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),ctx=window.bbFinancialContext,account=(window.bbClientAccounts||[]).find(x=>x.id===ctx?.accountId);
  if(!ctx||!account||account.account_mode!=="real"||account.status!=="approved"||account.archived_at||account.deleted_at){if(out)out.textContent="Withdrawals are available only from an active, approved Real account.";return;}
  const method=ctx.methods.find(w=>w.asset===String(d.get("asset"))&&w.network===String(d.get("network")));
  if(!method){if(out)out.textContent="Withdrawal network is no longer active. Reopen the withdrawal form.";return;}
  const amount=Number(d.get("amount_usd")),amountCrypto=Number(d.get("amount_crypto")),destination=String(d.get("destination_address")||"").trim();
  if(!(amount>0)||!(amountCrypto>0)||destination.length<=10){if(out)out.textContent="Enter a valid amount, crypto quantity and a receiving address of at least 11 characters.";return;}
  button.disabled=true;button.textContent="Checking available balance…";
  try{
   const {data:reservedRows,error:reserveError}=await sb.from("wallet_transactions").select("amount_usd").eq("account_id",ctx.accountId).eq("kind","withdrawal").in("status",["pending","otp_pending","processing"]);
   if(reserveError)throw reserveError;
   const reserved=(reservedRows||[]).reduce((sum,x)=>sum+Number(x.amount_usd||0),0),available=Math.max(0,Number(account.balance||0)-reserved);
   if(amount>available)throw new Error("Amount exceeds available balance after pending withdrawal holds. Available: "+account.currency+" "+available.toFixed(2));
   button.textContent="Submitting withdrawal request…";
   const idempotencyKey=crypto.randomUUID();
   const {data:tx,error}=await sb.from("wallet_transactions").insert({user_id:user.id,account_id:ctx.accountId,kind:"withdrawal",asset:method.asset,network:method.network,destination_address:destination,amount_usd:amount,amount_crypto:amountCrypto,status:"pending",withdrawal_method:method.method_key||method.method_type||"manual",withdrawal_method_label:method.display_name||method.label||method.asset+" · "+method.network,withdrawal_details:{destination_address:destination},idempotency_key:idempotencyKey}).select("id,invoice_id").single();
   if(error)throw error;
   const otp=await sb.functions.invoke("withdrawal-otp",{body:{action:"request",transaction_id:tx.id}});
   if(otp.error||otp.data?.error)throw new Error(otp.data?.error||otp.error?.message||"Withdrawal OTP could not be sent.");
   body.innerHTML='<div class="bb-withdrawal-receipt" style="font-family:Inter,Arial,sans-serif;color:#182230;background:#fff;border:1px solid #dbeafe;border-radius:16px;padding:18px"><h3>Verify withdrawal by email</h3><p>A 6-digit code was sent to your registered email. Your payout remains pending until verification and manual Admin processing.</p><form id="bb-account-withdrawal-otp" class="client-form"><label>6-digit email OTP<input name="otp" inputmode="numeric" autocomplete="one-time-code" minlength="6" maxlength="6" pattern="[0-9]{6}" required></label><button class="portal-primary" type="submit">Verify & submit withdrawal</button><div data-page-message role="status" aria-live="polite"></div></form></div>';
   const otpForm=document.getElementById("bb-account-withdrawal-otp");
   otpForm.addEventListener("submit",async ev=>{ev.preventDefault();const submitButton=otpForm.querySelector("button"),message=otpForm.querySelector("[data-page-message]"),code=String(new FormData(otpForm).get("otp")||"").trim();submitButton.disabled=true;submitButton.textContent="Verifying…";try{const verified=await sb.functions.invoke("withdrawal-otp",{body:{action:"verify",transaction_id:tx.id,otp:code}});if(verified.error||verified.data?.error)throw new Error(verified.data?.error||verified.error?.message||"OTP verification failed.");const reserved=await sb.rpc("create_withdrawal_intent",{p_transaction_id:tx.id,p_idempotency_key:idempotencyKey});if(reserved.error)throw reserved.error;body.innerHTML='<div class="bb-withdrawal-receipt" style="font-family:Inter,Arial,sans-serif;color:#182230;background:#fff;border:1px solid #dbeafe;border-radius:16px;padding:18px"><h3>Withdrawal submitted</h3><p><b>'+esc(account.currency||"USD")+' '+amount.toFixed(2)+'</b></p><p>'+esc(method.display_name||method.asset+" · "+method.network)+'</p><p>Receipt: '+esc(tx.invoice_id||"Pending reference")+'</p><p>Destination: <span style="overflow-wrap:anywhere">'+esc(destination)+'</span></p><p><b>Pending manual Admin payout</b></p><button class="portal-primary" type="button" data-close>Done</button></div>';await loadClientTradingAccounts();}catch(err){message.textContent=err.message||"OTP verification failed.";submitButton.disabled=false;submitButton.textContent="Verify & submit withdrawal";}});
   await loadClientTradingAccounts();
  }catch(error){if(out)out.textContent=error?.message||"Withdrawal request failed.";button.disabled=false;button.textContent="Submit withdrawal request";}
  return;
 }
 if(f.id==="bb-main-wallet-withdrawal-form"){
  e.preventDefault();
  const d=new FormData(f),button=f.querySelector("button"),out=f.querySelector("[data-page-message]"),methodId=String(d.get("method_id")||"");
  const amount=Number(d.get("amount_usd")),amountCrypto=Number(d.get("amount_crypto")),destination=String(d.get("destination_address")||"").trim();
  if(!(amount>0)||!(amountCrypto>0)||destination.length<5||!methodId){if(out)out.textContent="Enter a valid amount, method and receiving destination.";return;}
  button.disabled=true;button.textContent="Checking Main Wallet…";
  try{
   const [wallet,holds,methodResult]=await Promise.all([sb.rpc("ensure_client_wallet"),sb.from("wallet_transactions").select("amount_usd").eq("user_id",user.id).is("account_id",null).eq("kind","withdrawal").in("status",["pending","otp_pending","processing"]),sb.from("cashier_methods").select("id,method_key,display_name,asset,network,is_enabled,coming_soon").eq("id",methodId).single()]);
   if(wallet.error||holds.error||methodResult.error)throw wallet.error||holds.error||methodResult.error;
   const method=methodResult.data;if(!method?.is_enabled||method.coming_soon)throw new Error("This withdrawal method is no longer Live.");
   const reserved=(holds.data||[]).reduce((n,x)=>n+Number(x.amount_usd||0),0),available=Math.max(0,Number(wallet.data||0)-reserved);
   if(amount>available)throw new Error("Amount exceeds available Main Wallet balance after payout locks. Available: $"+available.toFixed(2));
   button.textContent="Requesting email OTP…";
   const idem=crypto.randomUUID();
   const {data:tx,error}=await sb.from("wallet_transactions").insert({user_id:user.id,account_id:null,kind:"withdrawal",asset:method.asset||"USD",network:method.network||"manual",destination_address:destination,amount_usd:amount,amount_crypto:amountCrypto,status:"pending",withdrawal_method:method.method_key,withdrawal_method_label:method.display_name,withdrawal_details:{destination_address:destination},idempotency_key:idem}).select("id,invoice_id").single();
   if(error)throw error;
   const otp=await sb.functions.invoke("withdrawal-otp",{body:{action:"request",transaction_id:tx.id}});
   if(otp.error||otp.data?.error)throw new Error(otp.data?.error||otp.error?.message||"Withdrawal OTP could not be sent.");
   const host=f.parentElement;
   host.innerHTML='<h3>Verify Main Wallet withdrawal</h3><p>A 6-digit email code was sent to your registered email.</p><form id="bb-main-wallet-otp" class="client-form"><label>6-digit OTP<input name="otp" inputmode="numeric" autocomplete="one-time-code" minlength="6" maxlength="6" pattern="[0-9]{6}" required></label><button class="portal-primary" type="submit">Verify & submit withdrawal</button><div data-page-message role="status" aria-live="polite"></div></form>';
   const otpForm=host.querySelector("#bb-main-wallet-otp");
   otpForm.addEventListener("submit",async ev=>{ev.preventDefault();const b=otpForm.querySelector("button"),msg=otpForm.querySelector("[data-page-message]"),code=String(new FormData(otpForm).get("otp")||"").trim();b.disabled=true;b.textContent="Verifying…";try{const verified=await sb.functions.invoke("withdrawal-otp",{body:{action:"verify",transaction_id:tx.id,otp:code}});if(verified.error||verified.data?.error)throw new Error(verified.data?.error||verified.error?.message||"OTP verification failed.");const reservedResult=await sb.rpc("create_withdrawal_intent",{p_transaction_id:tx.id,p_idempotency_key:idem});if(reservedResult.error)throw reservedResult.error;host.innerHTML='<div class="bb-withdrawal-receipt"><h3>Withdrawal submitted</h3><p>$'+amount.toFixed(2)+' · '+esc(method.display_name)+'</p><p>Receipt: '+esc(tx.invoice_id||"Pending reference")+'</p><p><b>Pending manual Admin payout</b></p><button class="portal-primary" type="button" data-wallet-tab="history">Done · View wallet history</button></div>';await loadPageData();}catch(error){msg.textContent=error?.message||"OTP verification failed.";b.disabled=false;b.textContent="Verify & submit withdrawal";}});
  }catch(error){out.textContent=error?.message||"Withdrawal request failed.";button.disabled=false;button.textContent="Continue to email OTP";}
  return;
 }
 if(f.id==="wallet-form"){
  e.preventDefault();
  const d=new FormData(f),walletId=String(d.get("wallet_id")||""),msg=f.querySelector("[data-page-message]")||f.parentElement.querySelector("[data-page-message]"),amountUsd=Number(d.get("amount_usd")),amountCrypto=Number(d.get("amount_crypto")),txHash=String(d.get("tx_hash")||"").trim();
  if(!walletId||!(amountUsd>0)||!(amountCrypto>0)||txHash.length<11){if(msg)msg.textContent="Enter valid USD and crypto amounts and provide a valid blockchain TXID.";return;}
  const {data:m,error:methodError}=await sb.from("cashier_methods").select("id,asset,network,admin_deposit_address,admin_iban_or_handle,is_enabled,coming_soon,min_amount_usd,max_amount_usd").eq("id",walletId).single();
  if(methodError||!m||!m.is_enabled||m.coming_soon){if(msg)msg.textContent="This payment method is unavailable or Coming Soon.";return;}
  const address=m.admin_deposit_address||m.admin_iban_or_handle||"";
  if(!(amountUsd>=Number(m.min_amount_usd||1))||(m.max_amount_usd!=null&&amountUsd>Number(m.max_amount_usd))){if(msg)msg.textContent="Amount is outside this method's configured limits.";return;}
  const {data:tx,error}=await sb.from("wallet_transactions").insert({user_id:user.id,account_id:null,kind:"deposit",asset:m.asset||"USD",network:m.network||"manual",destination_address:address,amount_usd:amountUsd,amount_crypto:amountCrypto,tx_hash:txHash,status:"pending"}).select("id,invoice_id").single();
  if(msg)msg.textContent=error?"Request failed: "+error.message:"Deposit request "+esc(tx?.invoice_id||"")+" submitted for Main Wallet verification.";
  if(!error){f.reset();await loadPageData();}
  return;
 }
 if(f.id==="kyc-form"){
   e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();
   const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),front=d.get("document_front"),back=d.get("document_back"),allowed=["image/jpeg","image/png","image/webp","application/pdf"],minBytes=100*1024,maxBytes=20*1024*1024;
   const mimeForFile=file=>{const ext=String(file?.name||"").split(".").pop().toLowerCase();const byExt={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",pdf:"application/pdf"};const typed=String(file?.type||"").toLowerCase();if(allowed.includes(typed))return typed;if(typed==="image/jpg"||typed==="image/pjpeg")return "image/jpeg";return byExt[ext]||"";};
   const showKycError=message=>{if(out){out.textContent=message;out.classList.add("error");}};
   if(!button){showKycError("KYC submit control is unavailable. Please refresh once and retry.");return;}
   if(!user?.id||!sb){showKycError("Your secure session has expired. Please sign in again and retry.");return;}
   if(!(front instanceof File)||!front.size){showKycError("Please select the front of your identity document.");return;}
   const documentType=String(d.get("document_type")||"");
   if(!["CNIC","Passport","Driving License"].includes(documentType)){showKycError("Select a valid identity document type.");return;}
   if(["CNIC","Driving License"].includes(documentType)&&(!(back instanceof File)||!back.size)){showKycError("Upload both front and back sides for CNIC / Driving License.");return;}
   for(const [label,doc] of [["Front",front],["Back",back]]){
    if(!(doc instanceof File)||!doc.size)continue;
    if(doc.size<minBytes){showKycError(label+" document must be at least 100 KB.");return;}
    if(doc.size>maxBytes){showKycError(label+" document exceeds the 20 MB limit.");return;}
    if(!mimeForFile(doc)){showKycError(label+" document must be JPG, PNG, WEBP or PDF.");return;}
   }
   const selectedCountry=String(d.get("country")||"").trim();const validKycCountries=["Afghanistan","Albania","Algeria","Andorra","Angola","Antigua and Barbuda","Argentina","Armenia","Australia","Austria","Azerbaijan","Bahamas","Bahrain","Bangladesh","Barbados","Belarus","Belgium","Belize","Benin","Bhutan","Bolivia","Bosnia and Herzegovina","Botswana","Brazil","Brunei","Bulgaria","Burkina Faso","Burundi","Cabo Verde","Cambodia","Cameroon","Canada","Central African Republic","Chad","Chile","China","Colombia","Comoros","Congo","Costa Rica","Côte d’Ivoire","Croatia","Cuba","Cyprus","Czechia","Democratic Republic of the Congo","Denmark","Djibouti","Dominica","Dominican Republic","Ecuador","Egypt","El Salvador","Equatorial Guinea","Eritrea","Estonia","Eswatini","Ethiopia","Fiji","Finland","France","Gabon","Gambia","Georgia","Germany","Ghana","Greece","Grenada","Guatemala","Guinea","Guinea-Bissau","Guyana","Haiti","Honduras","Hungary","Iceland","India","Indonesia","Iran","Iraq","Ireland","Italy","Jamaica","Japan","Jordan","Kazakhstan","Kenya","Kiribati","Kuwait","Kyrgyzstan","Laos","Latvia","Lebanon","Lesotho","Liberia","Libya","Liechtenstein","Lithuania","Luxembourg","Madagascar","Malawi","Malaysia","Maldives","Mali","Malta","Marshall Islands","Mauritania","Mauritius","Mexico","Micronesia","Moldova","Monaco","Mongolia","Montenegro","Morocco","Mozambique","Myanmar","Namibia","Nauru","Nepal","Netherlands","New Zealand","Nicaragua","Niger","Nigeria","North Korea","North Macedonia","Norway","Oman","Pakistan","Palau","Palestine","Panama","Papua New Guinea","Paraguay","Peru","Philippines","Poland","Portugal","Qatar","Romania","Russia","Rwanda","Saint Kitts and Nevis","Saint Lucia","Saint Vincent and the Grenadines","Samoa","San Marino","Sao Tome and Principe","Saudi Arabia","Senegal","Serbia","Seychelles","Sierra Leone","Singapore","Slovakia","Slovenia","Solomon Islands","Somalia","South Africa","South Korea","South Sudan","Spain","Sri Lanka","Sudan","Suriname","Sweden","Switzerland","Syria","Taiwan","Tajikistan","Tanzania","Thailand","Timor-Leste","Togo","Tonga","Trinidad and Tobago","Tunisia","Türkiye","Turkmenistan","Tuvalu","Uganda","Ukraine","United Arab Emirates","United Kingdom","United States","Uruguay","Uzbekistan","Vanuatu","Vatican City","Venezuela","Vietnam","Yemen","Zambia","Zimbabwe","Kosovo"];if(!String(d.get("first_name")||"").trim()||!String(d.get("last_name")||"").trim()||!String(d.get("document_number")||"").trim()||!String(d.get("dob")||"")||!selectedCountry||!String(d.get("address")||"").trim()){showKycError("Complete your first name, last name, ID number, date of birth, country and address.");return;}if(!validKycCountries.some(country=>country.toLowerCase()===selectedCountry.toLowerCase())){showKycError("Please choose a valid country from the searchable country list.");return;}
   let frontPath=f.elements.document_front.dataset.uploadedPath||"",backPath=f.elements.document_back.dataset.uploadedPath||null;
   button.disabled=true;button.textContent="Uploading & submitting…";if(out){out.textContent="Checking documents and securely saving your KYC request…";out.classList.remove("error");}
   const newlyUploaded=[];let submissionSaved=false;
   try{
    const ensureKycUpload=async(input,file,label)=>{
     if(!file||!file.size)return null;
     if(input.dataset.uploadedPath)return input.dataset.uploadedPath;
     const mime=mimeForFile(file);
     if(!mime)throw new Error(label+" document must be JPG, PNG, WEBP or PDF.");
     if(file.size<100*1024)throw new Error(label+" document must be at least 100 KB.");
     if(file.size>maxBytes)throw new Error(label+" document exceeds the 20 MB limit.");
     if(out)out.textContent="Uploading "+label.toLowerCase()+" document securely…";
     const safeName=String(file.name||"document").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-110);
     const path=user.id+"/"+Date.now()+"-"+input.name+"-"+safeName;
     const {error:uploadError}=await sb.storage.from("kyc-documents").upload(path,file,{contentType:mime,cacheControl:"3600",upsert:false});
     if(uploadError)throw new Error(label+" document upload failed: "+uploadError.message);
     newlyUploaded.push(path);input.dataset.uploadedPath=path;
     return path;
    };
    frontPath=await ensureKycUpload(f.elements.document_front,front,"Front");
    backPath=await ensureKycUpload(f.elements.document_back,back,"Back");
    if(!frontPath)throw new Error("Please upload the front of your identity document.");
    if(["CNIC","Driving License"].includes(documentType)&&!backPath)throw new Error("Please upload both front and back sides for CNIC / Driving License.");
    if(out)out.textContent="Documents uploaded. Saving your KYC request…";
    const firstName=String(d.get("first_name")||"").trim(),lastName=String(d.get("last_name")||"").trim(),documentNumber=String(d.get("document_number")||"").trim();
    const payload={user_id:user.id,first_name:firstName,last_name:lastName,document_number:documentNumber,legal_name:(firstName+" "+lastName).trim(),date_of_birth:String(d.get("dob")),country:String(d.get("country")).trim(),residential_address:String(d.get("address")).trim(),document_type:documentType,document_front_path:frontPath,document_back_path:backPath,status:"pending",rejection_reasons:[]};
    const {data:submission,error}=await sb.from("kyc_submissions").insert(payload).select("id,status,created_at").single();
    if(error)throw new Error("Documents are uploaded, but KYC request could not be saved: "+error.message);
    if(!submission?.id)throw new Error("KYC request could not be confirmed. Please refresh your KYC status before trying again.");
    submissionSaved=true;
    if(out){out.textContent="KYC submitted successfully. Your request is now visible to Admin for review.";out.classList.remove("error");}
    f.reset();for(const el of f.querySelectorAll('input[type="file"]'))delete el.dataset.uploadedPath;await loadPageData();
   }catch(err){if(!submissionSaved&&newlyUploaded.length)await sb.storage.from("kyc-documents").remove(newlyUploaded).catch(()=>{});showKycError(err?.message||"KYC submission failed. Please retry.");}
   finally{button.disabled=false;button.textContent="Submit KYC securely";}
   return;
  }
  if(f.matches("[data-support-message-form]")||f.matches("[data-admin-support-message-form]")){
  e.preventDefault();
  const admin=f.matches("[data-admin-support-message-form]"),ticketId=admin?f.getAttribute("data-admin-support-message-form"):f.getAttribute("data-support-message-form"),out=f.querySelector("[data-page-message]"),button=f.querySelector("button[type=submit]"),bodyText=String(new FormData(f).get("body")||"").trim();
  if(!user||!ticketId||bodyText.length<2||bodyText.length>5000){if(out)out.textContent="Enter a message between 2 and 5000 characters.";return;}
  if(admin&&!isAdmin()){if(out)out.textContent="Administrator permission required.";return;}
  button.disabled=true;button.textContent="Sending…";
  try{
   const {error}=await sb.from("support_ticket_messages").insert({ticket_id:ticketId,author_id:user.id,author_role:admin?"admin":"client",body:bodyText});
   if(error)throw error;
   if(admin){
    const {error:statusError}=await sb.rpc("admin_update_support_ticket",{p_ticket_id:ticketId,p_status:"in_progress",p_admin_reply:bodyText});
    if(statusError)throw statusError;
   }
   f.reset();if(out)out.textContent="Message sent successfully.";await loadPageData();
  }catch(err){if(out)out.textContent="Message could not be sent: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent=admin?"Send message to client":"Send message";}
  return;
 }
 if(f.id==="support-ticket-form"){
  e.preventDefault();
  if(!sb||!user){const out=f.querySelector("[data-page-message]");if(out)out.textContent="Please sign in again before submitting a ticket.";return;}
  const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button");
  const subject=String(d.get("subject")||"").trim(),category=String(d.get("category")||"other"),bodyText=String(d.get("message")||"").trim();
  if(subject.length<3||bodyText.length<10){if(out)out.textContent="Enter a clear subject and at least 10 characters describing the issue.";return;}
  button.disabled=true;button.textContent="Submitting…";
  try{const {data:ticket,error}=await sb.from("support_tickets").insert({user_id:user.id,subject,category,message:bodyText,status:"open"}).select("id").single();if(error)throw error;const {error:messageError}=await sb.from("support_ticket_messages").insert({ticket_id:ticket.id,author_id:user.id,author_role:"client",body:bodyText});if(messageError)throw messageError;f.reset();if(out)out.textContent="Ticket submitted successfully. BIGBULLS Support can now reply in this conversation.";await loadPageData();}
  catch(err){if(out)out.textContent="Ticket submission failed: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent="Submit support ticket";}
  return;
 }
 if(f.id==="partner-transfer-form"){
  e.preventDefault();const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),accountId=String(d.get("account_id")||""),amount=Number(d.get("amount"));
  if(!accountId||!Number.isFinite(amount)||amount<=0||Math.round(amount*100)!==amount*100){if(out)out.textContent="Choose an approved Real USD account and enter a valid amount.";return;}
  button.disabled=true;button.textContent="Transferring securely…";
  try{const {data,error}=await sb.rpc("partner_transfer_to_real_account",{p_account_id:accountId,p_amount:amount,p_note:"IB commission transfer to Real trading account"});if(error)throw error;if(out)out.textContent="Transfer completed · Reference "+String(data||"");f.reset();await loadPageData();await loadClientTradingAccounts();}
  catch(err){if(out)out.textContent="IB transfer failed: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent="Instant transfer to account";}
  return;
 }
 if(f.id==="partner-payout-form"){
  e.preventDefault();const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),amount=Number(d.get("amount")),method=String(d.get("payout_method")||""),destination=String(d.get("destination")||"").trim();
  if(!Number.isFinite(amount)||amount<=0||Math.round(amount*100)!==amount*100||destination.length<4||destination.length>500){if(out)out.textContent="Enter a valid payout amount and destination details.";return;}
  button.disabled=true;button.textContent="Submitting payout request…";
  try{const {data,error}=await sb.rpc("partner_request_payout",{p_amount:amount,p_payout_method:method,p_destination:destination});if(error)throw error;if(out)out.textContent="Withdrawal request submitted · Reference "+String(data||"");f.reset();await loadPageData();}
  catch(err){if(out)out.textContent="Payout request failed: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent="Request withdrawal";}
  return;
 }
 if(f.id==="admin-ib-role-form"){
  e.preventDefault();if(!isAdmin())return;const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button[type=submit]"),partnerId=String(d.get("partner_user_id")||"").trim(),role=String(d.get("ib_role")||"");
  if(!partnerId||!["normal","master"].includes(role)){if(out)out.textContent="Enter a valid approved partner UUID and role.";return;}
  button.disabled=true;button.textContent="Saving IB role…";
  try{const {error}=await sb.rpc("admin_set_partner_ib_role",{p_partner_user_id:partnerId,p_ib_role:role});if(error)throw error;if(out)out.textContent="IB role saved: "+role.toUpperCase();f.reset();await loadPageData();}
  catch(err){if(out)out.textContent="IB role update failed: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent="Save IB role";}
  return;
 }
 if(f.id==="admin-ib-adjust-form"){
  e.preventDefault();if(!isAdmin())return;const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),partnerId=String(d.get("partner_user_id")||"").trim(),direction=String(d.get("direction")||""),amount=Number(d.get("amount")),note=String(d.get("note")||"").trim();
  if(!partnerId||!["credit","debit"].includes(direction)||!Number.isFinite(amount)||amount<=0||Math.round(amount*100)!==amount*100||note.length<4){if(out)out.textContent="Enter a valid partner UUID, amount, direction and audit note.";return;}
  button.disabled=true;button.textContent="Applying audited adjustment…";
  try{const {error}=await sb.rpc("admin_adjust_partner_wallet",{p_partner_user_id:partnerId,p_direction:direction,p_amount:amount,p_note:note});if(error)throw error;if(out)out.textContent="IB wallet adjustment saved with audit record.";f.reset();await loadPageData();}
  catch(err){if(out)out.textContent="Adjustment failed: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent="Apply audited adjustment";}
  return;
 }
 if(f.id==="partner-form"){
  e.preventDefault();const d=new FormData(f),out=f.querySelector("[data-page-message]"),payload={user_id:user.id,partner_type:String(d.get("partner_type")),business_name:String(d.get("business_name")||"").trim()||null,website_or_social:String(d.get("website_or_social")||"").trim()||null,audience_size:String(d.get("audience_size")||"").trim()?Number(d.get("audience_size")):null,experience:String(d.get("experience")||"").trim()||null,status:"pending"};
  const {error}=await sb.from("partner_applications").insert(payload);if(out)out.textContent=error?error.message:"Partner application submitted for review.";if(!error)loadPageData();return;
 }
 if(f.id==="admin-commission-form"){
  e.preventDefault();if(!isAdmin())return;const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button[type=submit]"),lots=Number(d.get("verified_lots")),commission=Number(d.get("commission_usd")),partnerId=String(d.get("partner_user_id")||"").trim(),source=String(d.get("source_reference")||"").trim();
  if(!partnerId||!source||!Number.isFinite(lots)||lots<0||!Number.isFinite(commission)||commission<=0){if(out)out.textContent="Enter a valid partner ID, broker reference, lots and positive commission.";return;}
  button.disabled=true;const {error}=await sb.from("partner_commission_ledger").insert({partner_user_id:partnerId,referred_user_id:String(d.get("referred_user_id")||"").trim()||null,verified_lots:lots,commission_usd:commission,source_reference:source,admin_note:String(d.get("admin_note")||"").trim()||null,status:"pending",created_by:user.id});
  button.disabled=false;if(out)out.textContent=error?"Commission record failed: "+error.message:"Commission entry saved as pending review.";if(!error){f.reset();loadPageData();}return;
 }
 if(f.id==="bb-account-wizard"){
  e.preventDefault();const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector('button[type="submit"]');
  const mode=String(d.get("account_mode")),type=String(d.get("account_type")),currency=String(d.get("currency")),name=String(d.get("display_name")||"").trim(),leverage=String(d.get("leverage"));
  if(name.length>40){if(out)out.textContent="Nickname must be 40 characters or fewer.";return;}
  button.disabled=true;button.textContent="Creating securely…";
  try{
   const createdAt=new Date().toISOString();
   const {data:accountNumber,error}=await sb.rpc("create_client_trading_account",{p_account_mode:mode,p_account_type:type,p_currency:currency,p_display_name:(name||(mode==="real"?"Real Account":"Demo Account")),p_platform:"BIGBULLS",p_leverage:leverage});
   if(error)throw error;
   if(accountNumber===null||accountNumber===undefined||String(accountNumber).trim()==="")throw new Error("The account service did not return an account number. No success was assumed.");
   const accountNumberLabel=String(accountNumber);
   window.bbAccountMode=mode;
   await loadClientTradingAccounts();
   let lookup=await sb.from("trading_accounts").select("id,account_number,status,account_mode,currency").eq("user_id",user.id).eq("account_number",accountNumberLabel).eq("account_mode",mode).maybeSingle();
   let created=lookup.data||null;
   if(!created){
    lookup=await sb.from("trading_accounts").select("id,account_number,status,account_mode").eq("user_id",user.id).eq("account_mode",mode).gte("created_at",createdAt).order("created_at",{ascending:false}).limit(1).maybeSingle();
    created=lookup.data||null;
   }
   await loadClientTradingAccounts();
   const tradeButton=created?(created.status==="approved"?'<button class="portal-primary" type="button" id="bb-trade-created-account">Trade in BIGBULLS Terminal</button>':'<div class="notice">Your account request is submitted. BIGBULLS Terminal access will be available after account approval.</div>'):'<div class="notice">Your account creation request was accepted by the secure account service. Refresh My Accounts if it does not appear immediately.</div>';
   body.innerHTML='<p class="eyebrow">'+(created?.status==="approved"?"ACCOUNT CREATED · ACTIVE":"ACCOUNT REQUEST SUBMITTED")+'</p><h2>Your '+esc(mode.toUpperCase())+' account '+(created?.status==="approved"?"is ready":"request is submitted")+'</h2><p class="muted">Account #'+esc(accountNumberLabel)+' · '+esc(type)+' · '+esc(currency)+' · '+esc(leverage)+'</p><section class="account-credential-panel" style="margin:16px 0;padding:14px;border:1px solid var(--border,#e5e7eb);border-radius:14px;background:var(--surface-soft,#f8fafc);text-align:left"><strong style="display:block;margin-bottom:8px">BIGBULLS Trading Account</strong><div style="font-size:13px;line-height:1.7">Account number: <b>'+esc(accountNumberLabel)+'</b><br>Platform: <b>BIGBULLS Terminal</b></div><p class="muted" style="font-size:12px;margin:8px 0 0">Use the built-in BIGBULLS terminal to place and manage trades.</p></section>'+tradeButton+'<button class="copy-wallet" type="button" data-close>Done</button>';
   if(created)document.getElementById("bb-trade-created-account")?.addEventListener("click",()=>{window.__bbTerminalLaunchAccountId=created.id;navigateClientPage("terminal");});
  }catch(err){if(out)out.textContent=err.message||"Account creation failed.";button.disabled=false;button.textContent="Create account instantly";}
  return;
 }

 if(f.id==="account-transfer-form"){
  e.preventDefault();const d=new FormData(f),fromId=String(d.get("from_account")||""),toId=String(d.get("to_account")||""),amount=Number(d.get("amount")),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),accounts=window.bbClientAccounts||[],source=accounts.find(x=>x.id===fromId),target=accounts.find(x=>x.id===toId);
  if(!source||!target||fromId===toId||source.status!=="approved"||target.status!=="approved"||source.archived_at||target.archived_at||source.deleted_at||target.deleted_at||source.account_mode!=="real"||target.account_mode!=="real"||source.currency!=="USD"||target.currency!=="USD"||!(amount>0)||amount>Number(source.balance||0)){if(out)out.textContent="Choose two active Real USD accounts and an amount within the available balance.";return;}
  button.disabled=true;button.textContent="Processing securely…";
  const {data,error}=await sb.rpc("client_funds_transfer",{p_from_type:"account",p_from_account_id:fromId,p_to_type:"account",p_to_account_id:toId,p_amount:amount,p_idempotency_key:(f.dataset.idempotencyKey||(f.dataset.idempotencyKey=crypto.randomUUID())),p_note:"Instant account-to-account transfer"});
  button.disabled=false;button.textContent="Confirm Instant Transfer";
  if(out)out.textContent=error?"Transfer failed: "+error.message:"Transfer completed instantly · Reference "+data;
  if(!error){delete f.dataset.idempotencyKey;await loadClientTradingAccounts();await loadPageData();}
  return;
 }
 if(f.id==="transfer-form"){
  e.preventDefault();const d=new FormData(f),fromValue=String(d.get("from_account")||""),toValue=String(d.get("to_account")||""),amount=Number(d.get("amount")),out=f.querySelector("[data-page-message]"),button=f.querySelector("button");
  const decode=v=>v==="wallet"?{type:"wallet",id:null}:{type:"account",id:v.split("|")[1]};
  const from=decode(fromValue),to=decode(toValue);
  if(!fromValue||!toValue||fromValue===toValue||!(amount>0)||!Number.isFinite(amount)){if(out)out.textContent="Choose different source and destination and enter a valid amount.";return;}
  button.disabled=true;button.textContent="Processing securely…";
  const {data,error}=await sb.rpc("client_funds_transfer",{p_from_type:from.type,p_from_account_id:from.id,p_to_type:to.type,p_to_account_id:to.id,p_amount:amount,p_idempotency_key:(f.dataset.idempotencyKey||(f.dataset.idempotencyKey=crypto.randomUUID())),p_note:"Client internal transfer"});
  button.disabled=false;button.textContent="Confirm Instant Transfer";
  if(error){if(out)out.textContent="Transfer failed: "+error.message;return;}
  if(out)out.textContent="Transfer completed instantly · Reference "+data;
  delete f.dataset.idempotencyKey;await loadClientTradingAccounts();await loadPageData();renderWalletTransfer();return;
 }
 if(f.id==="admin-wallet-form"){e.preventDefault();if(!isAdmin())return;const d=new FormData(f),asset=String(d.get("asset")),network=String(d.get("network"));const {error}=await sb.from("crypto_wallets").upsert({asset,network,label:String(d.get("label")||""),address:String(d.get("address")).trim(),active:true},{onConflict:"asset,network"});const out=f.parentElement.querySelector("[data-page-message]");if(out)out.textContent=error?error.message:"Wallet address saved.";if(!error){f.reset();loadPageData();}return;}
 if(f.id==="admin-package-form"){e.preventDefault();if(!isAdmin())return;const d=new FormData(f),file=d.get("package"),out=f.querySelector("[data-page-message]"),button=f.querySelector("button[type=submit]");if(!(file instanceof File)||!file.size||!file.name.toLowerCase().endsWith(".zip")){out.textContent="Select a valid ZIP package.";return;}if(file.size>104857600){out.textContent="Package must be 100 MB or smaller.";return;}button.disabled=true;button.textContent="Uploading privately…";const path="echo-system/latest-package.zip";const {error:uploadError}=await sb.storage.from("product-downloads").upload(path,file,{upsert:true,contentType:"application/zip"});if(uploadError){out.textContent="Upload failed: "+uploadError.message;button.disabled=false;button.textContent="Upload / replace private package";return;}const {error:updateError}=await sb.from("licenses").update({download_path:path}).eq("status","active");if(updateError){out.textContent="Package uploaded, but license link update failed: "+updateError.message;}else{out.textContent="Private Echo System package uploaded. Active licenses can now download it.";f.reset();}button.disabled=false;button.textContent="Upload / replace private package";return;}
 if(f.id==="profile-form"){
  e.preventDefault();const b=f.querySelector("button");b.disabled=true;
  const {data,error}=await sb.auth.updateUser({data:{full_name:String(new FormData(f).get("full_name")).trim()}});
  b.disabled=false;const out=f.parentElement.querySelector("[data-page-message]");if(error){out.textContent=error.message;return;}user=data.user;renderApp();return;
 }
}
async function clickHandler(e){
 const el=e.target instanceof Element?e.target:null;if(!el)return;
 const authTrigger=el.closest("[data-open=\"login\"],[data-open=\"signup\"]");if(authTrigger){e.preventDefault();e.stopPropagation();openModal(authTrigger.getAttribute("data-open"));return;}
 const menuToggle=el.closest("[data-menu-toggle]");
 if(menuToggle){e.preventDefault();const id=menuToggle.dataset.menuToggle,drop=document.querySelector('[data-menu-dropdown="'+id+'"]'),wasOpen=drop&&!drop.hidden;document.querySelectorAll(".top-menu-dropdown,.sidebar-submenu").forEach(x=>x.hidden=true);document.querySelectorAll("[data-menu-toggle]").forEach(x=>x.setAttribute("aria-expanded","false"));if(drop&&!wasOpen){drop.hidden=false;menuToggle.setAttribute("aria-expanded","true");}return;}
 if(!el.closest(".top-menu-group")){document.querySelectorAll(".top-menu-dropdown,.sidebar-submenu").forEach(x=>x.hidden=true);document.querySelectorAll("[data-menu-toggle]").forEach(x=>x.setAttribute("aria-expanded","false"));}
 const courseOpen=el.closest("[data-course-open]");
 if(courseOpen){e.preventDefault();navigateClientPage("course-"+courseOpen.dataset.courseOpen);return;}
 const courseModule=el.closest("[data-course-module]");
 if(courseModule){const idx=Number(courseModule.dataset.courseModule);const course=BB_COURSES[activePage.replace("course-","")];if(course){document.querySelectorAll("[data-course-module]").forEach(x=>{x.classList.toggle("active",Number(x.dataset.courseModule)===idx);const icon=x.querySelector("i");if(icon)icon.textContent=Number(x.dataset.courseModule)===idx?"●":"○";});const view=document.getElementById("course-lesson-view");if(view)view.innerHTML=courseLessonView(course,idx);}return;}
 const courseNext=el.closest("[data-course-next]");
 if(courseNext){const course=BB_COURSES[activePage.replace("course-","")],idx=Number(courseNext.dataset.courseNext)+1;if(course&&idx<course.modules.length)document.querySelector('[data-course-module="'+idx+'"]')?.click();return;}
 const coursePrev=el.closest("[data-course-prev]");
 if(coursePrev){const course=BB_COURSES[activePage.replace("course-","")],idx=Number(coursePrev.dataset.coursePrev)-1;if(course&&idx>=0)document.querySelector('[data-course-module="'+idx+'"]')?.click();return;}

 const notificationToggle=el.closest("[data-notification-toggle]");if(notificationToggle){const panel=document.getElementById("client-notification-panel");if(panel){panel.hidden=!panel.hidden;notificationToggle.setAttribute("aria-expanded",String(!panel.hidden));loadClientNotifications();}const menu=document.getElementById("client-profile-menu");if(menu)menu.hidden=true;return;}
 const profileToggle=el.closest("[data-profile-toggle]");if(profileToggle){const menu=document.getElementById("client-profile-menu");if(menu){menu.hidden=!menu.hidden;profileToggle.setAttribute("aria-expanded",String(!menu.hidden));}const panel=document.getElementById("client-notification-panel");if(panel)panel.hidden=true;return;}
 const notificationRead=el.closest("[data-notification-read]");if(notificationRead){const {error}=await sb.from("client_notifications").update({read_at:new Date().toISOString()}).eq("id",notificationRead.dataset.notificationRead).eq("user_id",user.id);if(error)await bbAlert(error.message);else loadClientNotifications();return;}
 const accountWizard=el.closest("[data-account-wizard]");if(accountWizard){openAccountWizard();return;}
 const awMode=el.closest("[data-aw-mode]");if(awMode){const form=awMode.closest("#bb-account-wizard");if(!form||awMode.disabled)return;form.querySelector('[name="account_mode"]').value=awMode.dataset.awMode;form.querySelectorAll("[data-aw-mode]").forEach(x=>{x.classList.toggle("selected",x===awMode);const mark=x.querySelector(".bb-aw-check");if(mark)mark.textContent=x===awMode?"✓":"";});return;}
 const awNext=el.closest("[data-aw-next]");if(awNext){const form=awNext.closest("#bb-account-wizard"),steps=[...form.querySelectorAll("[data-aw-step]")],current=steps.findIndex(x=>x.classList.contains("active")),next=Math.min(2,current+1),mode=form.querySelector('[name="account_mode"]').value;if(current===0&&mode==="real"&&form.dataset.realDisabled==="true"){form.querySelector("[data-page-message]").textContent="Approved KYC and account availability are required for a Real account.";return;}steps.forEach((x,i)=>x.classList.toggle("active",i===next));form.querySelector("[data-aw-back]").hidden=next===0;awNext.hidden=next===2;form.querySelector("[data-aw-submit]").hidden=next!==2;form.querySelectorAll(".bb-aw-progress span").forEach((x,i)=>x.classList.toggle("active",i<=next));const counter=body.querySelector(".bb-aw-head b");if(counter)counter.textContent=String(next+1).padStart(2,"0")+" / 03";const d=new FormData(form);for(const key of ["mode","type","leverage","currency","name"]){const field={mode:"account_mode",type:"account_type",leverage:"leverage",currency:"currency",name:"display_name"}[key],node=form.querySelector('[data-aw-summary="'+key+'"]');if(node)node.textContent=String(d.get(field)||(key==="name"?"Default name":""));}return;}
 const awBack=el.closest("[data-aw-back]");if(awBack){const form=awBack.closest("#bb-account-wizard"),steps=[...form.querySelectorAll("[data-aw-step]")],current=steps.findIndex(x=>x.classList.contains("active")),prev=Math.max(0,current-1);steps.forEach((x,i)=>x.classList.toggle("active",i===prev));awBack.hidden=prev===0;form.querySelector("[data-aw-next]").hidden=false;form.querySelector("[data-aw-submit]").hidden=true;form.querySelectorAll(".bb-aw-progress span").forEach((x,i)=>x.classList.toggle("active",i<=prev));const counter=body.querySelector(".bb-aw-head b");if(counter)counter.textContent=String(prev+1).padStart(2,"0")+" / 03";return;}

 const accountMode=el.closest("[data-account-mode]");
 if(accountMode){window.bbAccountMode=accountMode.dataset.accountMode;document.querySelectorAll("[data-account-mode]").forEach(x=>x.classList.toggle("active",x===accountMode));const tools=document.getElementById("bb-account-tools");if(tools){tools.hidden=true;tools.innerHTML="";}loadClientTradingAccounts();return;}
 const accountInfo=el.closest("[data-account-info]");if(accountInfo){openAccountInfoModal(accountInfo.dataset.accountInfo);return;}
 const accountInfoBack=el.closest("[data-account-info-back]");if(accountInfoBack){openAccountInfoModal(accountInfoBack.dataset.accountInfoBack);return;}
 const accountTool=el.closest("[data-account-tool]");
 if(accountTool){if(["deposit","withdraw"].includes(accountTool.dataset.accountTool))showAccountTool(accountTool.dataset.accountId,accountTool.dataset.accountTool);else showAccountTool(accountTool.dataset.accountId,accountTool.dataset.accountTool);return;}
 const accountAction=el.closest("[data-account-action]");
 if(accountAction){manageClientAccount(accountAction.dataset.accountId,accountAction.dataset.accountAction);return;}
 const termSymbol=el.closest("[data-term-symbol]");
 if(termSymbol){document.querySelectorAll("[data-term-symbol]").forEach(x=>x.classList.toggle("active",x===termSymbol));const sym=termSymbol.dataset.termSymbol,frame=document.getElementById("bb-tv-chart"),label=document.getElementById("bb-current-symbol"),paperSymbol=document.getElementById("bb-paper-symbol");if(paperSymbol){const mapped=sym.split(":").pop();if(Array.from(paperSymbol.options).some(o=>o.value===mapped))paperSymbol.value=mapped;}if(frame){const url=new URL("https://www.tradingview.com/widgetembed/");url.searchParams.set("symbol",sym);url.searchParams.set("interval",window.bbInterval||"1");url.searchParams.set("hidesidetoolbar","0");url.searchParams.set("symboledit","1");url.searchParams.set("saveimage","1");url.searchParams.set("toolbarbg","f1f3f6");url.searchParams.set("theme","light");url.searchParams.set("style","1");url.searchParams.set("timezone","Etc/UTC");url.searchParams.set("withdateranges","1");url.searchParams.set("hideideas","1");url.searchParams.set("allow_symbol_change","1");url.searchParams.set("details","1");url.searchParams.set("hotlist","1");url.searchParams.set("calendar","0");frame.src=url.toString();}if(label)label.textContent=sym.split(":").pop();return;}
 const termInterval=el.closest("[data-term-interval]");
 if(termInterval){window.bbInterval=termInterval.dataset.termInterval;document.querySelectorAll("[data-term-interval]").forEach(x=>x.classList.toggle("active",x===termInterval));const symButton=document.querySelector("[data-term-symbol].active");if(symButton)symButton.click();return;}
 const termBottom=el.closest("[data-term-bottom]");if(termBottom){document.querySelectorAll("[data-term-bottom]").forEach(x=>x.classList.toggle("active",x===termBottom));const box=document.getElementById("bb-bottom-content");if(box)box.textContent=termBottom.dataset.termBottom==="positions"?"No live positions. BIGBULLS execution engine is not connected yet.":termBottom.dataset.termBottom==="orders"?"No active orders. Order routing is disabled until the BIGBULLS trading engine is deployed.":termBottom.dataset.termBottom==="history"?"Trading history will appear after account execution services are connected.":"Trade journal and analysis notes will be available in a future terminal release.";return;}
 const termTool=el.closest("[data-term-tool]");if(termTool){if(termTool.dataset.termTool==="fullscreen"){const frame=document.querySelector(".bb-tv-frame");if(frame?.requestFullscreen)frame.requestFullscreen();}else if(termTool.dataset.termTool==="indicators")await bbAlert("Use the Indicators button in the embedded chart toolbar to add technical indicators.");else if(termTool.dataset.termTool==="compare")await bbAlert("Use the Compare symbol control in the embedded chart toolbar.");return;}
 const termMarket=el.closest("[data-term-market]");if(termMarket){document.querySelectorAll("[data-term-market]").forEach(x=>x.classList.toggle("active",x===termMarket));const groups={forex:["FX:EURUSD","FX:GBPUSD","FX:USDJPY"],metals:["OANDA:XAUUSD"],crypto:["BINANCE:BTCUSDT","BINANCE:ETHUSDT"],indices:["NASDAQ:NDX","TVC:DJI"]};document.querySelectorAll("[data-term-symbol]").forEach(x=>x.hidden=!groups[termMarket.dataset.termMarket].includes(x.dataset.termSymbol));return;}
 const page=el.closest("[data-page]");if(page){e.preventDefault();document.querySelectorAll(".top-menu-dropdown,.sidebar-submenu").forEach(x=>x.hidden=true);document.querySelectorAll("[data-menu-toggle]").forEach(x=>x.setAttribute("aria-expanded","false"));const destination=page.getAttribute("data-page");if(destination==="terminal"){window.location.assign("/terminal.html?v=20261201-margin-multiple-v7");return;}navigateClientPage(destination);return;}
 const view=el.closest("[data-auth-view]");if(view){if(view.dataset.authView==="signup")signupForm();else loginForm();return;}
 const lang=el.closest("[data-language]");if(lang){
 const selected=await bbChoose("Choose your preferred display language.",lang.dataset.language||"en",{title:"Display language",choices:[{value:"en",label:"English"},{value:"ur",label:"اردو"},{value:"ar",label:"العربية"}]});
 if(!selected)return;
 const {error}=await sb.auth.updateUser({data:{preferred_language:selected}});
 if(error){await bbAlert("Language preference could not be saved: "+error.message);return;}
 document.documentElement.lang=selected;document.documentElement.dir=selected==="ur"||selected==="ar"?"rtl":"ltr";
 lang.dataset.language=selected;lang.textContent=selected.toUpperCase();
 await bbAlert("Your display language preference is saved. Full translated labels are still being rolled out separately.");
 return;
}
 const trigger=el.closest("[data-open]");if(trigger){e.preventDefault();openModal(trigger.getAttribute("data-open"));return;}
 const appOpen=el.closest("[data-app-open]");if(appOpen){e.preventDefault();navigateClientPage("dashboard");return;}const appPage=el.closest("[data-app-page]");if(appPage){e.preventDefault();navigateClientPage(appPage.getAttribute("data-app-page"));return;}

 const removeAdmin=el.closest("[data-admin-remove]");
 if(removeAdmin){e.preventDefault();if(!isAdmin()||user?.email?.toLowerCase()!=="sardarjfd5403@gmail.com"){message("Only the primary owner can remove another administrator.",true);return;}if(!await bbConfirm("Remove admin access from "+removeAdmin.dataset.adminRemove+"?"))return;removeAdmin.disabled=true;const {error}=await sb.rpc("admin_set_user_role",{p_email:removeAdmin.dataset.adminRemove,p_make_admin:false});if(error){message(error.message,true);removeAdmin.disabled=false;}else{message("Admin access removed. The user must refresh or sign in again.");await loadAdminUsers();}return;}
 const wt=el.closest("[data-wallet-tab]");if(wt){document.querySelectorAll("[data-wallet-tab]").forEach(x=>x.classList.toggle("active",x===wt));if(wt.dataset.walletTab==="history"){const box=document.getElementById("wallet-content");if(box){box.innerHTML='<h3>Wallet history</h3><div id="wallet-history-list">Loading…</div>';loadWalletHistory();}}else if(wt.dataset.walletTab==="transfer"){renderWalletTransfer();}else if(wt.dataset.walletTab==="withdraw"){renderMainWalletWithdrawal();}else{loadPageData();}return;}
  const st=el.closest("[data-settings-tab]");if(st){document.querySelectorAll("[data-settings-tab]").forEach(x=>x.classList.toggle("active",x===st));const box=document.getElementById("settings-content");if(box){if(st.dataset.settingsTab==="security"){box.innerHTML='<h3>Security management</h3><p>Review your sign-in identity and protect access to your account.</p><div class="bb-settings-security"><h4>Registered email</h4><p>'+esc(user.email)+'</p><span class="client-status">● SIGNED-IN ACCOUNT</span></div><div class="bb-settings-security"><h4>Password protection</h4><p>Use a unique, strong password and never share your login credentials.</p><button class="portal-primary" data-action="forgot">Send password reset email</button></div><div class="bb-settings-security"><h4>Account verification</h4><p>KYC approval unlocks the client platform and its available functions.</p></div>';}else if(st.dataset.settingsTab==="preferences"){await renderClientPreferences(box);}else{box.innerHTML='<h3>Manage profile</h3><p>Keep your account information up to date.</p><form id="profile-form" class="client-form"><label>Full name<input name="full_name" value="'+esc(user.user_metadata?.full_name||"")+'" required></label><label>Email address<input value="'+esc(user.email||"")+'" disabled></label><button class="portal-primary">Save profile</button></form><div data-page-message></div>';}}return;}
 const financialBack=el.closest("[data-financial-back]");if(financialBack){const ctx=window.bbFinancialContext;const account=(window.bbClientAccounts||[]).find(x=>x.id===ctx?.accountId);if(account)openAccountFinancialModal(account.id,"withdraw",ctx.methods);return;}
 const copy=el.closest("[data-copy-address]");if(copy){if(navigator.clipboard?.writeText)navigator.clipboard.writeText(copy.dataset.copyAddress);else await bbAlert(copy.dataset.copyAddress);return;}
 const toggle=el.closest("[data-wallet-toggle]");if(toggle&&isAdmin()){const {error}=await sb.from("crypto_wallets").update({active:toggle.dataset.active!=="true"}).eq("id",toggle.dataset.walletToggle);if(error)await bbAlert(error.message);else loadPageData();return;}
 const demoBalance=el.closest("[data-demo-balance],[data-admin-demo-balance]");
 if(demoBalance){
  const isAdminAction=demoBalance.hasAttribute("data-admin-demo-balance");
  if(isAdminAction&&!isAdmin())return;
  const selectedOperation=demoBalance.dataset.demoOperation;
  const operation=selectedOperation||await bbPrompt("Enter SET to reset the Demo balance, or TOPUP to add virtual funds:","TOPUP");
  if(operation===null)return;
  const op=String(operation).trim().toLowerCase();
  if(!["set","topup"].includes(op)){await bbAlert("Choose SET or TOPUP.");return;}
  const raw=await bbPrompt(op==="set"?"New Demo balance (USD):":"Amount to add (USD):");
  if(raw===null)return;
  const amount=Number(raw);
  if(!Number.isFinite(amount)||amount<0||(op==="topup"&&amount===0)||amount>100000000){await bbAlert("Enter a valid amount.");return;}
  const note=await bbPrompt("Reason / note (optional):",isAdminAction?"Admin Demo balance adjustment":"Client Demo balance adjustment")||"Demo balance adjustment";
  demoBalance.disabled=true;
  const payload={action:"set_balance",account_mode:"demo",account_id:isAdminAction?demoBalance.dataset.adminDemoBalance:demoBalance.dataset.demoBalance,operation:op,amount,note};
  if(isAdminAction)payload.user_id=demoBalance.dataset.userId;
  const result=await sb.functions.invoke("paper-execution",{body:payload});
  demoBalance.disabled=false;
  if(result.error||result.data?.error){await bbAlert(result.data?.error||result.error?.message||"Demo balance update failed.");return;}
  await bbAlert("Demo virtual balance updated: $"+Number(result.data.balance_after||0).toFixed(2));
  if(activePage==="accounts")await loadClientTradingAccounts();else await loadPageData();
  return;
 }
 const adjust=el.closest("[data-admin-adjust]");if(adjust&&isAdmin()){const raw=await bbPrompt("Balance adjustment amount (positive to credit, negative to debit):");if(raw===null)return;const amount=Number(raw);if(!Number.isFinite(amount)||amount===0){await bbAlert("Enter a valid non-zero amount.");return;}const note=await bbPrompt("Reason for this balance adjustment (required):");if(!note||note.trim().length<4){await bbAlert("A reason of at least 4 characters is required.");return;}const {error}=await sb.rpc("admin_adjust_account_balance",{p_account_id:adjust.dataset.adminAdjust,p_amount:amount,p_note:note.trim()});if(error)await bbAlert(error.message);else{await bbAlert("Balance updated and audit record saved.");loadPageData();}return;}
 const complete=el.closest("[data-complete-withdrawal]");if(complete&&isAdmin()){const ref=await bbPrompt("Enter payout blockchain TXID / reference after sending funds:");if(!ref||ref.trim().length<5)return;const {error}=await sb.rpc("admin_complete_withdrawal",{p_transaction_id:complete.dataset.completeWithdrawal,p_payout_reference:ref.trim()});if(error)await bbAlert(error.message);else{await bbAlert("Payout recorded; client balance and internal B-Book pool debited and reconciled.");loadPageData();}return;}
 const review=el.closest("[data-review]");if(review&&isAdmin()){const status=review.dataset.status;let note=null;if(status==="rejected"){note=await bbPrompt("Enter rejection reason (required):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const {error}=await sb.rpc("admin_review_wallet_transaction",{p_transaction_id:review.dataset.review,p_status:status,p_admin_note:note});if(error)await bbAlert(error.message);else loadPageData();return;}
 const ar=el.closest("[data-account-review]");if(ar&&isAdmin()){let note=null;if(ar.dataset.status==="rejected"){note=await bbPrompt("Enter account request rejection reason (at least 4 characters):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const {error}=await sb.rpc("admin_review_trading_account",{p_account_id:ar.dataset.accountReview,p_status:ar.dataset.status,p_admin_note:note});if(error)await bbAlert(error.message);else{await bbAlert(ar.dataset.status==="approved"?"Portal account approved. No broker login has been provisioned.":"Account request rejected.");loadPageData();}return;}
 const tr=el.closest("[data-transfer-review]");if(tr&&isAdmin()){let note=null;if(tr.dataset.status==="rejected"){note=await bbPrompt("Enter transfer rejection reason (at least 4 characters):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const {error}=await sb.rpc("admin_review_account_transfer",{p_transfer_id:tr.dataset.transferReview,p_status:tr.dataset.status,p_admin_note:note});if(error)await bbAlert(error.message);else{await bbAlert(tr.dataset.status==="approved"?"Transfer approved. Both account balances and ledgers were updated.":"Transfer rejected.");loadPageData();}return;}
 if(el.closest("[data-wallet-queue-refresh]")&&isAdmin()){loadPageData();return;}
 if(el.closest("[data-kyc-refresh]")&&isAdmin()){loadPageData();return;}
  const kycReview=el.closest("[data-kyc-review]");if(kycReview&&isAdmin()){const row=kycReview.closest(".admin-transaction"),reasons=Array.from(row?.querySelector("[data-kyc-reasons]")?.selectedOptions||[]).map(x=>x.value),note=String(row?.querySelector("[data-kyc-admin-note]")?.value||"").trim();if(kycReview.dataset.status==="rejected"&&!reasons.length){await bbAlert("Select at least one KYC rejection reason.");return;}const {error}=await sb.rpc("admin_review_kyc_submission",{p_submission_id:kycReview.dataset.kycReview,p_status:kycReview.dataset.status,p_admin_note:note||null,p_rejection_reasons:kycReview.dataset.status==="rejected"?reasons:[]});if(error)await bbAlert(error.message);else loadPageData();return;}
 const promoteSubIb=el.closest("[data-partner-promote-subib]");
 if(promoteSubIb&&activePage==="partner"){const target=promoteSubIb.dataset.partnerPromoteSubib;if(!target)return;promoteSubIb.disabled=true;promoteSubIb.textContent="Activating…";const {data,error}=await sb.rpc("partner_promote_sub_ib",{p_referred_user_id:target});if(error){promoteSubIb.disabled=false;promoteSubIb.textContent="Promote to Sub-IB";message("Sub-IB activation failed: "+error.message,true);}else{message(data?.message||"Sub-IB activated.");await loadPageData();}return;}
 const partnerShare=el.closest("[data-partner-share]");
 if(partnerShare){const url=window.__bbPartnerReferralUrl||"";if(!url){message("Your referral link becomes available after partner approval.",true);return;}try{if(navigator.share){await navigator.share({title:"Join BIGBULLS Global Market",text:"Create your BIGBULLS account using my partner link.",url});}else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);message("Partner link copied. Share it with your clients.");}else{await bbPrompt("Copy your BIGBULLS partner link:",url);}}catch(err){if(err?.name!=="AbortError")message("Share failed: "+(err?.message||"Please copy the link manually."),true);}return;}
 const partnerCodeCopy=el.closest("[data-partner-copy-code]");
 if(partnerCodeCopy){const code=window.__bbPartnerReferralCode||"";if(!code){message("Your referral code becomes available after partner approval.",true);return;}try{await navigator.clipboard.writeText(code);message("Referral code copied: "+code);}catch(_){await bbPrompt("Copy your BIGBULLS referral code:",code);}return;}
 const ibRateSave=el.closest("[data-ib-rate-save]");
 if(ibRateSave&&isAdmin()){const row=ibRateSave.closest("[data-ib-rate-row]"),rate=Number(row?.querySelector("[data-ib-rate-value]")?.value),enabled=!!row?.querySelector("[data-ib-rate-enabled]")?.checked,tier=ibRateSave.dataset.ibRateSave;if(!Number.isFinite(rate)||rate<0||rate>1000){message("Commission rate must be between $0 and $1,000 per lot.",true);return;}ibRateSave.disabled=true;const {error}=await sb.rpc("admin_update_partner_commission_rate",{p_tier:tier,p_commission_per_lot:rate,p_enabled:enabled});ibRateSave.disabled=false;if(error)message("Rate update failed: "+error.message,true);else{message(tier.toUpperCase()+" commission rate saved.");await loadPageData();}return;}
 const ibRoleSave=el.closest("[data-ib-partner-role-save]");
 if(ibRoleSave&&isAdmin()){
  const row=ibRoleSave.closest(".ib-partner-row"),partnerId=ibRoleSave.dataset.ibPartnerRoleSave,role=String(row?.querySelector("[data-ib-partner-role-select]")?.value||"normal");
  if(!["normal","master"].includes(role)){message("Choose a valid IB role.",true);return;}
  if(role==="master"&&!await bbConfirm("Promote this approved IB to Master IB immediately? The new Master IB will become the root of its own four-level network."))return;
  ibRoleSave.disabled=true;ibRoleSave.textContent="Applying…";
  const {error}=await sb.rpc("admin_set_partner_ib_role",{p_partner_user_id:partnerId,p_ib_role:role});
  if(error){ibRoleSave.disabled=false;ibRoleSave.textContent="Apply IB role";message("IB role update failed: "+error.message,true);}
  else{message("IB role changed to "+role.toUpperCase()+" immediately.");await loadPageData();}
  return;
 }
 const ibTierSave=el.closest("[data-ib-partner-tier-save]");
 if(ibTierSave&&isAdmin()){const row=ibTierSave.closest(".ib-partner-row"),tier=String(row?.querySelector("[data-ib-tier-select]")?.value||"bronze"),partnerId=ibTierSave.dataset.ibPartnerTierSave;ibTierSave.disabled=true;const {error}=await sb.rpc("admin_set_partner_status",{p_partner_user_id:partnerId,p_status:String(row?.dataset.ibCurrentStatus||"approved"),p_tier:tier});ibTierSave.disabled=false;if(error)message("Tier update failed: "+error.message,true);else{message("Partner tier updated to "+tier.toUpperCase()+".");await loadPageData();}return;}
 const ibStatus=el.closest("[data-ib-partner-status]");
 if(ibStatus&&isAdmin()){const row=ibStatus.closest(".ib-partner-row"),tier=String(row?.querySelector("[data-ib-tier-select]")?.value||"bronze"),status=ibStatus.dataset.status;if(!await bbConfirm((status==="disabled"?"Disable":"Enable")+" IB partner access?"))return;ibStatus.disabled=true;const {error}=await sb.rpc("admin_set_partner_status",{p_partner_user_id:ibStatus.dataset.ibPartnerStatus,p_status:status,p_tier:tier});if(error){ibStatus.disabled=false;message("IB status update failed: "+error.message,true);}else{message("IB partner status updated.");await loadPageData();}return;}
 const ibPayoutReview=el.closest("[data-ib-payout-review]");
 if(ibPayoutReview&&isAdmin()){const status=ibPayoutReview.dataset.status;let note=null;if(status==="rejected"){note=await bbPrompt("Enter rejection reason (minimum 4 characters):");if(!note||note.trim().length<4){message("A clear payout rejection reason is required.",true);return;}note=note.trim();}if(status==="paid"&&!await bbConfirm("Confirm that this IB payout has actually been sent?"))return;ibPayoutReview.disabled=true;const {error}=await sb.rpc("admin_review_partner_payout",{p_request_id:ibPayoutReview.dataset.ibPayoutReview,p_status:status,p_admin_note:note});if(error){ibPayoutReview.disabled=false;message("Payout review failed: "+error.message,true);}else{message(status==="paid"?"IB payout marked paid.":"IB payout rejected and wallet funds returned.");await loadPageData();}return;}
 const partnerReview=el.closest("[data-partner-review]");if(partnerReview&&isAdmin()){let note=null;if(partnerReview.dataset.status==="rejected"){note=await bbPrompt("Enter partner rejection reason (required):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const {error}=await sb.rpc("admin_review_partner_application",{p_application_id:partnerReview.dataset.partnerReview,p_status:partnerReview.dataset.status,p_admin_note:note});if(error)await bbAlert(error.message);else loadPageData();return;}
 if(el.closest("[data-support-queue-refresh]")&&isAdmin()){loadPageData();return;}
 const supportReview=el.closest("[data-support-review]");
 if(supportReview&&isAdmin()){
  const reply=await bbPrompt("Enter the reply that the client will receive (required):");
  if(reply===null)return;
  if(reply.trim().length<2||reply.trim().length>5000){await bbAlert("Reply must be between 2 and 5000 characters.");return;}
  const {error}=await sb.rpc("admin_update_support_ticket",{p_ticket_id:supportReview.dataset.supportReview,p_status:supportReview.dataset.status,p_admin_reply:reply.trim()});
  if(error)await bbAlert(error.message);else{await bbAlert("Support ticket updated and client notified.");loadPageData();}
  return;
 }
 const commissionStatus=el.closest("[data-commission-status]");if(commissionStatus&&isAdmin()){let note=null;if(commissionStatus.dataset.status==="rejected"){note=await bbPrompt("Enter commission rejection reason (required):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const update={status:commissionStatus.dataset.status,reviewed_by:user.id,reviewed_at:new Date().toISOString()};if(note)update.admin_note=note;if(commissionStatus.dataset.status==="paid")update.paid_at=new Date().toISOString();const {error}=await sb.from("partner_commission_ledger").update(update).eq("id",commissionStatus.dataset.commissionStatus);if(error)await bbAlert(error.message);else loadPageData();return;}
 const productOrderReview=el.closest("[data-product-order-review]");if(productOrderReview&&isAdmin()){let note=null;if(productOrderReview.dataset.status==="rejected"){note=await bbPrompt("Enter product order rejection reason (at least 4 characters):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const {data,error}=await sb.rpc("admin_review_product_order",{p_order_id:productOrderReview.dataset.productOrderReview,p_status:productOrderReview.dataset.status,p_admin_note:note});if(error)await bbAlert(error.message);else{if(productOrderReview.dataset.status==="paid")await bbAlert("Payment marked as verified. License issued: "+String(data||""));else await bbAlert("Product order rejected.");loadPageData();}return;}
 const action=el.closest("[data-action]");if(action){
  if(action.dataset.action==="package-info"){openModal("buy");return;}
  if(action.dataset.action==="logout"){const {error}=await sb.auth.signOut();if(error)await bbAlert(error.message);else{user=null;hideApp();window.scrollTo({top:0,behavior:"smooth"});}return;}
  if(action.dataset.action==="forgot"){const email=await bbPrompt("Registered email address:");if(!email)return;const {error}=await sb.auth.resetPasswordForEmail(email.trim(),{redirectTo:new URL("auth.html?mode=reset",location.href).toString()});if(error)await bbAlert(error.message);else await bbAlert("Password reset email requested. Check your inbox.");return;}
 }
 if(el===modal&&modal.dataset.bbDialogActive==="true"){body.querySelector("[data-bb-dialog-cancel]")?.click();return;}
 if(el.closest("[data-close]")||el.classList.contains("portal-close")||el===modal)closeModal();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
+Number(x.amount_usd||0).toFixed(2)+'</b><em class="status-'+esc(x.status)+'">'+esc(x.status)+'</em></div>').join(""):"<p>No wallet requests yet.</p>");content.append(box);}
 }
 
async function loadSeoAdminPanel(){
 const root=document.getElementById("bb-seo-admin-panel");if(!root||!sb||!user||!isAdmin())return;
 const invoke=async(action,payload)=>{const r=await sb.functions.invoke("seo-admin",{body:Object.assign({action},payload||{})});if(r.error)throw r.error;if(r.data&&r.data.error)throw new Error(r.data.error);return r.data;};
 const status=root.querySelector("#bb-seo-status");
 try{
  const d=await invoke("dashboard"),seo=d.seo||{},settings=seo.settings||{},traffic=d.traffic||{},clients=d.clients||{},finance=d.finance||{},trading=d.trading||{};
  status.textContent="Verified database snapshot · "+new Date(d.generated_at).toLocaleString()+" · "+d.note;
  const metrics=[["Page views · 24h",traffic.page_views_24h],["Page views · 7d",traffic.page_views_7d],["Page views · 30d",traffic.page_views_30d],["Unique sessions · 30d",traffic.unique_sessions_30d],["Clicks · 30d",traffic.clicks_30d],["New clients · 24h",clients.registrations_24h],["Deposits · 24h",finance.deposit_requests_24h],["Withdrawals · 24h",finance.withdrawal_requests_24h],["Pending orders · 24h",trading.pending_orders_24h],["Filled orders · 24h",trading.filled_orders_24h],["Open positions",trading.active_positions]];
  root.querySelector("#bb-seo-metrics").innerHTML=metrics.map(x=>'<div class="bb-seo-metric"><small>'+esc(x[0])+'</small><b>'+Number(x[1]||0).toLocaleString()+'</b></div>').join("");
  root.querySelector("#bb-seo-top-pages").innerHTML=(traffic.top_pages_30d||[]).map(p=>'<div class="admin-row"><span>'+esc(p.path)+'</span><b>'+Number(p.views||0).toLocaleString()+' views</b></div>').join("")||'<p class="fine">No page-view events recorded yet. Tracking starts when this site branch is deployed.</p>';
  const healthChart=root.querySelector("#bb-seo-health-chart");if(healthChart){const rows=(seo.pages||[]).slice().sort((a,b)=>Number(b.seo_score||0)-Number(a.seo_score||0));healthChart.innerHTML=rows.length?rows.map(p=>'<div class="bb-seo-bar-row"><span title="'+esc(p.path)+'">'+esc(p.path)+'</span><div class="bb-seo-bar-track"><i style="width:'+Math.max(0,Math.min(100,Number(p.seo_score||0)))+'%"></i></div><b>'+Number(p.seo_score||0)+'/100</b></div>').join(""):'<p class="fine">Run the first 5-minute audit to populate page scores.</p>';}
  const integrations=d.integrations||{};
  const gsc=d.search_console||{};
  root.querySelector("#bb-gsc-summary").innerHTML=[
   ["Clicks · 28 days",gsc.clicks_28d||0],
   ["Impressions · 28 days",gsc.impressions_28d||0],
   ["CTR · 28 days",(Number(gsc.ctr_28d||0)*100).toFixed(2)+"%"],
   ["Average position",gsc.average_position_28d==null?"—":Number(gsc.average_position_28d).toFixed(1)]
  ].map(x=>'<div class="bb-seo-metric"><small>'+esc(x[0])+'</small><b>'+esc(x[1])+'</b></div>').join("");
  root.querySelector("#bb-gsc-queries").innerHTML=(gsc.top_queries||[]).slice(0,8).map(q=>'<div class="admin-row"><span>'+esc(q.dimension_value)+'</span><b>'+Number(q.clicks||0).toLocaleString()+' clicks · '+Number(q.impressions||0).toLocaleString()+' impressions · pos '+Number(q.average_position||0).toFixed(1)+'</b></div>').join("")||'<p class="fine">No Google search data stored yet. Add the service-account secret, grant property access, then sync.</p>';
  const chart=root.querySelector("#bb-gsc-chart");if(chart){const rows=(gsc.top_queries||[]).slice(0,6),max=Math.max(1,...rows.map(x=>Number(x.impressions||0)));chart.innerHTML=rows.length?rows.map(x=>'<div class="bb-seo-bar-row"><span title="'+esc(x.dimension_value)+'">'+esc(String(x.dimension_value).slice(0,22))+'</span><div class="bb-seo-bar-track"><i style="width:'+Math.max(2,Number(x.impressions||0)/max*100)+'%"></i></div><b>'+Number(x.clicks||0).toLocaleString()+' clicks</b></div>').join(""):'<p class="fine">No Search Console query data yet. Sync Google Search Console.</p>';}
  status.textContent+=" · AI provider: "+(integrations.gemini_model_configured?"Gemini key configured":"Gemini key missing")+" · Search Console property: "+(integrations.search_console_connected?"marked connected":"not connected")+" · GSC service account: "+(integrations.google_service_account_configured?"configured":"missing")+" · Monitor: 5 min · Gemini research: quota-aware 90 min";
  root.querySelector("#bb-seo-ai-enabled").checked=settings.ai_enabled===true;
  root.querySelector("#bb-seo-ai-enabled").disabled=!integrations.gemini_model_configured;
  root.querySelector("#bb-seo-publishing-enabled").checked=settings.publishing_enabled===true;
  root.querySelector("#bb-seo-auto-publish").checked=settings.auto_publish_enabled===true;
  root.querySelector("#bb-seo-auto-publish").disabled=!integrations.gemini_model_configured;
  root.querySelector("#bb-growth-monitoring").checked=settings.growth_monitoring_enabled===true;
  root.querySelector("#bb-growth-monitoring").disabled=!integrations.gemini_model_configured;
  root.querySelector("#bb-social-drafts").checked=settings.social_drafts_enabled!==false;
  root.querySelector("#bb-social-drafts").disabled=!integrations.gemini_model_configured;
  root.querySelector("#bb-seo-max-posts").value=Number(settings.max_daily_posts||3);
  root.querySelector("#bb-seo-keywords").innerHTML=(seo.keywords||[]).map(k=>'<div class="admin-row"><span><b>'+esc(k.keyword)+'</b><small>'+esc(k.intent)+' · '+esc(k.target_path||"/")+'</small></span><em>'+esc(k.status)+'</em></div>').join("")||'<p class="fine">No tracked keywords yet. Search volume and ranking remain blank until Search Console/provider data is connected.</p>';
  root.querySelector("#bb-seo-cards").innerHTML=(seo.cards||[]).map(c=>'<div class="admin-row"><span><b>'+esc(c.title)+'</b><small>'+esc(c.slug)+' · '+esc(c.focus_keyword||"No focus keyword")+' · '+esc(c.status)+'</small></span>'+(c.status==="draft"?'<button type="button" data-seo-publish="'+esc(c.id)+'">Publish</button>':"")+'</div>').join("")||'<p class="fine">No SEO cards created yet.</p>';
  root.querySelector("#bb-seo-pages").innerHTML=(seo.pages||[]).map(p=>'<div class="admin-row"><span><b>'+esc(p.path)+'</b><small>'+esc(p.page_title||"Untitled")+' · '+esc(p.focus_keyword||"No keyword")+'</small></span><b>'+Number(p.seo_score||0)+'/100</b></div>').join("")||'<p class="fine">No page audit records yet.</p>';
  root.querySelector("#bb-seo-save-settings").onclick=async()=>{const b=root.querySelector("#bb-seo-save-settings");b.disabled=true;try{await invoke("save_settings",{ai_enabled:root.querySelector("#bb-seo-ai-enabled").checked,publishing_enabled:root.querySelector("#bb-seo-publishing-enabled").checked,auto_publish_enabled:root.querySelector("#bb-seo-auto-publish").checked,growth_monitoring_enabled:root.querySelector("#bb-growth-monitoring").checked,growth_interval_minutes:5,social_drafts_enabled:root.querySelector("#bb-social-drafts").checked,max_daily_posts:Number(root.querySelector("#bb-seo-max-posts").value||1)});status.textContent="SEO and growth settings saved.";await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-keyword-form").onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget,b=f.querySelector("button");b.disabled=true;try{await invoke("save_keyword",Object.fromEntries(new FormData(f)));f.reset();await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-generate-content").onclick=async()=>{const f=root.querySelector("#bb-seo-card-form"),b=root.querySelector("#bb-seo-generate-content");const title=f.elements.title.value.trim(),keyword=f.elements.focus_keyword.value.trim();if(!title||!keyword){status.textContent="Enter an article title and focus keyword first.";return;}b.disabled=true;status.textContent="Gemini is researching and drafting SEO content…";try{const r=await invoke("generate_seo_draft",{title,focus_keyword:keyword,page_path:f.elements.page_path.value});f.elements.slug.value=r.card.slug;f.elements.excerpt.value=r.card.excerpt;f.elements.content.value=r.card.content;status.textContent="Gemini draft created and saved. Review facts and wording before publishing.";}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-card-form").onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget,b=f.querySelector("button");b.disabled=true;try{await invoke("save_card",Object.fromEntries(new FormData(f)));f.reset();await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-page-form").onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget,b=f.querySelector("button");b.disabled=true;try{const data=Object.fromEntries(new FormData(f));data.seo_score=Number(data.seo_score||0);await invoke("save_page",data);await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelectorAll("[data-seo-publish]").forEach(b=>b.onclick=async()=>{b.disabled=true;try{await invoke("publish_card",{id:b.dataset.seoPublish});await loadSeoAdminPanel();}catch(e){status.textContent=e.message;b.disabled=false;}});
  const growthStatus=root.querySelector("#bb-growth-status");
  const refreshGrowth=async()=>{
   const response=await sb.functions.invoke("growth-engine",{body:{action:"dashboard"}});
   if(response.error)throw response.error;
   const data=response.data||{};
   const runs=data.runs||[],posts=data.posts||[];
   growthStatus.textContent=(data.settings?.growth_monitoring_enabled?"5-minute SEO checks ENABLED":"SEO checks PAUSED")+" · Last run: "+(data.settings?.last_growth_run_at?new Date(data.settings.last_growth_run_at).toLocaleString():"not run yet")+" · Latest cycle: "+(runs[0]?.status||"none");
   root.querySelector("#bb-growth-runs").innerHTML=runs.map(x=>'<div class="admin-row"><span><b>'+esc(x.status.toUpperCase())+'</b><small>'+new Date(x.started_at).toLocaleString()+' · '+esc(x.error||x.summary||"No strategy returned")+'</small></span></div>').join("")||'<p class="fine">No growth cycles recorded yet.</p>';
   root.querySelector("#bb-growth-posts").innerHTML=posts.map(x=>'<article class="admin-transaction">'+(x.banner_url?'<a href="'+esc(x.banner_url)+'" target="_blank" rel="noopener"><img src="'+esc(x.banner_url)+'" alt="Generated BIGBULLS banner" style="width:100%;max-width:520px;border-radius:12px"></a>':"")+'<b>'+esc(x.title)+'</b><p>'+esc(x.caption)+'</p><p>'+esc((x.hashtags||[]).join(" "))+'</p><small>'+esc(x.status)+' · '+new Date(x.created_at).toLocaleString()+'</small>'+(x.target_url?'<p><a href="'+esc(x.target_url)+'" target="_blank" rel="noopener">Open related article</a></p>':"")+'</article>').join("")||'<p class="fine">No AI social creatives generated yet.</p>';
  };
  try{await refreshGrowth();}catch(e){growthStatus.textContent="Growth engine unavailable: "+(e.message||String(e));}
  root.querySelector("#bb-growth-run-now").onclick=async()=>{const b=root.querySelector("#bb-growth-run-now");b.disabled=true;growthStatus.textContent="AI is checking traffic, keywords and SEO opportunities…";try{const r=await sb.functions.invoke("growth-engine",{body:{action:"run"}});if(r.error)throw r.error;if(r.data?.error)throw new Error(r.data.error);growthStatus.textContent=r.data?.skipped?"Cycle skipped: "+r.data.reason:"Growth cycle completed · "+(r.data?.strategy||"Strategy saved");await refreshGrowth();await loadSeoAdminPanel();}catch(e){growthStatus.textContent="Growth cycle failed: "+(e.message||String(e));}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-refresh").onclick=()=>loadSeoAdminPanel();
  root.querySelector("#bb-gsc-sync").onclick=async()=>{const b=root.querySelector("#bb-gsc-sync");b.disabled=true;status.textContent="Connecting to Google Search Console and importing the latest available 28-day data…";try{const r=await invoke("sync_search_console");status.textContent="Search Console sync successful · "+r.page_rows+" pages · "+r.query_rows+" queries · "+r.start_date+" to "+r.end_date;await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-run-audit").onclick=async()=>{const b=root.querySelector("#bb-seo-run-audit");b.disabled=true;status.textContent="Auditing live website pages…";try{const r=await invoke("audit_pages");status.textContent="SEO audit completed for "+r.results.length+" pages. Average score: "+Math.round(r.results.reduce((n,p)=>n+p.seo_score,0)/r.results.length)+"/100.";await loadSeoAdminPanel();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
  root.querySelector("#bb-seo-assistant-form").onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget,b=f.querySelector("button"),out=root.querySelector("#bb-seo-assistant-answer");b.disabled=true;out.textContent="Checking recorded database facts…";try{const r=await invoke("assistant",{question:new FormData(f).get("question")});out.textContent=r.answer+(r.ai_model?"":" AI provider key is not configured; live factual snapshot is shown in the dashboard.");}catch(e){out.textContent=e.message;}finally{b.disabled=false;}};
 }catch(e){status.textContent="SEO dashboard unavailable: "+(e.message||String(e));}
}

if(activePage==="admin"&&isAdmin()){
  loadSeoAdminPanel();
  const [profiles,allAccounts,adminUsersResult]=await Promise.all([
   sb.from("profiles").select("id,full_name,email,country,phone,created_at").order("full_name"),
   sb.from("trading_accounts").select("id,user_id,account_mode,account_number,display_name,account_type,currency,balance,status,archived_at,deleted_at").is("deleted_at",null).order("created_at",{ascending:false}),
   sb.rpc("admin_list_users")
  ]);
  // Use the authenticated admin directory (auth.users) for unmasked addresses.
  // profiles.email may be privacy-masked for partner-facing dashboard compatibility.
  const adminEmailMap=new Map((adminUsersResult.data||[]).map(x=>[x.user_id,String(x.email||"").trim()]).filter(x=>x[1]));
  const {data:adminDemoLedgers,error:adminDemoLedgerError}=await sb.from("bb_paper_execution_accounts").select("account_id,user_id,virtual_balance").eq("account_mode","demo");
  const adminDemoBalanceByAccount=new Map((adminDemoLedgers||[]).map(x=>[x.account_id,Number(x.virtual_balance||0)]));
  const {data:paperAccounts,error:paperAccountsError}=await sb.from("bb_paper_accounts").select("user_id,account_state,updated_at").order("updated_at",{ascending:false});
  const {data:mt5DemoRows,error:mt5DemoError}=await sb.from("bb_mt5_demo_accounts").select("account_id,user_id,account_state,updated_at").order("updated_at",{ascending:false});
  const {data:commissionRows,error:commissionRowsError}=await sb.from("partner_commission_ledger").select("*").order("created_at",{ascending:false}).limit(100);
  const [ibAppsResult,ibWalletsResult,ibRefsResult,ibRatesResult,ibPayoutsResult]=await Promise.all([
   sb.from("partner_applications").select("user_id,partner_type,status,referral_code,tier,ib_role,created_at,reviewed_at").order("created_at",{ascending:false}),
   sb.from("partner_wallet_accounts").select("partner_user_id,available_balance,total_earned,total_paid,total_transferred"),
   sb.rpc("admin_list_partner_referrals"),
   sb.from("partner_commission_rates").select("tier,commission_per_lot,enabled,updated_at").order("tier"),
   sb.from("partner_payout_requests").select("*").order("created_at",{ascending:false}).limit(100)
  ]);
  const ibApps=ibAppsResult.data||[],ibWallets=ibWalletsResult.data||[],ibRefs=ibRefsResult.data||[],ibRates=ibRatesResult.data||[],ibPayouts=ibPayoutsResult.data||[];
  const clientBox=document.getElementById("admin-client-accounts");
  if(clientBox){
   let dossierPanel=document.getElementById("bb-client-dossier-panel");
   if(!dossierPanel){dossierPanel=document.createElement("section");dossierPanel.id="bb-client-dossier-panel";dossierPanel.className="admin-client-block";clientBox.parentElement.insertBefore(dossierPanel,clientBox);}
   dossierPanel.innerHTML='<div class="bb-exec-admin-head"><div><small>PRIVATE CLIENT RECORDS</small><h3>Client Dossier / Digital File</h3><p>Search by Client File ID or Trading Account Number.</p></div><span class="bb-exec-status ready">ADMIN ONLY</span></div><div class="bb-dossier-search"><input id="bb-dossier-lookup" inputmode="numeric" placeholder="Enter Client File ID / Account Number"><button type="button" id="bb-dossier-open" class="bb-exec-halt">Open Client File</button></div><div id="bb-dossier-result">Each registered client receives a separate backend dossier.</div>';
   const dossierButton=dossierPanel.querySelector("#bb-dossier-open");
   dossierButton.onclick=async()=>{
    const lookup=dossierPanel.querySelector("#bb-dossier-lookup").value.trim(),out=dossierPanel.querySelector("#bb-dossier-result");
    if(!lookup){out.textContent="Enter a Client File ID or Trading Account Number.";return;}
    dossierButton.disabled=true;out.textContent="Loading secure client file…";
    const response=await sb.functions.invoke("trading-gateway",{body:{action:"client_dossier",lookup}});
    dossierButton.disabled=false;
    const d=response.data;
    if(response.error||!d?.profile){out.textContent=d?.error||response.error?.message||"Client file unavailable.";return;}
    const p=d.profile;
    const section=(heading,items,render)=>'<h4>'+heading+' ('+items.length+')</h4>'+(items.length?items.map(render).join(""):'<p class="fine">No records yet.</p>');
    const row=(left,right,sub)=>'<div class="admin-row"><span><b>'+left+'</b><small>'+sub+'</small></span><b>'+right+'</b></div>';
    out.innerHTML='<div class="bb-dossier-profile"><div><small>CLIENT FILE · BB-'+esc(d.dossier?.dossier_number||"—")+'</small><h3>'+esc(p.full_name||"Client")+'</h3><p>'+esc(p.email||"")+' · '+esc(p.phone||"")+' · '+esc(p.country||"")+'</p><p>UUID: '+esc(p.id)+' · '+esc(p.status||"")+'</p></div><span class="bb-exec-status ready">'+esc(d.dossier?.folder_status||"ACTIVE")+'</span></div>'+
    section("Trading Accounts",d.accounts,x=>row("#"+esc(x.account_number)+" · "+esc((x.account_mode||"").toUpperCase()),esc(x.currency)+" "+Number(x.balance||0).toFixed(2),esc(x.account_type||"")+" · "+esc(x.status||"")))+
    section("Wallet / Deposit / Withdrawal Ledger",d.wallet_transactions,x=>row(esc(x.kind)+" · "+esc(x.asset)+" · "+esc(x.status),"$"+Number(x.amount_usd||0).toFixed(2),esc(x.tx_hash||"No TX hash")+" · "+new Date(x.created_at).toLocaleString()))+
    section("Payment Submissions",d.payment_submissions,x=>row(esc(x.status),esc(x.txid||""),new Date(x.submitted_at).toLocaleString()))+
    section("Orders",d.orders,x=>row(esc(x.symbol)+" · "+esc(x.side)+" · "+esc(x.order_type),esc(x.quantity)+" @ "+esc(x.requested_price??"Market"),esc(x.status)+" · "+new Date(x.created_at).toLocaleString()))+
    section("Positions",d.positions,x=>{const pipSize=/^(XAUUSD|XAU\/USD|GOLD)$/i.test(String(x.symbol||"").replaceAll("_",""))?0.1:null,entry=Number(x.entry_price),mark=Number(x.mark_price),side=String(x.side||"").toUpperCase(),pips=pipSize&&Number.isFinite(entry)&&Number.isFinite(mark)?((side==="BUY"||side==="LONG")?mark-entry:entry-mark)/pipSize:null;return row(esc(x.symbol)+" · "+esc(x.side)+" · "+esc(x.status),esc(x.quantity)+" · P/L "+Number(x.unrealized_pnl||x.realized_pnl||0).toFixed(2), "Opened "+new Date(x.opened_at).toLocaleString()+(pips===null?"":" · "+(pips>=0?"+":"")+pips.toFixed(0)+" pips"));})+
    section("Fills / Executions",d.fills,x=>row(esc(x.symbol)+" · "+esc(x.side),esc(x.quantity)+" @ "+esc(x.fill_price),new Date(x.filled_at).toLocaleString()))+
    section("Audit Trail",d.audit_events,x=>row(esc(x.event_type),esc(x.account_mode||""),esc(x.entity_type||"")+" · "+new Date(x.created_at).toLocaleString()));
   };
  }
  if(clientBox){
   let executionPanel=document.getElementById("bb-execution-admin-status");
   if(!executionPanel){executionPanel=document.createElement("section");executionPanel.id="bb-execution-admin-status";executionPanel.className="admin-client-block";clientBox.parentElement.insertBefore(executionPanel,clientBox);}
   const {data:executionData,error:executionError}=await sb.functions.invoke("trading-gateway",{body:{action:"admin_status"}});
   if(executionError||!executionData?.execution){executionPanel.innerHTML='<b>Execution controls unavailable</b><p>'+esc(executionError?.message||"Trading gateway is unavailable.")+'</p>';}
   else{
    const ex=executionData.execution,limits=ex.risk_limits||{},checks=Object.entries(ex.readiness||{}).map(([k,v])=>'<div class="bb-exec-check"><span>'+esc(k.replaceAll("_"," "))+'</span><b class="'+(v?"ready":"blocked")+'">'+(v?"VERIFIED":"NOT VERIFIED")+'</b></div>').join("");
    executionPanel.innerHTML='<div class="bb-exec-admin-head"><div><small>BIGBULLS SERVER CONTROL</small><h3>Execution & Risk Control</h3></div><span class="bb-exec-status '+(ex.global_halt?"blocked":"ready")+'">'+(ex.global_halt?"GLOBAL HALT ACTIVE":"SERVER ONLINE")+'</span></div><div class="bb-exec-admin-grid"><div><small>Demo engine</small><b>'+(ex.demo_enabled?"AVAILABLE":"HALTED")+'</b></div><div><small>Live execution</small><b class="blocked">'+(ex.live_effective?"ENABLED":"LOCKED")+'</b></div><div><small>Trading accounts</small><b>'+Number(executionData.totals?.accounts||0)+'</b></div><div><small>Open positions</small><b>'+Number(executionData.totals?.open_positions||0)+'</b></div><div><small>Recorded orders</small><b>'+Number(executionData.totals?.orders||0)+'</b></div></div><h4>Global risk limits</h4><div class="bb-exec-admin-grid"><div><small>Risk / trade</small><b>'+Number(limits.max_risk_per_trade_pct||1).toFixed(2)+'%</b></div><div><small>Daily loss cap</small><b>'+Number(limits.max_daily_loss_pct||3).toFixed(2)+'%</b></div><div><small>Aggregate risk</small><b>'+Number(limits.max_aggregate_risk_pct||3).toFixed(2)+'%</b></div><div><small>Max open positions</small><b>'+Number(limits.max_open_positions||5)+'</b></div><div><small>Max leverage</small><b>1:'+Number(limits.max_leverage||100)+'</b></div></div><button type="button" id="bb-exec-risk-config" class="bb-exec-halt">Configure global risk limits</button><h4>Live execution readiness</h4><div class="bb-exec-checks">'+checks+'<div class="bb-exec-check"><span>Execution adapter configured</span><b class="'+(ex.adapter_ready?"ready":"blocked")+'">'+(ex.adapter_ready?"READY":"NOT CONFIGURED")+'</b></div></div><p class="bb-exec-warning">Live execution stays locked until every verification and a real execution adapter are configured. A BIGBULLS server alone does not create external liquidity, settlement or regulatory authorization.</p><button type="button" id="bb-exec-halt-toggle" class="bb-exec-halt">'+(ex.global_halt?"Resume Demo engine":"Emergency halt all execution")+'</button>';
    const riskButton=executionPanel.querySelector("#bb-exec-risk-config");
     if(riskButton)riskButton.onclick=async()=>{
      const fields=[
       ["max_risk_per_trade_pct","Maximum risk per trade (%)",limits.max_risk_per_trade_pct||1],
       ["max_daily_loss_pct","Maximum daily loss (%)",limits.max_daily_loss_pct||3],
       ["max_aggregate_risk_pct","Maximum aggregate open risk (%)",limits.max_aggregate_risk_pct||3],
       ["max_open_positions","Maximum open positions",limits.max_open_positions||5],
       ["max_leverage","Maximum leverage (e.g. 100 for 1:100)",limits.max_leverage||100]
      ];
      const next={};
      for(const [key,label,value] of fields){const raw=await bbPrompt(label,String(value),{title:"Global risk limits"});if(raw===null)return;const parsed=Number(raw);if(!Number.isFinite(parsed)){await bbAlert("Enter a valid number for "+label+".");return;}next[key]=parsed;}
      riskButton.disabled=true;
      const result=await sb.functions.invoke("trading-gateway",{body:{action:"set_global_risk",...next}});
      if(result.error){riskButton.disabled=false;await bbAlert(result.error.message);return;}
      await loadPageData();
     };
    const haltButton=executionPanel.querySelector("#bb-exec-halt-toggle");
    if(haltButton)haltButton.onclick=async()=>{const enabled=!ex.global_halt;const reason=enabled?(await bbPrompt("Reason for emergency halt","Administrator emergency stop")||"Administrator emergency stop"):"Administrator resumed Demo execution";if(enabled&&!reason)return;haltButton.disabled=true;const result=await sb.functions.invoke("trading-gateway",{body:{action:"set_global_halt",enabled,reason}});if(result.error){haltButton.disabled=false;await bbAlert(result.error.message);return;}await loadPageData();};
   }
  }
  if(clientBox){
   if(profiles.error||allAccounts.error||adminDemoLedgerError)clientBox.textContent="Client list unavailable: "+(profiles.error||allAccounts.error||adminDemoLedgerError).message;
   else{
    const accs=allAccounts.data||[];
    clientBox.innerHTML=(profiles.data||[]).map((p,index)=>{
     const owned=accs.filter(a=>a.user_id===p.id);
     const realAccounts=owned.filter(a=>String(a.account_mode||"").toLowerCase()==="real");
     const demoAccounts=owned.filter(a=>String(a.account_mode||"").toLowerCase()==="demo");
     const accountLine=(a,isDemo)=>{
      const bal=isDemo?(adminDemoBalanceByAccount.get(a.id)??Number(a.balance||0)):Number(a.balance||0);
      const archived=!!a.archived_at;
      const status=(a.status||"").toUpperCase()+(archived?" · ARCHIVED":"");
      return '<div class="bb-admin-account-line"><div class="bb-admin-account-meta"><b>#'+esc(a.account_number||"—")+'</b><span class="bb-admin-account-mode '+(isDemo?'demo':'real')+'">'+(isDemo?'DEMO':'REAL')+'</span><small>'+esc(a.account_type||"Standard")+' · '+esc(status)+'</small></div><div class="bb-admin-account-balance"><b>'+esc(a.currency||"USD")+' '+bal.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})+'</b><button type="button" class="'+(isDemo?'bb-admin-demo-adjust':'bb-admin-real-adjust')+'" '+(isDemo?'data-admin-demo-balance="'+esc(a.id)+'" data-user-id="'+esc(p.id)+'"':'data-admin-adjust="'+esc(a.id)+'"')+'>'+(isDemo?'Set / Top-up':'Adjust balance')+'</button></div></div>';
     };
     const realHtml=realAccounts.length?realAccounts.map(a=>accountLine(a,false)).join(""):'<span class="bb-admin-no-account">No Real account</span>';
     const demoHtml=demoAccounts.length?'<div class="bb-admin-demo-list"><small>DEMO ACCOUNTS</small>'+demoAccounts.map(a=>accountLine(a,true)).join("")+'</div>':'';
     return '<tr><td class="bb-admin-serial">'+String(index+1).padStart(2,"0")+'</td><td><div class="bb-admin-client-name">'+esc(p.full_name||"Client")+'</div><small class="bb-admin-client-country">'+esc([p.country,p.phone].filter(Boolean).join(" · "))+'</small></td><td><a class="bb-admin-client-email" href="mailto:'+esc(p.email||"")+'">'+esc(p.email||"Email unavailable")+'</a></td><td><div class="bb-admin-real-list">'+realHtml+'</div>'+demoHtml+'</td></tr>';
    }).join("");
    if(!(profiles.data||[]).length)clientBox.innerHTML='<div class="bb-admin-empty">No registered clients found.</div>';
    else clientBox.innerHTML='<div class="bb-admin-client-table-wrap"><table class="bb-admin-client-table"><thead><tr><th>Serial No.</th><th>Client Name</th><th>Client Email</th><th>Real Trading Accounts &amp; Balance Adjustment</th></tr></thead><tbody>'+clientBox.innerHTML+'</tbody></table></div>';
   }
  }
  const [w,t,ac,tr,kyc,partners,productOrders,supportTickets]=await Promise.all([
   sb.from("crypto_wallets").select("*").order("asset"),
   sb.from("wallet_transactions").select("*").in("status",["pending","otp_pending","processing"]).order("created_at"),
   sb.from("trading_accounts").select("*").eq("status","pending").order("created_at"),
   sb.from("account_transfers").select("*").eq("status","pending").order("created_at"),
   sb.from("kyc_submissions").select("*").order("created_at",{ascending:false}).limit(100),
   sb.from("partner_applications").select("*").eq("status","pending").order("created_at"),
   sb.from("product_orders").select("*").eq("status","pending").order("created_at"),
   sb.from("support_tickets").select("*").order("created_at",{ascending:false}).limit(100)
  ]);
  const wl=document.getElementById("admin-wallet-list");
  if(wl)wl.innerHTML=w.error?"Wallet table not ready. Run the SQL setup first.":(w.data||[]).map(x=>'<div class="admin-row"><span><b>'+esc(x.asset)+' · '+esc(x.network)+'</b><small>'+esc(x.address)+'</small></span><button data-wallet-toggle="'+esc(x.id)+'" data-active="'+String(x.active)+'">'+(x.active?"Disable":"Enable")+'</button></div>').join("")||"No wallets configured.";
  const tl=document.getElementById("admin-transactions");
  if(tl){
   if(t.error)tl.textContent="Transaction table not ready: "+t.error.message;
   else {
    const rows=await Promise.all((t.data||[]).map(async x=>{
     const proof=x.proof_path?await sb.storage.from("payment-proofs").createSignedUrl(x.proof_path,300):null;
     const processing=x.status==="processing",otpPending=x.status==="otp_pending";
     return '<div class="admin-transaction"><b>'+esc(x.kind.toUpperCase())+' · '+esc(x.asset)+' / '+esc(x.network)+' · '+esc(x.status.toUpperCase())+'</b><small>Invoice '+esc(x.invoice_id||x.id)+' · Client '+esc(x.user_id)+' · Account '+esc(x.account_id||"—")+'</small><small>Amount $'+Number(x.amount_usd||0).toFixed(2)+' · '+esc(x.amount_crypto||"")+' · '+new Date(x.created_at).toLocaleString()+'</small><small>'+(x.kind==="withdrawal"?'Receiving address / Binance ID: ':'Deposit TXID: ')+esc(x.kind==="withdrawal"?x.destination_address:x.tx_hash||"")+'</small>'+(proof?.data?.signedUrl?'<a href="'+esc(proof.data.signedUrl)+'" target="_blank" rel="noopener">View payment proof</a>':'')+(otpPending?'<small>Awaiting client email OTP verification. Admin may reject this request while it remains unverified.</small><button data-review="'+esc(x.id)+'" data-status="rejected">Reject unverified request</button>':(processing?'<button data-complete-withdrawal="'+esc(x.id)+'">Confirm payout sent</button>':'<button data-review="'+esc(x.id)+'" data-status="approved">Approve / process</button>')+(processing?'':'<button data-review="'+esc(x.id)+'" data-status="rejected">Reject</button>'))+(x.rejection_reason?'<small>Rejection: '+esc(x.rejection_reason)+'</small>':'')+'</div>';
    }));
    tl.innerHTML=rows.join("")||"No pending wallet requests.";
   }
  }
  const po=document.getElementById("admin-product-orders");
  if(po)po.innerHTML=productOrders.error?'<div class="notice error">'+esc(productOrders.error.message)+'</div>':(productOrders.data||[]).map(o=>'<div class="admin-transaction"><b>'+esc(o.product_code)+' · $'+Number(o.amount_usd||0).toFixed(2)+'</b><small>Client '+esc(o.user_id)+' · '+new Date(o.created_at).toLocaleString()+'</small><small>Payment '+esc(o.payment_method||"")+' · TXID '+esc(o.payment_reference||"Missing")+'</small><button data-product-order-review="'+esc(o.id)+'" data-status="paid">Verify payment & issue license</button><button data-product-order-review="'+esc(o.id)+'" data-status="rejected">Reject order</button></div>').join("")||"No pending Echo System orders.";
  const kq=document.getElementById("admin-kyc-queue");
   if(kq){
    if(kyc.error)kq.innerHTML='<div class="notice error">KYC queue unavailable: '+esc(kyc.error.message)+'</div>';
    else if(!kyc.data?.length)kq.textContent="No KYC submissions have been received yet.";
    else{
     const latestByClient=new Map();
     (kyc.data||[]).forEach(function(x){if(!latestByClient.has(x.user_id))latestByClient.set(x.user_id,x);});
     const clientRows=Array.from(latestByClient.values());
     const profileById=new Map((profiles.data||[]).map(function(p){return [p.id,p];}));
     const dateText=function(value){return value?new Date(value).toLocaleString():"—";};
     const rows=await Promise.all(clientRows.map(async function(x,index){
      const profile=profileById.get(x.user_id)||{};
      const front=x.document_front_path?await sb.storage.from("kyc-documents").createSignedUrl(x.document_front_path,300):null;
      const back=x.document_back_path?await sb.storage.from("kyc-documents").createSignedUrl(x.document_back_path,300):null;
      const pending=x.status==="pending";
      const name=x.legal_name||[x.first_name,x.last_name].filter(Boolean).join(" ")||profile.full_name||"Client";
      const frontLink=front?.data?.signedUrl?'<a target="_blank" rel="noopener noreferrer" href="'+esc(front.data.signedUrl)+'">View front</a>':'<span class="bb-kyc-doc-missing">Unavailable</span>';
      const backLink=back?.data?.signedUrl?'<a target="_blank" rel="noopener noreferrer" href="'+esc(back.data.signedUrl)+'">View back</a>':(x.document_back_path?'<span class="bb-kyc-doc-missing">Unavailable</span>':'<span class="bb-kyc-doc-missing">Not supplied</span>');
      const review=pending?'<div class="bb-kyc-review-controls"><label>Rejection reasons<select multiple data-kyc-reasons><option value="document_blurry">Blurry / unreadable document</option><option value="expired_document">Expired document</option><option value="name_mismatch">Name mismatch</option><option value="photo_mismatch">Photo mismatch</option><option value="missing_back">Missing back side</option><option value="address_incomplete">Incomplete address</option><option value="dob_mismatch">Date of birth mismatch</option><option value="unsupported_document">Unsupported document</option><option value="document_tampering">Altered / damaged document</option><option value="other">Other</option></select></label><label>Admin response<textarea data-kyc-admin-note rows="2" maxlength="1000" placeholder="Optional guidance for client"></textarea></label><button data-kyc-review="'+esc(x.id)+'" data-status="approved">Approve KYC</button><button data-kyc-review="'+esc(x.id)+'" data-status="rejected">Reject KYC</button></div>':'<span class="bb-kyc-status">'+esc(String(x.status||"unknown").toUpperCase())+'</span><small class="bb-kyc-reviewed">Completed: '+(x.status==="approved"?dateText(x.reviewed_at):"—")+'</small>'+(x.admin_note?'<small>Admin: '+esc(x.admin_note)+'</small>':"");
      return '<tr><td>'+(index+1)+'</td><td><b>'+esc(name)+'</b><small>'+esc(profile.email||"")+'</small><small class="bb-kyc-id">Client ID: '+esc(x.user_id)+'</small></td><td>'+dateText(profile.created_at)+'</td><td>'+esc(x.document_type||"—")+'<small>'+esc(x.document_number||"")+'</small></td><td>'+dateText(x.created_at)+'</td><td>'+frontLink+'</td><td>'+backLink+'</td><td>'+review+'</td></tr>';
     }));
     kq.innerHTML='<style>#admin-kyc-queue .bb-kyc-table-wrap{width:100%;overflow-x:auto;border:1px solid #dce5f0;border-radius:12px;background:#fff}#admin-kyc-queue table{width:100%;min-width:1050px;border-collapse:collapse;font-size:12px}#admin-kyc-queue th{background:#edf3fb;color:#24364d;text-align:left;font-weight:700;white-space:nowrap;padding:11px 10px;border-bottom:1px solid #dce5f0}#admin-kyc-queue td{padding:12px 10px;vertical-align:top;border-bottom:1px solid #e8edf4;color:#26364a}#admin-kyc-queue tbody tr:last-child td{border-bottom:0}#admin-kyc-queue td small{display:block;color:#718096;margin-top:4px;overflow-wrap:anywhere}#admin-kyc-queue a{color:#1769d2;font-weight:700;text-decoration:underline;white-space:nowrap}#admin-kyc-queue .bb-kyc-id{max-width:180px;font-size:10px}#admin-kyc-queue .bb-kyc-doc-missing{color:#8793a3}#admin-kyc-queue .bb-kyc-status{display:inline-block;padding:3px 8px;border-radius:20px;background:#eaf1fb;font-weight:700;font-size:10px}#admin-kyc-queue .bb-kyc-review-controls{min-width:190px;display:grid;gap:7px}#admin-kyc-queue .bb-kyc-review-controls label{display:grid;gap:4px;font-size:11px;color:#53647a}#admin-kyc-queue .bb-kyc-review-controls select,#admin-kyc-queue .bb-kyc-review-controls textarea{width:100%;border:1px solid #d5deea;border-radius:7px;padding:6px;background:#fff;color:#24364d}#admin-kyc-queue .bb-kyc-review-controls button{border:0;border-radius:7px;padding:7px 9px;background:#1769d2;color:#fff;font-weight:700}#admin-kyc-queue .bb-kyc-review-controls button[data-status="rejected"]{background:#b93843}</style><div class="bb-kyc-table-wrap"><table><thead><tr><th>Serial No.</th><th>Client Name</th><th>Registration Date</th><th>KYC Document</th><th>KYC Submitted</th><th>Front Document</th><th>Back Document</th><th>Review / Completion</th></tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';
    }
   }
   const pq=document.getElementById("admin-partner-queue");
   if(pq)pq.innerHTML=partners.error?"Partner queue unavailable: "+esc(partners.error.message):(partners.data||[]).map(x=>{const applicant=(profiles.data||[]).find(p=>p.id===x.user_id)||{};return '<div class="admin-transaction"><b>'+esc(x.partner_type)+' · '+esc(x.business_name||"No business name")+'</b><small>'+esc(applicant.email||"Email unavailable")+'</small><small>'+esc(x.website_or_social||"No website")+' · Audience '+esc(x.audience_size??"—")+'</small><span>Client '+esc(x.user_id)+' · '+esc(x.experience||"")+'</span><button data-partner-review="'+esc(x.id)+'" data-status="approved">Approve partner</button><button data-partner-review="'+esc(x.id)+'" data-status="rejected">Reject</button></div>';}).join("")||"No pending partner applications.";
  const supportBox=document.getElementById("admin-support-queue");
  if(supportBox){
   if(supportTickets.error)supportBox.innerHTML='<div class="notice error">'+esc(supportTickets.error.message)+'</div>';
   else{
    const cards=await Promise.all((supportTickets.data||[]).map(async ticket=>{
     const {data:messages,error:messageError}=await sb.from("support_ticket_messages").select("id,author_role,body,created_at").eq("ticket_id",ticket.id).order("created_at",{ascending:true});
     const thread=messageError?'<div class="notice error">Conversation load failed: '+esc(messageError.message)+'</div>':(messages||[]).map(m=>'<div class="notice"><b>'+(m.author_role==="admin"?"Admin":"Client")+'</b><small>'+new Date(m.created_at).toLocaleString()+'</small><p>'+esc(m.body)+'</p></div>').join("");
     return '<article class="admin-transaction"><b>'+esc(ticket.subject)+' · '+esc(String(ticket.status).toUpperCase())+'</b><small>'+esc(ticket.category)+' · Client '+esc(ticket.user_id)+' · '+new Date(ticket.created_at).toLocaleString()+'</small><p>'+esc(ticket.message)+'</p><div class="bb-support-thread">'+thread+'</div><form class="client-form" data-admin-support-message-form="'+esc(ticket.id)+'"><label>Message client<textarea name="body" rows="3" minlength="2" maxlength="5000" required placeholder="Write a helpful response to this client…"></textarea></label><button class="portal-primary" type="submit">Send message to client</button><div data-page-message role="status" aria-live="polite"></div></form><div class="bb-support-review-actions"><button type="button" data-support-review="'+esc(ticket.id)+'" data-status="open">Reopen</button><button type="button" data-support-review="'+esc(ticket.id)+'" data-status="in_progress">In progress</button><button type="button" data-support-review="'+esc(ticket.id)+'" data-status="resolved">Resolve</button><button type="button" data-support-review="'+esc(ticket.id)+'" data-status="closed">Close</button></div></article>';
    }));
    supportBox.innerHTML=cards.join("")||'<div class="empty-state">No support tickets have been submitted.</div>';
   }
  }
  const commissionBox=document.getElementById("admin-commission-ledger");
  if(commissionBox)commissionBox.innerHTML=commissionRowsError?'<div class="notice error">'+esc(commissionRowsError.message)+'</div>':(commissionRows||[]).map(x=>'<div class="admin-transaction"><b>'+esc(x.partner_user_id)+' · $'+Number(x.commission_usd||0).toFixed(2)+' · '+esc(String(x.status).toUpperCase())+'</b><small>'+Number(x.verified_lots||0).toFixed(2)+' lots · '+esc(x.source_reference||"")+(x.referred_user_id?' · Client '+esc(x.referred_user_id):"")+'</small><small>'+esc(x.admin_note||"No admin note")+'</small>'+(x.status==="pending"?'<button data-commission-status="'+esc(x.id)+'" data-status="approved">Approve commission</button>':"")+(x.status==="approved"?'<button data-commission-status="'+esc(x.id)+'" data-status="paid">Mark as paid</button>':"")+(x.status!=="paid"&&x.status!=="rejected"?'<button data-commission-status="'+esc(x.id)+'" data-status="rejected">Reject</button>':"")+(x.paid_at?'<small>Paid '+new Date(x.paid_at).toLocaleString()+'</small>':"")+'</div>').join("")||"No commission records yet.";
  const ibRatesBox=document.getElementById("admin-ib-rates");
  if(ibRatesBox){
   if(ibRatesResult.error)ibRatesBox.innerHTML='<div class="notice error">'+esc(ibRatesResult.error.message)+'</div>';
   else ibRatesBox.innerHTML='<h4>Commission rates · USD per closed Real lot</h4>'+ibRates.map(rate=>'<div class="admin-row ib-rate-row" data-ib-rate-row="'+esc(rate.tier)+'"><span><b>'+esc(rate.tier.toUpperCase())+'</b><small>Tier commission configuration</small></span><label>USD / lot <input type="number" min="0" max="1000" step="0.01" data-ib-rate-value value="'+Number(rate.commission_per_lot||0).toFixed(2)+'"></label><label><input type="checkbox" data-ib-rate-enabled '+(rate.enabled?'checked':'')+'> Enabled</label><button type="button" data-ib-rate-save="'+esc(rate.tier)+'">Save rate</button></div>').join("");
  }
  const ibPartnerBox=document.getElementById("admin-ib-partners");
  if(ibPartnerBox){
   if(ibAppsResult.error||ibWalletsResult.error||ibRefsResult.error)ibPartnerBox.innerHTML='<div class="notice error">'+esc((ibAppsResult.error||ibWalletsResult.error||ibRefsResult.error).message)+'</div>';
   else{
    const profileMap=new Map((profiles.data||[]).map(x=>[x.id,x]));
    const walletMap=new Map(ibWallets.map(x=>[x.partner_user_id,x]));
    const referralMap=new Map(),lotMap=new Map(),earnedMap=new Map();
    for(const ref of ibRefs)referralMap.set(ref.partner_user_id,(referralMap.get(ref.partner_user_id)||0)+1);
    for(const c of commissionRows||[]){if(!String(c.entry_source||"").startsWith("bbook_trade_close"))continue;lotMap.set(c.partner_user_id,(lotMap.get(c.partner_user_id)||0)+Number(c.verified_lots||0));earnedMap.set(c.partner_user_id,(earnedMap.get(c.partner_user_id)||0)+Number(c.commission_usd||0));}
    const sorted=[...ibApps].sort((x,y)=>Number(walletMap.get(y.user_id)?.total_earned||0)-Number(walletMap.get(x.user_id)?.total_earned||0));
    ibPartnerBox.innerHTML="<h4>Partner performance · "+sorted.length+" registered partners</h4>";
    for(const partner of sorted){
     const profile=profileMap.get(partner.user_id)||{},wallet=walletMap.get(partner.user_id)||{},status=partner.status||"pending";
      const partnerEmail=adminEmailMap.get(partner.user_id)||profile.full_name||"Partner email unavailable";
     const active=(allAccounts.data||[]).filter(x=>x.user_id===partner.user_id&&x.account_mode==="real"&&x.status==="approved"&&!x.archived_at&&!x.deleted_at).length;
     const row=document.createElement("div");row.className="admin-transaction ib-partner-row";row.dataset.ibCurrentStatus=status;
     const title=document.createElement("b");title.textContent=partnerEmail+" · "+status.toUpperCase()+" · "+String(partner.ib_role||"normal").toUpperCase()+" IB · "+String(partner.tier||"bronze").toUpperCase();
     const id=document.createElement("small");id.textContent=partner.user_id;
     const info=document.createElement("small");info.textContent="Code "+(partner.referral_code||"Not assigned")+" · "+(referralMap.get(partner.user_id)||0)+" referrals · "+active+" active Real accounts";
     const totals=document.createElement("small");totals.textContent="Earned $"+Number(wallet.total_earned||earnedMap.get(partner.user_id)||0).toFixed(2)+" · Available $"+Number(wallet.available_balance||0).toFixed(2)+" · "+Number(lotMap.get(partner.user_id)||0).toFixed(2)+" B-Book lots";
      const referredClientEmails=ibRefs.filter(ref=>ref.partner_user_id===partner.user_id).map(ref=>String(ref.referred_email||adminEmailMap.get(ref.referred_user_id)||"").trim()).filter(Boolean);
      const clientEmails=document.createElement("small");clientEmails.textContent="Referred client emails: "+(referredClientEmails.length?referredClientEmails.join(", "):"None recorded");
     row.append(title,id,info,clientEmails,totals);
     const actions=document.createElement("div");actions.className="partner-action-row";
     const tier=document.createElement("select");tier.dataset.ibTierSelect=partner.user_id;
     for(const name of ["bronze","silver","gold","diamond"]){const option=document.createElement("option");option.value=name;option.textContent=name.toUpperCase();option.selected=(partner.tier||"bronze")===name;tier.appendChild(option);}
     actions.appendChild(tier);
     if(status==="approved"||status==="disabled"){
      const role=document.createElement("select");role.dataset.ibPartnerRoleSelect=partner.user_id;
      for(const value of ["normal","master"]){const option=document.createElement("option");option.value=value;option.textContent=value==="master"?"MASTER IB":"NORMAL IB";option.selected=(partner.ib_role||"normal")===value;role.appendChild(option);}
      actions.appendChild(role);
      const saveRole=document.createElement("button");saveRole.type="button";saveRole.dataset.ibPartnerRoleSave=partner.user_id;saveRole.textContent="Apply IB role";actions.appendChild(saveRole);
      const saveTier=document.createElement("button");saveTier.type="button";saveTier.dataset.ibPartnerTierSave=partner.user_id;saveTier.textContent="Save tier";actions.appendChild(saveTier);
      const button=document.createElement("button");button.type="button";button.dataset.ibPartnerStatus=partner.user_id;
      button.dataset.status=status==="approved"?"disabled":"approved";button.textContent=status==="approved"?"Disable IB":"Enable IB";actions.appendChild(button);
     }else{
      const note=document.createElement("small");note.textContent="Review this application in the Partner application queue.";actions.appendChild(note);
     }
     row.appendChild(actions);ibPartnerBox.appendChild(row);
    }
    if(!sorted.length)ibPartnerBox.innerHTML+="No IB partners registered.";
   }
  }
  const ibPayoutBox=document.getElementById("admin-ib-payouts");
  if(ibPayoutBox){
   if(ibPayoutsResult.error)ibPayoutBox.innerHTML='<div class="notice error">'+esc(ibPayoutsResult.error.message)+'</div>';
   else ibPayoutBox.innerHTML=ibPayouts.filter(x=>x.status==="pending").map(x=>'<div class="admin-transaction"><b>$'+Number(x.amount||0).toFixed(2)+' · '+esc(x.payout_method.toUpperCase())+' · PENDING</b><small>Partner '+esc(x.partner_user_id)+' · '+new Date(x.created_at).toLocaleString()+'</small><small>Destination: '+esc(x.destination)+'</small><button type="button" data-ib-payout-review="'+esc(x.id)+'" data-status="paid">Confirm payout sent</button><button type="button" data-ib-payout-review="'+esc(x.id)+'" data-status="rejected">Reject & return funds</button></div>').join("")||"No pending IB payouts.";
  }
  const demoBox=document.getElementById("admin-demo-accounts");
  if(demoBox){
   if(paperAccountsError||mt5DemoError)demoBox.innerHTML='<div class="notice error">'+esc((paperAccountsError||mt5DemoError).message)+'</div>';
   else{
    const profilesById=new Map((profiles.data||[]).map(p=>[p.id,p]));
    const accountsById=new Map((allAccounts.data||[]).map(x=>[x.id,x]));
    const rows=[...(mt5DemoRows||[]).map(x=>({...x,source:"LEGACY DEMO"})),...(paperAccounts||[]).map(x=>({...x,source:"LEGACY DEMO"}))];
    demoBox.innerHTML=rows.map(row=>{
     const st=row.account_state||{},profile=profilesById.get(row.user_id)||{},account=accountsById.get(row.account_id)||{};
     const positions=Array.isArray(st.positions)?st.positions:[],pending=Array.isArray(st.pendingOrders)?st.pendingOrders:[],history=Array.isArray(st.history)?st.history:[],quotes=st.lastQuotes||{};
     const floating=positions.reduce((sum,x)=>{const key=String(x.symbol||"").replaceAll("/","").toUpperCase(),price=Number(quotes[key]);if(!Number.isFinite(price))return sum;const mult=x.symbol==="XAU/USD"?100:(["EUR/USD","GBP/USD","USD/JPY"].includes(x.symbol)?100000:1);let value=(x.side==="BUY"?price-Number(x.entry):Number(x.entry)-price)*Number(x.quantity||0)*mult;if(x.symbol==="USD/JPY"&&price>0)value/=price;return sum+value;},0);
     const equity=Number(st.balance||0)+floating;
     const recent=history.filter(x=>{const ts=Date.parse(x.closedAt||x.openedAt);return Number.isFinite(ts)&&Date.now()-ts<=180*86400000;});
     return '<article class="bb-admin-demo-account"><div class="bb-admin-demo-head"><div><b>'+esc(profile.full_name||"Client")+' · '+esc(account.display_name||("Account #"+(account.account_number||"—")))+'</b><small>'+esc(profile.email||row.user_id)+'</small><small>'+esc(row.source)+' · Last cloud sync: '+new Date(row.updated_at).toLocaleString()+'</small></div><span class="free-tag">DEMO · SIMULATED</span></div><div class="bb-admin-demo-stats"><div><small>Balance</small><b>$'+Number(st.balance||0).toFixed(2)+'</b></div><div><small>Equity snapshot</small><b>$'+equity.toFixed(2)+'</b></div><div><small>Floating P/L snapshot</small><b>'+(floating>=0?"+":"")+'$'+floating.toFixed(2)+'</b></div><div><small>Realized P/L</small><b>'+(Number(st.balance||0)-10000>=0?"+":"")+'$'+(Number(st.balance||0)-10000).toFixed(2)+'</b></div><div><small>Pending orders</small><b>'+pending.length+'</b></div><div><small>Closed trades</small><b>'+history.length+'</b></div></div><details><summary>Open positions ('+positions.length+') · Pending orders ('+pending.length+') · Trade history ('+history.length+')</summary><div class="bb-admin-demo-trades"><h4>Pending orders</h4>'+(pending.map(x=>'<p><b>'+esc(x.symbol)+' '+esc(x.orderType)+'</b> · '+esc(x.quantity)+' · Entry '+esc(x.entryPrice)+' · SL '+esc(x.sl)+' · TP '+esc(x.tp)+' · '+esc(x.status||"PENDING")+'</p>').join("")||"<p>No pending orders.</p>")+'<h4>Open positions</h4>'+(positions.map(x=>{const q=Number(quotes[String(x.symbol||"").replaceAll("/","").toUpperCase()]),mult=x.symbol==="XAU/USD"?100:(["EUR/USD","GBP/USD","USD/JPY"].includes(x.symbol)?100000:1),mark=Number.isFinite(q)?q:Number(x.entry),pl=Number.isFinite(q)?(x.side==="BUY"?q-Number(x.entry):Number(x.entry)-q)*Number(x.quantity||0)*mult:0;return '<p><b>'+esc(x.symbol)+' '+esc(x.side)+'</b> · '+esc(x.quantity)+' lots · Entry '+esc(x.entry)+' · Mark '+esc(mark)+' · Floating P/L $'+pl.toFixed(2)+' · SL '+esc(x.sl)+' · TP '+esc(x.tp)+'</p>';}).join("")||"<p>No open positions.</p>")+'<h4>Closed history · Last 6 months</h4>'+(recent.slice(0,250).map(x=>'<p>'+esc(x.symbol)+' '+esc(x.side)+' · '+new Date(x.closedAt||x.openedAt).toLocaleString()+' · P/L $'+Number(x.pnl||0).toFixed(2)+' · '+esc(x.reason||"")+'</p>').join("")||"<p>No closed trades in last 6 months.</p>")+'</div></details></article>';
    }).join("")||"No demo trading accounts have synced yet.";
   }
  }
  const ar=document.getElementById("admin-account-requests");
  if(ar)ar.innerHTML=(ac.error?'<div class="notice error">Trading accounts: '+esc(ac.error.message)+'</div>':'')+(tr.error?'<div class="notice error">Transfers: '+esc(tr.error.message)+'</div>':'')+'<h4>Trading account requests</h4>'+((ac.error?[]:ac.data||[]).map(x=>'<div class="admin-transaction"><b>'+esc(x.platform)+' · '+esc(x.account_type)+' · '+esc(x.currency)+' · '+esc(x.requested_leverage||"1:100")+'</b><small>Portal account request · Client '+esc(x.user_id)+'</small><button data-account-review="'+esc(x.id)+'" data-status="approved">Approve portal account</button><button data-account-review="'+esc(x.id)+'" data-status="rejected">Reject</button></div>').join("")||"No pending account requests.")+'<h4>Internal transfer requests</h4>'+((tr.error?[]:tr.data||[]).map(x=>'<div class="admin-transaction"><b>Transfer · $'+Number(x.amount_usd||0).toFixed(2)+'</b><small>'+esc(x.from_account)+' → '+esc(x.to_account)+' · Client '+esc(x.user_id)+'</small><button data-transfer-review="'+esc(x.id)+'" data-status="approved">Approve</button><button data-transfer-review="'+esc(x.id)+'" data-status="rejected">Reject</button></div>').join("")||"No pending transfer requests.");
 }
 if(activePage==="support"){
  const box=document.getElementById("client-support-tickets");
  if(box){
   const {data,error}=await sb.from("support_tickets").select("id,subject,category,message,status,admin_reply,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(30);
   if(error)box.innerHTML='<div class="notice error">'+esc(error.message)+'</div>';
   else{
    const cards=await Promise.all((data||[]).map(async t=>{
     const {data:messages,error:messageError}=await sb.from("support_ticket_messages").select("id,author_role,body,created_at").eq("ticket_id",t.id).order("created_at",{ascending:true});
     const thread=messageError?'<div class="notice error">Conversation could not be loaded: '+esc(messageError.message)+'</div>':(messages||[]).map(m=>'<div class="notice"><b>'+(m.author_role==="admin"?"BIGBULLS Support":"You")+'</b><small>'+new Date(m.created_at).toLocaleString()+'</small><p>'+esc(m.body)+'</p></div>').join("");
     return '<article class="admin-row"><span><b>'+esc(t.subject)+'</b><small>'+esc(t.category)+' · '+new Date(t.created_at).toLocaleString()+'</small><small>'+esc(t.message)+'</small>'+(t.admin_reply?'<small><b>Latest BIGBULLS reply:</b> '+esc(t.admin_reply)+'</small>':'')+'<div class="bb-support-thread">'+thread+'</div>'+(t.status!=="closed"?'<form class="client-form" data-support-message-form="'+esc(t.id)+'"><label>Reply to support<textarea name="body" rows="2" minlength="2" maxlength="5000" required placeholder="Write a message to BIGBULLS support…"></textarea></label><button class="portal-secondary" type="submit">Send message</button><div data-page-message role="status" aria-live="polite"></div></form>':'<small>This ticket is closed. Submit a new ticket if you need more help.</small>')+'</span><em class="status-'+esc(t.status)+'">'+esc(t.status.toUpperCase())+'</em></article>';
    }));
    box.innerHTML=cards.join("")||'<div class="empty-state">You have not submitted a support ticket yet.</div>';
   }
  }
 }
 if(activePage==="portfolio"){
  const [accounts,positions]=await Promise.all([
   sb.from("trading_accounts").select("id,account_number,account_mode,account_type,currency,balance,status,display_name").eq("user_id",user.id).is("archived_at",null).is("deleted_at",null).order("created_at",{ascending:false}),
   sb.from("bb_paper_execution_trades").select("id,symbol,side,quantity,entry_price,mark_price,unrealized_pnl,status,opened_at,execution_mode").eq("user_id",user.id).eq("status","OPEN").order("opened_at",{ascending:false}).limit(100)
  ]);
  const approved=(accounts.data||[]).filter(a=>a.status==="approved"),total=approved.reduce((n,a)=>n+Number(a.balance||0),0),open=positions.data||[],floating=open.reduce((n,p)=>n+Number(p.unrealized_pnl||0),0);
  const stats=document.getElementById("portfolio-stats");
   if(stats)stats.innerHTML='<div class="client-stat"><small>APPROVED ACCOUNTS</small><b>'+approved.length+'</b><span>Active portal accounts</span></div><div class="client-stat"><small>TOTAL BALANCE</small><b>$'+total.toFixed(2)+'</b><span>Approved account balances</span></div><div class="client-stat"><small>OPEN POSITIONS</small><b>'+open.length+'</b><span>Simulation positions</span></div><div class="client-stat"><small>FLOATING P/L</small><b>'+(floating<0?"-$":"$")+Math.abs(floating).toFixed(2)+'</b><span>Simulation ledger</span></div>';
  const accountBox=document.getElementById("portfolio-accounts");
   if(accountBox)accountBox.innerHTML=accounts.error?'<div class="notice error">'+esc(accounts.error.message)+'</div>':(accounts.data||[]).map(a=>'<div class="portfolio-row"><div class="portfolio-row-main"><strong>'+esc(a.display_name||a.account_type)+' · '+esc((a.account_mode||"").toUpperCase())+' #'+esc(a.account_number)+'</strong><small>'+esc(a.currency)+' · '+esc(a.status)+'</small></div><b class="portfolio-row-value">'+esc(a.currency)+' '+Number(a.balance||0).toFixed(2)+'</b></div>').join("")||'<div class="portfolio-empty">No trading accounts yet.</div>';
  const positionBox=document.getElementById("portfolio-positions");
   if(positionBox)positionBox.innerHTML=positions.error?'<div class="notice error">'+esc(positions.error.message)+'</div>':open.map(p=>{const pnl=Number(p.unrealized_pnl||0);return '<div class="portfolio-row"><div class="portfolio-row-main"><strong>'+esc(p.symbol)+' · '+esc(p.side)+'</strong><small>'+Number(p.quantity).toLocaleString()+' units · Entry '+Number(p.entry_price).toFixed(5)+' · Mark '+Number(p.mark_price||p.entry_price).toFixed(5)+' · '+esc(p.execution_mode||"PAPER")+'</small></div><b class="portfolio-row-value '+(pnl<0?"negative":"positive")+'">'+(pnl<0?"-$":"$")+Math.abs(pnl).toFixed(2)+'</b></div>';}).join("")||'<div class="portfolio-empty">No open positions right now.</div>';
 }
 if(activePage==="orders"){
  const accountSelect=document.getElementById("mh-account"),fromInput=document.getElementById("mh-from"),toInput=document.getElementById("mh-to");
  const now=new Date(),toDay=now.toISOString().slice(0,10),fromDate=new Date(now);fromDate.setDate(fromDate.getDate()-6);const fromDay=fromDate.toISOString().slice(0,10);
  if(fromInput&&!fromInput.value)fromInput.value=fromDay;if(toInput&&!toInput.value)toInput.value=toDay;
  const [accountsResult,demoLedgerResult]=await Promise.all([
   sb.from("trading_accounts").select("id,account_number,display_name,account_mode,account_type,currency,balance,status,archived_at,deleted_at,created_at").eq("user_id",user.id).eq("status","approved").is("archived_at",null).is("deleted_at",null).order("created_at",{ascending:false}),
   sb.from("bb_paper_execution_accounts").select("account_id,virtual_balance").eq("user_id",user.id).eq("account_mode","demo")
  ]);
  const accounts=accountsResult.data||[],ledgerMap=new Map((demoLedgerResult.data||[]).map(x=>[x.account_id,Number(x.virtual_balance||0)]));
  if(accountSelect)accountSelect.innerHTML=accountsResult.error?'<option value="">Accounts unavailable</option>':accounts.length?accounts.map(x=>'<option value="'+esc(x.id)+'">'+(String(x.account_mode).toLowerCase()==="demo"?"DEMO":"REAL")+' · '+esc(x.display_name||x.account_type||"Trading account")+' · #'+esc(x.account_number||"—")+' · '+esc(x.currency||"USD")+'</option>').join(""):'<option value="">No approved trading accounts</option>';
  if(accountSelect&&!accountSelect.dataset.proPicker){
   accountSelect.dataset.proPicker="1";
   accountSelect.style.display="none";
   const host=document.createElement("div");host.className="mh-account-picker";host.style.cssText="position:relative;min-width:260px;width:min(100%,380px);font-family:inherit";
   const modeOf=a=>String(a.account_mode||"real").toLowerCase()==="demo"?"DEMO":"REAL";
   const labelOf=a=>(a.display_name||a.account_type||"Trading account")+" · #"+(a.account_number||"—");
   const trigger=document.createElement("button");trigger.type="button";trigger.className="mh-account-trigger";trigger.style.cssText="width:100%;display:flex;align-items:center;gap:11px;text-align:left;padding:11px 13px;border:1px solid #dce6f2;border-radius:12px;background:linear-gradient(180deg,#fff,#f8fbff);color:#172943;box-shadow:0 3px 12px rgba(22,55,100,.06);cursor:pointer";
   const menu=document.createElement("div");menu.className="mh-account-menu";menu.style.cssText="display:none;position:absolute;z-index:9999;top:calc(100% + 7px);left:0;right:0;max-height:min(60vh,420px);overflow:auto;padding:6px;border:1px solid #dce6f2;border-radius:14px;background:#fff;box-shadow:0 16px 42px rgba(20,43,77,.18)";
   const paint=()=>{const a=accounts.find(x=>x.id===accountSelect.value)||accounts[0];if(!a)return;trigger.innerHTML='<span style="width:34px;height:34px;flex:0 0 34px;border-radius:10px;display:grid;place-items:center;background:'+(modeOf(a)==="DEMO"?"#edf4ff":"#eaf8f2")+';color:'+(modeOf(a)==="DEMO"?"#2868c7":"#16845e")+'"><b style="font-size:10px">'+(modeOf(a)==="DEMO"?"D":"R")+'</b></span><span style="min-width:0;flex:1"><small style="display:block;font-size:9px;letter-spacing:.09em;font-weight:800;color:#8291a5">'+modeOf(a)+' ACCOUNT</small><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;margin-top:2px">'+esc(labelOf(a))+'</b></span><span style="color:#6c7e95;font-size:13px">⌄</span>';};
   accounts.forEach(a=>{const item=document.createElement("button");item.type="button";item.style.cssText="width:100%;display:flex;align-items:center;gap:10px;padding:10px;border:0;border-radius:10px;background:transparent;text-align:left;cursor:pointer;color:#1d304b";item.innerHTML='<span style="width:32px;height:32px;flex:0 0 32px;border-radius:9px;display:grid;place-items:center;background:'+(modeOf(a)==="DEMO"?"#edf4ff":"#eaf8f2")+';color:'+(modeOf(a)==="DEMO"?"#2868c7":"#16845e")+';font-size:10px;font-weight:900">'+(modeOf(a)==="DEMO"?"D":"R")+'</span><span style="min-width:0;flex:1"><b style="display:block;font-size:11px">'+esc(modeOf(a)+" · "+(a.display_name||a.account_type||"Trading account"))+'</b><small style="display:block;color:#8291a5;font-size:10px;margin-top:3px">#'+esc(a.account_number||"—")+' · '+esc(a.currency||"USD")+'</small></span><span style="font-size:10px;color:#8a99ac">'+(a.id===accountSelect.value?"✓":"")+'</span>';item.addEventListener("mouseenter",()=>item.style.background="#f2f7ff");item.addEventListener("mouseleave",()=>item.style.background=a.id===accountSelect.value?"#f2f7ff":"transparent");item.addEventListener("click",()=>{accountSelect.value=a.id;menu.style.display="none";paint();accountSelect.dispatchEvent(new Event("change",{bubbles:true}));});menu.appendChild(item);});
   trigger.addEventListener("click",()=>{menu.style.display=menu.style.display==="block"?"none":"block";});
   document.addEventListener("click",e=>{if(!host.contains(e.target))menu.style.display="none";});
   host.append(trigger,menu);accountSelect.parentNode.insertBefore(host,accountSelect.nextSibling);paint();
  }
  if(!accounts.length){const t=document.getElementById("mh-trades");if(t)t.innerHTML='<div class="mh-empty">No approved trading accounts found.</div>';return;}
  const renderHistory=async()=>{
   const accountId=accountSelect?.value,account=accounts.find(x=>x.id===accountId);
   if(!account){const t=document.getElementById("mh-trades");if(t)t.innerHTML='<div class="mh-empty">Select a trading account.</div>';return;}
   const from=fromInput?.value||fromDay,to=toInput?.value||toDay;
   if(from>to){const n=document.getElementById("mh-trades");if(n)n.innerHTML='<div class="mh-empty">From date must be before To date.</div>';return;}
   const lo=new Date(from+"T00:00:00").toISOString(),hi=new Date(to+"T23:59:59.999").toISOString(),isDemo=String(account.account_mode).toLowerCase()==="demo";
   const tradeQuery=isDemo
    ?sb.from("bb_paper_execution_trades").select("id,account_id,symbol,side,quantity,entry_price,exit_price,status,realized_pnl,close_reason,opened_at,closed_at,execution_mode").eq("user_id",user.id).eq("account_id",accountId).eq("account_mode","demo").gte("opened_at",lo).lte("opened_at",hi).order("opened_at",{ascending:false}).limit(500)
    :sb.from("bb_bbook_positions").select("id,account_id,symbol,side,quantity,entry_price,mark_price,exit_price,realized_pnl,floating_pnl,status,close_reason,opened_at,closed_at").eq("user_id",user.id).eq("account_id",accountId).gte("opened_at",lo).lte("opened_at",hi).order("opened_at",{ascending:false}).limit(500);
   const [products,trades,cash,paper]=await Promise.all([
    sb.from("product_orders").select("*").eq("user_id",user.id).gte("created_at",lo).lte("created_at",hi).order("created_at",{ascending:false}).limit(200),
    sb.from("bb_trade_orders").select("*").eq("user_id",user.id).gte("created_at",lo).lte("created_at",hi).order("created_at",{ascending:false}).limit(300),
    sb.from("wallet_transactions").select("*").eq("user_id",user.id).gte("created_at",lo).lte("created_at",hi).order("created_at",{ascending:false}).limit(300),
    tradeQuery
   ]);
   const onlyAccount=rows=>(rows||[]).filter(x=>String(x.account_id||"")===String(accountId));
   const selectedProducts=onlyAccount(products.data),selectedOrders=onlyAccount(trades.data),cashRows=onlyAccount(cash.data),allTrades=paper.data||[];
   const closed=allTrades.filter(x=>String(x.status||"").toUpperCase()!=="OPEN"&&x.realized_pnl!=null);
   const pnl=closed.reduce((n,x)=>n+Number(x.realized_pnl||0),0),isApproved=x=>["approved","completed","success"].includes(String(x.status||"").toLowerCase());
   const deposits=cashRows.filter(x=>/deposit|top.?up|credit/i.test(String(x.kind||x.transaction_type||""))&&isApproved(x)).reduce((n,x)=>n+Number(x.amount_usd||0),0);
   const withdrawals=cashRows.filter(x=>/withdraw|payout/i.test(String(x.kind||x.transaction_type||""))&&isApproved(x)).reduce((n,x)=>n+Number(x.amount_usd||0),0);
   const money=n=>(n<0?"-$":"$")+Math.abs(n).toFixed(2),set=(id,v)=>{const e=document.getElementById(id);if(e)e.textContent=v;};
   set("mh-deposits",money(deposits));set("mh-withdrawals",money(withdrawals));set("mh-pnl",money(pnl));set("mh-count",String(closed.length));
   const heading=document.querySelector("#bb-mt5-history .mh-head p");if(heading)heading.textContent=(isDemo?"DEMO":"REAL")+" ACCOUNT · #"+(account.account_number||"—")+" · "+(account.display_name||"Trading account")+" · "+from+" to "+to;
   const tradeNode=document.getElementById("mh-trades");
   if(tradeNode)tradeNode.innerHTML=paper.error?'<div class="mh-empty">'+esc(paper.error.message)+'</div>':closed.length?'<table><thead><tr><th>SYMBOL</th><th>TYPE</th><th>VOLUME</th><th>OPEN TIME</th><th>CLOSE TIME</th><th>OPEN PRICE</th><th>CLOSE PRICE</th><th>SWAP / COMM.</th><th>PROFIT / LOSS</th></tr></thead><tbody>'+closed.map(x=>'<tr><td><b>'+esc(x.symbol)+'</b></td><td class="'+(String(x.side).toUpperCase()==="BUY"?"mh-buy":"mh-sell")+'">'+esc(String(x.side||"").toUpperCase())+'</td><td>'+Number(x.quantity||0).toLocaleString()+'</td><td>'+new Date(x.opened_at).toLocaleString()+'</td><td>'+(x.closed_at?new Date(x.closed_at).toLocaleString():"—")+'</td><td>'+Number(x.entry_price||0).toFixed(5)+'</td><td>'+(x.exit_price==null?"—":Number(x.exit_price).toFixed(5))+'</td><td>—</td><td class="'+(Number(x.realized_pnl)>=0?"mh-positive":"mh-negative")+'">'+money(Number(x.realized_pnl||0))+'</td></tr>').join("")+'</tbody></table>':'<div class="mh-empty">No closed trades for this account in the selected period.</div>';
   const tableRows=(rows,kind)=>rows.length?'<table><thead><tr><th>REFERENCE</th><th>DETAIL</th><th>DATE</th><th>AMOUNT</th><th>STATUS</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>#'+esc(String(x.id).slice(0,12))+'</td><td>'+esc(kind==="cash"?(x.kind||x.transaction_type||"Transaction")+" · "+(x.asset||""):(kind==="product"?(x.product_code||"Product"):(x.symbol+" · "+x.side+" · "+x.order_type)))+'</td><td>'+new Date(x.created_at).toLocaleString()+'</td><td>'+(kind==="product"||kind==="cash"?money(Number(x.amount_usd||0)):"—")+'</td><td>'+esc(String(x.status||"pending").toUpperCase())+'</td></tr>').join("")+'</tbody></table>':'<div class="mh-empty">No records for this account in the selected period.</div>';
   const cashNode=document.getElementById("mh-cash");if(cashNode)cashNode.innerHTML=cash.error?'<div class="mh-empty">'+esc(cash.error.message)+'</div>':tableRows(cashRows,"cash");
   const productNode=document.getElementById("client-product-orders");if(productNode)productNode.innerHTML=products.error?'<div class="mh-empty">'+esc(products.error.message)+'</div>':tableRows(selectedProducts,"product");
   const orderNode=document.getElementById("client-trading-orders");if(orderNode)orderNode.innerHTML=trades.error?'<div class="mh-empty">'+esc(trades.error.message)+'</div>':tableRows(selectedOrders,"trade");
  };
  const apply=document.getElementById("mh-apply"),week=document.getElementById("mh-week");
  if(apply&&!apply.dataset.bound){apply.dataset.bound="1";apply.addEventListener("click",renderHistory);}
  if(week&&!week.dataset.bound){week.dataset.bound="1";week.addEventListener("click",()=>{const t=new Date(),f=new Date(t);f.setDate(f.getDate()-6);if(fromInput)fromInput.value=f.toISOString().slice(0,10);if(toInput)toInput.value=t.toISOString().slice(0,10);renderHistory();});}
  if(accountSelect&&!accountSelect.dataset.bound){accountSelect.dataset.bound="1";accountSelect.addEventListener("change",renderHistory);}
  await renderHistory();
 }
 if(activePage==="license"){
  const {data,error}=await sb.from("licenses").select("license_key,status,expires_at,created_at").eq("user_id",user.id).maybeSingle();
  const box=document.getElementById("client-license-status");
  if(box)box.innerHTML=error?'<div class="notice error">'+esc(error.message)+'</div>':data?'<span class="lock-label">'+esc(data.status.toUpperCase())+'</span><p>Your BIGBULLS AI Echo System license</p><div class="wallet-address-card"><small>PRIVATE LICENSE KEY</small><code>'+esc(data.license_key)+'</code><button type="button" data-copy-address="'+esc(data.license_key)+'">Copy license key</button></div><p>Expires: '+(data.expires_at?new Date(data.expires_at).toLocaleDateString():"No expiry set")+'</p>':'<span class="lock-label">NOT ACTIVATED</span><p>No active Echo System license is linked to this account yet.</p><button class="portal-primary" data-page="echo-system">View Echo System</button>';
 }
 if(activePage==="downloads"){
  const {data:license,error}=await sb.from("licenses").select("status,download_path").eq("user_id",user.id).maybeSingle();
  const box=document.getElementById("client-downloads-status");
  if(box){
   if(error)box.innerHTML='<div class="notice error">'+esc(error.message)+'</div>';
   else if(!license||license.status!=="active")box.innerHTML='<div class="empty-state">An active Echo System license is required before downloads unlock.</div>';
   else if(!license.download_path)box.innerHTML='<div class="notice">Your license is active. The private package has not been uploaded by Admin yet.</div>';
   else{
    const {data:link,error:linkError}=await sb.storage.from("product-downloads").createSignedUrl(license.download_path,300);
    box.innerHTML=linkError?'<div class="notice">Your license is active, but the package file is not published yet.</div>':'<div class="wallet-address-card"><b>BIGBULLS AI Echo System</b><p>Private download link expires in 5 minutes.</p><a class="portal-primary" href="'+esc(link.signedUrl)+'" target="_blank" rel="noopener">Download package</a></div>';
   }
  }
 }
 if(activePage==="profile"){
  const {data}=await sb.from("kyc_submissions").select("status").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1).maybeSingle();
  const badge=document.getElementById("client-kyc-profile-status");if(badge)badge.textContent=data?.status==="approved"?"Verified":data?.status==="pending"?"Under Review":data?.status==="rejected"?"Rejected":"Unverified";
 }
 if(activePage==="verification"){
  const {data,error}=await sb.from("kyc_submissions").select("id,status,admin_note,rejection_reasons,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(5);
  const status=document.getElementById("kyc-current-status"),history=document.getElementById("kyc-history"),form=document.getElementById("kyc-form");
  const latest=data?.[0],state=latest?.status||"unverified";
  if(status)status.textContent=error?"STATUS: UNAVAILABLE":state==="approved"?"STATUS: VERIFIED":state==="pending"?"STATUS: UNDER REVIEW":state==="rejected"?"STATUS: REJECTED":"STATUS: UNVERIFIED";
   if(state==="approved"&&!error){const panel=form?.closest(".client-panel"),intro=document.querySelector("#main-content .page-intro"),statusRow=document.querySelector("#main-content .kyc-status-row");if(intro)intro.style.display="none";if(statusRow)statusRow.style.display="none";if(panel)panel.innerHTML='<style>#bb-kyc-approved{display:flex;align-items:center;gap:16px;padding:24px 22px;border:1px solid #ccebdc;border-radius:18px;background:linear-gradient(135deg,#f1fbf6,#fff);box-shadow:0 8px 24px rgba(20,80,55,.06);color:#183b2d}#bb-kyc-approved .bb-kyc-check{width:52px;height:52px;flex:0 0 52px;display:grid;place-items:center;border-radius:50%;background:#d8f5e5;color:#13834e;font-size:27px;font-weight:800}#bb-kyc-approved h3{margin:0 0 5px;font-size:18px;font-weight:800;color:#155b3b}#bb-kyc-approved p{margin:0;color:#668274;font-size:12px;line-height:1.5}#bb-kyc-approved .bb-kyc-pill{display:inline-flex;margin-top:9px;padding:5px 10px;border-radius:20px;background:#dcf7e8;color:#137747;font-size:9px;font-weight:800;letter-spacing:.08em}</style><div id="bb-kyc-approved"><div class="bb-kyc-check" aria-hidden="true">✓</div><div><h3>Identity Verified</h3><p>Your KYC verification has been successfully completed. Your account is verified with BIGBULLS Global Market.</p><span class="bb-kyc-pill">● VERIFIED</span></div></div>';}else if(form){const lock=state==="pending";Array.from(form.elements).forEach(el=>el.disabled=lock);const btn=form.querySelector("button[type=submit]");if(btn)btn.textContent=state==="pending"?"KYC under review":"Submit KYC securely";}
  const reasonLabels={document_blurry:"Blurry / unreadable document",expired_document:"Expired document",name_mismatch:"Name mismatch",photo_mismatch:"Photo mismatch",missing_back:"Missing back side",address_incomplete:"Incomplete residential address",dob_mismatch:"Date of birth mismatch",unsupported_document:"Unsupported document",document_tampering:"Altered / damaged document",other:"Other"};
  if(history)history.innerHTML=error?'<p>'+esc(error.message)+'</p>':(data||[]).map(x=>'<div class="admin-row"><span><b>KYC · '+esc(x.status==="approved"?"VERIFIED":x.status.toUpperCase())+'</b><small>'+new Date(x.created_at).toLocaleString()+(x.rejection_reasons?.length?' · '+x.rejection_reasons.map(k=>reasonLabels[k]||k).join("; "):"")+(x.admin_note?' · Admin: '+esc(x.admin_note):"")+'</small></span></div>').join("")||"No KYC submission history.";
 }
 if(activePage==="partner"||activePage==="admin"){
  if(!window.__bbIbUserRealtime&&user?.id){
   let channel=sb.channel("bb-ib-user-"+user.id);
   for(const table of ["partner_wallet_accounts","partner_wallet_ledger","partner_payout_requests","partner_commission_ledger","partner_deposit_commissions","partner_referrals","partner_applications","partner_network_events"]){
    const filter=table==="partner_referrals"?"partner_user_id=eq."+user.id:table==="partner_applications"?"user_id=eq."+user.id:"partner_user_id=eq."+user.id;
    channel=channel.on("postgres_changes",{event:"*",schema:"public",table,filter},()=>{if(activePage==="partner")loadPageData();});
   }
   window.__bbIbUserRealtime=channel.subscribe();
  }
  if(isAdmin()&&!window.__bbIbAdminRealtime){
   let adminChannel=sb.channel("bb-ib-admin-live");
   for(const table of ["partner_applications","partner_referrals","partner_commission_ledger","partner_commission_rates","partner_wallet_accounts","partner_payout_requests","partner_wallet_ledger"]){
    adminChannel=adminChannel.on("postgres_changes",{event:"*",schema:"public",table},()=>{if(activePage==="admin")loadPageData();});
   }
   window.__bbIbAdminRealtime=adminChannel.subscribe();
  }
 }
 if(activePage==="partner"){
  const [{data:application,error:applicationError},{data:snapshot,error:snapshotError}]=await Promise.all([
   sb.from("partner_applications").select("*").eq("user_id",user.id).maybeSingle(),
   sb.rpc("partner_dashboard_snapshot")
  ]);
  const status=document.getElementById("partner-current-status"),link=document.getElementById("partner-referral-link"),form=document.getElementById("partner-form");
  const partner=snapshot?.partner||null,wallet=snapshot?.wallet||{},metrics=snapshot?.metrics||{},networkSummary=snapshot?.network_summary||{},network=snapshot?.network||[],networkClients=snapshot?.network_clients||[];
  const code=partner?.status==="approved"?(partner?.referral_code||application?.referral_code||""):"";
  const approved=partner?.status==="approved";
  if(status)status.textContent=applicationError||snapshotError?"● STATUS UNAVAILABLE":application?"● "+String(application.status).toUpperCase()+" · "+String(partner?.ib_role||application.ib_role||"normal").replace("_"," ").toUpperCase()+" IB":"● NOT APPLIED";
  if(form&&application){if(application.status==="approved"||application.status==="disabled"){form.hidden=true;}else{Array.from(form.elements).forEach(el=>{if(el.name&&application[el.name]!==null&&application[el.name]!==undefined)el.value=application[el.name];});form.querySelector("button").disabled=true;form.querySelector("button").textContent="Application already submitted";}}
  const referralUrl=code?location.origin+location.pathname+"?ref="+encodeURIComponent(code):"";
  window.__bbPartnerReferralUrl=referralUrl;window.__bbPartnerReferralCode=code;
  if(link)link.innerHTML=code?'<div><small>YOUR UNIQUE CODE</small><b>'+esc(code)+'</b></div><code>'+esc(referralUrl)+'</code><button type="button" data-copy-address="'+esc(referralUrl)+'">Copy partner link</button>':application?"Referral code will appear after approval.":"Apply to receive your unique referral code.";
  const qr=document.getElementById("partner-referral-qr");if(qr&&referralUrl)renderDepositQr(qr,referralUrl);else if(qr)qr.textContent="QR code becomes available after partner approval.";
  const setText=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value;};
  setText("partner-wallet-balance","$"+Number(wallet.available_balance||0).toFixed(2));
  setText("partner-total-earned","$"+Number(wallet.total_earned||0).toFixed(2));
  setText("partner-active-clients",String(metrics.active_clients||0));
  setText("partner-referred-count",String(metrics.total_referred||0)+" total referrals");
  setText("partner-total-lots",Number(metrics.total_lots||0).toFixed(2));
  const rateBox=document.getElementById("partner-tier-rate");
  if(rateBox&&partner?.tier){
   const {data:rate}=await sb.from("partner_commission_rates").select("commission_per_lot,enabled").eq("tier",partner.tier).maybeSingle();
   rateBox.textContent=String(partner.tier).toUpperCase()+" tier · "+(rate?.enabled?"$"+Number(rate.commission_per_lot||0).toFixed(2)+" per Real lot":"commission rate currently disabled");
  }
  const refs=snapshot?.referrals||[],comm=snapshot?.commissions||[];
  const rb=document.getElementById("partner-referrals"),cb=document.getElementById("partner-commissions");
  if(rb){
   const referralRows=refs.map(x=>{
    const promote=x.can_promote_sub_ib?'<button type="button" data-partner-promote-subib="'+esc(x.user_id)+'">Promote to Sub-IB</button>':'';
    return '<div class="admin-row"><span><b>'+esc(x.masked_email||"Client")+'</b><small>Joined '+new Date(x.joined_at).toLocaleDateString()+' · '+(x.active?"Active Real client":"Not active")+' · '+esc(x.ib_role||"client")+'</small><small>Deposit '+Number(x.deposit_usd||0).toFixed(2)+' USD · '+Number(x.total_lots||0).toFixed(2)+' lots · '+Number(x.commission_usd||0).toFixed(2)+' USD earned</small></span>'+promote+'</div>';
   }).join("");
   rb.innerHTML=snapshotError?'<div class="notice error">'+esc(snapshotError.message)+'</div>':referralRows||"No referred clients recorded yet.";
  }
  if(cb)cb.innerHTML=snapshotError?'<div class="notice error">'+esc(snapshotError.message)+'</div>':comm.map(x=>'<div class="admin-row"><span><b>$'+Number(x.commission_usd||0).toFixed(2)+' · '+esc(x.symbol||"B-Book trade")+'</b><small>'+esc(x.client_ref||"Client")+' · '+esc(x.masked_email||"")+'</small><small>'+esc(x.masked_account||"Account ••••")+' · '+Number(x.lots||0).toFixed(2)+' lots · '+esc(x.status||"credited")+'</small><small>'+new Date(x.created_at).toLocaleString()+'</small></span></div>').join("")||"No Real B-Book commission records yet.";
  const networkSummaryBox=document.getElementById("partner-network-summary"),networkIbBox=document.getElementById("partner-network-ibs"),networkClientBox=document.getElementById("partner-network-clients"),networkRole=document.getElementById("partner-network-role");
  const networkEnabled=["master","sub"].includes(String(partner?.ib_role||application?.ib_role||"normal"));
  if(networkRole)networkRole.textContent=networkEnabled?(partner.ib_role==="master"?"MASTER IB":"SUB-IB"):"NORMAL IB";
  if(networkSummaryBox){
   networkSummaryBox.innerHTML=networkEnabled
    ? '<div class="partner-network-metric"><small>SUB-IBs</small><b>'+Number(networkSummary.sub_ib_count||0)+'</b></div><div class="partner-network-metric"><small>NETWORK CLIENTS</small><b>'+Number(networkSummary.client_count||0)+'</b></div><div class="partner-network-metric"><small>VERIFIED DEPOSITS</small><b>'+Number(networkSummary.deposits_usd||0).toFixed(2)+' USD</b></div><div class="partner-network-metric"><small>REAL CLOSED LOTS</small><b>'+Number(networkSummary.trading_lots||0).toFixed(2)+'</b></div><div class="partner-network-metric"><small>YOUR NETWORK COMMISSION</small><b>'+Number(networkSummary.commission_usd||0).toFixed(2)+' USD</b></div>'
    : '<div class="notice">Normal IB access is active. A Master IB or Sub-IB role is required to build a four-level network.</div>';
  }
  if(networkIbBox){
   const ibRows=network.map(x=>'<div class="partner-network-row"><div><b>'+esc(x.masked_email||x.ib_ref)+'</b><small>Level '+Number(x.level||0)+' · '+esc(x.ib_ref)+' · Parent '+esc(x.parent_ib_ref||"—")+'</small></div><div><small>'+Number(x.clients||0)+' clients · '+Number(x.child_ib_count||0)+' Sub-IBs</small><b>'+Number(x.deposits_usd||0).toFixed(2)+' USD deposits</b></div><div><small>'+Number(x.trading_lots||0).toFixed(2)+' REAL lots</small><b>'+Number(x.my_commission_usd||0).toFixed(2)+' USD to you</b></div></div>').join("");
   networkIbBox.innerHTML=!networkEnabled?'<div class="notice">No Sub-IB hierarchy is assigned to this account.</div>':ibRows||'<div class="notice">No Sub-IBs yet. Promote an approved direct referral below.</div>';
  }
  if(networkClientBox){
   const clientRows=networkClients.map(x=>'<div class="partner-network-row"><div><b>'+esc(x.client_ref||"Client")+'</b><small>Referred by '+esc(x.ib_ref||"Sub-IB")+' · Level '+Number(x.level||0)+'</small></div><div><small>Verified deposits</small><b>'+Number(x.deposits_usd||0).toFixed(2)+' USD</b></div><div><small>REAL lots</small><b>'+Number(x.trading_lots||0).toFixed(2)+'</b></div><div><small>Your commission</small><b>'+Number(x.my_commission_usd||0).toFixed(2)+' USD</b></div></div>').join("");
   networkClientBox.innerHTML=!networkEnabled?'<div class="notice">Network client analytics become available after Master IB activation.</div>':clientRows||'<div class="notice">No Sub-IB client activity yet.</div>';
  }
  const transferSelect=document.getElementById("partner-transfer-account");
  if(transferSelect){
   const {data:realAccounts,error:realAccountsError}=await sb.from("trading_accounts").select("id,account_number,display_name,balance,currency").eq("user_id",user.id).eq("account_mode","real").eq("status","approved").is("archived_at",null).is("deleted_at",null).eq("currency","USD").order("created_at",{ascending:false});
   transferSelect.innerHTML=realAccountsError?'<option value="">Accounts unavailable</option>':'<option value="">Select a Real USD account</option>'+(realAccounts||[]).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.display_name||"Real account")+' · #'+esc(x.account_number||"—")+' · $'+Number(x.balance||0).toFixed(2)+'</option>').join("");
  }
  const payoutBox=document.getElementById("partner-payout-history");
  if(payoutBox)payoutBox.innerHTML=(snapshot?.payouts||[]).map(x=>'<div class="admin-row"><span><b>$'+Number(x.amount||0).toFixed(2)+' · '+esc(x.status.toUpperCase())+'</b><small>'+esc(x.method)+' · '+new Date(x.created_at).toLocaleString()+(x.admin_note?' · '+esc(x.admin_note):"")+'</small></span></div>').join("")||"No payout requests yet.";
  for(const id of ["partner-transfer-form","partner-payout-form"]){const el=document.getElementById(id);if(el)el.hidden=!approved;}
 }if(activePage==="accounts"){ await loadClientTradingAccounts(); }
 }
async function loadClientTradingAccounts(){
 const box=document.getElementById("my-trading-accounts");if(!box||!sb||!user)return;
 box.innerHTML='<div class="bb-accounts-loading">Loading secure account records…</div>';
 const {data,error}=await sb.from("trading_accounts").select("id,account_mode,account_number,account_type,currency,balance,credit_bonus,status,display_name,server_name,platform,requested_leverage,leverage_preference,swap_free,archived_at,deleted_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false});
 if(error){box.innerHTML='<div class="bb-accounts-error">Trading accounts unavailable: '+esc(error.message)+'</div>';return;}
 const [{data:demoLedgers,error:demoLedgerError},{data:demoTrades,error:demoTradesError},{data:realPositions,error:realPositionsError}]=await Promise.all([
  sb.from("bb_paper_execution_accounts").select("account_id,virtual_balance").eq("user_id",user.id).eq("account_mode","demo"),
  sb.from("bb_paper_execution_trades").select("account_id,unrealized_pnl,status").eq("user_id",user.id).eq("account_mode","demo").eq("status","OPEN"),
  sb.from("bb_bbook_positions").select("account_id,floating_pnl,margin_used,status").eq("user_id",user.id).eq("account_mode","real").eq("status","OPEN")
 ]);
 if(demoLedgerError||demoTradesError||realPositionsError){box.innerHTML='<div class="bb-accounts-error">Account balance / equity ledger unavailable: '+esc((demoLedgerError||demoTradesError||realPositionsError).message)+'</div>';return;}
 const demoBalanceByAccount=new Map((demoLedgers||[]).map(x=>[x.account_id,Number(x.virtual_balance||0)]));
 const demoFloatingByAccount=new Map(),realFloatingByAccount=new Map(),realMarginByAccount=new Map();
 for(const trade of demoTrades||[])demoFloatingByAccount.set(trade.account_id,(demoFloatingByAccount.get(trade.account_id)||0)+Number(trade.unrealized_pnl||0));
 for(const position of realPositions||[]){realFloatingByAccount.set(position.account_id,(realFloatingByAccount.get(position.account_id)||0)+Number(position.floating_pnl||0));realMarginByAccount.set(position.account_id,(realMarginByAccount.get(position.account_id)||0)+Number(position.margin_used||0));}
 window.bbClientAccounts=(data||[]).map(x=>{
  const demo=x.account_mode==="demo",balance=demo?(demoBalanceByAccount.get(x.id)??Number(x.balance||0)):Number(x.balance||0);
  const floating=(demo?demoFloatingByAccount:realFloatingByAccount).get(x.id)||0;
  const creditBonus=demo?0:Number(x.credit_bonus||0),marginUsed=demo?null:(realMarginByAccount.get(x.id)||0);
  return {...x,balance,credit_bonus:creditBonus,floating_pnl:floating,equity:balance+creditBonus+floating,margin_used:marginUsed,free_margin:marginUsed===null?null:balance+creditBonus+floating-marginUsed,margin_level:marginUsed>0?(balance+creditBonus+floating)/marginUsed*100:null};
 });
 const all=window.bbClientAccounts,mode=window.bbAccountMode||"real";
 const realActive=all.filter(x=>x.account_mode==="real"&&x.status==="approved"&&!x.archived_at&&!x.deleted_at);
 const demoActive=all.filter(x=>x.account_mode==="demo"&&x.status==="approved"&&!x.archived_at&&!x.deleted_at);
 const money=(n,c="USD")=>esc(c)+" "+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
 const put=(id,value)=>{const node=document.getElementById(id);if(node)node.textContent=value;};
 put("bb-accounts-real-balance",money(realActive.reduce((s,x)=>s+Number(x.balance||0),0)));
 put("bb-accounts-active-count",String(realActive.length));
 put("count-real",String(all.filter(x=>x.account_mode==="real"&&!x.archived_at&&!x.deleted_at).length));
 put("count-demo",String(all.filter(x=>x.account_mode==="demo"&&!x.archived_at&&!x.deleted_at).length));
 put("count-archived",String(all.filter(x=>!!x.archived_at||!!x.deleted_at).length));
 const title=document.getElementById("bb-account-list-title");if(title)title.textContent=mode==="archived"?"Archived Accounts":mode==="real"?"Active Real Accounts":"Demo Trading Accounts";
 const rows=all.filter(x=>mode==="archived"?(!!x.archived_at||!!x.deleted_at):!x.archived_at&&!x.deleted_at&&x.account_mode===mode);
 if(!rows.length){box.innerHTML='<div class="bb-accounts-empty"><span>▦</span><h3>No '+esc(mode==="archived"?"archived":mode)+" accounts found</h3><p>Your accounts will appear here when they are created or approved.</p>"+(mode!=="archived"?'<button type="button" class="bb-accounts-btn primary" data-account-wizard>＋ Open New Account</button>':"")+'</div>';}
 else{
  box.innerHTML=rows.map(x=>{
   const isDemo=x.account_mode==="demo",isDeleted=!!x.deleted_at,isArchived=!!x.archived_at,status=isDeleted?"DELETED":isArchived?"ARCHIVED":String(x.status||"PENDING").toUpperCase(),approved=x.status==="approved"&&!isArchived&&!isDeleted;
   const badge=isDeleted?'<span class="bb-account-type archived">DELETED</span>':isArchived?'<span class="bb-account-type archived">ARCHIVED</span>':isDemo?'<span class="bb-account-type demo">DEMO ACCOUNT</span>':'<span class="bb-account-type real">REAL ACCOUNT</span>';
   const leverage=esc(x.requested_leverage||x.leverage_preference||"1:100");
   const actionButtons=approved&&!isDemo?
    '<div class="bb-account-card-actions"><button type="button" class="bb-accounts-btn primary" data-account-tool="deposit" data-account-id="'+esc(x.id)+'">Deposit</button><button type="button" class="bb-accounts-btn primary" data-account-tool="withdraw" data-account-id="'+esc(x.id)+'">Withdraw</button><button type="button" class="bb-accounts-btn primary" data-account-tool="transfer" data-account-id="'+esc(x.id)+'">Transfer</button><button type="button" class="bb-accounts-btn ghost" data-account-tool="trades" data-account-id="'+esc(x.id)+'">Trading History</button><button type="button" class="bb-accounts-btn ghost" data-account-info="'+esc(x.id)+'">Details</button><a class="bb-accounts-btn terminal" href="/terminal.html?v=20261201-margin-multiple-v7&account_id='+encodeURIComponent(x.id)+'">Open Terminal ↗</a></div>':
    approved&&isDemo?
    '<div class="bb-account-card-actions"><button type="button" class="bb-accounts-btn primary" data-demo-balance="'+esc(x.id)+'" data-demo-operation="topup">＋ Add Demo Funds</button><button type="button" class="bb-accounts-btn primary" data-demo-balance="'+esc(x.id)+'" data-demo-operation="set">Set Demo Balance</button><button type="button" class="bb-accounts-btn ghost" data-account-tool="trades" data-account-id="'+esc(x.id)+'">Trading History</button><button type="button" class="bb-accounts-btn ghost" data-account-info="'+esc(x.id)+'">Details</button><a class="bb-accounts-btn terminal" href="/terminal.html?v=20261201-margin-multiple-v7&account_id='+encodeURIComponent(x.id)+'">Open Terminal ↗</a></div>':
    '<div class="bb-account-card-actions">'+(isDeleted?'<span class="bb-account-readonly">Deleted record · history only</span>':isArchived?'<button type="button" class="bb-accounts-btn outline" data-account-action="restore" data-account-id="'+esc(x.id)+'">Restore Account</button>':'<span class="bb-account-pending">Awaiting Admin approval</span>')+'<button type="button" class="bb-accounts-btn ghost" data-account-tool="trades" data-account-id="'+esc(x.id)+'">Trading History</button><button type="button" class="bb-accounts-btn ghost" data-account-info="'+esc(x.id)+'">Details</button></div>';
   return '<article class="bb-account-card '+(isDemo?"is-demo":"is-real")+'"><div class="bb-account-card-head"><div class="bb-account-card-title"><div class="bb-account-card-tags">'+badge+'<span class="bb-account-platform">'+esc(x.platform||"BIGBULLS")+'</span><span class="bb-account-status">'+esc(status)+'</span></div><h3>'+esc(x.display_name||x.account_type||"Trading account")+'</h3><small>'+esc(x.server_name||"BIGBULLS Trading Platform")+' · '+esc(x.account_type||"Standard")+'</small></div><div class="bb-account-idbox"><small>ACCOUNT NUMBER</small><b>#'+esc(x.account_number||"—")+'</b><button type="button" data-account-info="'+esc(x.id)+'" aria-label="Account details">Details ↗</button></div></div><div class="bb-account-metrics"><div><small>'+(isDemo?"VIRTUAL BALANCE":"BALANCE")+'</small><b>'+money(x.balance,x.currency)+'</b></div><div><small>EQUITY</small><b>'+money(x.equity,x.currency)+'</b><em class="'+(Number(x.floating_pnl||0)>=0?"positive":"negative")+'">'+(Number(x.floating_pnl||0)>=0?"+":"")+money(x.floating_pnl,x.currency)+' floating</em></div><div><small>LEVERAGE</small><b>'+leverage+'</b></div><div><small>ACCOUNT STATUS</small><b>'+esc(status)+'</b></div></div>'+actionButtons+'</article>';
  }).join("");
 }
 const actionSelect=document.getElementById("bb-accounts-action-select");
 if(actionSelect){
  const previous=actionSelect.value;
  actionSelect.innerHTML='<option value="">Select a Real account</option>'+realActive.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.display_name||"Real account")+' · #'+esc(x.account_number||"—")+' · '+esc(x.currency)+' '+Number(x.balance||0).toFixed(2)+'</option>').join("");
  const selected=realActive.some(x=>x.id===previous)?previous:(realActive[0]?.id||"");
  actionSelect.value=selected;
  const syncQuick=()=>document.querySelectorAll("[data-account-quick]").forEach(button=>{button.dataset.accountId=actionSelect.value;button.disabled=!actionSelect.value;});
  actionSelect.onchange=syncQuick;syncQuick();
 }
 const tools=document.getElementById("bb-account-tools");if(tools){tools.hidden=true;tools.innerHTML="";}
}
function openAccountInfoModal(id){
 const account=(window.bbClientAccounts||[]).find(x=>String(x.id)===String(id));
 if(!account){message("Account information is unavailable. Refresh your account list and try again.",true);return;}
 const status=account.deleted_at?"DELETED":account.archived_at?"ARCHIVED":account.status==="approved"?"ACTIVE":String(account.status||"PENDING").toUpperCase();
 const rows=[
  ["Account type",account.account_type||"—"],
  ["Platform",account.platform||"—"],
  ["Leverage applied",account.requested_leverage||"1:100"],
  ["Leverage choice",account.leverage_preference||account.requested_leverage||"1:100"],
  ["Swap-free",account.swap_free?"ON":"OFF"],
  ["Currency",account.currency||"—"],
  ["Balance",(account.currency||"USD")+" "+Number(account.balance||0).toFixed(2)],
  ["Equity",(account.currency||"USD")+" "+Number(account.equity??account.balance??0).toFixed(2)],
  ["Status",status]
 ];
 const canAct=account.status==="approved"&&!account.archived_at&&!account.deleted_at;
 const canReadHistory=true;
 const isReal=String(account.account_mode||"").toLowerCase()==="real";
 const actions=(canAct?[["deposit","Deposit"],["withdraw","Withdraw"],["transfer","Transfer Funds"]]:[]).concat([["trades","Trading History"],["transactions","Transaction History"]]);
 const actionButtons=canReadHistory?'<div class="bb-account-modal-actions"><span class="accounts-kicker">ACCOUNT ACTIONS</span><div class="bb-account-action-grid">'+actions.map(([action,label])=>'<button type="button" data-account-tool="'+action+'" data-account-id="'+esc(account.id)+'"><span>'+label+'</span><span aria-hidden="true">›</span></button>').join("")+'</div>'+(!canAct?'<p class="bb-account-info-note">This account is archived or inactive. History is read-only; restore it before funding or trading.</p>':!isReal?'<p class="bb-account-info-note">Deposit, withdrawal and transfers are available on approved Real accounts. Demo balances are managed separately.</p>':'')+'</div>':'<p class="bb-account-info-note">This account has been deleted and its history is not available from the active account centre.</p>';
 body.innerHTML='<div class="bb-account-info-modal"><span class="accounts-kicker">ACCOUNT INFORMATION</span><h2>'+esc(account.display_name||account.account_type||"Trading account")+'</h2><p class="bb-account-info-number">'+esc(String(account.account_mode||"real").toUpperCase())+' ACCOUNT · #'+esc(account.account_number||"—")+'</p><div class="bb-account-info-grid">'+rows.map(([label,value])=>'<div class="bb-account-info-row"><small>'+esc(label)+'</small><b>'+esc(String(value))+'</b></div>').join("")+'</div>'+actionButtons+'<p class="bb-account-info-note">Details shown for this selected trading account only.</p></div>';
 showModal();
}
async function showAccountTool(id,action){
 const account=(window.bbClientAccounts||[]).find(x=>String(x.id)===String(id));const box=document.getElementById("bb-account-tools");if(!account||!box)return;
 box.hidden=true;box.dataset.accountId=id;box.dataset.accountTool=action;
 const heading=esc(account.display_name||account.account_type)+" · #"+esc(account.account_number);
 const showTool=(label,content)=>{body.innerHTML='<div class="bb-account-tool-modal"><span class="accounts-kicker">'+label+'</span><h2>'+heading+'</h2>'+content+'<button type="button" class="copy-wallet" data-account-info-back="'+esc(id)+'">Back to account details</button></div>';showModal();};
 if(action==="trades"){
  showTool("TRADING HISTORY",'<div id="bb-account-trading-history" class="wallet-history">Loading original execution records…</div>');
  const real=String(account.account_mode||"").toLowerCase()==="real";
  const result=real?await sb.from("bb_bbook_positions").select("id,symbol,side,quantity,entry_price,mark_price,stop_loss,take_profit,floating_pnl,realized_pnl,status,close_reason,opened_at,closed_at").eq("user_id",user.id).eq("account_id",id).order("opened_at",{ascending:false}).limit(500):await sb.from("bb_paper_execution_trades").select("id,symbol,side,quantity,entry_price,mark_price,exit_price,stop_loss,take_profit,unrealized_pnl,realized_pnl,status,close_reason,opened_at,closed_at").eq("user_id",user.id).eq("account_id",id).order("opened_at",{ascending:false}).limit(500);
  const list=document.getElementById("bb-account-trading-history");if(!list)return;
  if(result.error){list.innerHTML='<div class="notice error">Trading history unavailable: '+esc(result.error.message)+'</div>';return;}
  const trades=result.data||[];
  list.innerHTML=trades.length?trades.map(x=>{const closed=String(x.status||"").toUpperCase()!=="OPEN",pnl=Number(closed?x.realized_pnl:(x.floating_pnl??x.unrealized_pnl)||0),exit=x.exit_price??x.mark_price;return '<article class="admin-row"><span><b>'+esc(x.symbol)+' · '+esc(String(x.side||"").toUpperCase())+' · '+Number(x.quantity||0).toFixed(2)+' lots</b><small>Entry '+Number(x.entry_price||0).toFixed(5)+' · '+(closed?"Exit "+Number(exit||0).toFixed(5):"Mark "+Number(exit||0).toFixed(5))+'</small><small>'+new Date(x.opened_at).toLocaleString()+(x.closed_at?" → "+new Date(x.closed_at).toLocaleString():" · Open")+(x.close_reason?" · "+esc(x.close_reason):"")+(Number(x.stop_loss)>0?" · SL "+Number(x.stop_loss):"")+(Number(x.take_profit)>0?" · TP "+Number(x.take_profit):"")+'</small></span><b class="'+(pnl>=0?"text-bullGreen":"text-bullRed")+'">'+(pnl>=0?"+":"")+"$"+pnl.toFixed(2)+' · '+(closed?"CLOSED":"OPEN")+'</b></article>';}).join(""):'<div class="empty-state">No execution records are stored for this account yet.</div>';
  return;
 }
 if(action==="transactions"){
  showTool("TRANSACTION HISTORY",'<p>Complete deposit, withdrawal and transfer history across all your BIGBULLS accounts.</p><div id="bb-account-transactions">Loading…</div>');
  const [wallets,accountTransfers,fundTransfers,ledger,walletLedger]=await Promise.all([
   sb.from("wallet_transactions").select("id,kind,asset,network,amount_usd,status,tx_hash,invoice_id,rejection_reason,admin_note,destination_address,payout_reference,created_at,completed_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(300),
   sb.from("account_transfers").select("id,from_account,to_account,amount_usd,status,created_at,currency").eq("user_id",user.id).order("created_at",{ascending:false}).limit(300),
   sb.from("client_fund_transfers").select("id,from_type,from_account_id,to_type,to_account_id,amount,currency,status,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(300),
   sb.from("account_balance_ledger").select("id,account_id,transaction_id,entry_type,amount,balance_before,balance_after,note,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(500),
   sb.from("client_wallet_ledger").select("id,entry_type,direction,amount,balance_before,balance_after,note,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(300)
  ]);
  const list=document.getElementById("bb-account-transactions");if(!list)return;
  const failed=[wallets,accountTransfers,fundTransfers,ledger,walletLedger].find(x=>x.error);
  if(failed){list.textContent="History unavailable: "+failed.error.message;return;}
  const items=[
   ...(wallets.data||[]).map(x=>({date:x.created_at,label:x.kind.toUpperCase()+" · "+x.asset+"/"+x.network,amount:"$"+Number(x.amount_usd).toFixed(2),status:x.status,ref:x.invoice_id||x.tx_hash||x.destination_address||"",note:x.rejection_reason||x.admin_note||x.payout_reference||""})),
   ...(accountTransfers.data||[]).flatMap(x=>[
    {date:x.created_at,label:"TRANSFER OUT",amount:"-$"+Number(x.amount_usd).toFixed(2),status:x.status,ref:"To account "+x.to_account},
    {date:x.created_at,label:"TRANSFER IN",amount:"+$"+Number(x.amount_usd).toFixed(2),status:x.status,ref:"From account "+x.from_account}
   ]),
   ...(fundTransfers.data||[]).map(x=>({date:x.created_at,label:(x.from_type==="wallet"?"MAIN WALLET":"TRADING ACCOUNT")+" → "+(x.to_type==="wallet"?"MAIN WALLET":"TRADING ACCOUNT"),amount:"$"+Number(x.amount).toFixed(2)+" "+(x.currency||"USD"),status:x.status,ref:"Transfer "+x.id})),
   ...(ledger.data||[]).filter(x=>!x.transaction_id||!(wallets.data||[]).some(w=>w.id===x.transaction_id)).map(x=>({date:x.created_at,label:({admin_credit:"ADMIN BALANCE CREDIT",admin_debit:"ADMIN BALANCE DEBIT",deposit_credit:"DEPOSIT CREDIT",withdrawal_debit:"WITHDRAWAL DEBIT",trade_profit:"TRADE PROFIT",trade_loss:"TRADE LOSS",transfer_credit:"ACCOUNT TRANSFER CREDIT",transfer_debit:"ACCOUNT TRANSFER DEBIT",ib_commission_transfer:"IB COMMISSION TRANSFER"})[x.entry_type]||String(x.entry_type||"ACCOUNT LEDGER").replaceAll("_"," ").toUpperCase(),amount:(["admin_debit","withdrawal_debit","trade_loss","transfer_debit"].includes(x.entry_type)?"-":"+")+"$"+Number(x.amount).toFixed(2),status:"posted",ref:"Account "+x.account_id+" · Balance "+Number(x.balance_before).toFixed(2)+" → "+Number(x.balance_after).toFixed(2),note:x.note||""})),
   ...(walletLedger.data||[]).map(x=>({date:x.created_at,label:"MAIN WALLET · "+String(x.entry_type||"ENTRY").replaceAll("_"," ").toUpperCase(),amount:(String(x.direction||"credit").toLowerCase()==="debit"?"-":"+")+"$"+Number(x.amount).toFixed(2),status:"posted",ref:"Wallet balance "+Number(x.balance_before).toFixed(2)+" → "+Number(x.balance_after).toFixed(2),note:x.note||""}))
  ].sort((a,b)=>new Date(b.date)-new Date(a.date));
  list.innerHTML=items.length?items.map(x=>'<div class="admin-row"><span><b>'+esc(x.label)+'</b><small>'+new Date(x.date).toLocaleString()+(x.ref?' · '+esc(x.ref):'')+(x.note?' · '+esc(x.note):'')+'</small></span><b>'+esc(x.amount)+'</b><em>'+esc(x.status)+'</em></div>').join(""):'<div class="empty-state">No transactions recorded for this client yet.</div>';
  return;
 }
 if(action==="transfer"){
  if(account.account_mode!=="real"||account.currency!=="USD"){showTool("INTERNAL TRANSFER",'<div class="notice">Instant internal transfers are available for Real USD accounts. Demo balances remain in the separate paper-trading ledger.</div>');return;}
  const choices=(window.bbClientAccounts||[]).filter(x=>String(x.id)!==String(id)&&!x.archived_at&&!x.deleted_at&&x.status==="approved"&&x.account_mode==="real"&&x.currency==="USD");
  showTool("INSTANT INTERNAL TRANSFER",'<form class="client-form" id="account-transfer-form"><input type="hidden" name="from_account" value="'+esc(id)+'"><label>Destination account<select name="to_account" required>'+choices.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.display_name||x.account_type)+' · #'+esc(x.account_number)+' · USD</option>').join("")+'</select></label><label>Amount (USD)<input name="amount" type="number" min="0.01" step="0.01" required></label><button class="portal-primary" type="submit" '+(!choices.length?'disabled':'')+'>Confirm Instant Transfer</button><div data-page-message></div></form><div class="notice">Instant settlement between your own active Real USD accounts. Server checks ownership, KYC, available balance and reserved withdrawals.</div>');
  if(!choices.length)body.querySelector("[data-page-message]").textContent="No other active Real USD account is available as a destination.";
  return;
 }
 const {data:registry,error:registryError}=await sb.from("cashier_methods").select("id,method_key,display_name,category,asset,network,admin_deposit_address,admin_account_title,admin_iban_or_handle,qr_payload,logo_url,fallback_icon,instructions,min_amount_usd,max_amount_usd,fee_type,fee_value,is_enabled,coming_soon,sort_order").order("sort_order").order("display_name");
 if(registryError){showTool(action==="deposit"?"ACCOUNT FUNDING":"WITHDRAWAL METHODS",'<p>Cashier registry unavailable: '+esc(registryError.message)+'</p>');return;}
 const list=(registry||[]).map(m=>({...m,method_type:m.category==="crypto"?"crypto":m.category==="card"?"card":"fiat",label:m.display_name,address:m.admin_deposit_address||m.admin_iban_or_handle||"",destination_details:m.admin_deposit_address||m.admin_iban_or_handle||"",active_app:!!m.is_enabled&&!m.coming_soon}));
 openAccountFinancialModal(id,action,list);return;
}


function cashierBuildMarker(){
 const sha=String(window.BB_BUILD_INFO?.shortSha||"local").slice(0,7);
 const full=String(window.BB_BUILD_INFO?.sha||"local");
 return '<div class="bb-cashier-build" data-build-sha="'+esc(full)+'" style="display:flex;align-items:center;justify-content:space-between;gap:10px;background:#0066ff;color:#fff;border-radius:10px;padding:9px 12px;margin:0 0 14px;font:800 11px/1.2 Inter,Arial,sans-serif;letter-spacing:.08em"><span>CASHIER-V10</span><span style="font-weight:600;letter-spacing:.02em">BUILD '+esc(sha)+'</span></div>';
}
function mountCashierRegistryPicker(host,methods,onChoose){
 if(!host)return;
 const categories=["all",...Array.from(new Set(methods.map(m=>String(m.category||m.method_type||"other").toLowerCase())))];
 const label=x=>x==="all"?"All methods":x.replace(/[_-]+/g," ").replace(/\b\w/g,c=>c.toUpperCase());
 host.innerHTML='<div class="bb-cashier-picker"><div class="bb-cashier-tabs" role="tablist">'+categories.map((x,i)=>'<button type="button" role="tab" aria-selected="'+(i===0?'true':'false')+'" data-cashier-category="'+esc(x)+'" style="border:1px solid '+(i===0?'#0066ff':'#dbe5f2')+';background:'+(i===0?'#eef5ff':'#fff')+';color:'+(i===0?'#0057df':'#334155')+';border-radius:999px;padding:7px 11px;font-size:12px;font-weight:700">'+esc(label(x))+'</button>').join("")+'</div><input type="search" data-cashier-search placeholder="Search 33 payment methods…" aria-label="Search payment methods" style="width:100%;box-sizing:border-box;border:1px solid #dbe5f2;border-radius:10px;padding:11px 12px;margin:10px 0;background:#fff;color:#172b4d"><div data-cashier-grid style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px"></div><p data-cashier-count style="font-size:11px;color:#64748b;margin:9px 0"></p></div>';
 const grid=host.querySelector("[data-cashier-grid]"),search=host.querySelector("[data-cashier-search]"),count=host.querySelector("[data-cashier-count]");
 let category="all";
 const render=()=>{
  const term=search.value.trim().toLowerCase();
  const rows=methods.filter(m=>(category==="all"||String(m.category||m.method_type||"other").toLowerCase()===category)&&(!term||[m.display_name,m.method_key,m.asset,m.network,m.category].some(v=>String(v||"").toLowerCase().includes(term))));
  grid.innerHTML=rows.map(m=>{
   const live=!!m.is_enabled&&!m.coming_soon,logo=m.logo_url||m.fallback_icon||"/icons/payment-generic.svg";
   return '<button type="button" data-cashier-method="'+esc(m.id)+'" '+(live?'':'disabled')+' style="display:flex;align-items:center;gap:9px;text-align:left;min-width:0;border:1px solid '+(live?'#c8dafa':'#e3eaf2')+';border-radius:12px;padding:10px;background:'+(live?'#fff':'#f8fafc')+';color:#172b4d;opacity:'+(live?'1':'.78')+';cursor:'+(live?'pointer':'not-allowed')+'"><img src="'+esc(logo)+'" alt="" loading="lazy" onerror="this.onerror=null;this.src=\\'/icons/payment-generic.svg\\'" style="width:32px;height:32px;object-fit:contain;flex:0 0 32px"><span style="min-width:0;flex:1"><b style="display:block;font-size:12px;line-height:1.3">'+esc(m.display_name||m.method_key)+'</b><small style="display:block;color:#64748b;font-size:10px;margin-top:3px">'+esc([m.asset,m.network].filter(Boolean).join(" · ")||label(m.category||"method"))+'</small></span><span style="white-space:nowrap;border-radius:999px;padding:4px 6px;font-size:9px;font-weight:800;background:'+(live?'#e7f8ef':'#edf1f6')+';color:'+(live?'#08784e':'#64748b')+'">'+(live?'Live':'Coming Soon')+'</span></button>';
  }).join("")||'<div style="grid-column:1/-1;padding:18px;color:#64748b;text-align:center">No payment methods match your search.</div>';
  count.textContent=rows.length+" of "+methods.length+" payment methods · "+methods.filter(m=>m.is_enabled&&!m.coming_soon).length+" Live · "+methods.filter(m=>!m.is_enabled||m.coming_soon).length+" Coming Soon";
 };
 host.addEventListener("click",e=>{
  const tab=e.target.closest("[data-cashier-category]");
  if(tab){category=tab.dataset.cashierCategory;host.querySelectorAll("[data-cashier-category]").forEach(x=>{const active=x===tab;x.setAttribute("aria-selected",String(active));x.style.borderColor=active?"#0066ff":"#dbe5f2";x.style.background=active?"#eef5ff":"#fff";x.style.color=active?"#0057df":"#334155";});render();return;}
  const card=e.target.closest("[data-cashier-method]");
  if(card&&!card.disabled){const chosen=methods.find(m=>String(m.id)===card.dataset.cashierMethod);if(chosen)onChoose(chosen);}
 });
 search.addEventListener("input",render);
 render();
}

async function openAccountFinancialModal(accountId,action,providedMethods){
 const account=(window.bbClientAccounts||[]).find(x=>x.id===accountId);if(!account)return;
 const methods=providedMethods||[];window.bbFinancialContext={accountId,action,methods};
 if(action==="deposit"){
  body.classList.add("bb-deposit-visual");
  const liveCount=methods.filter(m=>m.is_enabled&&!m.coming_soon).length;
  body.innerHTML='<div class="bb-deposit-modal"><div class="bb-deposit-modal-head"><div><span class="bb-deposit-kicker">ACCOUNT DEPOSIT · #'+esc(account.account_number)+'</span><h2>BIGBULLS Cashier</h2><p>Choose from all configured payment methods.</p></div><button class="bb-deposit-close" type="button" data-close aria-label="Close">×</button></div>'+cashierBuildMarker()+'<div class="bb-cashier-summary" style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px"><span>'+methods.length+' methods</span><span>'+liveCount+' Live</span><span>'+(methods.length-liveCount)+' Coming Soon</span></div><div id="bb-deposit-method-list"></div><div id="bb-deposit-selected" style="margin-top:14px"></div><div class="bb-deposit-note">Deposits are credited only after payment verification and Admin approval. No OTP is required for deposits.</div></div>';
  const picker=document.getElementById("bb-deposit-method-list"),selected=document.getElementById("bb-deposit-selected");
  mountCashierRegistryPicker(picker,methods,m=>{
   const address=String(m.address||m.destination_details||m.admin_deposit_address||m.admin_iban_or_handle||"").trim();
   const qrPayload=String(m.qr_payload||address).trim();
   selected.innerHTML='<section style="border:1px solid #dbe5f2;border-radius:14px;padding:14px;background:#fff"><div style="display:flex;align-items:center;gap:10px"><img src="'+esc(m.logo_url||m.fallback_icon||"/icons/payment-generic.svg")+'" alt="" onerror="this.onerror=null;this.src=\\'/icons/payment-generic.svg\\'" style="width:38px;height:38px;object-fit:contain"><div><b>'+esc(m.display_name)+'</b><div style="font-size:11px;color:#64748b">'+esc([m.asset,m.network].filter(Boolean).join(" · "))+'</div></div><span style="margin-left:auto;color:#08784e;font-size:10px;font-weight:800">LIVE</span></div><div class="bb-cashier-progress" style="display:flex;gap:5px;margin:15px 0"><span style="flex:1;height:4px;border-radius:8px;background:#0066ff"></span><span style="flex:1;height:4px;border-radius:8px;background:#dbe5f2"></span><span style="flex:1;height:4px;border-radius:8px;background:#dbe5f2"></span><span style="flex:1;height:4px;border-radius:8px;background:#dbe5f2"></span><span style="flex:1;height:4px;border-radius:8px;background:#dbe5f2"></span></div><p style="font-size:11px;color:#64748b">STEP 1 OF 5 · PAYMENT METHOD SELECTED</p>'+(address?'<div style="display:grid;grid-template-columns:120px 1fr;gap:12px;align-items:center;margin:12px 0"><div class="deposit-qr" data-cashier-qr></div><div><small style="color:#64748b">ADMIN RECEIVING ADDRESS</small><code style="display:block;overflow-wrap:anywhere;font-size:12px">'+esc(address)+'</code><button type="button" class="bb-deposit-copy" data-copy-address="'+esc(address)+'">Copy address</button></div></div>':'<p class="notice">Admin receiving details are not configured for this method yet.</p>')+(m.instructions?'<p>'+esc(m.instructions)+'</p>':'')+'<form id="account-deposit-form" class="bb-deposit-form" method="post" enctype="multipart/form-data" autocomplete="off" novalidate><input type="hidden" name="wallet_id" value="'+esc(m.id)+'"><section data-deposit-wizard-step="2" style="margin-top:12px"><p style="font-size:11px;color:#64748b">STEP 2 OF 5 · CONFIRM RECEIVING DETAILS</p><p>Send only '+esc(m.asset||"the selected asset")+' using '+esc(m.network||"the selected network")+'.</p><button type="button" class="portal-primary" data-deposit-wizard-next="3">Confirm & continue</button></section><section data-deposit-wizard-step="3" hidden style="margin-top:12px"><p style="font-size:11px;color:#64748b">STEP 3 OF 5 · DEPOSIT AMOUNT</p><label>Amount (USD)<input name="amount_usd" type="number" min="'+esc(m.min_amount_usd||1)+'" '+(m.max_amount_usd!=null?'max="'+esc(m.max_amount_usd)+'"':'')+' step=".01" required></label><label>Amount sent in '+esc(m.asset||"crypto")+'<input name="amount_crypto" type="number" min=".00000001" step="any" required></label><button type="button" class="portal-primary" data-deposit-wizard-next="4">Continue</button></section><section data-deposit-wizard-step="4" hidden style="margin-top:12px"><p style="font-size:11px;color:#64748b">STEP 4 OF 5 · TRANSACTION PROOF</p><label>Blockchain transaction hash / TXID<input name="tx_hash" minlength="11" required placeholder="Paste your transaction hash"></label><label>Payment receipt / proof<input name="proof" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" required><small data-deposit-file-name>No file selected · JPG, PNG, WEBP or PDF · Max 10 MB</small></label><button type="button" class="portal-primary" data-deposit-wizard-next="5">Review deposit</button></section><section data-deposit-wizard-step="5" hidden style="margin-top:12px"><p style="font-size:11px;color:#64748b">STEP 5 OF 5 · REVIEW & SUBMIT</p><div class="bb-deposit-review" data-deposit-review></div><button class="portal-primary" type="submit">Submit Deposit Request</button></section><div data-page-message role="status" aria-live="polite"></div></form></section>';
   const qr=selected.querySelector("[data-cashier-qr]");if(qr&&qrPayload)renderDepositQr(qr,qrPayload);
   const form=selected.querySelector("#account-deposit-form");let step=2;
   const showStep=n=>{step=n;form.querySelectorAll("[data-deposit-wizard-step]").forEach(panel=>panel.hidden=Number(panel.dataset.depositWizardStep)!==n);const progress=selected.querySelectorAll(".bb-cashier-progress span");progress.forEach((bar,i)=>bar.style.background=i<n?"#0066ff":"#dbe5f2");};
   form.addEventListener("click",ev=>{
    const next=ev.target.closest("[data-deposit-wizard-next]");if(!next)return;
    const target=Number(next.dataset.depositWizardNext);
    if(step===3){const amount=form.elements.amount_usd,crypto=form.elements.amount_crypto;if(!amount.reportValidity()||!crypto.reportValidity())return;}
    if(step===4){const txid=form.elements.tx_hash,file=form.elements.proof;if(!txid.reportValidity()||!file.files?.length)return;if(!file.dataset.uploadedPath){const msg=form.querySelector("[data-page-message]");msg.textContent="Wait for the payment proof upload to finish before continuing.";return;}}
    if(target===5){const d=new FormData(form);form.querySelector("[data-deposit-review]").innerHTML='<p>Method: <b>'+esc(m.display_name)+'</b></p><p>USD amount: <b>'+esc(d.get("amount_usd"))+'</b></p><p>Asset amount: <b>'+esc(d.get("amount_crypto"))+' '+esc(m.asset||"")+'</b></p><p>TXID: <code style="overflow-wrap:anywhere">'+esc(d.get("tx_hash"))+'</code></p><p>Payment proof uploaded: <b>Yes</b></p>'; }
    showStep(target);
   });
   showStep(2);
  });
  showModal();return;
 }
 body.classList.remove("bb-deposit-visual");
 body.innerHTML='<div class="bb-account-tool-modal"><span class="accounts-kicker">SECURE WITHDRAWAL · #'+esc(account.account_number)+'</span><h2>BIGBULLS Cashier</h2><p>Select one of the configured withdrawal methods.</p>'+cashierBuildMarker()+'<div id="bb-withdraw-method-picker"></div></div>';
 mountCashierRegistryPicker(document.getElementById("bb-withdraw-method-picker"),methods,m=>renderWithdrawalDetails(account,m));
 showModal();
}
function renderWithdrawalDetails(account,method){
 const methodName=method.display_name||method.label||String(method.asset)+" · "+String(method.network);
 const isCrypto=String(method.method_type||"").toLowerCase()==="crypto"||!method.method_type;
 body.innerHTML=cashierBuildMarker()+'<p class="eyebrow">WITHDRAWAL DETAILS · #'+esc(account.account_number)+'</p><h2>'+esc(methodName)+'</h2><form id="account-withdrawal-form" class="client-form"><input type="hidden" name="asset" value="'+esc(method.asset)+'"><input type="hidden" name="network" value="'+esc(method.network)+'"><label>Amount (USD)<input name="amount_usd" type="number" min="1" step=".01" max="'+Number(account.balance||0).toFixed(2)+'" required></label><label>'+(isCrypto?'Amount in crypto':'Amount in payment currency')+'<input name="amount_crypto" type="number" min="0.00000001" step="any" required></label><label>Your receiving '+(isCrypto?'wallet address / Binance Pay ID':'bank account / mobile wallet / payment ID')+'<input type="text" name="destination_address" minlength="11" maxlength="180" placeholder="Enter your own payout destination" required></label><button class="portal-primary" type="submit">Submit withdrawal request</button><div data-page-message role="status" aria-live="polite"></div></form><div class="notice">Available account balance: '+esc(account.currency)+' '+Number(account.balance||0).toFixed(2)+'. Your request is recorded as pending and is paid only after Admin review.</div><button type="button" class="copy-wallet" data-financial-back>Back to methods</button>';
}
async function openAccountWizard(){
 if(!sb||!user){message("Please sign in to create an account.",true);return;}
 const [{data:kyc,error:ke},{count,error:ce}]=await Promise.all([sb.from("kyc_submissions").select("status").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1).maybeSingle(),sb.from("trading_accounts").select("id",{count:"exact",head:true}).eq("user_id",user.id).eq("account_mode","real").is("deleted_at",null).is("archived_at",null)]);
 if(ke||ce){message("KYC / account eligibility could not be checked. Please retry.",true);return;}
 const verified=isAdmin()||["approved","verified"].includes(String(kyc?.status||"").toLowerCase()),limitReached=Number(count||0)>=50,realDisabled=!verified||limitReached,initial=window.bbAccountMode==="demo"||!verified?"demo":"real";
 body.innerHTML=`<style>
 .bb-aw-head{display:flex;justify-content:space-between;align-items:center}.bb-aw-progress{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin:16px 0 20px}.bb-aw-progress span{height:5px;border-radius:8px;background:#e7edf6}.bb-aw-progress span.active{background:#0066ff}.bb-aw-step{display:none}.bb-aw-step.active{display:block}.bb-aw-choice{display:flex;align-items:center;gap:13px;width:100%;padding:15px;border:1px solid #e2eaf4;border-radius:15px;background:#fff;text-align:left;color:#172b4d;margin:10px 0;cursor:pointer}.bb-aw-choice.selected{border:2px solid #0066ff;background:#f4f8ff;padding:14px}.bb-aw-choice:disabled{opacity:.48;cursor:not-allowed}.bb-aw-icon{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:#eaf2ff;color:#0066ff;font-size:22px;flex:0 0 auto}.bb-aw-choice small{display:block;color:#718096;margin-top:4px;font-size:12px}.bb-aw-check{margin-left:auto;color:#0066ff;font-size:20px}.bb-aw-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}.bb-aw-summary{padding:14px;border:1px solid #e1eaf6;background:#f5f8fd;border-radius:14px;margin:14px 0}.bb-aw-summary div{display:flex;justify-content:space-between;gap:12px;padding:7px 0;font-size:13px}.bb-aw-summary span,.bb-aw-note{color:#718096}.bb-aw-actions{display:flex;gap:10px;margin-top:18px}.bb-aw-actions button{flex:1;min-width:0}.bb-aw-back{background:#fff!important;color:#31506f!important;border:1px solid #dce5f0!important}.bb-aw-note{font-size:12px;line-height:1.5}@media(max-width:520px){.bb-aw-fields{grid-template-columns:1fr}.bb-aw-actions{position:sticky;bottom:0;background:#fff;padding-top:10px}}
 </style>
 <div class="bb-aw-head"><div><p class="eyebrow">BIGBULLS GLOBAL MARKET · ACCOUNT CENTRE</p><h2 style="margin:3px 0">Open New Account</h2><p class="muted" style="margin:0">Create your trading account in three simple steps.</p></div><b style="color:#0066ff;font-size:12px">01 / 03</b></div>
 <div class="bb-aw-progress"><span class="active"></span><span></span><span></span></div>
 <form id="bb-account-wizard" class="client-form" data-real-disabled="${realDisabled}">
 <input type="hidden" name="account_mode" value="${initial}">
 <section class="bb-aw-step active" data-aw-step="1"><p class="eyebrow">STEP 1 · ENVIRONMENT</p><h3>Choose account environment</h3><p class="muted">Select whether you want to practice or trade with a live account.</p>
 <button type="button" class="bb-aw-choice ${initial==="demo"?"selected":""}" data-aw-mode="demo"><span class="bb-aw-icon">◈</span><span><b>Demo Account</b><small>Practice with virtual funds · No deposit required</small></span><span class="bb-aw-check">${initial==="demo"?"✓":""}</span></button>
 <button type="button" class="bb-aw-choice ${initial==="real"?"selected":""}" data-aw-mode="real" ${realDisabled?"disabled":""}><span class="bb-aw-icon" style="background:#e8f7ef;color:#15965b">↗</span><span><b>Real Account</b><small>Live trading environment · KYC approval required</small></span><span class="bb-aw-check">${initial==="real"?"✓":""}</span></button>
 ${!verified?'<div class="notice">Real account creation requires approved KYC. Demo accounts are available now. <button type="button" class="copy-wallet" data-page="verification">Complete KYC</button></div>':""}
 ${limitReached?'<div class="notice">You have reached the 50 active Real account limit.</div>':""}</section>
 <section class="bb-aw-step" data-aw-step="2"><p class="eyebrow">STEP 2 · TRADING CONFIGURATION</p><h3>Configure trading account</h3><p class="muted">Choose your available account settings.</p>
 <label>Trading account type<select name="account_type"><option value="Standard">Standard</option><option value="Pro">Pro</option><option value="Raw Spread">Raw Spread</option><option value="Zero">Zero</option></select></label>
 <div class="bb-aw-fields"><label>Leverage request<select name="leverage"><option>1:100</option><option>1:200</option><option>1:500</option><option>1:1000</option><option>1:2000</option><option>Unlimited</option></select></label><label>Account currency<select name="currency"><option value="USD">USD · US Dollar</option></select></label></div>
 <p class="bb-aw-note">Available account settings remain subject to existing BIGBULLS eligibility and server-side validation.</p></section>
 <section class="bb-aw-step" data-aw-step="3"><p class="eyebrow">STEP 3 · PERSONALIZE</p><h3>Name your account</h3><p class="muted">Add a nickname to identify this account in your dashboard.</p>
 <label>Account nickname<input name="display_name" maxlength="40" placeholder="e.g. Gold Scalping" autocomplete="off"></label><p class="bb-aw-note">Optional · Maximum 40 characters. A default name is assigned if left blank.</p>
 <div class="bb-aw-summary"><b>Account summary</b><div><span>Environment</span><b data-aw-summary="mode">${initial.toUpperCase()}</b></div><div><span>Trading type</span><b data-aw-summary="type">Standard</b></div><div><span>Leverage</span><b data-aw-summary="leverage">1:100</b></div><div><span>Currency</span><b data-aw-summary="currency">USD</b></div><div><span>Nickname</span><b data-aw-summary="name">Default name</b></div></div><p class="bb-aw-note">Your account uses the built-in BIGBULLS Terminal. No MT5 connection is required.</p></section>
 <div class="bb-aw-actions"><button type="button" class="portal-secondary bb-aw-back" data-aw-back hidden>Back</button><button type="button" class="portal-primary" data-aw-next>Continue →</button><button class="portal-primary" type="submit" data-aw-submit hidden>Create Trading Account</button></div><div data-page-message role="status" aria-live="polite"></div></form><button class="copy-wallet" type="button" data-close>Cancel</button>`;
 showModal();
}

async function manageClientAccount(id,action){
 let displayName=null;
 if(action==="rename"){displayName=await bbPrompt("Enter a new display name (1–40 characters):");if(displayName===null)return;displayName=displayName.trim();if(!displayName||displayName.length>40){await bbAlert("Name must contain 1–40 characters.");return;}}
 if(action==="delete"&&!await bbConfirm("Delete this account record from your active account view?"))return;
 if(action==="archive"&&!await bbConfirm("Archive this account?"))return;
 const {error}=await sb.rpc("manage_client_trading_account",{p_account_id:id,p_action:action,p_display_name:displayName});
 if(error){await bbAlert("Account action failed: "+error.message);return;}
 await loadClientTradingAccounts();
}
async function refreshMainWalletHeader(){
 if(!sb||!user)return;const node=document.getElementById("header-wallet-balance");if(!node)return;
 const {data,error}=await sb.rpc("ensure_client_wallet");
 if(error){node.textContent="Unavailable";console.warn("Main wallet header balance failed:",error);return;}
 node.textContent="$"+Number(data||0).toFixed(2);
}
async function renderClientPreferences(box){
 if(!box||!sb||!user)return;
 box.innerHTML='<h3>Notification preferences</h3><p class="muted">Loading your saved preferences…</p>';
 const [notifications,daily]=await Promise.all([
  sb.from("notification_preferences").select("push_enabled,deposits_withdrawals,kyc_updates,trade_updates,marketing_updates").eq("user_id",user.id).maybeSingle(),
  sb.from("daily_email_preferences").select("daily_statement_enabled,kyc_reminder_enabled,ib_marketing_enabled").eq("user_id",user.id).maybeSingle()
 ]);
 if(notifications.error||daily.error){box.innerHTML='<h3>Notification preferences</h3><p class="notice error">Preferences could not be loaded: '+esc(notifications.error?.message||daily.error?.message)+'</p>';return;}
 const n=notifications.data||{},d=daily.data||{};
 const check=(name,label,checked,description)=>'<label class="bb-preference-row"><span><b>'+label+'</b><small>'+description+'</small></span><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'></label>';
  box.innerHTML='<h3>Notification preferences</h3><p class="muted">Choose which account events can notify you. Changes apply to this signed-in account.</p><form id="client-preferences-form" class="client-form"><section class="bb-preference-group"><h4>PUSH NOTIFICATIONS</h4>'+
  check("push_enabled","Push notifications",n.push_enabled!==false,"Master switch for device push alerts. Device permission is still required.")+
  check("deposits_withdrawals","Deposits & withdrawals",n.deposits_withdrawals!==false,"Payment submissions, approvals and payout status.")+
  check("kyc_updates","KYC updates",n.kyc_updates!==false,"Verification requests, approval and rejection updates.")+
  check("trade_updates","Trading updates",n.trade_updates!==false,"Order execution, position and account trading updates.")+
  check("marketing_updates","Platform announcements",n.marketing_updates===true,"Optional product and platform announcements.")+
  '</section><section class="bb-preference-group"><h4>EMAIL PREFERENCES</h4>'+
  check("daily_statement_enabled","Daily account statement",d.daily_statement_enabled!==false,"Daily email summary of account activity.")+
  check("kyc_reminder_enabled","KYC reminders",d.kyc_reminder_enabled!==false,"Reminders when verification is incomplete.")+
  check("ib_marketing_enabled","IB marketing emails",d.ib_marketing_enabled===true,"Optional partner and Introducing Broker marketing emails.")+
  '</section><button class="portal-primary" type="submit">Save preferences</button><div data-page-message role="status" aria-live="polite"></div></form>';
}
async function loadWalletHistory(){
 const box=document.getElementById('wallet-history-list');if(!box||!sb||!user)return;
 box.textContent='Loading wallet history…';
 const [wallet,transfers]=await Promise.all([
  sb.from('wallet_transactions').select('id,kind,asset,network,amount_usd,status,tx_hash,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(50),
  sb.from('client_fund_transfers').select('id,from_type,from_account_id,to_type,to_account_id,amount,status,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(50)
 ]);
 if(wallet.error||transfers.error){box.textContent='Wallet history unavailable: '+(wallet.error?.message||transfers.error?.message);return;}
 const items=[...(wallet.data||[]).map(x=>({...x,kindLabel:x.kind+' · '+x.asset+' / '+x.network,amountValue:x.amount_usd,detail:x.tx_hash||''})),...(transfers.data||[]).map(x=>({...x,kindLabel:(x.from_type==='wallet'?'Main Wallet':'Trading account')+' → '+(x.to_type==='wallet'?'Main Wallet':'Trading account'),amountValue:x.amount,detail:'Reference '+x.id}))].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 box.innerHTML='';if(!items.length){box.textContent='No wallet activity yet.';return;}
 items.forEach(x=>{const row=document.createElement('div');row.className='admin-row';const info=document.createElement('span');const heading=document.createElement('b');heading.textContent=x.kindLabel;const detail=document.createElement('small');detail.textContent=new Date(x.created_at).toLocaleString()+(x.detail?' · '+x.detail:'');info.append(heading,detail);const amount=document.createElement('b');amount.textContent='$'+Number(x.amountValue||0).toFixed(2);const status=document.createElement('em');status.className='status-'+x.status;status.textContent=x.status;row.append(info,amount,status);box.append(row);});
}
let bbQrLibraryPromise=null;
function loadQrLibrary(url){
 if(window.QRCode)return Promise.resolve();
 if(bbQrLibraryPromise)return bbQrLibraryPromise;
 bbQrLibraryPromise=new Promise((resolve,reject)=>{
  const script=document.createElement("script");script.src=url;script.async=true;
  script.onload=()=>window.QRCode?resolve():reject(new Error("QR library unavailable"));
  script.onerror=()=>reject(new Error("QR library failed"));document.head.appendChild(script);
 }).catch(error=>{bbQrLibraryPromise=null;throw error;});
 return bbQrLibraryPromise;
}
async function renderDepositQr(node,address){
 if(!node||!address)return;
 const normalized=String(address).trim();if(!normalized)return;
 if(node.dataset.qrAddress===normalized&&node.querySelector("canvas, img, table"))return;
 node.dataset.qrAddress=normalized;node.setAttribute("aria-label","QR code for the selected Admin deposit address");
 node.classList.remove("qr-unavailable");
 if(!node.querySelector(".qr-loading"))node.innerHTML='<span class="qr-loading">Preparing secure QR…</span>';
 try{
  if(!window.QRCode){
   try{await loadQrLibrary("https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js");}
   catch(_){await loadQrLibrary("https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js");}
  }
  if(!node.isConnected||node.dataset.qrAddress!==normalized)return;
  node.replaceChildren();
  new window.QRCode(node,{text:normalized,width:192,height:192,colorDark:"#101827",colorLight:"#ffffff",correctLevel:window.QRCode.CorrectLevel.M});
  node.dataset.qrReady="true";
 }catch(error){
  if(!node.isConnected||node.dataset.qrAddress!==normalized)return;
  node.textContent="QR unavailable right now. Copy the Admin address below.";
  node.classList.add("qr-unavailable");console.error("Deposit QR generation failed:",error);
 }
}
function showSelectedWallet(wallets){const id=document.getElementById("deposit-asset")?.value,w=wallets.find(x=>String(x.id)===String(id)),box=document.getElementById("selected-wallet");if(!box||!w)return;box.innerHTML='<div class="wallet-address-card"><small>ADMIN CONTROLLED · '+esc(w.asset)+' / '+esc(w.network)+'</small><div class="deposit-qr" id="deposit-wallet-qr" aria-label="Deposit wallet QR code"></div><code>'+esc(w.address)+'</code><button type="button" data-copy-address="'+esc(w.address)+'">Copy address</button><p>'+esc(w.label||"Official deposit wallet")+'</p></div><form class="client-form" id="wallet-form"><input type="hidden" name="kind" value="deposit"><label>Amount (USD equivalent)<input name="amount_usd" type="number" min="1" step=".01" required></label><label>Amount in crypto<input name="amount_crypto" required></label><label>Blockchain TXID<input name="tx_hash" required></label><button class="portal-primary">Submit for verification</button></form><div data-page-message></div><div class="notice">Only send the selected asset on the exact network. Admin must verify the blockchain transaction before approval.</div>';renderDepositQr(document.getElementById("deposit-wallet-qr"),w.address);}
async function submitHandler(e){
 const f=e.target;if(!(f instanceof HTMLFormElement))return;
 if(f.id==="client-preferences-form"){
  e.preventDefault();
  const out=f.querySelector("[data-page-message]"),d=new FormData(f);
  const notifications={user_id:user.id,push_enabled:d.has("push_enabled"),deposits_withdrawals:d.has("deposits_withdrawals"),kyc_updates:d.has("kyc_updates"),trade_updates:d.has("trade_updates"),marketing_updates:d.has("marketing_updates"),updated_at:new Date().toISOString()};
  const daily={user_id:user.id,daily_statement_enabled:d.has("daily_statement_enabled"),kyc_reminder_enabled:d.has("kyc_reminder_enabled"),ib_marketing_enabled:d.has("ib_marketing_enabled"),updated_at:new Date().toISOString()};
  const [nResult,dResult]=await Promise.all([
   sb.from("notification_preferences").upsert(notifications,{onConflict:"user_id"}),
   sb.from("daily_email_preferences").upsert(daily,{onConflict:"user_id"})
  ]);
  if(nResult.error||dResult.error){if(out)out.textContent="Preferences were not fully saved: "+(nResult.error?.message||dResult.error?.message);return;}
  if(out)out.textContent="Your notification preferences have been saved.";
  return;
 }
 if(f.id==="signup-form"||f.id==="login-form"){
  e.preventDefault();
  if(f.dataset.explicitAuthSubmit!=="1")return;
  delete f.dataset.explicitAuthSubmit;
  const d=new FormData(f),b=f.querySelector("button");
  if(!sb){message("Account service is unavailable. Refresh the page and try again.",true);return;}
  b.disabled=true;b.textContent="Please wait…";
  try{
   if(f.id==="signup-form"){
    const {data,error}=await sb.auth.signUp({
     email:String(d.get("email")).trim(),
     password:String(d.get("password")),
     options:{emailRedirectTo:location.origin+location.pathname,data:{
      full_name:String(d.get("full_name")).trim(),
      country:String(d.get("country")||""),
      phone:String(d.get("phone")||""),
      account_type:String(d.get("account_type")||"Individual"),
      referral_code:String(d.get("referral_code")||"")
     }}
    });
    if(error)throw error;
    if(data?.session&&data?.user){
     user=data.user;
     await showApp("dashboard");
    }else{
     message("Registration submitted. Check your email and verify your address, then log in.",false);
     b.disabled=false;b.textContent="Create account";
    }
   }else{
    const {data,error}=await sb.auth.signInWithPassword({
     email:String(d.get("email")).trim(),
     password:String(d.get("password"))
    });
    if(error)throw error;
    user=data?.user||data?.session?.user||null;
    if(!user)throw new Error("Login succeeded but no active session was returned. Please try again.");
    await showApp("dashboard");
   }
  }catch(err){
   console.error("Authentication / portal opening error:",err);
   message(err?.message||"Authentication failed. Please try again.",true);
   b.disabled=false;b.textContent=f.id==="signup-form"?"Create account":"Secure login";
  }
  return;
 }

 if(f.id==="bb-admin-user-form"){
  e.preventDefault();if(!isAdmin()){message("Administrator permission required.",true);return;}
  const d=new FormData(f),email=String(d.get("email")||"").trim(),button=f.querySelector("button"),out=f.querySelector("[data-page-message]");
  button.disabled=true;button.textContent="Granting access…";
  try{const {error}=await sb.rpc("admin_set_user_role",{p_email:email,p_make_admin:true});if(error)throw error;if(out)out.textContent="Administrator access granted. Ask this user to sign out and sign in again.";f.reset();await loadAdminUsers();}
  catch(err){if(out)out.textContent=err.message||"Could not grant admin access.";}
  finally{button.disabled=false;button.textContent="Grant admin access";}
  return;
 }
 if(f.id==="echo-purchase-form"){e.preventDefault();if(!user||!sb){await bbAlert("Please log in before submitting your payment TXID.");return;}const d=new FormData(f),txid=String(d.get("txid")||"").trim(),button=f.querySelector("button[type=submit]"),out=f.querySelector("[data-page-message]");if(txid.length<11){if(out)out.textContent="Enter a valid blockchain TXID.";return;}button.disabled=true;button.textContent="Submitting order…";const {error}=await sb.from("product_orders").insert({user_id:user.id,product_code:"BIGBULLS_AI_ECHO",amount_usd:199,payment_method:"USDT_TRC20",payment_reference:txid,status:"pending"});button.disabled=false;button.textContent="Submit payment for verification";if(out)out.textContent=error?"Order submission failed: "+error.message:"Payment TXID submitted. Your order is pending admin blockchain verification.";if(!error)button.disabled=true;return;}
 if(f.id==="account-deposit-form"){
  e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();
  const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector('button[type="submit"]'),proof=d.get("proof"),ctx=window.bbFinancialContext,accountId=ctx?.accountId;
  const amountUsd=Number(d.get("amount_usd")),amountCrypto=Number(d.get("amount_crypto")),txHash=String(d.get("tx_hash")||"").trim();
  if(!accountId||!ctx||!user){if(out)out.textContent="Your secure account session expired. Refresh and sign in again.";return;}
  const account=(window.bbClientAccounts||[]).find(x=>x.id===accountId);
  if(!account||account.account_mode!=="real"||account.status!=="approved"||account.archived_at||account.deleted_at){if(out)out.textContent="Funding is available only for active, approved Real accounts.";return;}
  const selectedWalletId=String(d.get("wallet_id")||""),selectedMethod=ctx.methods.find(x=>String(x.id)===selectedWalletId);if(!selectedMethod||!selectedMethod.is_enabled||selectedMethod.coming_soon){if(out)out.textContent="This payment method is Coming Soon and cannot accept deposits yet.";return;}const minDeposit=Number(selectedMethod.min_amount_usd||1),maxDeposit=selectedMethod.max_amount_usd==null?Infinity:Number(selectedMethod.max_amount_usd);if(!(amountUsd>=minDeposit&&amountUsd<=maxDeposit)||!(amountCrypto>0)||txHash.length<11){if(out)out.textContent="Check the minimum/maximum USD amount, crypto amount and blockchain TXID for the selected network.";return;}
  if(!(proof instanceof File)||!proof.size){if(out)out.textContent="Payment proof is required. Please attach your transfer screenshot or PDF.";return;}
  const uploadedPath=f.elements.proof.dataset.uploadedPath;
  if(!uploadedPath){if(out)out.textContent="Payment proof is not uploaded yet. Wait for the secure upload to finish or select it again.";return;}
  if(button.disabled){if(out)out.textContent="Please wait for the proof upload to finish.";return;}
  button.disabled=true;button.textContent="Submitting deposit request…";
  try{
   const walletId=String(d.get("wallet_id")),w=selectedMethod;
   if(!w)throw new Error("Select a valid active Admin payment method.");
   const {data:tx,error}=await sb.from("wallet_transactions").insert({user_id:user.id,account_id:accountId,kind:"deposit",asset:w.asset,network:w.network,destination_address:w.address,amount_usd:amountUsd,amount_crypto:amountCrypto,tx_hash:txHash,proof_path:uploadedPath,status:"pending"}).select("id,invoice_id").single();
   if(error)throw error;
   body.innerHTML='<p class="eyebrow">DEPOSIT SUBMITTED</p><h2>Request received</h2><div class="notice">Invoice '+esc(tx.invoice_id)+' is pending Admin verification. Your Real account balance will update only after payment verification and approval.</div><button class="portal-primary" type="button" data-close>Close</button>';
   await loadClientTradingAccounts();
  }catch(err){
   if(out){out.classList.add("error");out.textContent="Deposit request failed: "+(err?.message||"Please check the details and try again.");}
   button.disabled=false;button.textContent="Submit deposit request";
  }
  return;
 }
 if(f.id==="account-withdrawal-form"){
  e.preventDefault();
  const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),ctx=window.bbFinancialContext,account=(window.bbClientAccounts||[]).find(x=>x.id===ctx?.accountId);
  if(!ctx||!account||account.account_mode!=="real"||account.status!=="approved"||account.archived_at||account.deleted_at){if(out)out.textContent="Withdrawals are available only from an active, approved Real account.";return;}
  const method=ctx.methods.find(w=>w.asset===String(d.get("asset"))&&w.network===String(d.get("network")));
  if(!method){if(out)out.textContent="Withdrawal network is no longer active. Reopen the withdrawal form.";return;}
  const amount=Number(d.get("amount_usd")),amountCrypto=Number(d.get("amount_crypto")),destination=String(d.get("destination_address")||"").trim();
  if(!(amount>0)||!(amountCrypto>0)||destination.length<=10){if(out)out.textContent="Enter a valid amount, crypto quantity and a receiving address of at least 11 characters.";return;}
  button.disabled=true;button.textContent="Checking available balance…";
  try{
   const {data:reservedRows,error:reserveError}=await sb.from("wallet_transactions").select("amount_usd").eq("account_id",ctx.accountId).eq("kind","withdrawal").in("status",["pending","otp_pending","processing"]);
   if(reserveError)throw reserveError;
   const reserved=(reservedRows||[]).reduce((sum,x)=>sum+Number(x.amount_usd||0),0),available=Math.max(0,Number(account.balance||0)-reserved);
   if(amount>available)throw new Error("Amount exceeds available balance after pending withdrawal holds. Available: "+account.currency+" "+available.toFixed(2));
   button.textContent="Submitting withdrawal request…";
   const idempotencyKey=crypto.randomUUID();
   const {data:tx,error}=await sb.from("wallet_transactions").insert({user_id:user.id,account_id:ctx.accountId,kind:"withdrawal",asset:method.asset,network:method.network,destination_address:destination,amount_usd:amount,amount_crypto:amountCrypto,status:"pending",withdrawal_method:method.method_key||method.method_type||"manual",withdrawal_method_label:method.display_name||method.label||method.asset+" · "+method.network,withdrawal_details:{destination_address:destination},idempotency_key:idempotencyKey}).select("id,invoice_id").single();
   if(error)throw error;
   const otp=await sb.functions.invoke("withdrawal-otp",{body:{action:"request",transaction_id:tx.id}});
   if(otp.error||otp.data?.error)throw new Error(otp.data?.error||otp.error?.message||"Withdrawal OTP could not be sent.");
   body.innerHTML='<div class="bb-withdrawal-receipt" style="font-family:Inter,Arial,sans-serif;color:#182230;background:#fff;border:1px solid #dbeafe;border-radius:16px;padding:18px"><h3>Verify withdrawal by email</h3><p>A 6-digit code was sent to your registered email. Your payout remains pending until verification and manual Admin processing.</p><form id="bb-account-withdrawal-otp" class="client-form"><label>6-digit email OTP<input name="otp" inputmode="numeric" autocomplete="one-time-code" minlength="6" maxlength="6" pattern="[0-9]{6}" required></label><button class="portal-primary" type="submit">Verify & submit withdrawal</button><div data-page-message role="status" aria-live="polite"></div></form></div>';
   const otpForm=document.getElementById("bb-account-withdrawal-otp");
   otpForm.addEventListener("submit",async ev=>{ev.preventDefault();const submitButton=otpForm.querySelector("button"),message=otpForm.querySelector("[data-page-message]"),code=String(new FormData(otpForm).get("otp")||"").trim();submitButton.disabled=true;submitButton.textContent="Verifying…";try{const verified=await sb.functions.invoke("withdrawal-otp",{body:{action:"verify",transaction_id:tx.id,otp:code}});if(verified.error||verified.data?.error)throw new Error(verified.data?.error||verified.error?.message||"OTP verification failed.");const reserved=await sb.rpc("create_withdrawal_intent",{p_transaction_id:tx.id,p_idempotency_key:idempotencyKey});if(reserved.error)throw reserved.error;body.innerHTML='<div class="bb-withdrawal-receipt" style="font-family:Inter,Arial,sans-serif;color:#182230;background:#fff;border:1px solid #dbeafe;border-radius:16px;padding:18px"><h3>Withdrawal submitted</h3><p><b>'+esc(account.currency||"USD")+' '+amount.toFixed(2)+'</b></p><p>'+esc(method.display_name||method.asset+" · "+method.network)+'</p><p>Receipt: '+esc(tx.invoice_id||"Pending reference")+'</p><p>Destination: <span style="overflow-wrap:anywhere">'+esc(destination)+'</span></p><p><b>Pending manual Admin payout</b></p><button class="portal-primary" type="button" data-close>Done</button></div>';await loadClientTradingAccounts();}catch(err){message.textContent=err.message||"OTP verification failed.";submitButton.disabled=false;submitButton.textContent="Verify & submit withdrawal";}});
   await loadClientTradingAccounts();
  }catch(error){if(out)out.textContent=error?.message||"Withdrawal request failed.";button.disabled=false;button.textContent="Submit withdrawal request";}
  return;
 }
 if(f.id==="bb-main-wallet-withdrawal-form"){
  e.preventDefault();
  const d=new FormData(f),button=f.querySelector("button"),out=f.querySelector("[data-page-message]");
  const amount=Number(d.get("amount_usd")),amountCrypto=Number(d.get("amount_crypto")),destination=String(d.get("destination_address")||"").trim(),pair=String(d.get("asset_network")||"").split("|");
  if(!(amount>0)||!(amountCrypto>0)||destination.length<=10||pair.length!==2){if(out)out.textContent="Enter a valid amount, payout network and a destination address of at least 11 characters.";return;}
  button.disabled=true;button.textContent="Checking Main Wallet…";
  try{
   const [wallet,holds]=await Promise.all([sb.rpc("ensure_client_wallet"),sb.from("wallet_transactions").select("amount_usd").eq("user_id",user.id).is("account_id",null).eq("kind","withdrawal").in("status",["pending","otp_pending","processing"])]);
   if(wallet.error||holds.error)throw wallet.error||holds.error;
   const reserved=(holds.data||[]).reduce((n,x)=>n+Number(x.amount_usd||0),0),available=Math.max(0,Number(wallet.data||0)-reserved);
   if(amount>available)throw new Error("Amount exceeds available Main Wallet balance after payout locks. Available: $"+available.toFixed(2));
   button.textContent="Creating withdrawal request…";
   const {data:tx,error}=await sb.from("wallet_transactions").insert({user_id:user.id,account_id:null,kind:"withdrawal",asset:pair[0],network:pair[1],destination_address:destination,amount_usd:amount,amount_crypto:amountCrypto,status:"pending"}).select("id,invoice_id").single();
   if(error)throw error;
   const requestedAt=new Date().toLocaleString(),host=f.parentElement;
   host.innerHTML='<div class="bb-withdrawal-receipt" style="font-family:Inter,Arial,sans-serif;color:#182230;background:#fff;border:1px solid #e5eaf1;border-radius:16px;padding:18px"><h3>BIGBULLS · Withdrawal receipt</h3><p><b>$'+amount.toFixed(2)+'</b></p><p>'+esc(pair[0])+' · '+esc(pair[1])+'</p><p>Crypto amount: '+amountCrypto.toLocaleString(undefined,{maximumFractionDigits:8})+' '+esc(pair[0])+'</p><p>Receipt: '+esc(tx.invoice_id||"Pending reference")+'</p><p>Destination: <span style="overflow-wrap:anywhere">'+esc(destination)+'</span></p><p>Requested: '+esc(requestedAt)+'</p><p><b>Pending Admin Approval</b></p><button class="portal-primary" type="button" data-wallet-tab="history">Done · View wallet history</button></div>';
   await loadPageData();
  }catch(error){if(out)out.textContent=error?.message||"Withdrawal request failed.";button.disabled=false;button.textContent="Submit Main Wallet withdrawal";}
  return;
 }
 if(f.id==="wallet-form"){e.preventDefault();const d=new FormData(f),kind=String(d.get("kind")||"deposit"),accountId=String(d.get("account_id")||"")||null,walletId=String(d.get("wallet_id")||document.getElementById("deposit-asset")?.value||"");const msg=f.querySelector("[data-page-message]")||f.parentElement.querySelector("[data-page-message]"),amountUsd=Number(d.get("amount_usd")),amountCrypto=Number(d.get("amount_crypto")),txHash=String(d.get("tx_hash")||"").trim();if(kind!=="deposit"||!walletId||!(amountUsd>0)||!(amountCrypto>0)||txHash.length<11){if(msg)msg.textContent="Enter valid USD and crypto amounts, select a payment network and provide a valid blockchain TXID.";return;}const {data:w,error:walletError}=await sb.from("crypto_wallets").select("asset,network,address").eq("id",walletId).eq("active",true).single();if(walletError||!w){if(msg)msg.textContent="The selected deposit method is unavailable.";return;}const {data:tx,error}=await sb.from("wallet_transactions").insert({user_id:user.id,account_id:accountId,kind:"deposit",asset:w.asset,network:w.network,destination_address:w.address,amount_usd:amountUsd,amount_crypto:amountCrypto,tx_hash:txHash,status:"pending"}).select("id,invoice_id").single();if(msg)msg.textContent=error?"Request failed: "+error.message:"Deposit request "+esc(tx?.invoice_id||"") +" submitted for Main Wallet verification.";if(!error){f.reset();await loadPageData();}return;}
 if(f.id==="kyc-form"){
   e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();
   const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),front=d.get("document_front"),back=d.get("document_back"),allowed=["image/jpeg","image/png","image/webp","application/pdf"],minBytes=100*1024,maxBytes=20*1024*1024;
   const mimeForFile=file=>{const ext=String(file?.name||"").split(".").pop().toLowerCase();const byExt={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",pdf:"application/pdf"};const typed=String(file?.type||"").toLowerCase();if(allowed.includes(typed))return typed;if(typed==="image/jpg"||typed==="image/pjpeg")return "image/jpeg";return byExt[ext]||"";};
   const showKycError=message=>{if(out){out.textContent=message;out.classList.add("error");}};
   if(!button){showKycError("KYC submit control is unavailable. Please refresh once and retry.");return;}
   if(!user?.id||!sb){showKycError("Your secure session has expired. Please sign in again and retry.");return;}
   if(!(front instanceof File)||!front.size){showKycError("Please select the front of your identity document.");return;}
   const documentType=String(d.get("document_type")||"");
   if(!["CNIC","Passport","Driving License"].includes(documentType)){showKycError("Select a valid identity document type.");return;}
   if(["CNIC","Driving License"].includes(documentType)&&(!(back instanceof File)||!back.size)){showKycError("Upload both front and back sides for CNIC / Driving License.");return;}
   for(const [label,doc] of [["Front",front],["Back",back]]){
    if(!(doc instanceof File)||!doc.size)continue;
    if(doc.size<minBytes){showKycError(label+" document must be at least 100 KB.");return;}
    if(doc.size>maxBytes){showKycError(label+" document exceeds the 20 MB limit.");return;}
    if(!mimeForFile(doc)){showKycError(label+" document must be JPG, PNG, WEBP or PDF.");return;}
   }
   const selectedCountry=String(d.get("country")||"").trim();const validKycCountries=["Afghanistan","Albania","Algeria","Andorra","Angola","Antigua and Barbuda","Argentina","Armenia","Australia","Austria","Azerbaijan","Bahamas","Bahrain","Bangladesh","Barbados","Belarus","Belgium","Belize","Benin","Bhutan","Bolivia","Bosnia and Herzegovina","Botswana","Brazil","Brunei","Bulgaria","Burkina Faso","Burundi","Cabo Verde","Cambodia","Cameroon","Canada","Central African Republic","Chad","Chile","China","Colombia","Comoros","Congo","Costa Rica","Côte d’Ivoire","Croatia","Cuba","Cyprus","Czechia","Democratic Republic of the Congo","Denmark","Djibouti","Dominica","Dominican Republic","Ecuador","Egypt","El Salvador","Equatorial Guinea","Eritrea","Estonia","Eswatini","Ethiopia","Fiji","Finland","France","Gabon","Gambia","Georgia","Germany","Ghana","Greece","Grenada","Guatemala","Guinea","Guinea-Bissau","Guyana","Haiti","Honduras","Hungary","Iceland","India","Indonesia","Iran","Iraq","Ireland","Italy","Jamaica","Japan","Jordan","Kazakhstan","Kenya","Kiribati","Kuwait","Kyrgyzstan","Laos","Latvia","Lebanon","Lesotho","Liberia","Libya","Liechtenstein","Lithuania","Luxembourg","Madagascar","Malawi","Malaysia","Maldives","Mali","Malta","Marshall Islands","Mauritania","Mauritius","Mexico","Micronesia","Moldova","Monaco","Mongolia","Montenegro","Morocco","Mozambique","Myanmar","Namibia","Nauru","Nepal","Netherlands","New Zealand","Nicaragua","Niger","Nigeria","North Korea","North Macedonia","Norway","Oman","Pakistan","Palau","Palestine","Panama","Papua New Guinea","Paraguay","Peru","Philippines","Poland","Portugal","Qatar","Romania","Russia","Rwanda","Saint Kitts and Nevis","Saint Lucia","Saint Vincent and the Grenadines","Samoa","San Marino","Sao Tome and Principe","Saudi Arabia","Senegal","Serbia","Seychelles","Sierra Leone","Singapore","Slovakia","Slovenia","Solomon Islands","Somalia","South Africa","South Korea","South Sudan","Spain","Sri Lanka","Sudan","Suriname","Sweden","Switzerland","Syria","Taiwan","Tajikistan","Tanzania","Thailand","Timor-Leste","Togo","Tonga","Trinidad and Tobago","Tunisia","Türkiye","Turkmenistan","Tuvalu","Uganda","Ukraine","United Arab Emirates","United Kingdom","United States","Uruguay","Uzbekistan","Vanuatu","Vatican City","Venezuela","Vietnam","Yemen","Zambia","Zimbabwe","Kosovo"];if(!String(d.get("first_name")||"").trim()||!String(d.get("last_name")||"").trim()||!String(d.get("document_number")||"").trim()||!String(d.get("dob")||"")||!selectedCountry||!String(d.get("address")||"").trim()){showKycError("Complete your first name, last name, ID number, date of birth, country and address.");return;}if(!validKycCountries.some(country=>country.toLowerCase()===selectedCountry.toLowerCase())){showKycError("Please choose a valid country from the searchable country list.");return;}
   let frontPath=f.elements.document_front.dataset.uploadedPath||"",backPath=f.elements.document_back.dataset.uploadedPath||null;
   button.disabled=true;button.textContent="Uploading & submitting…";if(out){out.textContent="Checking documents and securely saving your KYC request…";out.classList.remove("error");}
   const newlyUploaded=[];let submissionSaved=false;
   try{
    const ensureKycUpload=async(input,file,label)=>{
     if(!file||!file.size)return null;
     if(input.dataset.uploadedPath)return input.dataset.uploadedPath;
     const mime=mimeForFile(file);
     if(!mime)throw new Error(label+" document must be JPG, PNG, WEBP or PDF.");
     if(file.size<100*1024)throw new Error(label+" document must be at least 100 KB.");
     if(file.size>maxBytes)throw new Error(label+" document exceeds the 20 MB limit.");
     if(out)out.textContent="Uploading "+label.toLowerCase()+" document securely…";
     const safeName=String(file.name||"document").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-110);
     const path=user.id+"/"+Date.now()+"-"+input.name+"-"+safeName;
     const {error:uploadError}=await sb.storage.from("kyc-documents").upload(path,file,{contentType:mime,cacheControl:"3600",upsert:false});
     if(uploadError)throw new Error(label+" document upload failed: "+uploadError.message);
     newlyUploaded.push(path);input.dataset.uploadedPath=path;
     return path;
    };
    frontPath=await ensureKycUpload(f.elements.document_front,front,"Front");
    backPath=await ensureKycUpload(f.elements.document_back,back,"Back");
    if(!frontPath)throw new Error("Please upload the front of your identity document.");
    if(["CNIC","Driving License"].includes(documentType)&&!backPath)throw new Error("Please upload both front and back sides for CNIC / Driving License.");
    if(out)out.textContent="Documents uploaded. Saving your KYC request…";
    const firstName=String(d.get("first_name")||"").trim(),lastName=String(d.get("last_name")||"").trim(),documentNumber=String(d.get("document_number")||"").trim();
    const payload={user_id:user.id,first_name:firstName,last_name:lastName,document_number:documentNumber,legal_name:(firstName+" "+lastName).trim(),date_of_birth:String(d.get("dob")),country:String(d.get("country")).trim(),residential_address:String(d.get("address")).trim(),document_type:documentType,document_front_path:frontPath,document_back_path:backPath,status:"pending",rejection_reasons:[]};
    const {data:submission,error}=await sb.from("kyc_submissions").insert(payload).select("id,status,created_at").single();
    if(error)throw new Error("Documents are uploaded, but KYC request could not be saved: "+error.message);
    if(!submission?.id)throw new Error("KYC request could not be confirmed. Please refresh your KYC status before trying again.");
    submissionSaved=true;
    if(out){out.textContent="KYC submitted successfully. Your request is now visible to Admin for review.";out.classList.remove("error");}
    f.reset();for(const el of f.querySelectorAll('input[type="file"]'))delete el.dataset.uploadedPath;await loadPageData();
   }catch(err){if(!submissionSaved&&newlyUploaded.length)await sb.storage.from("kyc-documents").remove(newlyUploaded).catch(()=>{});showKycError(err?.message||"KYC submission failed. Please retry.");}
   finally{button.disabled=false;button.textContent="Submit KYC securely";}
   return;
  }
  if(f.matches("[data-support-message-form]")||f.matches("[data-admin-support-message-form]")){
  e.preventDefault();
  const admin=f.matches("[data-admin-support-message-form]"),ticketId=admin?f.getAttribute("data-admin-support-message-form"):f.getAttribute("data-support-message-form"),out=f.querySelector("[data-page-message]"),button=f.querySelector("button[type=submit]"),bodyText=String(new FormData(f).get("body")||"").trim();
  if(!user||!ticketId||bodyText.length<2||bodyText.length>5000){if(out)out.textContent="Enter a message between 2 and 5000 characters.";return;}
  if(admin&&!isAdmin()){if(out)out.textContent="Administrator permission required.";return;}
  button.disabled=true;button.textContent="Sending…";
  try{
   const {error}=await sb.from("support_ticket_messages").insert({ticket_id:ticketId,author_id:user.id,author_role:admin?"admin":"client",body:bodyText});
   if(error)throw error;
   if(admin){
    const {error:statusError}=await sb.rpc("admin_update_support_ticket",{p_ticket_id:ticketId,p_status:"in_progress",p_admin_reply:bodyText});
    if(statusError)throw statusError;
   }
   f.reset();if(out)out.textContent="Message sent successfully.";await loadPageData();
  }catch(err){if(out)out.textContent="Message could not be sent: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent=admin?"Send message to client":"Send message";}
  return;
 }
 if(f.id==="support-ticket-form"){
  e.preventDefault();
  if(!sb||!user){const out=f.querySelector("[data-page-message]");if(out)out.textContent="Please sign in again before submitting a ticket.";return;}
  const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button");
  const subject=String(d.get("subject")||"").trim(),category=String(d.get("category")||"other"),bodyText=String(d.get("message")||"").trim();
  if(subject.length<3||bodyText.length<10){if(out)out.textContent="Enter a clear subject and at least 10 characters describing the issue.";return;}
  button.disabled=true;button.textContent="Submitting…";
  try{const {data:ticket,error}=await sb.from("support_tickets").insert({user_id:user.id,subject,category,message:bodyText,status:"open"}).select("id").single();if(error)throw error;const {error:messageError}=await sb.from("support_ticket_messages").insert({ticket_id:ticket.id,author_id:user.id,author_role:"client",body:bodyText});if(messageError)throw messageError;f.reset();if(out)out.textContent="Ticket submitted successfully. BIGBULLS Support can now reply in this conversation.";await loadPageData();}
  catch(err){if(out)out.textContent="Ticket submission failed: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent="Submit support ticket";}
  return;
 }
 if(f.id==="partner-transfer-form"){
  e.preventDefault();const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),accountId=String(d.get("account_id")||""),amount=Number(d.get("amount"));
  if(!accountId||!Number.isFinite(amount)||amount<=0||Math.round(amount*100)!==amount*100){if(out)out.textContent="Choose an approved Real USD account and enter a valid amount.";return;}
  button.disabled=true;button.textContent="Transferring securely…";
  try{const {data,error}=await sb.rpc("partner_transfer_to_real_account",{p_account_id:accountId,p_amount:amount,p_note:"IB commission transfer to Real trading account"});if(error)throw error;if(out)out.textContent="Transfer completed · Reference "+String(data||"");f.reset();await loadPageData();await loadClientTradingAccounts();}
  catch(err){if(out)out.textContent="IB transfer failed: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent="Instant transfer to account";}
  return;
 }
 if(f.id==="partner-payout-form"){
  e.preventDefault();const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),amount=Number(d.get("amount")),method=String(d.get("payout_method")||""),destination=String(d.get("destination")||"").trim();
  if(!Number.isFinite(amount)||amount<=0||Math.round(amount*100)!==amount*100||destination.length<4||destination.length>500){if(out)out.textContent="Enter a valid payout amount and destination details.";return;}
  button.disabled=true;button.textContent="Submitting payout request…";
  try{const {data,error}=await sb.rpc("partner_request_payout",{p_amount:amount,p_payout_method:method,p_destination:destination});if(error)throw error;if(out)out.textContent="Withdrawal request submitted · Reference "+String(data||"");f.reset();await loadPageData();}
  catch(err){if(out)out.textContent="Payout request failed: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent="Request withdrawal";}
  return;
 }
 if(f.id==="admin-ib-role-form"){
  e.preventDefault();if(!isAdmin())return;const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button[type=submit]"),partnerId=String(d.get("partner_user_id")||"").trim(),role=String(d.get("ib_role")||"");
  if(!partnerId||!["normal","master"].includes(role)){if(out)out.textContent="Enter a valid approved partner UUID and role.";return;}
  button.disabled=true;button.textContent="Saving IB role…";
  try{const {error}=await sb.rpc("admin_set_partner_ib_role",{p_partner_user_id:partnerId,p_ib_role:role});if(error)throw error;if(out)out.textContent="IB role saved: "+role.toUpperCase();f.reset();await loadPageData();}
  catch(err){if(out)out.textContent="IB role update failed: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent="Save IB role";}
  return;
 }
 if(f.id==="admin-ib-adjust-form"){
  e.preventDefault();if(!isAdmin())return;const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),partnerId=String(d.get("partner_user_id")||"").trim(),direction=String(d.get("direction")||""),amount=Number(d.get("amount")),note=String(d.get("note")||"").trim();
  if(!partnerId||!["credit","debit"].includes(direction)||!Number.isFinite(amount)||amount<=0||Math.round(amount*100)!==amount*100||note.length<4){if(out)out.textContent="Enter a valid partner UUID, amount, direction and audit note.";return;}
  button.disabled=true;button.textContent="Applying audited adjustment…";
  try{const {error}=await sb.rpc("admin_adjust_partner_wallet",{p_partner_user_id:partnerId,p_direction:direction,p_amount:amount,p_note:note});if(error)throw error;if(out)out.textContent="IB wallet adjustment saved with audit record.";f.reset();await loadPageData();}
  catch(err){if(out)out.textContent="Adjustment failed: "+(err.message||"Please retry.");}
  finally{button.disabled=false;button.textContent="Apply audited adjustment";}
  return;
 }
 if(f.id==="partner-form"){
  e.preventDefault();const d=new FormData(f),out=f.querySelector("[data-page-message]"),payload={user_id:user.id,partner_type:String(d.get("partner_type")),business_name:String(d.get("business_name")||"").trim()||null,website_or_social:String(d.get("website_or_social")||"").trim()||null,audience_size:String(d.get("audience_size")||"").trim()?Number(d.get("audience_size")):null,experience:String(d.get("experience")||"").trim()||null,status:"pending"};
  const {error}=await sb.from("partner_applications").insert(payload);if(out)out.textContent=error?error.message:"Partner application submitted for review.";if(!error)loadPageData();return;
 }
 if(f.id==="admin-commission-form"){
  e.preventDefault();if(!isAdmin())return;const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector("button[type=submit]"),lots=Number(d.get("verified_lots")),commission=Number(d.get("commission_usd")),partnerId=String(d.get("partner_user_id")||"").trim(),source=String(d.get("source_reference")||"").trim();
  if(!partnerId||!source||!Number.isFinite(lots)||lots<0||!Number.isFinite(commission)||commission<=0){if(out)out.textContent="Enter a valid partner ID, broker reference, lots and positive commission.";return;}
  button.disabled=true;const {error}=await sb.from("partner_commission_ledger").insert({partner_user_id:partnerId,referred_user_id:String(d.get("referred_user_id")||"").trim()||null,verified_lots:lots,commission_usd:commission,source_reference:source,admin_note:String(d.get("admin_note")||"").trim()||null,status:"pending",created_by:user.id});
  button.disabled=false;if(out)out.textContent=error?"Commission record failed: "+error.message:"Commission entry saved as pending review.";if(!error){f.reset();loadPageData();}return;
 }
 if(f.id==="bb-account-wizard"){
  e.preventDefault();const d=new FormData(f),out=f.querySelector("[data-page-message]"),button=f.querySelector('button[type="submit"]');
  const mode=String(d.get("account_mode")),type=String(d.get("account_type")),currency=String(d.get("currency")),name=String(d.get("display_name")||"").trim(),leverage=String(d.get("leverage"));
  if(name.length>40){if(out)out.textContent="Nickname must be 40 characters or fewer.";return;}
  button.disabled=true;button.textContent="Creating securely…";
  try{
   const createdAt=new Date().toISOString();
   const {data:accountNumber,error}=await sb.rpc("create_client_trading_account",{p_account_mode:mode,p_account_type:type,p_currency:currency,p_display_name:(name||(mode==="real"?"Real Account":"Demo Account")),p_platform:"BIGBULLS",p_leverage:leverage});
   if(error)throw error;
   if(accountNumber===null||accountNumber===undefined||String(accountNumber).trim()==="")throw new Error("The account service did not return an account number. No success was assumed.");
   const accountNumberLabel=String(accountNumber);
   window.bbAccountMode=mode;
   await loadClientTradingAccounts();
   let lookup=await sb.from("trading_accounts").select("id,account_number,status,account_mode,currency").eq("user_id",user.id).eq("account_number",accountNumberLabel).eq("account_mode",mode).maybeSingle();
   let created=lookup.data||null;
   if(!created){
    lookup=await sb.from("trading_accounts").select("id,account_number,status,account_mode").eq("user_id",user.id).eq("account_mode",mode).gte("created_at",createdAt).order("created_at",{ascending:false}).limit(1).maybeSingle();
    created=lookup.data||null;
   }
   await loadClientTradingAccounts();
   const tradeButton=created?(created.status==="approved"?'<button class="portal-primary" type="button" id="bb-trade-created-account">Trade in BIGBULLS Terminal</button>':'<div class="notice">Your account request is submitted. BIGBULLS Terminal access will be available after account approval.</div>'):'<div class="notice">Your account creation request was accepted by the secure account service. Refresh My Accounts if it does not appear immediately.</div>';
   body.innerHTML='<p class="eyebrow">'+(created?.status==="approved"?"ACCOUNT CREATED · ACTIVE":"ACCOUNT REQUEST SUBMITTED")+'</p><h2>Your '+esc(mode.toUpperCase())+' account '+(created?.status==="approved"?"is ready":"request is submitted")+'</h2><p class="muted">Account #'+esc(accountNumberLabel)+' · '+esc(type)+' · '+esc(currency)+' · '+esc(leverage)+'</p><section class="account-credential-panel" style="margin:16px 0;padding:14px;border:1px solid var(--border,#e5e7eb);border-radius:14px;background:var(--surface-soft,#f8fafc);text-align:left"><strong style="display:block;margin-bottom:8px">BIGBULLS Trading Account</strong><div style="font-size:13px;line-height:1.7">Account number: <b>'+esc(accountNumberLabel)+'</b><br>Platform: <b>BIGBULLS Terminal</b></div><p class="muted" style="font-size:12px;margin:8px 0 0">Use the built-in BIGBULLS terminal to place and manage trades.</p></section>'+tradeButton+'<button class="copy-wallet" type="button" data-close>Done</button>';
   if(created)document.getElementById("bb-trade-created-account")?.addEventListener("click",()=>{window.__bbTerminalLaunchAccountId=created.id;navigateClientPage("terminal");});
  }catch(err){if(out)out.textContent=err.message||"Account creation failed.";button.disabled=false;button.textContent="Create account instantly";}
  return;
 }

 if(f.id==="account-transfer-form"){
  e.preventDefault();const d=new FormData(f),fromId=String(d.get("from_account")||""),toId=String(d.get("to_account")||""),amount=Number(d.get("amount")),out=f.querySelector("[data-page-message]"),button=f.querySelector("button"),accounts=window.bbClientAccounts||[],source=accounts.find(x=>x.id===fromId),target=accounts.find(x=>x.id===toId);
  if(!source||!target||fromId===toId||source.status!=="approved"||target.status!=="approved"||source.archived_at||target.archived_at||source.deleted_at||target.deleted_at||source.account_mode!=="real"||target.account_mode!=="real"||source.currency!=="USD"||target.currency!=="USD"||!(amount>0)||amount>Number(source.balance||0)){if(out)out.textContent="Choose two active Real USD accounts and an amount within the available balance.";return;}
  button.disabled=true;button.textContent="Processing securely…";
  const {data,error}=await sb.rpc("client_funds_transfer",{p_from_type:"account",p_from_account_id:fromId,p_to_type:"account",p_to_account_id:toId,p_amount:amount,p_idempotency_key:(f.dataset.idempotencyKey||(f.dataset.idempotencyKey=crypto.randomUUID())),p_note:"Instant account-to-account transfer"});
  button.disabled=false;button.textContent="Confirm Instant Transfer";
  if(out)out.textContent=error?"Transfer failed: "+error.message:"Transfer completed instantly · Reference "+data;
  if(!error){delete f.dataset.idempotencyKey;await loadClientTradingAccounts();await loadPageData();}
  return;
 }
 if(f.id==="transfer-form"){
  e.preventDefault();const d=new FormData(f),fromValue=String(d.get("from_account")||""),toValue=String(d.get("to_account")||""),amount=Number(d.get("amount")),out=f.querySelector("[data-page-message]"),button=f.querySelector("button");
  const decode=v=>v==="wallet"?{type:"wallet",id:null}:{type:"account",id:v.split("|")[1]};
  const from=decode(fromValue),to=decode(toValue);
  if(!fromValue||!toValue||fromValue===toValue||!(amount>0)||!Number.isFinite(amount)){if(out)out.textContent="Choose different source and destination and enter a valid amount.";return;}
  button.disabled=true;button.textContent="Processing securely…";
  const {data,error}=await sb.rpc("client_funds_transfer",{p_from_type:from.type,p_from_account_id:from.id,p_to_type:to.type,p_to_account_id:to.id,p_amount:amount,p_idempotency_key:(f.dataset.idempotencyKey||(f.dataset.idempotencyKey=crypto.randomUUID())),p_note:"Client internal transfer"});
  button.disabled=false;button.textContent="Confirm Instant Transfer";
  if(error){if(out)out.textContent="Transfer failed: "+error.message;return;}
  if(out)out.textContent="Transfer completed instantly · Reference "+data;
  delete f.dataset.idempotencyKey;await loadClientTradingAccounts();await loadPageData();renderWalletTransfer();return;
 }
 if(f.id==="admin-wallet-form"){e.preventDefault();if(!isAdmin())return;const d=new FormData(f),asset=String(d.get("asset")),network=String(d.get("network"));const {error}=await sb.from("crypto_wallets").upsert({asset,network,label:String(d.get("label")||""),address:String(d.get("address")).trim(),active:true},{onConflict:"asset,network"});const out=f.parentElement.querySelector("[data-page-message]");if(out)out.textContent=error?error.message:"Wallet address saved.";if(!error){f.reset();loadPageData();}return;}
 if(f.id==="admin-package-form"){e.preventDefault();if(!isAdmin())return;const d=new FormData(f),file=d.get("package"),out=f.querySelector("[data-page-message]"),button=f.querySelector("button[type=submit]");if(!(file instanceof File)||!file.size||!file.name.toLowerCase().endsWith(".zip")){out.textContent="Select a valid ZIP package.";return;}if(file.size>104857600){out.textContent="Package must be 100 MB or smaller.";return;}button.disabled=true;button.textContent="Uploading privately…";const path="echo-system/latest-package.zip";const {error:uploadError}=await sb.storage.from("product-downloads").upload(path,file,{upsert:true,contentType:"application/zip"});if(uploadError){out.textContent="Upload failed: "+uploadError.message;button.disabled=false;button.textContent="Upload / replace private package";return;}const {error:updateError}=await sb.from("licenses").update({download_path:path}).eq("status","active");if(updateError){out.textContent="Package uploaded, but license link update failed: "+updateError.message;}else{out.textContent="Private Echo System package uploaded. Active licenses can now download it.";f.reset();}button.disabled=false;button.textContent="Upload / replace private package";return;}
 if(f.id==="profile-form"){
  e.preventDefault();const b=f.querySelector("button");b.disabled=true;
  const {data,error}=await sb.auth.updateUser({data:{full_name:String(new FormData(f).get("full_name")).trim()}});
  b.disabled=false;const out=f.parentElement.querySelector("[data-page-message]");if(error){out.textContent=error.message;return;}user=data.user;renderApp();return;
 }
}
async function clickHandler(e){
 const el=e.target instanceof Element?e.target:null;if(!el)return;
 const authTrigger=el.closest("[data-open=\"login\"],[data-open=\"signup\"]");if(authTrigger){e.preventDefault();e.stopPropagation();openModal(authTrigger.getAttribute("data-open"));return;}
 const menuToggle=el.closest("[data-menu-toggle]");
 if(menuToggle){e.preventDefault();const id=menuToggle.dataset.menuToggle,drop=document.querySelector('[data-menu-dropdown="'+id+'"]'),wasOpen=drop&&!drop.hidden;document.querySelectorAll(".top-menu-dropdown,.sidebar-submenu").forEach(x=>x.hidden=true);document.querySelectorAll("[data-menu-toggle]").forEach(x=>x.setAttribute("aria-expanded","false"));if(drop&&!wasOpen){drop.hidden=false;menuToggle.setAttribute("aria-expanded","true");}return;}
 if(!el.closest(".top-menu-group")){document.querySelectorAll(".top-menu-dropdown,.sidebar-submenu").forEach(x=>x.hidden=true);document.querySelectorAll("[data-menu-toggle]").forEach(x=>x.setAttribute("aria-expanded","false"));}
 const courseOpen=el.closest("[data-course-open]");
 if(courseOpen){e.preventDefault();navigateClientPage("course-"+courseOpen.dataset.courseOpen);return;}
 const courseModule=el.closest("[data-course-module]");
 if(courseModule){const idx=Number(courseModule.dataset.courseModule);const course=BB_COURSES[activePage.replace("course-","")];if(course){document.querySelectorAll("[data-course-module]").forEach(x=>{x.classList.toggle("active",Number(x.dataset.courseModule)===idx);const icon=x.querySelector("i");if(icon)icon.textContent=Number(x.dataset.courseModule)===idx?"●":"○";});const view=document.getElementById("course-lesson-view");if(view)view.innerHTML=courseLessonView(course,idx);}return;}
 const courseNext=el.closest("[data-course-next]");
 if(courseNext){const course=BB_COURSES[activePage.replace("course-","")],idx=Number(courseNext.dataset.courseNext)+1;if(course&&idx<course.modules.length)document.querySelector('[data-course-module="'+idx+'"]')?.click();return;}
 const coursePrev=el.closest("[data-course-prev]");
 if(coursePrev){const course=BB_COURSES[activePage.replace("course-","")],idx=Number(coursePrev.dataset.coursePrev)-1;if(course&&idx>=0)document.querySelector('[data-course-module="'+idx+'"]')?.click();return;}

 const notificationToggle=el.closest("[data-notification-toggle]");if(notificationToggle){const panel=document.getElementById("client-notification-panel");if(panel){panel.hidden=!panel.hidden;notificationToggle.setAttribute("aria-expanded",String(!panel.hidden));loadClientNotifications();}const menu=document.getElementById("client-profile-menu");if(menu)menu.hidden=true;return;}
 const profileToggle=el.closest("[data-profile-toggle]");if(profileToggle){const menu=document.getElementById("client-profile-menu");if(menu){menu.hidden=!menu.hidden;profileToggle.setAttribute("aria-expanded",String(!menu.hidden));}const panel=document.getElementById("client-notification-panel");if(panel)panel.hidden=true;return;}
 const notificationRead=el.closest("[data-notification-read]");if(notificationRead){const {error}=await sb.from("client_notifications").update({read_at:new Date().toISOString()}).eq("id",notificationRead.dataset.notificationRead).eq("user_id",user.id);if(error)await bbAlert(error.message);else loadClientNotifications();return;}
 const accountWizard=el.closest("[data-account-wizard]");if(accountWizard){openAccountWizard();return;}
 const awMode=el.closest("[data-aw-mode]");if(awMode){const form=awMode.closest("#bb-account-wizard");if(!form||awMode.disabled)return;form.querySelector('[name="account_mode"]').value=awMode.dataset.awMode;form.querySelectorAll("[data-aw-mode]").forEach(x=>{x.classList.toggle("selected",x===awMode);const mark=x.querySelector(".bb-aw-check");if(mark)mark.textContent=x===awMode?"✓":"";});return;}
 const awNext=el.closest("[data-aw-next]");if(awNext){const form=awNext.closest("#bb-account-wizard"),steps=[...form.querySelectorAll("[data-aw-step]")],current=steps.findIndex(x=>x.classList.contains("active")),next=Math.min(2,current+1),mode=form.querySelector('[name="account_mode"]').value;if(current===0&&mode==="real"&&form.dataset.realDisabled==="true"){form.querySelector("[data-page-message]").textContent="Approved KYC and account availability are required for a Real account.";return;}steps.forEach((x,i)=>x.classList.toggle("active",i===next));form.querySelector("[data-aw-back]").hidden=next===0;awNext.hidden=next===2;form.querySelector("[data-aw-submit]").hidden=next!==2;form.querySelectorAll(".bb-aw-progress span").forEach((x,i)=>x.classList.toggle("active",i<=next));const counter=body.querySelector(".bb-aw-head b");if(counter)counter.textContent=String(next+1).padStart(2,"0")+" / 03";const d=new FormData(form);for(const key of ["mode","type","leverage","currency","name"]){const field={mode:"account_mode",type:"account_type",leverage:"leverage",currency:"currency",name:"display_name"}[key],node=form.querySelector('[data-aw-summary="'+key+'"]');if(node)node.textContent=String(d.get(field)||(key==="name"?"Default name":""));}return;}
 const awBack=el.closest("[data-aw-back]");if(awBack){const form=awBack.closest("#bb-account-wizard"),steps=[...form.querySelectorAll("[data-aw-step]")],current=steps.findIndex(x=>x.classList.contains("active")),prev=Math.max(0,current-1);steps.forEach((x,i)=>x.classList.toggle("active",i===prev));awBack.hidden=prev===0;form.querySelector("[data-aw-next]").hidden=false;form.querySelector("[data-aw-submit]").hidden=true;form.querySelectorAll(".bb-aw-progress span").forEach((x,i)=>x.classList.toggle("active",i<=prev));const counter=body.querySelector(".bb-aw-head b");if(counter)counter.textContent=String(prev+1).padStart(2,"0")+" / 03";return;}

 const accountMode=el.closest("[data-account-mode]");
 if(accountMode){window.bbAccountMode=accountMode.dataset.accountMode;document.querySelectorAll("[data-account-mode]").forEach(x=>x.classList.toggle("active",x===accountMode));const tools=document.getElementById("bb-account-tools");if(tools){tools.hidden=true;tools.innerHTML="";}loadClientTradingAccounts();return;}
 const accountInfo=el.closest("[data-account-info]");if(accountInfo){openAccountInfoModal(accountInfo.dataset.accountInfo);return;}
 const accountInfoBack=el.closest("[data-account-info-back]");if(accountInfoBack){openAccountInfoModal(accountInfoBack.dataset.accountInfoBack);return;}
 const accountTool=el.closest("[data-account-tool]");
 if(accountTool){if(["deposit","withdraw"].includes(accountTool.dataset.accountTool))showAccountTool(accountTool.dataset.accountId,accountTool.dataset.accountTool);else showAccountTool(accountTool.dataset.accountId,accountTool.dataset.accountTool);return;}
 const accountAction=el.closest("[data-account-action]");
 if(accountAction){manageClientAccount(accountAction.dataset.accountId,accountAction.dataset.accountAction);return;}
 const termSymbol=el.closest("[data-term-symbol]");
 if(termSymbol){document.querySelectorAll("[data-term-symbol]").forEach(x=>x.classList.toggle("active",x===termSymbol));const sym=termSymbol.dataset.termSymbol,frame=document.getElementById("bb-tv-chart"),label=document.getElementById("bb-current-symbol"),paperSymbol=document.getElementById("bb-paper-symbol");if(paperSymbol){const mapped=sym.split(":").pop();if(Array.from(paperSymbol.options).some(o=>o.value===mapped))paperSymbol.value=mapped;}if(frame){const url=new URL("https://www.tradingview.com/widgetembed/");url.searchParams.set("symbol",sym);url.searchParams.set("interval",window.bbInterval||"1");url.searchParams.set("hidesidetoolbar","0");url.searchParams.set("symboledit","1");url.searchParams.set("saveimage","1");url.searchParams.set("toolbarbg","f1f3f6");url.searchParams.set("theme","light");url.searchParams.set("style","1");url.searchParams.set("timezone","Etc/UTC");url.searchParams.set("withdateranges","1");url.searchParams.set("hideideas","1");url.searchParams.set("allow_symbol_change","1");url.searchParams.set("details","1");url.searchParams.set("hotlist","1");url.searchParams.set("calendar","0");frame.src=url.toString();}if(label)label.textContent=sym.split(":").pop();return;}
 const termInterval=el.closest("[data-term-interval]");
 if(termInterval){window.bbInterval=termInterval.dataset.termInterval;document.querySelectorAll("[data-term-interval]").forEach(x=>x.classList.toggle("active",x===termInterval));const symButton=document.querySelector("[data-term-symbol].active");if(symButton)symButton.click();return;}
 const termBottom=el.closest("[data-term-bottom]");if(termBottom){document.querySelectorAll("[data-term-bottom]").forEach(x=>x.classList.toggle("active",x===termBottom));const box=document.getElementById("bb-bottom-content");if(box)box.textContent=termBottom.dataset.termBottom==="positions"?"No live positions. BIGBULLS execution engine is not connected yet.":termBottom.dataset.termBottom==="orders"?"No active orders. Order routing is disabled until the BIGBULLS trading engine is deployed.":termBottom.dataset.termBottom==="history"?"Trading history will appear after account execution services are connected.":"Trade journal and analysis notes will be available in a future terminal release.";return;}
 const termTool=el.closest("[data-term-tool]");if(termTool){if(termTool.dataset.termTool==="fullscreen"){const frame=document.querySelector(".bb-tv-frame");if(frame?.requestFullscreen)frame.requestFullscreen();}else if(termTool.dataset.termTool==="indicators")await bbAlert("Use the Indicators button in the embedded chart toolbar to add technical indicators.");else if(termTool.dataset.termTool==="compare")await bbAlert("Use the Compare symbol control in the embedded chart toolbar.");return;}
 const termMarket=el.closest("[data-term-market]");if(termMarket){document.querySelectorAll("[data-term-market]").forEach(x=>x.classList.toggle("active",x===termMarket));const groups={forex:["FX:EURUSD","FX:GBPUSD","FX:USDJPY"],metals:["OANDA:XAUUSD"],crypto:["BINANCE:BTCUSDT","BINANCE:ETHUSDT"],indices:["NASDAQ:NDX","TVC:DJI"]};document.querySelectorAll("[data-term-symbol]").forEach(x=>x.hidden=!groups[termMarket.dataset.termMarket].includes(x.dataset.termSymbol));return;}
 const page=el.closest("[data-page]");if(page){e.preventDefault();document.querySelectorAll(".top-menu-dropdown,.sidebar-submenu").forEach(x=>x.hidden=true);document.querySelectorAll("[data-menu-toggle]").forEach(x=>x.setAttribute("aria-expanded","false"));const destination=page.getAttribute("data-page");if(destination==="terminal"){window.location.assign("/terminal.html?v=20261201-margin-multiple-v7");return;}navigateClientPage(destination);return;}
 const view=el.closest("[data-auth-view]");if(view){if(view.dataset.authView==="signup")signupForm();else loginForm();return;}
 const lang=el.closest("[data-language]");if(lang){
 const selected=await bbChoose("Choose your preferred display language.",lang.dataset.language||"en",{title:"Display language",choices:[{value:"en",label:"English"},{value:"ur",label:"اردو"},{value:"ar",label:"العربية"}]});
 if(!selected)return;
 const {error}=await sb.auth.updateUser({data:{preferred_language:selected}});
 if(error){await bbAlert("Language preference could not be saved: "+error.message);return;}
 document.documentElement.lang=selected;document.documentElement.dir=selected==="ur"||selected==="ar"?"rtl":"ltr";
 lang.dataset.language=selected;lang.textContent=selected.toUpperCase();
 await bbAlert("Your display language preference is saved. Full translated labels are still being rolled out separately.");
 return;
}
 const trigger=el.closest("[data-open]");if(trigger){e.preventDefault();openModal(trigger.getAttribute("data-open"));return;}
 const appOpen=el.closest("[data-app-open]");if(appOpen){e.preventDefault();navigateClientPage("dashboard");return;}const appPage=el.closest("[data-app-page]");if(appPage){e.preventDefault();navigateClientPage(appPage.getAttribute("data-app-page"));return;}

 const removeAdmin=el.closest("[data-admin-remove]");
 if(removeAdmin){e.preventDefault();if(!isAdmin()||user?.email?.toLowerCase()!=="sardarjfd5403@gmail.com"){message("Only the primary owner can remove another administrator.",true);return;}if(!await bbConfirm("Remove admin access from "+removeAdmin.dataset.adminRemove+"?"))return;removeAdmin.disabled=true;const {error}=await sb.rpc("admin_set_user_role",{p_email:removeAdmin.dataset.adminRemove,p_make_admin:false});if(error){message(error.message,true);removeAdmin.disabled=false;}else{message("Admin access removed. The user must refresh or sign in again.");await loadAdminUsers();}return;}
 const wt=el.closest("[data-wallet-tab]");if(wt){document.querySelectorAll("[data-wallet-tab]").forEach(x=>x.classList.toggle("active",x===wt));if(wt.dataset.walletTab==="history"){const box=document.getElementById("wallet-content");if(box){box.innerHTML='<h3>Wallet history</h3><div id="wallet-history-list">Loading…</div>';loadWalletHistory();}}else if(wt.dataset.walletTab==="transfer"){renderWalletTransfer();}else if(wt.dataset.walletTab==="withdraw"){renderMainWalletWithdrawal();}else{loadPageData();}return;}
  const st=el.closest("[data-settings-tab]");if(st){document.querySelectorAll("[data-settings-tab]").forEach(x=>x.classList.toggle("active",x===st));const box=document.getElementById("settings-content");if(box){if(st.dataset.settingsTab==="security"){box.innerHTML='<h3>Security management</h3><p>Review your sign-in identity and protect access to your account.</p><div class="bb-settings-security"><h4>Registered email</h4><p>'+esc(user.email)+'</p><span class="client-status">● SIGNED-IN ACCOUNT</span></div><div class="bb-settings-security"><h4>Password protection</h4><p>Use a unique, strong password and never share your login credentials.</p><button class="portal-primary" data-action="forgot">Send password reset email</button></div><div class="bb-settings-security"><h4>Account verification</h4><p>KYC approval unlocks the client platform and its available functions.</p></div>';}else if(st.dataset.settingsTab==="preferences"){await renderClientPreferences(box);}else{box.innerHTML='<h3>Manage profile</h3><p>Keep your account information up to date.</p><form id="profile-form" class="client-form"><label>Full name<input name="full_name" value="'+esc(user.user_metadata?.full_name||"")+'" required></label><label>Email address<input value="'+esc(user.email||"")+'" disabled></label><button class="portal-primary">Save profile</button></form><div data-page-message></div>';}}return;}
 const financialBack=el.closest("[data-financial-back]");if(financialBack){const ctx=window.bbFinancialContext;const account=(window.bbClientAccounts||[]).find(x=>x.id===ctx?.accountId);if(account)openAccountFinancialModal(account.id,"withdraw",ctx.methods);return;}
 const copy=el.closest("[data-copy-address]");if(copy){if(navigator.clipboard?.writeText)navigator.clipboard.writeText(copy.dataset.copyAddress);else await bbAlert(copy.dataset.copyAddress);return;}
 const toggle=el.closest("[data-wallet-toggle]");if(toggle&&isAdmin()){const {error}=await sb.from("crypto_wallets").update({active:toggle.dataset.active!=="true"}).eq("id",toggle.dataset.walletToggle);if(error)await bbAlert(error.message);else loadPageData();return;}
 const demoBalance=el.closest("[data-demo-balance],[data-admin-demo-balance]");
 if(demoBalance){
  const isAdminAction=demoBalance.hasAttribute("data-admin-demo-balance");
  if(isAdminAction&&!isAdmin())return;
  const selectedOperation=demoBalance.dataset.demoOperation;
  const operation=selectedOperation||await bbPrompt("Enter SET to reset the Demo balance, or TOPUP to add virtual funds:","TOPUP");
  if(operation===null)return;
  const op=String(operation).trim().toLowerCase();
  if(!["set","topup"].includes(op)){await bbAlert("Choose SET or TOPUP.");return;}
  const raw=await bbPrompt(op==="set"?"New Demo balance (USD):":"Amount to add (USD):");
  if(raw===null)return;
  const amount=Number(raw);
  if(!Number.isFinite(amount)||amount<0||(op==="topup"&&amount===0)||amount>100000000){await bbAlert("Enter a valid amount.");return;}
  const note=await bbPrompt("Reason / note (optional):",isAdminAction?"Admin Demo balance adjustment":"Client Demo balance adjustment")||"Demo balance adjustment";
  demoBalance.disabled=true;
  const payload={action:"set_balance",account_mode:"demo",account_id:isAdminAction?demoBalance.dataset.adminDemoBalance:demoBalance.dataset.demoBalance,operation:op,amount,note};
  if(isAdminAction)payload.user_id=demoBalance.dataset.userId;
  const result=await sb.functions.invoke("paper-execution",{body:payload});
  demoBalance.disabled=false;
  if(result.error||result.data?.error){await bbAlert(result.data?.error||result.error?.message||"Demo balance update failed.");return;}
  await bbAlert("Demo virtual balance updated: $"+Number(result.data.balance_after||0).toFixed(2));
  if(activePage==="accounts")await loadClientTradingAccounts();else await loadPageData();
  return;
 }
 const adjust=el.closest("[data-admin-adjust]");if(adjust&&isAdmin()){const raw=await bbPrompt("Balance adjustment amount (positive to credit, negative to debit):");if(raw===null)return;const amount=Number(raw);if(!Number.isFinite(amount)||amount===0){await bbAlert("Enter a valid non-zero amount.");return;}const note=await bbPrompt("Reason for this balance adjustment (required):");if(!note||note.trim().length<4){await bbAlert("A reason of at least 4 characters is required.");return;}const {error}=await sb.rpc("admin_adjust_account_balance",{p_account_id:adjust.dataset.adminAdjust,p_amount:amount,p_note:note.trim()});if(error)await bbAlert(error.message);else{await bbAlert("Balance updated and audit record saved.");loadPageData();}return;}
 const complete=el.closest("[data-complete-withdrawal]");if(complete&&isAdmin()){const ref=await bbPrompt("Enter payout blockchain TXID / reference after sending funds:");if(!ref||ref.trim().length<5)return;const {error}=await sb.rpc("admin_complete_withdrawal",{p_transaction_id:complete.dataset.completeWithdrawal,p_payout_reference:ref.trim()});if(error)await bbAlert(error.message);else{await bbAlert("Payout recorded; client balance and internal B-Book pool debited and reconciled.");loadPageData();}return;}
 const review=el.closest("[data-review]");if(review&&isAdmin()){const status=review.dataset.status;let note=null;if(status==="rejected"){note=await bbPrompt("Enter rejection reason (required):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const {error}=await sb.rpc("admin_review_wallet_transaction",{p_transaction_id:review.dataset.review,p_status:status,p_admin_note:note});if(error)await bbAlert(error.message);else loadPageData();return;}
 const ar=el.closest("[data-account-review]");if(ar&&isAdmin()){let note=null;if(ar.dataset.status==="rejected"){note=await bbPrompt("Enter account request rejection reason (at least 4 characters):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const {error}=await sb.rpc("admin_review_trading_account",{p_account_id:ar.dataset.accountReview,p_status:ar.dataset.status,p_admin_note:note});if(error)await bbAlert(error.message);else{await bbAlert(ar.dataset.status==="approved"?"Portal account approved. No broker login has been provisioned.":"Account request rejected.");loadPageData();}return;}
 const tr=el.closest("[data-transfer-review]");if(tr&&isAdmin()){let note=null;if(tr.dataset.status==="rejected"){note=await bbPrompt("Enter transfer rejection reason (at least 4 characters):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const {error}=await sb.rpc("admin_review_account_transfer",{p_transfer_id:tr.dataset.transferReview,p_status:tr.dataset.status,p_admin_note:note});if(error)await bbAlert(error.message);else{await bbAlert(tr.dataset.status==="approved"?"Transfer approved. Both account balances and ledgers were updated.":"Transfer rejected.");loadPageData();}return;}
 if(el.closest("[data-wallet-queue-refresh]")&&isAdmin()){loadPageData();return;}
 if(el.closest("[data-kyc-refresh]")&&isAdmin()){loadPageData();return;}
  const kycReview=el.closest("[data-kyc-review]");if(kycReview&&isAdmin()){const row=kycReview.closest(".admin-transaction"),reasons=Array.from(row?.querySelector("[data-kyc-reasons]")?.selectedOptions||[]).map(x=>x.value),note=String(row?.querySelector("[data-kyc-admin-note]")?.value||"").trim();if(kycReview.dataset.status==="rejected"&&!reasons.length){await bbAlert("Select at least one KYC rejection reason.");return;}const {error}=await sb.rpc("admin_review_kyc_submission",{p_submission_id:kycReview.dataset.kycReview,p_status:kycReview.dataset.status,p_admin_note:note||null,p_rejection_reasons:kycReview.dataset.status==="rejected"?reasons:[]});if(error)await bbAlert(error.message);else loadPageData();return;}
 const promoteSubIb=el.closest("[data-partner-promote-subib]");
 if(promoteSubIb&&activePage==="partner"){const target=promoteSubIb.dataset.partnerPromoteSubib;if(!target)return;promoteSubIb.disabled=true;promoteSubIb.textContent="Activating…";const {data,error}=await sb.rpc("partner_promote_sub_ib",{p_referred_user_id:target});if(error){promoteSubIb.disabled=false;promoteSubIb.textContent="Promote to Sub-IB";message("Sub-IB activation failed: "+error.message,true);}else{message(data?.message||"Sub-IB activated.");await loadPageData();}return;}
 const partnerShare=el.closest("[data-partner-share]");
 if(partnerShare){const url=window.__bbPartnerReferralUrl||"";if(!url){message("Your referral link becomes available after partner approval.",true);return;}try{if(navigator.share){await navigator.share({title:"Join BIGBULLS Global Market",text:"Create your BIGBULLS account using my partner link.",url});}else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);message("Partner link copied. Share it with your clients.");}else{await bbPrompt("Copy your BIGBULLS partner link:",url);}}catch(err){if(err?.name!=="AbortError")message("Share failed: "+(err?.message||"Please copy the link manually."),true);}return;}
 const partnerCodeCopy=el.closest("[data-partner-copy-code]");
 if(partnerCodeCopy){const code=window.__bbPartnerReferralCode||"";if(!code){message("Your referral code becomes available after partner approval.",true);return;}try{await navigator.clipboard.writeText(code);message("Referral code copied: "+code);}catch(_){await bbPrompt("Copy your BIGBULLS referral code:",code);}return;}
 const ibRateSave=el.closest("[data-ib-rate-save]");
 if(ibRateSave&&isAdmin()){const row=ibRateSave.closest("[data-ib-rate-row]"),rate=Number(row?.querySelector("[data-ib-rate-value]")?.value),enabled=!!row?.querySelector("[data-ib-rate-enabled]")?.checked,tier=ibRateSave.dataset.ibRateSave;if(!Number.isFinite(rate)||rate<0||rate>1000){message("Commission rate must be between $0 and $1,000 per lot.",true);return;}ibRateSave.disabled=true;const {error}=await sb.rpc("admin_update_partner_commission_rate",{p_tier:tier,p_commission_per_lot:rate,p_enabled:enabled});ibRateSave.disabled=false;if(error)message("Rate update failed: "+error.message,true);else{message(tier.toUpperCase()+" commission rate saved.");await loadPageData();}return;}
 const ibRoleSave=el.closest("[data-ib-partner-role-save]");
 if(ibRoleSave&&isAdmin()){
  const row=ibRoleSave.closest(".ib-partner-row"),partnerId=ibRoleSave.dataset.ibPartnerRoleSave,role=String(row?.querySelector("[data-ib-partner-role-select]")?.value||"normal");
  if(!["normal","master"].includes(role)){message("Choose a valid IB role.",true);return;}
  if(role==="master"&&!await bbConfirm("Promote this approved IB to Master IB immediately? The new Master IB will become the root of its own four-level network."))return;
  ibRoleSave.disabled=true;ibRoleSave.textContent="Applying…";
  const {error}=await sb.rpc("admin_set_partner_ib_role",{p_partner_user_id:partnerId,p_ib_role:role});
  if(error){ibRoleSave.disabled=false;ibRoleSave.textContent="Apply IB role";message("IB role update failed: "+error.message,true);}
  else{message("IB role changed to "+role.toUpperCase()+" immediately.");await loadPageData();}
  return;
 }
 const ibTierSave=el.closest("[data-ib-partner-tier-save]");
 if(ibTierSave&&isAdmin()){const row=ibTierSave.closest(".ib-partner-row"),tier=String(row?.querySelector("[data-ib-tier-select]")?.value||"bronze"),partnerId=ibTierSave.dataset.ibPartnerTierSave;ibTierSave.disabled=true;const {error}=await sb.rpc("admin_set_partner_status",{p_partner_user_id:partnerId,p_status:String(row?.dataset.ibCurrentStatus||"approved"),p_tier:tier});ibTierSave.disabled=false;if(error)message("Tier update failed: "+error.message,true);else{message("Partner tier updated to "+tier.toUpperCase()+".");await loadPageData();}return;}
 const ibStatus=el.closest("[data-ib-partner-status]");
 if(ibStatus&&isAdmin()){const row=ibStatus.closest(".ib-partner-row"),tier=String(row?.querySelector("[data-ib-tier-select]")?.value||"bronze"),status=ibStatus.dataset.status;if(!await bbConfirm((status==="disabled"?"Disable":"Enable")+" IB partner access?"))return;ibStatus.disabled=true;const {error}=await sb.rpc("admin_set_partner_status",{p_partner_user_id:ibStatus.dataset.ibPartnerStatus,p_status:status,p_tier:tier});if(error){ibStatus.disabled=false;message("IB status update failed: "+error.message,true);}else{message("IB partner status updated.");await loadPageData();}return;}
 const ibPayoutReview=el.closest("[data-ib-payout-review]");
 if(ibPayoutReview&&isAdmin()){const status=ibPayoutReview.dataset.status;let note=null;if(status==="rejected"){note=await bbPrompt("Enter rejection reason (minimum 4 characters):");if(!note||note.trim().length<4){message("A clear payout rejection reason is required.",true);return;}note=note.trim();}if(status==="paid"&&!await bbConfirm("Confirm that this IB payout has actually been sent?"))return;ibPayoutReview.disabled=true;const {error}=await sb.rpc("admin_review_partner_payout",{p_request_id:ibPayoutReview.dataset.ibPayoutReview,p_status:status,p_admin_note:note});if(error){ibPayoutReview.disabled=false;message("Payout review failed: "+error.message,true);}else{message(status==="paid"?"IB payout marked paid.":"IB payout rejected and wallet funds returned.");await loadPageData();}return;}
 const partnerReview=el.closest("[data-partner-review]");if(partnerReview&&isAdmin()){let note=null;if(partnerReview.dataset.status==="rejected"){note=await bbPrompt("Enter partner rejection reason (required):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const {error}=await sb.rpc("admin_review_partner_application",{p_application_id:partnerReview.dataset.partnerReview,p_status:partnerReview.dataset.status,p_admin_note:note});if(error)await bbAlert(error.message);else loadPageData();return;}
 if(el.closest("[data-support-queue-refresh]")&&isAdmin()){loadPageData();return;}
 const supportReview=el.closest("[data-support-review]");
 if(supportReview&&isAdmin()){
  const reply=await bbPrompt("Enter the reply that the client will receive (required):");
  if(reply===null)return;
  if(reply.trim().length<2||reply.trim().length>5000){await bbAlert("Reply must be between 2 and 5000 characters.");return;}
  const {error}=await sb.rpc("admin_update_support_ticket",{p_ticket_id:supportReview.dataset.supportReview,p_status:supportReview.dataset.status,p_admin_reply:reply.trim()});
  if(error)await bbAlert(error.message);else{await bbAlert("Support ticket updated and client notified.");loadPageData();}
  return;
 }
 const commissionStatus=el.closest("[data-commission-status]");if(commissionStatus&&isAdmin()){let note=null;if(commissionStatus.dataset.status==="rejected"){note=await bbPrompt("Enter commission rejection reason (required):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const update={status:commissionStatus.dataset.status,reviewed_by:user.id,reviewed_at:new Date().toISOString()};if(note)update.admin_note=note;if(commissionStatus.dataset.status==="paid")update.paid_at=new Date().toISOString();const {error}=await sb.from("partner_commission_ledger").update(update).eq("id",commissionStatus.dataset.commissionStatus);if(error)await bbAlert(error.message);else loadPageData();return;}
 const productOrderReview=el.closest("[data-product-order-review]");if(productOrderReview&&isAdmin()){let note=null;if(productOrderReview.dataset.status==="rejected"){note=await bbPrompt("Enter product order rejection reason (at least 4 characters):");if(!note||note.trim().length<4){await bbAlert("A clear rejection reason is required.");return;}note=note.trim();}const {data,error}=await sb.rpc("admin_review_product_order",{p_order_id:productOrderReview.dataset.productOrderReview,p_status:productOrderReview.dataset.status,p_admin_note:note});if(error)await bbAlert(error.message);else{if(productOrderReview.dataset.status==="paid")await bbAlert("Payment marked as verified. License issued: "+String(data||""));else await bbAlert("Product order rejected.");loadPageData();}return;}
 const action=el.closest("[data-action]");if(action){
  if(action.dataset.action==="package-info"){openModal("buy");return;}
  if(action.dataset.action==="logout"){const {error}=await sb.auth.signOut();if(error)await bbAlert(error.message);else{user=null;hideApp();window.scrollTo({top:0,behavior:"smooth"});}return;}
  if(action.dataset.action==="forgot"){const email=await bbPrompt("Registered email address:");if(!email)return;const {error}=await sb.auth.resetPasswordForEmail(email.trim(),{redirectTo:new URL("auth.html?mode=reset",location.href).toString()});if(error)await bbAlert(error.message);else await bbAlert("Password reset email requested. Check your inbox.");return;}
 }
 if(el===modal&&modal.dataset.bbDialogActive==="true"){body.querySelector("[data-bb-dialog-cancel]")?.click();return;}
 if(el.closest("[data-close]")||el.classList.contains("portal-close")||el===modal)closeModal();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
