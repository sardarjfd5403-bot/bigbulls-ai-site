import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
import nodemailer from "npm:nodemailer@6.9.16";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-registration-email-secret","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(b:unknown,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const esc=(v:unknown)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"POST required"},405);
 const url=Deno.env.get("SUPABASE_URL"), sk=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||Deno.env.get("SUPABASE_SECRET_KEY");
 const secret=Deno.env.get("PUSH_DISPATCH_SECRET");
 const smtpHost=Deno.env.get("SMTP_HOST")||"smtp.gmail.com";
 const smtpPort=Number(Deno.env.get("SMTP_PORT")||"465");
 const smtpUser=Deno.env.get("SMTP_USER");
 const smtpPass=Deno.env.get("SMTP_APP_PASSWORD");
 const from=Deno.env.get("SMTP_FROM_EMAIL")||smtpUser;
 const fromName=Deno.env.get("SMTP_FROM_NAME")||"BIGBULLS MARKET";
 if(!url||!sk||!secret)return json({error:"Missing Supabase dispatch configuration."},503);
 if(!smtpUser||!smtpPass||!from||![465,587].includes(smtpPort))return json({error:"SMTP configuration is incomplete. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_APP_PASSWORD and SMTP_FROM_EMAIL."},503);
 const transporter=nodemailer.createTransport({host:smtpHost,port:smtpPort,secure:smtpPort===465,auth:{user:smtpUser,pass:smtpPass},connectionTimeout:15000,greetingTimeout:15000,socketTimeout:20000});
 const db=createClient(url,sk,{auth:{persistSession:false,autoRefreshToken:false}});
 let ok=(req.headers.get("x-registration-email-secret")||"")===secret;
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
 if(!ok&&token){
  const {data,error}=await db.auth.getUser(token); if(error||!data.user)return json({error:"Invalid session"},401);
  const uc=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY")||sk,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:admin,error:ae}=await uc.rpc("is_bigbulls_admin"); ok=!ae&&admin===true;
 }
 if(!ok)return json({error:"Dispatch authentication required"},401);
 const {data:jobs,error}=await db.from("registration_email_outbox").select("id,email,client_name,attempts").in("status",["pending","failed"]).lt("attempts",5).order("created_at").limit(50);
 if(error)return json({error:error.message},500);
 let sent=0,failed=0,skipped=0;
 for(const j of jobs||[]){
  const {data:claim}=await db.from("registration_email_outbox").update({status:"processing",attempts:Number(j.attempts||0)+1,last_error:null}).eq("id",j.id).in("status",["pending","failed"]).select("id").maybeSingle();
  if(!claim){skipped++;continue;}
  const name=String(j.client_name||"Valued Client").slice(0,120), site="https://bigbullsglobalmarket.is-an.ai/";
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Welcome to BIGBULLS Global Market</title></head><body style="margin:0;padding:24px 10px;background:#f2f6fc;font-family:Arial,Helvetica,sans-serif;color:#172b4d"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e2eaf5;border-radius:18px;overflow:hidden"><tr><td style="padding:34px 24px;text-align:center;background:#0756c9"><img src="https://bigbullsglobalmarket.is-an.ai/icons/bigbulls-golden-bull.svg" width="76" height="76" alt="BIGBULLS Global Market" style="display:block;width:76px;height:76px;max-width:76px;margin:0 auto 12px;border:0;border-radius:16px"><div style="font-size:21px;font-weight:800;letter-spacing:1px;color:#4D91FF">BIGBULLS GLOBAL MARKET</div><div style="font-size:12px;letter-spacing:1px;color:#ffffff;margin-top:6px">TRADE BEYOND THE LIMITS</div><h1 style="margin:25px 0 5px;color:#fff;font-size:27px">Welcome aboard!</h1><p style="margin:0;color:#e5efff;font-size:14px">Your global trading journey starts here.</p></td></tr><tr><td style="padding:32px 30px 12px"><p style="font-size:15px;line-height:1.7;margin:0 0 16px">Dear <strong>${esc(name)}</strong>,</p><p style="font-size:14px;line-height:1.85;color:#475569;margin:0 0 16px">Thank you for registering with BIGBULLS Global Market. Your client profile has been created successfully.</p><p style="font-size:14px;line-height:1.85;color:#475569;margin:0 0 22px">Sign in to your secure client portal to review your profile, complete identity verification and explore the services available to you.</p><table role="presentation" cellspacing="0" cellpadding="0" align="center"><tr><td style="background:#0756c9;border-radius:9px"><a href="${site}" style="display:inline-block;padding:15px 28px;color:#fff;text-decoration:none;font-size:14px;font-weight:700">OPEN CLIENT PORTAL</a></td></tr></table><div style="margin:28px 0 0;padding:17px 18px;background:#f0f6ff;border:1px solid #d6e6ff;border-radius:12px"><div style="font-size:13px;font-weight:700;color:#174b91;margin-bottom:6px">A quick security reminder</div><div style="font-size:12px;line-height:1.7;color:#52657f">Keep your password private. BIGBULLS will never ask you to share your password or one-time security codes by email.</div></div><p style="font-size:14px;line-height:1.7;color:#475569;margin:25px 0 5px">We appreciate the opportunity to serve you.</p><p style="font-size:14px;line-height:1.7;color:#172b4d;margin:0"><strong>BIGBULLS Client Support Team</strong></p></td></tr><tr><td style="padding:24px;text-align:center;background:#0b1d3a"><div style="font-size:13px;font-weight:700;letter-spacing:1px;color:#fff">BIGBULLS GLOBAL MARKET</div><div style="font-size:11px;color:#c6d8f2;margin-top:8px">Trade Beyond the Limits</div><a href="${site}" style="display:inline-block;margin-top:10px;font-size:11px;color:#c6d8f2;text-decoration:underline">${site}</a><div style="font-size:10px;line-height:1.6;color:#9bb1d0;margin-top:14px">This is an automated account email. Please do not reply directly to this message.</div></td></tr></table></body></html>`;
  try{
   const info=await transporter.sendMail({from:{name:fromName,address:from},to:j.email,subject:"Welcome to BIGBULLS Global Market",text:"Thank you for registering with BIGBULLS Global Market. Sign in to your client portal to review your profile and complete identity verification.",html});
   await db.from("registration_email_outbox").update({status:"sent",sent_at:new Date().toISOString(),provider_message_id:info.messageId||null,last_error:null}).eq("id",j.id).eq("status","processing");sent++;
  }catch(e){await db.from("registration_email_outbox").update({status:"failed",last_error:(e instanceof Error?e.message:"SMTP delivery failed").slice(0,1000)}).eq("id",j.id).eq("status","processing");failed++;}
 }
 await transporter.close();
 return json({processed:(jobs||[]).length,sent,failed,skipped});
});