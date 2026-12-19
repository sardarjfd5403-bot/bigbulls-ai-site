(function(){
"use strict";
const STYLE_ID="bb-admin-shell-style";
const ROOT_ID="bb-admin-shell";
let bbookRealtimeChannel=null,bbookRefreshInterval=null,bbookRealtimeRetry=null,tickerRefreshInterval=null;
const GROUPS=[
 {id:"overview",label:"Overview",icon:"▦",match:/^overview|^admin workspace|^operations control centre|^payment review|^product access|^market data|^broker execution/i},
 {id:"clients",label:"Client Operations",icon:"♙",match:/client & trading account|portal account requests|client account/i},
 {id:"finance",label:"Finance & Treasury",icon:"＄",match:/payment wallet|pending payment|wallet|payment|transaction|deposit|withdrawal|payout/i},
 {id:"compliance",label:"KYC & Compliance",icon:"✓",match:/kyc verification|kyc review|compliance/i},
 {id:"partners",label:"IB & Partners",icon:"♧",match:/ib management|ib & partners|commission activity ledger|partner application|ib commission|commission management|partner operations/i},
 {id:"support",label:"Support Desk",icon:"☏",match:/customer support|support desk/i},
 {id:"dealing",label:"Dealing & Execution",icon:"⌁",match:/mt5 trading|demo account monitor|trading account|market signals|publishing control/i},
 {id:"bbook",label:"B-Book Dealing",icon:"◈",match:/^b-book dealing/i},
 {id:"products",label:"Products & Licensing",icon:"⬡",match:/echo system|private echo|product order|license/i},
 {id:"system",label:"Platform Controls",icon:"⚙",match:/other platform controls|website theme|platform controls/i},
 {id:"growth",label:"Growth & Social",icon:"↗",match:/growth assets|social media/i}
];
function addStyles(){
 if(document.getElementById(STYLE_ID))return;
 const s=document.createElement("style");s.id=STYLE_ID;s.textContent=`
 #${ROOT_ID}{--bb-ink:#0A2540;--bb-muted:#718096;--bb-line:#e4eaf2;--bb-blue:#0047AB;color:var(--bb-ink);font:14px/1.5 Inter,system-ui,-apple-system,Segoe UI,sans-serif}
 #${ROOT_ID} *{box-sizing:border-box}
 body.bb-admin-active .terminal-head.bb-v3-head,body.bb-admin-active .client-sidebar{display:none!important}
 body.bb-admin-active .terminal-layout{grid-template-columns:minmax(0,1fr)!important}
 body.bb-admin-active .terminal-main{width:100%!important;max-width:none!important;margin:0!important;padding:16px!important}
 body.bb-admin-active #client-page{width:100%;max-width:none}

 #${ROOT_ID} .bb-admin-mark svg{width:34px;height:34px;display:block;color:#219efd}
 #${ROOT_ID} .bb-admin-head-actions{display:flex;align-items:center;gap:12px}
 #${ROOT_ID} .bb-admin-head-actions button{border:1px solid #d6e2f2;border-radius:9px;background:#fff;color:#17427e;padding:8px 12px;font-weight:800;cursor:pointer}
 #${ROOT_ID} .bb-admin-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0 0 18px}
 #${ROOT_ID} .bb-admin-kpis article{display:grid;gap:6px;padding:17px;border:1px solid #dce7f6;border-radius:14px;background:#fff;box-shadow:0 8px 24px rgba(24,53,94,.05)}
 #${ROOT_ID} .bb-admin-kpis small{font-size:10px;font-weight:900;letter-spacing:.1em;color:#64748b}
 #${ROOT_ID} .bb-admin-kpis b{font-size:27px;color:#102c58;line-height:1.1}
 #${ROOT_ID} .bb-admin-kpis span{font-size:11px;color:#718096}
 #${ROOT_ID}.bb-sidebar-collapsed .bb-admin-sidebar{width:76px;min-width:76px}
 #${ROOT_ID}.bb-sidebar-collapsed .bb-admin-sidebar .bb-admin-live small,#${ROOT_ID}.bb-sidebar-collapsed .bb-admin-nav-label,#${ROOT_ID}.bb-sidebar-collapsed .bb-admin-foot,#${ROOT_ID}.bb-sidebar-collapsed .bb-admin-nav button:not([data-bb-tab]){display:none}
 #${ROOT_ID}.bb-sidebar-collapsed .bb-admin-nav button{font-size:0;justify-content:center}
 #${ROOT_ID}.bb-sidebar-collapsed .bb-admin-nav button span{font-size:18px}
 @media(max-width:800px){#${ROOT_ID} .bb-admin-kpis{grid-template-columns:repeat(2,minmax(0,1fr));}#${ROOT_ID} .bb-admin-head-actions{flex-wrap:wrap}}

 #${ROOT_ID} .bb-platform-risk-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:14px}
 #${ROOT_ID} .bb-platform-risk-grid article{display:grid;gap:5px;padding:12px;border:1px solid #dce7f6;border-radius:11px;background:#fff}
 #${ROOT_ID} .bb-platform-risk-grid small{font-size:10px;color:#64748b;font-weight:800;text-transform:uppercase;letter-spacing:.06em}
 #${ROOT_ID} .bb-platform-risk-grid b{font-size:14px;color:#102c58;overflow-wrap:anywhere}
 #${ROOT_ID} .bb-admin-ticker{display:flex;gap:18px;align-items:center;overflow:auto;padding:9px 16px;background:#f4f8ff;border:1px solid #dce8fb;border-radius:12px;margin:10px 0 14px;color:#17427e;white-space:nowrap}
 #${ROOT_ID} .bb-admin-ticker>span{font-size:10px;font-weight:900;letter-spacing:.12em;color:#0066ff}
 #${ROOT_ID} .bb-admin-ticker b{font-size:11px;font-weight:800}
 #${ROOT_ID} .bb-admin-ticker i{font-style:normal;color:#102c58;margin-left:5px}
 #${ROOT_ID} [data-bb-bbook-halt-form]{border:1px solid #dce6f5;border-radius:12px;padding:12px;background:#f8fbff}
 #${ROOT_ID} [data-bb-bbook-halt-form] input:not([type=checkbox]){display:block;width:100%;margin-top:5px;padding:9px;border:1px solid #cbd7e8;border-radius:8px}
 #${ROOT_ID} [data-bb-bbook-worker-run]{background:#0066ff;color:#fff;border:0;border-radius:9px;padding:10px 14px;font-weight:800}
 #${ROOT_ID} [data-bb-bbook-worker-run]:disabled{opacity:.55}

 #${ROOT_ID} .bb-admin-top{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:18px 22px;background:#fff;border:1px solid var(--bb-line);border-radius:18px;box-shadow:0 8px 26px #162b4808;margin-bottom:16px}
 #${ROOT_ID} .bb-admin-brand{display:flex;align-items:center;gap:12px;min-width:220px}
 #${ROOT_ID} .bb-admin-mark{display:grid;place-items:center;width:43px;height:43px;border-radius:13px;background:#fff;color:#1890ff;padding:6px;box-shadow:0 5px 16px #001a3a30}
 #${ROOT_ID} .bb-admin-brand strong{display:block;font-size:14px;letter-spacing:.11em}
 #${ROOT_ID} .bb-admin-brand small{display:block;color:var(--bb-muted);font-size:10px;letter-spacing:.15em;text-transform:uppercase}
 #${ROOT_ID} .bb-admin-subtitle{color:var(--bb-muted);font-size:12px;margin-top:3px}
 #${ROOT_ID} .bb-admin-statuses{display:flex;align-items:center;justify-content:flex-end;gap:9px;flex-wrap:wrap}
 
 #${ROOT_ID} .bb-admin-client-table-wrap{width:100%;max-width:100%;overflow-x:auto;overflow-y:visible;border:1px solid #dce6f3;border-radius:14px;background:#fff;box-shadow:0 8px 24px #18345b0a;-webkit-overflow-scrolling:touch}
 #${ROOT_ID} .bb-admin-client-table{width:100%;min-width:920px;border-collapse:separate;border-spacing:0;font-size:12px;text-align:left}
 #${ROOT_ID} .bb-admin-client-table thead th{position:sticky;top:0;z-index:2;padding:14px 13px;background:#102b52;color:#fff;font-size:10px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;white-space:nowrap;border-bottom:2px solid #2877d8}
 #${ROOT_ID} .bb-admin-client-table tbody td{padding:13px;border-bottom:1px solid #e8eef6;vertical-align:top;background:#fff}
 #${ROOT_ID} .bb-admin-client-table tbody tr:nth-child(even) td{background:#f7faff}
 #${ROOT_ID} .bb-admin-client-table tbody tr:last-child td{border-bottom:0}
 #${ROOT_ID} .bb-admin-serial{width:76px;color:#47709e;font-weight:800;font-variant-numeric:tabular-nums}
 #${ROOT_ID} .bb-admin-client-name{font-weight:800;color:#142d4d;min-width:145px}
 #${ROOT_ID} .bb-admin-client-country{display:block;color:#8190a4;font-size:10px;margin-top:4px}
 #${ROOT_ID} .bb-admin-client-email{color:#1765c1;text-decoration:none;font-weight:650;overflow-wrap:anywhere}
 #${ROOT_ID} .bb-admin-client-email:hover{text-decoration:underline}
 #${ROOT_ID} .bb-admin-account-line{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 10px;border:1px solid #e2eaf4;border-radius:10px;background:#fff;margin:0 0 7px;min-width:480px}
 #${ROOT_ID} .bb-admin-account-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:180px}
 #${ROOT_ID} .bb-admin-account-meta>b{color:#16365c;font-variant-numeric:tabular-nums}
 #${ROOT_ID} .bb-admin-account-meta small{color:#8492a6;font-size:10px}
 #${ROOT_ID} .bb-admin-account-mode{font-size:9px;font-weight:900;letter-spacing:.06em;padding:3px 6px;border-radius:5px}
 #${ROOT_ID} .bb-admin-account-mode.real{color:#0757b7;background:#e5f0ff}
 #${ROOT_ID} .bb-admin-account-mode.demo{color:#6c55a6;background:#f0ebff}
 #${ROOT_ID} .bb-admin-account-balance{display:flex;align-items:center;gap:9px;white-space:nowrap}
 #${ROOT_ID} .bb-admin-account-balance>b{font-size:12px;color:#183b63;font-variant-numeric:tabular-nums}
 #${ROOT_ID} .bb-admin-real-adjust,#${ROOT_ID} .bb-admin-demo-adjust{border:0;border-radius:7px;padding:7px 10px;font-size:10px;font-weight:800;cursor:pointer}
 #${ROOT_ID} .bb-admin-real-adjust{background:#1768c5;color:#fff}
 #${ROOT_ID} .bb-admin-demo-adjust{background:#edf2fa;color:#315477}
 #${ROOT_ID} .bb-admin-demo-list{margin-top:10px;padding:9px;border:1px dashed #d7dfeb;border-radius:10px;background:#fafcff}
 #${ROOT_ID} .bb-admin-demo-list>small{display:block;color:#7b8798;font-size:9px;font-weight:900;letter-spacing:.1em;margin:0 0 7px}
 #${ROOT_ID} .bb-admin-no-account{display:inline-block;padding:8px 10px;color:#8794a5;background:#f4f7fb;border-radius:8px;font-size:11px}
 #${ROOT_ID} .bb-admin-empty{padding:24px;text-align:center;color:#8190a4}
 #${ROOT_ID} .bb-admin-status{border:1px solid var(--bb-line);border-radius:11px;padding:8px 11px;background:#fbfcfe;min-width:115px}
 #${ROOT_ID} .bb-admin-status small{display:block;color:var(--bb-muted);font-size:9px;letter-spacing:.1em;text-transform:uppercase}
 #${ROOT_ID} .bb-admin-status b{display:block;font-size:11px;margin-top:2px}
 #${ROOT_ID} .bb-admin-notice{border:0;border-radius:10px;background:#172a45;color:#fff;padding:10px 15px;font-weight:700;cursor:pointer}
 #${ROOT_ID} .bb-admin-frame{display:grid;grid-template-columns:248px minmax(0,1fr);gap:16px;align-items:start}
 #${ROOT_ID} .bb-admin-sidebar{position:sticky;top:12px;background:#0A2540;color:#d9e3f1;border-radius:18px;padding:16px 12px;min-height:620px}
 #${ROOT_ID} .bb-admin-live{padding:12px;border:1px solid #31435e;border-radius:12px;margin:0 3px 16px;background:#133558}
 #${ROOT_ID} .bb-admin-live b{display:block;color:#fff;font-size:12px}
 #${ROOT_ID} .bb-admin-live small{display:block;color:#9fb1c9;font-size:10px;margin-top:4px}
 #${ROOT_ID} .bb-admin-live i{display:inline-block;width:7px;height:7px;border-radius:50%;background:#1890ff;margin-right:6px}
 #${ROOT_ID} .bb-admin-nav-label{font-size:9px;letter-spacing:.15em;color:#8498b3;padding:8px 10px;text-transform:uppercase}
 #${ROOT_ID} .bb-admin-nav{display:grid;gap:4px}
 #${ROOT_ID} .bb-admin-nav button{display:flex;align-items:center;gap:10px;text-align:left;width:100%;border:0;border-radius:10px;padding:10px;color:#b8c7da;background:transparent;font:600 12px/1.4 Inter,system-ui,sans-serif;cursor:pointer}
 #${ROOT_ID} .bb-admin-nav button:hover{background:#20334f;color:#fff}
 #${ROOT_ID} .bb-admin-nav button[aria-current=true]{background:linear-gradient(90deg,#0047AB 0%,#0066FF 100%);color:#fff;box-shadow:inset 3px 0 #60A5FA}
 #${ROOT_ID} .bb-admin-nav button span{width:19px;text-align:center;font-size:15px}
 #${ROOT_ID} .bb-admin-foot{border-top:1px solid #31435e;margin-top:20px;padding:13px 8px 4px;color:#91a4bd;font-size:10px}
 #${ROOT_ID} .bb-admin-foot b{display:block;color:#dce6f3;font-size:10px;margin-bottom:4px}
 #${ROOT_ID} .bb-admin-workspace{min-width:0;background:#f6f8fb;border:1px solid var(--bb-line);border-radius:18px;padding:18px}
 #${ROOT_ID} .bb-admin-pagehead{display:flex;justify-content:space-between;align-items:end;gap:12px;margin:0 0 16px}
 #${ROOT_ID} .bb-admin-pagehead small{font-size:9px;color:var(--bb-muted);letter-spacing:.15em;text-transform:uppercase}
 #${ROOT_ID} .bb-admin-pagehead h2{font-size:22px;letter-spacing:-.03em;margin:3px 0 0}
 #${ROOT_ID} .bb-admin-pane{display:none}
 #${ROOT_ID} .bb-admin-pane.is-active{display:block}
 #${ROOT_ID} .bb-admin-pane>.admin-section-heading:first-child{margin-top:0}
 #${ROOT_ID} .admin-section-heading{margin:22px 0 10px}
 #${ROOT_ID} .admin-section-heading h3{font-size:15px}
 #${ROOT_ID} .client-panel{border-color:var(--bb-line);border-radius:14px;box-shadow:0 5px 20px #1b355008}
 #${ROOT_ID} .admin-overview,#${ROOT_ID} .admin-metrics{border-radius:14px}
 #${ROOT_ID} .bb-admin-mobile{display:none}
 #${ROOT_ID} .bb-bbook-admin{display:grid;gap:14px}
 #${ROOT_ID} .bb-bbook-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
 #${ROOT_ID} .bb-bbook-head small{font-size:9px;letter-spacing:.14em;color:var(--bb-muted)}
 #${ROOT_ID} .bb-bbook-head h3{margin:3px 0;font-size:16px}
 #${ROOT_ID} .bb-bbook-head p{margin:3px 0;color:var(--bb-muted);font-size:12px}
 #${ROOT_ID} .bb-bbook-head>button,#${ROOT_ID} .bb-bbook-enable{border:1px solid #cbd5e1;border-radius:9px;padding:9px 13px;background:#fff;color:#172a45;font-weight:700;cursor:pointer}
 #${ROOT_ID} .bb-bbook-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
 #${ROOT_ID} .bb-bbook-stats>div{background:#fff;border:1px solid var(--bb-line);border-radius:12px;padding:13px}
 #${ROOT_ID} .bb-bbook-stats small{display:block;color:var(--bb-muted);font-size:9px;letter-spacing:.1em}
 #${ROOT_ID} .bb-bbook-stats b{display:block;font-size:18px;margin-top:5px}
 #${ROOT_ID} .bb-bbook-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
 #${ROOT_ID} .bb-bbook-grid .client-panel{padding:15px}
 #${ROOT_ID} .bb-bbook-formgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 #${ROOT_ID} .bb-bbook-admin label{display:grid;gap:4px;font-size:11px;font-weight:700;margin:8px 0}
 #${ROOT_ID} .bb-bbook-admin input,#${ROOT_ID} .bb-bbook-admin select{width:100%;min-width:0;padding:9px;border:1px solid var(--bb-line);border-radius:8px;background:#fff}
 #${ROOT_ID} .bb-bbook-admin .notice{font-size:11px;white-space:normal}
 #${ROOT_ID} .bb-bbook-tablewrap{overflow:auto}
 #${ROOT_ID} .bb-bbook-tablewrap table{width:100%;border-collapse:collapse;min-width:720px;font-size:11px}
 #${ROOT_ID} .bb-bbook-tablewrap th,#${ROOT_ID} .bb-bbook-tablewrap td{padding:9px 8px;border-bottom:1px solid var(--bb-line);text-align:left;white-space:nowrap}
 #${ROOT_ID} .bb-bbook-tablewrap th{color:var(--bb-muted);font-size:9px;text-transform:uppercase}
 @media(prefers-color-scheme:dark){
  #${ROOT_ID}{--bb-ink:#E8EEF9;--bb-muted:#9AAAC2;--bb-line:#25334D;--bb-blue:#2F6BF0;color:var(--bb-ink)}
  #${ROOT_ID} .bb-admin-top,#${ROOT_ID} .bb-admin-workspace,#${ROOT_ID} .bb-admin-client-table-wrap,#${ROOT_ID} .bb-admin-client-table tbody td,#${ROOT_ID} .bb-admin-client-table tbody tr:nth-child(even) td,#${ROOT_ID} .bb-admin-account-line,#${ROOT_ID} .bb-admin-demo-list,#${ROOT_ID} .bb-admin-status,#${ROOT_ID} .bb-bbook-head>button,#${ROOT_ID} .bb-bbook-enable,#${ROOT_ID} .bb-bbook-stats>div,#${ROOT_ID} .bb-bbook-admin input,#${ROOT_ID} .bb-bbook-admin select{background:#121C2F!important;color:#E8EEF9!important;border-color:#25334D!important}
  #${ROOT_ID} .bb-admin-client-table thead th{background:#16243A;color:#E8EEF9;border-bottom-color:#2F6BF0}
  #${ROOT_ID} .bb-admin-client-name,#${ROOT_ID} .bb-admin-account-meta>b,#${ROOT_ID} .bb-admin-account-balance>b,#${ROOT_ID} .bb-admin-pagehead h2,#${ROOT_ID} .bb-bbook-head h3,#${ROOT_ID} .bb-bbook-stats b{color:#E8EEF9!important}
  #${ROOT_ID} .bb-admin-client-country,#${ROOT_ID} .bb-admin-account-meta small,#${ROOT_ID} .bb-admin-account-mode,#${ROOT_ID} .bb-admin-empty{color:#9AAAC2}
  #${ROOT_ID} .bb-admin-demo-adjust{background:#25334D;color:#E8EEF9}
  #${ROOT_ID} .bb-admin-no-account{background:#1A2940;color:#9AAAC2}
  #${ROOT_ID} .bb-admin-status{background:#16243A}
  #${ROOT_ID} .bb-admin-notice{background:#2F6BF0;color:#fff}
  #${ROOT_ID} .bb-bbook-tablewrap th,#${ROOT_ID} .bb-bbook-tablewrap td{border-color:#25334D;color:#E8EEF9}
  #${ROOT_ID} .bb-bbook-admin .notice{background:#172B49;color:#DCE8FA}
 }

 @media(max-width:700px){#${ROOT_ID} .bb-bbook-stats{grid-template-columns:repeat(2,minmax(0,1fr))}#${ROOT_ID} .bb-bbook-grid{grid-template-columns:1fr}}

 @media(max-width:900px){#${ROOT_ID} .bb-admin-frame{grid-template-columns:1fr}#${ROOT_ID} .bb-admin-sidebar{position:relative;min-height:0}#${ROOT_ID} .bb-admin-nav{grid-template-columns:repeat(2,minmax(0,1fr))}#${ROOT_ID} .bb-admin-foot{display:none}}
 @media(max-width:620px){#${ROOT_ID} .bb-admin-top{align-items:flex-start;padding:13px;flex-direction:column}#${ROOT_ID} .bb-admin-statuses{justify-content:flex-start;width:100%}#${ROOT_ID} .bb-admin-status{flex:1;min-width:0}#${ROOT_ID} .bb-admin-frame{gap:10px}#${ROOT_ID} .bb-admin-sidebar{padding:10px}#${ROOT_ID} .bb-admin-nav{grid-template-columns:repeat(2,minmax(0,1fr))}#${ROOT_ID} .bb-admin-nav button{font-size:11px;padding:9px 7px}#${ROOT_ID} .bb-admin-workspace{padding:12px}#${ROOT_ID} .bb-admin-pagehead h2{font-size:19px}}

 /* Admin modules remain in normal document flow; no account or queue rows are clipped. */
 #${ROOT_ID},#${ROOT_ID} .bb-admin-frame,#${ROOT_ID} .bb-admin-workspace,#${ROOT_ID} .bb-admin-pane.is-active{height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important}
 #${ROOT_ID} .bb-admin-sidebar{max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
 @media(max-width:1100px){
  #${ROOT_ID} .bb-admin-frame{grid-template-columns:minmax(0,1fr)!important}
  #${ROOT_ID} .bb-admin-sidebar{position:relative!important;top:auto!important;height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important}
  #${ROOT_ID} .bb-admin-nav{grid-template-columns:repeat(2,minmax(0,1fr))!important}
  #${ROOT_ID} .bb-admin-foot{display:none!important}
 }
 `;
 document.head.appendChild(s);
}
function labelFor(node){
 const h=node.matches?.(".admin-section-heading")?node.querySelector("h3"):node.querySelector?.("h3,h2");
 return (h?.textContent||node.textContent||"").trim().replace(/\s+/g," ").slice(0,100);
}
function chooseGroup(label){
 const hit=GROUPS.find(g=>g.match.test(label));
 return hit?.id||"overview";
}
function decorate(){
 const page=document.getElementById("client-page");
 if(!page||!document.getElementById("bb-admin-users-panel")||page.closest("#"+ROOT_ID))return;
 document.body.classList.add("bb-admin-active");
 addStyles();
 const original=Array.from(page.children);
 const root=document.createElement("section");root.id=ROOT_ID;
 const top=document.createElement("header");top.className="bb-admin-top";
 top.innerHTML='<div class="bb-admin-brand"><span class="bb-admin-mark" aria-label="BIGBULLS dual-T logo"><svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" role="img"><g transform="rotate(45 50 50)"><rect x="14" y="54" width="72" height="16" rx="5" fill="#1890FF"/><rect x="42" y="64" width="16" height="24" rx="5" fill="#1890FF"/><rect x="14" y="30" width="72" height="16" rx="5" fill="#1890FF"/><rect x="42" y="12" width="16" height="24" rx="5" fill="#1890FF"/></g></svg></span><div><strong>BIGBULLS GLOBAL</strong><small>Back-Office</small><div class="bb-admin-subtitle">Super Admin Desk · Secure Operations</div></div></div><div class="bb-admin-statuses"><div class="bb-admin-status"><small>B-Book Engine</small><b data-bb-bbook-engine-status>Checking…</b></div><div class="bb-admin-status"><small>Master Liquidity Pool</small><b data-bb-bbook-pool-status>Loading…</b></div><button class="bb-admin-notice" type="button" data-bb-admin-notice>Notice</button><div class="bb-admin-status"><small>Session</small><b>Admin verified</b></div></div><div class="bb-admin-ticker" data-bb-admin-ticker aria-live="polite"><span>LIVE MARKET DATA</span><b>Connecting to live quotes…</b></div>';
 const frame=document.createElement("div");frame.className="bb-admin-frame";
 const side=document.createElement("aside");side.className="bb-admin-sidebar";
 side.innerHTML='<div class="bb-admin-live"><b>SUPER ADMIN DESK</b><small><i></i> AUTHENTICATED WORKSPACE</small></div><div class="bb-admin-nav-label">Operations &amp; Compliance</div><nav class="bb-admin-nav" aria-label="Admin sections"></nav><div class="bb-admin-foot"><b>PLATFORM HEALTH</b>BiQuote live market feed · status shown in ticker strip<br>Manual payout processing · audited through Finance & Treasury</div>';
 const nav=side.querySelector("nav");
 const workspace=document.createElement("main");workspace.className="bb-admin-workspace";
 const pagehead=document.createElement("div");pagehead.className="bb-admin-pagehead";pagehead.innerHTML='<div><small>BIGBULLS GLOBAL / BACK-OFFICE</small><h2>Operations Overview</h2></div><div class="bb-admin-head-actions"><button type="button" data-bb-sidebar-toggle aria-expanded="true">Collapse menu</button><span class="admin-secure">● ADMIN ROLE VERIFIED</span></div>';
 workspace.append(pagehead);
 const panes=new Map();GROUPS.forEach(g=>{const pane=document.createElement("section");pane.className="bb-admin-pane";pane.dataset.pane=g.id;workspace.append(pane);panes.set(g.id,pane);
 const btn=document.createElement("button");btn.type="button";btn.dataset.bbTab=g.id;btn.innerHTML='<span>'+g.icon+'</span>'+g.label;btn.addEventListener("click",()=>activate(g.id));nav.append(btn);});
 // Native B-Book back-office. All financial writes are routed through the authenticated Edge Function.
 const bbookPane=panes.get("bbook");
 const overviewPane=panes.get("overview");
 const growthPane=panes.get("growth"),systemPane=panes.get("system");
 overviewPane.insertAdjacentHTML("afterbegin",'<section class="bb-admin-kpis" aria-label="Live operations KPIs"><article><small>REGISTERED CLIENTS</small><b data-kpi-clients>—</b><span>Live profile count</span></article><article><small>TRADING ACCOUNTS</small><b data-kpi-accounts>—</b><span>Live account count</span></article><article><small>PENDING PAYMENTS</small><b data-kpi-payments>—</b><span>Awaiting finance review</span></article><article><small>PENDING KYC</small><b data-kpi-kyc>—</b><span>Awaiting verification</span></article></section>');
 async function refreshOverviewKpis(){const c=window.__bbSupabaseClient||window.bigbullsSupabase;if(!c)return;const specs=[["profiles","data-kpi-clients",null],["trading_accounts","data-kpi-accounts",null],["wallet_transactions","data-kpi-payments",["pending","otp_pending","processing"]],["kyc_submissions","data-kpi-kyc",["pending"]]];await Promise.all(specs.map(async([table,selector,statuses])=>{let q=c.from(table).select("id",{count:"exact",head:true});if(statuses)q=q.in("status",statuses);const r=await q;const el=overviewPane.querySelector("["+selector+"]");if(el)el.textContent=r.error?"Unavailable":Number(r.count||0).toLocaleString();}));}
 async function refreshPlatformControls(){const c=bbookClient(),host=systemPane.querySelector("[data-bb-platform-risk-grid]");if(!c||!host)return;host.textContent="Refreshing production execution settings…";const r=await c.rpc("bb_bbook_admin_status");if(r.error||r.data?.error){host.textContent="Execution settings unavailable: "+(r.error?.message||r.data?.error||"Unknown error");return;}const x=r.data?.execution||{};const rows=[["Demo execution",x.demo_execution_enabled],["Live execution",x.live_execution_enabled],["Global halt",x.global_halt],["Paper execution",x.paper_execution_enabled],["AI auto execution",x.ai_auto_execution_enabled],["Max risk / trade",x.max_risk_per_trade_pct==null?null:x.max_risk_per_trade_pct+"%"],["Max daily loss",x.max_daily_loss_pct==null?null:x.max_daily_loss_pct+"%"],["Max aggregate risk",x.max_aggregate_risk_pct==null?null:x.max_aggregate_risk_pct+"%"],["Max open positions",x.max_open_positions],["Max leverage",x.max_leverage],["Halt reason",x.halt_reason||"—"]];host.innerHTML=rows.map(([label,value])=>'<article><small>'+bbookEsc(label)+'</small><b>'+bbookEsc(value===true?"Enabled":value===false?"Disabled":value==null?"—":String(value))+'</b></article>').join("");}
 systemPane.insertAdjacentHTML("afterbegin",'<section class="client-panel bb-platform-risk-panel"><header style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><h3>Live Platform &amp; Risk Controls</h3><p>Read-only values from the production execution settings row. Changes are made through the secured B-Book control workflow.</p></div><button type="button" data-bb-platform-refresh class="portal-secondary">Refresh live settings</button></header><div data-bb-platform-risk-grid class="bb-platform-risk-grid"><span>Loading production execution settings…</span></div></section>');


 growthPane.innerHTML='<section class="client-panel"><div class="bb-bbook-head"><div><small>BIGBULLS BRAND OPERATIONS</small><h3>Growth Assets &amp; Social Media</h3><p>Upload approved creative assets to the private admin workflow and obtain a public media URL for Metricool.</p></div></div><form data-bb-growth-upload><label>Creative image (PNG, JPG or WEBP)<input name="asset" type="file" accept="image/png,image/jpeg,image/webp" required></label><button type="submit" class="portal-primary">Upload to Growth Assets</button><p class="notice" data-bb-growth-status>Only verified administrators can upload. Files are stored in the bb-growth-assets bucket.</p><label>Public asset URL<input data-bb-growth-url type="url" readonly placeholder="Upload an image to generate its URL"></label><button type="button" class="copy-wallet" data-bb-growth-copy disabled>Copy public URL</button></form></section>';
 const growthForm=growthPane.querySelector("[data-bb-growth-upload]");
 growthForm.addEventListener("submit",async e=>{
   e.preventDefault();
   const file=growthForm.elements.asset.files?.[0],button=growthForm.querySelector('button[type="submit"]'),status=growthForm.querySelector("[data-bb-growth-status]"),urlField=growthPane.querySelector("[data-bb-growth-url]"),copy=growthPane.querySelector("[data-bb-growth-copy]");
   if(!file)return;
   if(!["image/png","image/jpeg","image/webp"].includes(file.type)){status.textContent="Unsupported file type. Choose PNG, JPG or WEBP.";return;}
   if(file.size>8*1024*1024){status.textContent="Image is larger than 8 MB. Compress it and try again.";return;}
   const client=window.__bbSupabaseClient||window.bigbullsSupabase;
   if(!client?.functions?.invoke){status.textContent="Secure Supabase connection unavailable. Nothing was uploaded.";return;}
   button.disabled=true;copy.disabled=true;urlField.value="";status.textContent="Uploading securely to Growth Assets…";
   try{
     const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>{const value=String(reader.result||"");resolve(value.slice(value.indexOf(",")+1));};reader.onerror=()=>reject(new Error("Could not read the selected image."));reader.readAsDataURL(file);});
     const result=await client.functions.invoke("admin-growth-asset-upload",{body:{filename:file.name,contentType:file.type,base64}});
     if(result.error)throw new Error(result.error.message||"Upload request failed.");
     const data=result.data||{},publicUrl=data.publicUrl||data.public_url||data.url;
     if(!publicUrl)throw new Error(data.error||"Upload response did not include a public URL.");
     urlField.value=publicUrl;copy.disabled=false;status.textContent="Upload complete. Copy this URL into Metricool when creating the post.";
   }catch(err){status.textContent="Upload not completed: "+(err?.message||"Unknown error")+". No success was reported.";}
   finally{button.disabled=false;}
 });
 growthPane.querySelector("[data-bb-growth-copy]").addEventListener("click",async()=>{
   const value=growthPane.querySelector("[data-bb-growth-url]").value;if(!value)return;
   try{await navigator.clipboard.writeText(value);growthPane.querySelector("[data-bb-growth-status]").textContent="Public asset URL copied.";}
   catch(_){growthPane.querySelector("[data-bb-growth-status]").textContent="Copy was blocked by this browser. Select and copy the URL manually.";}
 });

 bbookPane.innerHTML='<section class="bb-bbook-admin"><div class="bb-bbook-head"><div><small>IN-HOUSE MARKET MAKER</small><h3>B-Book Liquidity &amp; Execution Control</h3><p>REAL account counterparty ledger, liquidity reserve, spread controls and open exposure.</p></div><button type="button" data-bb-bbook-refresh>Refresh</button><button type="button" data-bb-bbook-worker-toggle>Pause risk worker</button><button type="button" data-bb-bbook-worker-run>Run Risk Worker Now</button></div><p class="notice" data-bb-bbook-worker-note>Server-side risk monitoring runs independently of an open client terminal.</p><form data-bb-bbook-halt-form class="client-panel" style="display:flex;gap:12px;align-items:end;flex-wrap:wrap"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="enabled"> Global execution halt</label><label style="flex:1;min-width:220px">Audit reason<input name="reason" minlength="8" maxlength="250" placeholder="Reason required to activate emergency halt"></label><button type="submit" class="portal-primary">Apply global halt</button><span data-bb-bbook-halt-status class="notice">Global halt status loads from execution settings.</span></form><div class="bb-bbook-stats" data-bb-bbook-stats><div>Loading B-Book state…</div></div><div class="bb-bbook-grid"><section class="client-panel"><h3>Master B-Book Book Capital</h3><p class="notice">The opening balance is a configured internal book-capital ledger, not independently verified cash reserves. Only record capital movements backed by verified funding or payout references.</p><form data-bb-bbook-capital><label>Action<select name="direction"><option value="DEPOSIT">Record verified capital inflow</option><option value="WITHDRAWAL">Record capital withdrawal</option></select></label><label>Amount (USD)<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Audit note<input name="note" maxlength="250" placeholder="Settled funding reference / bank proof ID" required></label><button type="submit" class="portal-primary">Record capital movement</button><p data-bb-bbook-capital-status class="notice">Only record capital already received and independently verified. Movements are audit logged; reserved payouts cannot be withdrawn.</p></form></section><section class="client-panel"><h3>Spread, Leverage &amp; Risk Controls</h3><form data-bb-bbook-settings><div class="bb-bbook-formgrid"><label>Default leverage<input name="default_leverage" type="number" min="1" max="500" step="1"></label><label>Maximum leverage<input name="max_leverage" type="number" min="1" max="1000" step="1"></label><label>FX spread (bps)<input name="FX" type="number" min="0" max="100" step=".1"></label><label>Gold spread (bps)<input name="XAUUSD" type="number" min="0" max="100" step=".1"></label><label>Crypto spread (bps)<input name="CRYPTO" type="number" min="0" max="100" step=".1"></label><label>Margin call level (%)<input name="margin_call_level_pct" type="number" min="50" max="1000"></label><label>Stop-out level (%)<input name="stop_out_level_pct" type="number" min="0" max="100" step="0.1"></label></div><button type="submit" class="portal-primary">Save dealing controls</button><p data-bb-bbook-settings-status class="notice">Execution status is synced from live B-Book settings. Risk, margin and liquidity controls remain enforced.</p></form><button type="button" data-bb-bbook-enable class="bb-bbook-enable">Enable REAL B-Book</button></section></div><section class="client-panel"><div class="bb-bbook-head"><h3>Live Open Positions &amp; House Exposure</h3><span data-bb-bbook-exposure>—</span></div><div class="bb-bbook-tablewrap"><table><thead><tr><th>Account</th><th>Symbol</th><th>Side</th><th>Lots</th><th>Entry</th><th>Margin</th><th>Floating P/L</th><th>Opened</th></tr></thead><tbody data-bb-bbook-positions><tr><td colspan="8">Loading positions…</td></tr></tbody></table></div></section><section class="client-panel"><h3>Liquidity Audit Ledger</h3><div class="bb-bbook-tablewrap"><table><thead><tr><th>Time</th><th>Type</th><th>Direction</th><th>Amount</th><th>Balance After</th><th>Note</th></tr></thead><tbody data-bb-bbook-ledger><tr><td colspan="6">Loading ledger…</td></tr></tbody></table></div></section><section class="client-panel"><h3>Risk Worker Activity Log</h3><div class="bb-bbook-tablewrap"><table><thead><tr><th>Time</th><th>Action</th><th>Admin ID</th><th>Activity</th></tr></thead><tbody data-bb-bbook-risk-log><tr><td colspan="4">Loading risk activity…</td></tr></tbody></table></div></section></section>';
 const bbookClient=()=>window.__bbSupabaseClient||window.bigbullsSupabase||null;
 async function refreshAdminTicker(){const host=document.querySelector("[data-bb-admin-ticker]");const client=bbookClient();if(!host||!client?.functions)return;const r=await client.functions.invoke("market-data",{body:{action:"quotes",symbols:["EUR/USD","GBP/USD","USD/JPY","XAU/USD","NDX","BTCUSDT"]}});if(r.error||r.data?.error){host.innerHTML="<span>LIVE MARKET DATA</span><b>Quote feed unavailable</b>";return;}const rows=(r.data?.quotes||[]).filter(q=>q.available===true&&Number(q.close)>0);host.innerHTML="<span>LIVE MARKET DATA · BIQUOTE</span>"+(rows.length?rows.map(q=>"<b>"+bbookEsc(q.symbol)+" <i>"+Number(q.close).toLocaleString(undefined,{maximumFractionDigits:6})+"</i></b>").join(""):"<b>No live quotes returned</b>");}
 const bbookEsc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const bbookMoney=v=>"$"+Number(v||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
 async function refreshBbook(){
   if(bbookPane.dataset.refreshing==="1")return;
   bbookPane.dataset.refreshing="1";
   const client=bbookClient(),stats=bbookPane.querySelector("[data-bb-bbook-stats]");
   if(!client?.rpc){if(stats)stats.textContent="Secure Supabase database client unavailable.";bbookPane.dataset.refreshing="0";return;}
   const refresh=bbookPane.querySelector("[data-bb-bbook-refresh]");if(refresh)refresh.disabled=true;
   try{
     const result=await client.rpc("bb_bbook_admin_status");
     if(result.error||result.data?.error)throw new Error(result.data?.error||result.error?.message||"B-Book database status unavailable.");
     const d=result.data||{},pool=d.pool||{},m=d.metrics||{},cfg=d.settings||{},execution=d.execution||{};
     const capital=Number(pool.capital_balance||0),reserved=Number(pool.reserved_payout||0);
     const worker=d.worker||{};bbookPane.dataset.workerEnabled=String(worker.enabled===true);stats.innerHTML='<div><small>MASTER BOOK CAPITAL</small><b>'+bbookMoney(capital)+'</b></div><div><small>RESERVED PAYOUT</small><b>'+bbookMoney(reserved)+'</b></div><div><small>AVAILABLE BOOK CAPITAL</small><b>'+bbookMoney(capital-reserved)+'</b></div><div><small>OPEN POSITIONS</small><b>'+Number(m.open_positions||0)+'</b></div><div><small>GROSS EXPOSURE</small><b>'+bbookMoney(m.gross_exposure)+'</b></div><div><small>HOUSE FLOATING P/L</small><b>'+bbookMoney(m.house_net_pnl)+'</b></div><div><small>CLIENT PROFIT SETTLED</small><b>'+bbookMoney(pool.total_client_profit)+'</b></div><div><small>CLIENT LOSS SETTLED</small><b>'+bbookMoney(pool.total_client_loss)+'</b></div><div><small>SERVER RISK WORKER</small><b>'+(worker.enabled?'ACTIVE':'PAUSED')+'</b></div><div><small>POSITIONS PROCESSED</small><b>'+Number(worker.last_processed||0)+'</b></div><div><small>AUTO-CLOSES</small><b>'+Number(worker.last_closed||0)+'</b></div><div><small>MARGIN-CALL ACCOUNTS</small><b>'+(worker.margin_call_accounts||[]).length+'</b></div>';
     const root=bbookPane.closest("#"+ROOT_ID);
     const engineStatus=root?.querySelector("[data-bb-bbook-engine-status]");
     const poolStatus=root?.querySelector("[data-bb-bbook-pool-status]");
     if(engineStatus)engineStatus.textContent=execution.global_halt?"GLOBAL HALT":(cfg.enabled?"ENABLED":"LOCKED");
     const haltForm=bbookPane.querySelector("[data-bb-bbook-halt-form]"),haltStatus=bbookPane.querySelector("[data-bb-bbook-halt-status]");if(haltForm){haltForm.elements.enabled.checked=execution.global_halt===true;if(haltStatus)haltStatus.textContent=execution.global_halt?"GLOBAL HALT ACTIVE · "+(execution.halt_reason||"No reason recorded"):"Global execution is not halted.";}
     const workerButton=bbookPane.querySelector("[data-bb-bbook-worker-toggle]"),workerNote=bbookPane.querySelector("[data-bb-bbook-worker-note]"),runButton=bbookPane.querySelector("[data-bb-bbook-worker-run]");
     if(workerButton)workerButton.textContent=worker.enabled?"Pause risk worker":"Resume risk worker";
     if(runButton){runButton.disabled=worker.enabled!==true;runButton.title=worker.enabled?"Run the live server-side margin and stop-out scan now":"Resume the risk worker before requesting a manual scan";}
     if(workerNote)workerNote.textContent="Server-side risk monitoring runs every minute, independently of an open client terminal. Last run: "+(worker.last_run_at?new Date(worker.last_run_at).toLocaleString():"Waiting for first run")+(worker.last_error?" · Last error: "+worker.last_error:"")+". Price references are indicative; no external liquidity provider is used.";
     if(poolStatus)poolStatus.textContent=bbookMoney(capital);
     await refreshAdminTicker();
 refreshPlatformControls();
 systemPane.querySelector("[data-bb-platform-refresh]")?.addEventListener("click",refreshPlatformControls);
     const exposure=bbookPane.querySelector("[data-bb-bbook-exposure]");if(exposure)exposure.textContent="Gross "+bbookMoney(m.gross_exposure)+" · House net "+bbookMoney(m.house_net_pnl);
     const pos=bbookPane.querySelector("[data-bb-bbook-positions]");
     pos.innerHTML=(d.positions||[]).length?(d.positions||[]).map(p=>'<tr><td>#'+bbookEsc(p.trading_accounts?.account_number||p.account_id)+'</td><td>'+bbookEsc(p.symbol)+'</td><td>'+bbookEsc(p.side)+'</td><td>'+Number(p.quantity||0).toFixed(2)+'</td><td>'+Number(p.entry_price||0).toFixed(5)+'</td><td>'+bbookMoney(p.margin_used)+'</td><td>'+bbookMoney(p.floating_pnl)+'</td><td>'+bbookEsc(new Date(p.opened_at).toLocaleString())+'</td></tr>').join(""):'<tr><td colspan="8">No open B-Book positions.</td></tr>';
     const ledger=bbookPane.querySelector("[data-bb-bbook-ledger]");
     ledger.innerHTML=(d.ledger||[]).length?(d.ledger||[]).map(x=>'<tr><td>'+bbookEsc(new Date(x.created_at).toLocaleString())+'</td><td>'+bbookEsc(x.entry_type)+'</td><td>'+bbookEsc(x.direction)+'</td><td>'+bbookMoney(x.amount)+'</td><td>'+bbookMoney(x.balance_after)+'</td><td>'+bbookEsc(x.note||"—")+'</td></tr>').join(""):'<tr><td colspan="6">No liquidity ledger entries yet.</td></tr>';
     const riskLog=bbookPane.querySelector("[data-bb-bbook-risk-log]");
     if(riskLog){const logs=await client.from("admin_audit_logs").select("created_at,action,actor_user_id,details").eq("action","BBOOK_RISK_WORKER_MANUAL_RUN").order("created_at",{ascending:false}).limit(20);if(logs.error){riskLog.innerHTML='<tr><td colspan="4">Risk activity log unavailable: '+bbookEsc(logs.error.message)+'</td></tr>';}else{riskLog.innerHTML=(logs.data||[]).length?logs.data.map(x=>'<tr><td>'+bbookEsc(new Date(x.created_at).toLocaleString())+'</td><td>'+bbookEsc(x.action)+'</td><td>'+bbookEsc(x.actor_user_id||"System")+'</td><td>'+bbookEsc((x.details?.processed||0)+" processed · "+(x.details?.closed||0)+" closed · "+(x.details?.margin_call_accounts||0)+" margin calls · "+(x.details?.errors||0)+" errors")+'</td></tr>').join(""):'<tr><td colspan="4">No manual risk scans recorded.</td></tr>';}}
     const form=bbookPane.querySelector("[data-bb-bbook-settings]");
     if(form&&!form.dataset.loaded){form.elements.default_leverage.value=cfg.default_leverage??"";form.elements.max_leverage.value=cfg.max_leverage??"";form.elements.FX.value=cfg.spread_bps?.FX??"";form.elements.XAUUSD.value=cfg.spread_bps?.XAUUSD??"";form.elements.CRYPTO.value=cfg.spread_bps?.CRYPTO??"";form.elements.margin_call_level_pct.value=cfg.margin_call_level_pct??"";form.elements.stop_out_level_pct.value=cfg.stop_out_level_pct??"";form.dataset.loaded="1";}
   }catch(e){if(stats)stats.textContent="B-Book load failed: "+(e?.message||"Unknown error");const root=bbookPane.closest("#"+ROOT_ID);const engine=root?.querySelector("[data-bb-bbook-engine-status]"),poolStatus=root?.querySelector("[data-bb-bbook-pool-status]");if(engine)engine.textContent="UNAVAILABLE";if(poolStatus)poolStatus.textContent="UNAVAILABLE";}
   finally{if(refresh)refresh.disabled=false;bbookPane.dataset.refreshing="0";}
 }
 bbookPane.querySelector("[data-bb-bbook-refresh]").addEventListener("click",refreshBbook);
 bbookPane.querySelector("[data-bb-bbook-worker-run]").addEventListener("click",async()=>{const button=bbookPane.querySelector("[data-bb-bbook-worker-run]"),note=bbookPane.querySelector("[data-bb-bbook-worker-note]");button.disabled=true;button.textContent="Running live risk scan…";if(note)note.textContent="Calling the secured server-side risk worker. Live positions and margin levels are being evaluated.";try{const result=await bbookClient().functions.invoke("admin-run-risk-worker",{body:{}});if(result.error)throw result.error;if(result.data?.error||result.data?.success!==true)throw new Error(result.data?.error||"Risk worker did not confirm completion.");const w=result.data.worker||{};if(note)note.textContent="Manual risk scan completed · "+Number(w.processed||0)+" processed · "+Number(w.closed||0)+" closed · "+Number(w.margin_call_accounts||0)+" margin-call accounts · "+Number(w.errors||0)+" worker errors.";await refreshBbook();}catch(err){if(note)note.textContent="Manual risk scan failed: "+(err?.message||"Unknown error");}finally{button.disabled=false;button.textContent="Run Risk Worker Now";}});
 bbookPane.querySelector("[data-bb-bbook-halt-form]").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,button=f.querySelector("button[type=submit]"),status=f.querySelector("[data-bb-bbook-halt-status]"),enabled=f.elements.enabled.checked,reason=String(f.elements.reason.value||"").trim();if(enabled&&reason.length<8){status.textContent="Enter an emergency halt reason of at least 8 characters.";return;}button.disabled=true;status.textContent="Applying global execution control…";try{const result=await bbookClient().rpc("bb_bbook_admin_control",{p_action:"global_halt",p_payload:{enabled,reason}});if(result.error||result.data?.error)throw new Error(result.data?.error||result.error?.message||"Global halt update failed");status.textContent=enabled?"GLOBAL HALT ACTIVATED. New execution is blocked.":"Global halt released.";await refreshBbook();}catch(err){status.textContent="Global halt unchanged: "+(err?.message||"Unknown error");await refreshBbook();}finally{button.disabled=false;}});
 bbookPane.querySelector("[data-bb-bbook-worker-toggle]").addEventListener("click",async()=>{
   const button=bbookPane.querySelector("[data-bb-bbook-worker-toggle]"),note=bbookPane.querySelector("[data-bb-bbook-worker-note]"),enabled=bbookPane.dataset.workerEnabled!=="true";
   button.disabled=true;if(note)note.textContent=enabled?"Enabling server-side risk monitoring…":"Pausing server-side risk monitoring…";
   try{const result=await bbookClient().rpc("bb_bbook_admin_control",{p_action:"worker_toggle",p_payload:{enabled}});
     if(result.error||result.data?.error)throw new Error(result.data?.error||result.error?.message||"Worker setting update failed.");
     await refreshBbook();
   }catch(err){if(note)note.textContent="Worker setting not changed: "+(err?.message||"Unknown error");}
   finally{button.disabled=false;}
 });
 bbookPane.querySelector("[data-bb-bbook-capital]").addEventListener("submit",async e=>{
   e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),status=form.querySelector("[data-bb-bbook-capital-status]"),client=bbookClient();
   button.disabled=true;status.textContent="Submitting audited liquidity movement…";
   try{const result=await client.rpc("bb_bbook_admin_control",{p_action:"adjust_liquidity",p_payload:{direction:form.elements.direction.value,amount:Number(form.elements.amount.value),note:form.elements.note.value}});
     if(result.error||result.data?.error)throw new Error(result.data?.error||result.error?.message||"Capital adjustment failed.");
     status.textContent="Liquidity capital movement recorded successfully.";form.reset();await refreshBbook();
   }catch(err){status.textContent="Not completed: "+(err?.message||"Unknown error");}
   finally{button.disabled=false;}
 });
 bbookPane.querySelector("[data-bb-bbook-settings]").addEventListener("submit",async e=>{
   e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),status=form.querySelector("[data-bb-bbook-settings-status]"),client=bbookClient();
   button.disabled=true;status.textContent="Saving dealing controls…";
   try{const result=await client.rpc("bb_bbook_admin_control",{p_action:"update_settings",p_payload:{default_leverage:Number(form.elements.default_leverage.value),max_leverage:Number(form.elements.max_leverage.value),spread_bps:{FX:Number(form.elements.FX.value),XAUUSD:Number(form.elements.XAUUSD.value),CRYPTO:Number(form.elements.CRYPTO.value)},margin_call_level_pct:Number(form.elements.margin_call_level_pct.value),stop_out_level_pct:Number(form.elements.stop_out_level_pct.value)}});
     if(result.error||result.data?.error)throw new Error(result.data?.error||result.error?.message||"Settings update failed.");
     status.textContent="Dealing settings saved.";await refreshBbook();
   }catch(err){status.textContent="Not saved: "+(err?.message||"Unknown error");}
   finally{button.disabled=false;}
 });
 function startBbookRealtime(){
   const client=bbookClient();if(!client?.channel||bbookRealtimeChannel)return;
   const channel=client.channel("bb-bbook-admin-live")
    .on("postgres_changes",{event:"*",schema:"public",table:"bb_bbook_positions"},()=>refreshBbook())
    .on("postgres_changes",{event:"*",schema:"public",table:"bb_bbook_liquidity_pool"},()=>refreshBbook())
    .on("postgres_changes",{event:"*",schema:"public",table:"bb_bbook_liquidity_ledger"},()=>refreshBbook())
    .on("postgres_changes",{event:"*",schema:"public",table:"profiles"},()=>refreshOverviewKpis())
    .on("postgres_changes",{event:"*",schema:"public",table:"trading_accounts"},()=>refreshOverviewKpis())
    .on("postgres_changes",{event:"*",schema:"public",table:"wallet_transactions"},()=>refreshOverviewKpis())
    .on("postgres_changes",{event:"*",schema:"public",table:"kyc_submissions"},()=>refreshOverviewKpis())
   bbookRealtimeChannel=channel;
   channel.subscribe(status=>{
     if(["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(status)){
       if(bbookRealtimeChannel===channel)bbookRealtimeChannel=null;
       if(document.getElementById(ROOT_ID)&&!bbookRealtimeRetry){
         bbookRealtimeRetry=window.setTimeout(()=>{bbookRealtimeRetry=null;startBbookRealtime();},5000);
       }
     }
   });
 }
 startBbookRealtime();
 bbookPane.querySelector("[data-bb-bbook-enable]").addEventListener("click",async()=>{
   const button=bbookPane.querySelector("[data-bb-bbook-enable]"),status=bbookPane.querySelector("[data-bb-bbook-settings-status]");
   button.disabled=true;status.textContent="Checking regulatory, liquidity, settlement and reconciliation readiness…";
   try{const result=await bbookClient().rpc("bb_bbook_admin_control",{p_action:"update_settings",p_payload:{enabled:true}});
     if(result.error||result.data?.error)throw new Error(result.data?.error||result.error?.message||"B-Book enable was rejected.");
     status.textContent="REAL B-Book enabled.";await refreshBbook();
   }catch(err){status.textContent="REAL execution remains locked: "+(err?.message||"Readiness checks incomplete.");}
   finally{button.disabled=false;}
 });

 // Keep each original node and its event handlers intact; only move it into its tab pane.
 let currentGroup="overview";
 original.forEach(node=>{
   const label=labelFor(node);
   if(node.classList.contains("admin-section-heading"))currentGroup=chooseGroup(label);
   const pane=panes.get(currentGroup)||panes.get("overview");
   pane.appendChild(node);
 });
 frame.append(side,workspace);root.append(top,frame);
 page.replaceChildren(root);
 const sidebarToggle=pagehead.querySelector("[data-bb-sidebar-toggle]");sidebarToggle?.addEventListener("click",()=>{const collapsed=root.classList.toggle("bb-sidebar-collapsed");sidebarToggle.textContent=collapsed?"Expand menu":"Collapse menu";sidebarToggle.setAttribute("aria-expanded",String(!collapsed));});
 refreshOverviewKpis();

 function activate(id){
  panes.forEach((p,k)=>p.classList.toggle("is-active",k===id));
  nav.querySelectorAll("button").forEach(b=>b.setAttribute("aria-current",String(b.dataset.bbTab===id)));
  const group=GROUPS.find(g=>g.id===id);pagehead.querySelector("h2").textContent=group?.label||"Operations Overview";
  if(id==="bbook")refreshBbook();
 }
 activate("overview");
 refreshBbook();
 if(bbookRefreshInterval)window.clearInterval(bbookRefreshInterval);
 bbookRefreshInterval=window.setInterval(()=>{if(document.getElementById(ROOT_ID))refreshBbook();},30000);
 top.querySelector("[data-bb-admin-notice]").addEventListener("click",()=>{
   const existing=document.getElementById("bb-admin-notice-dialog");if(existing){existing.remove();return;}
   const d=document.createElement("section");d.id="bb-admin-notice-dialog";d.className="client-panel";d.style.marginTop="12px";
   d.innerHTML='<h3>Client Notice Broadcast</h3><p>Send an announcement to registered client accounts. Each recipient receives an item in their in-app Notification Centre. This action is recorded in the Admin Audit Log.</p><form id="bb-admin-broadcast-form" class="client-form"><label>Notice title<input name="title" required minlength="3" maxlength="120" placeholder="Platform maintenance update"></label><label>Message<textarea name="message" required minlength="3" maxlength="2000" rows="4" placeholder="Write the client announcement…"></textarea></label><div data-bb-broadcast-status class="notice">Review the message before sending. Broadcasts cannot be recalled.</div><button type="submit" class="portal-primary">Send to all registered clients</button><button type="button" class="copy-wallet" data-close-bb-notice>Cancel</button></form>';
   root.insertBefore(d,frame);
   d.querySelector("[data-close-bb-notice]").addEventListener("click",()=>d.remove());
   d.querySelector("form").addEventListener("submit",async e=>{
     e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),status=form.querySelector("[data-bb-broadcast-status]");
     const title=String(form.elements.title.value||"").trim(),message=String(form.elements.message.value||"").trim();
     if(!title||!message)return;
     const client=window.__bbSupabaseClient;if(!client){status.textContent="Secure database connection unavailable. Nothing was sent.";return;}
     button.disabled=true;status.textContent="Sending announcement securely…";
     try{const result=await client.rpc("admin_broadcast_client_notice",{p_title:title,p_message:message});
       if(result.error)throw result.error;
       status.textContent="Sent successfully to "+Number(result.data||0).toLocaleString()+" registered client accounts. Audit record created.";
       form.reset();button.textContent="Broadcast sent";button.disabled=true;
     }catch(err){status.textContent="Broadcast failed: "+(err?.message||"Unknown error")+". No success was reported.";button.disabled=false;}
   });
 });
}
const observer=new MutationObserver(()=>{
 if(!document.getElementById(ROOT_ID)){
  document.body.classList.remove("bb-admin-active");
  if(bbookRealtimeChannel){const c=window.__bbSupabaseClient;if(c?.removeChannel)c.removeChannel(bbookRealtimeChannel);bbookRealtimeChannel=null;}
  if(bbookRefreshInterval){window.clearInterval(bbookRefreshInterval);bbookRefreshInterval=null;}
  if(tickerRefreshInterval){window.clearInterval(tickerRefreshInterval);tickerRefreshInterval=null;}
  if(bbookRealtimeRetry){window.clearTimeout(bbookRealtimeRetry);bbookRealtimeRetry=null;}
 }
 if(document.getElementById("client-page")&&!document.getElementById(ROOT_ID))decorate();
});
observer.observe(document.documentElement,{childList:true,subtree:true});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",decorate);else decorate();
})();