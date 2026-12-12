const API="https://zwgpvwxdofjidshsiaek.supabase.co/functions/v1/team-payment-api-v2",HOOK="https://zwgpvwxdofjidshsiaek.supabase.co/functions/v1/team-payment-provider-hook",BASE="https://zwgpvwxdofjidshsiaek.supabase.co",KEY="sb_publishable_ghdkoJZwwRIvKTsRJXr2xA_Jhfi9NS6",PARENT="https://raphysitruk-eng.github.io/ryoku-do-team-payments/parent.html",PORTAL="https://raphysitruk-eng.github.io/ryoku-do-team-payments/portal.html",THANKYOU="https://raphysitruk-eng.github.io/ryoku-do-team-payments/thank-you.html",ADMIN_URL="https://raphysitruk-eng.github.io/ryoku-do-team-payments/admin.html";const sb=window.supabase.createClient(BASE,KEY,{auth:{persistSession:true,storage:window.sessionStorage,detectSessionInUrl:false,autoRefreshToken:true}});let jwt="",mfaFactorId="",mfaMode="",items=[],people=[],students=[],currentStudentDetail=null,settingsCfg=null,shareRow=null,page=1,totalPages=1,totalRows=0,searchTimer=null,currentEdit=null,currentPay=null,bulkCreated=[];const $=x=>document.getElementById(x),money=a=>(Number(a||0)/100).toLocaleString("he-IL")+" ₪",esc=s=>String(s??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));const RL={draft:"טיוטה",sent:"נשלח",opened:"נפתח",payment_pending:"ממתין לתשלום",completed:"הושלם",expired:"פג תוקף",cancelled:"בוטל"},PL={not_started:"טרם התחיל",pending:"ממתין",active:"פעיל",failed:"נכשל",finished:"הסתיים",cancelled:"בוטל"};function paymentLabel(paymentStatus,requestStatus){if(paymentStatus==="not_started"&&requestStatus==="payment_pending")return "ממתין לאימות תשלום";return PL[paymentStatus]||paymentStatus||"—"};async function call(body){const requestJwt=jwt;const r=await fetch(API,{method:"POST",headers:{"content-type":"application/json",...(jwt?{"authorization":"Bearer "+jwt}:{})},body:JSON.stringify(body)}),x=await r.json().catch(()=>({}));if(!r.ok){if([401,403].includes(r.status)&&x.code==="UNAUTHORIZED"&&requestJwt===jwt)authorizationLost();throw Object.assign(new Error(x.code||"ERROR"),{code:x.code||"ERROR",field:x.field||null,status:r.status});}return x}async function hookCall(body){const requestJwt=jwt;const r=await fetch(HOOK,{method:"POST",headers:{"content-type":"application/json",...(jwt?{"authorization":"Bearer "+jwt}:{})},body:JSON.stringify(body)}),x=await r.json().catch(()=>({}));if(!r.ok){if([401,403].includes(r.status)&&x.code==="UNAUTHORIZED"&&requestJwt===jwt)authorizationLost();throw Object.assign(new Error(x.code||"ERROR"),{code:x.code,status:r.status});}return x}async function syncJwt(){const {data,error}=await sb.auth.getSession();if(error||!data.session){jwt="";return false}jwt=data.session.access_token;return true}
async function showMfaFlow(){
  const [{data:aal,error:ae},{data:factors,error:fe}]=await Promise.all([sb.auth.mfa.getAuthenticatorAssuranceLevel(),sb.auth.mfa.listFactors()]);
  if(ae)throw ae;if(fe)throw fe;
  if(aal.currentLevel==="aal2"){await syncJwt();await load();return}
  $("login").classList.add("hidden");$("mfaCard").classList.remove("hidden");$("mfaMsg").textContent="";$("mfaCode").value="";
  const verified=(factors.totp||[]).find(f=>f.status==="verified");
  if(verified){
    mfaMode="challenge";mfaFactorId=verified.id;$("mfaEnroll").classList.add("hidden");$("mfaChallenge").classList.remove("hidden");$("mfaBtn").textContent="אימות וכניסה";return;
  }
  const unverified=(factors.totp||[]).find(f=>f.status==="unverified");
  if(unverified){try{await sb.auth.mfa.unenroll({factorId:unverified.id})}catch{}}
  const {data:enroll,error}=await sb.auth.mfa.enroll({factorType:"totp",friendlyName:"Ryoku-Do Admin"});
  if(error)throw error;
  mfaMode="enroll";mfaFactorId=enroll.id;$("mfaQr").src=enroll.totp.qr_code;$("mfaSecret").value=enroll.totp.secret;$("mfaChallenge").classList.add("hidden");$("mfaEnroll").classList.remove("hidden");$("mfaBtn").textContent="הפעל MFA וכניסה";
}
$('loginForm').onsubmit=async e=>{e.preventDefault();const b=$('loginBtn');let authenticated=false;b.disabled=true;$('loginMsg').textContent='מאמתים פרטי כניסה…';try{const {data,error}=await sb.auth.signInWithPassword({email:$('identifier').value.trim(),password:$('password').value});if(error||!data.session)throw error||new Error('LOGIN_FAILED');authenticated=true;jwt=data.session.access_token;$('password').value='';$('loginMsg').textContent='';await showMfaFlow()}catch(e){if(authenticated)mfaConnectionError(e);else{jwt='';await sb.auth.signOut().catch(()=>{});$('loginMsg').textContent='הכניסה נכשלה. בדקו את האימייל והסיסמה ונסו שוב.'}}finally{b.disabled=false}};
$('mfaForm').onsubmit=async e=>{e.preventDefault();const code=$('mfaCode').value.replace(/\D/g,'');if(!/^\d{6}$/.test(code)){$('mfaMsg').textContent='יש להזין קוד בן 6 ספרות.';return}const b=$('mfaBtn');b.disabled=true;try{const ch=await sb.auth.mfa.challenge({factorId:mfaFactorId});if(ch.error)throw ch.error;const vr=await sb.auth.mfa.verify({factorId:mfaFactorId,challengeId:ch.data.id,code});if(vr.error)throw vr.error;const aal=await sb.auth.mfa.getAuthenticatorAssuranceLevel();if(aal.error||aal.data.currentLevel!=="aal2")throw aal.error||new Error('AAL2_REQUIRED');await syncJwt();$('mfaCard').classList.add('hidden');$('mfaMsg').textContent='';await load()}catch(e){$('mfaMsg').textContent='הקוד אינו תקין או שפג תוקפו. המתינו לקוד חדש באפליקציה ונסו שוב.'}finally{b.disabled=false}};$('mfaCancel').onclick=async()=>{await sb.auth.signOut();jwt='';mfaFactorId='';mfaMode='';$('mfaCard').classList.add('hidden');$('login').classList.remove('hidden')};
$('forgotBtn').onclick=async()=>{const email=$('identifier').value.trim();if(!email){$('loginMsg').textContent='יש להזין את אימייל המנהל לפני שליחת קישור איפוס.';return}$('forgotBtn').disabled=true;$('loginMsg').textContent='שולחים קישור איפוס סיסמה…';try{const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:ADMIN_URL});if(error)throw error;$('loginMsg').textContent='נשלח מייל לאיפוס הסיסמה. פתחו את ההודעה האחרונה ולחצו על הקישור.'}catch(e){$('loginMsg').textContent='לא ניתן לשלוח מייל איפוס כרגע: '+(e.message||'שגיאה')}finally{$('forgotBtn').disabled=false}};
$('resetForm').onsubmit=async e=>{e.preventDefault();const p1=$('newPassword').value,p2=$('newPassword2').value;if(p1!==p2){$('resetMsg').textContent='הסיסמאות אינן זהות.';return}if(p1.length<16){$('resetMsg').textContent='הסיסמה חייבת להכיל לפחות 16 תווים.';return}const b=$('resetBtn');b.disabled=true;try{const {error}=await sb.auth.updateUser({password:p1});if(error)throw error;await sb.auth.signOut();jwt='';$('resetMsg').textContent='הסיסמה עודכנה. יש להתחבר מחדש ולהשלים אימות דו־שלבי.';setTimeout(()=>{history.replaceState(null,'',location.pathname);$('resetCard').classList.add('hidden');$('login').classList.remove('hidden');$('newPassword').value='';$('newPassword2').value=''},800)}catch(e){$('resetMsg').textContent='לא ניתן לעדכן סיסמה: '+(e.message||'שגיאה')}finally{b.disabled=false}};
async function completeLogin(){const hp=new URLSearchParams(location.hash.slice(1)),access=hp.get('access_token'),refresh=hp.get('refresh_token'),type=hp.get('type'),err=hp.get('error_description')||hp.get('error');if(err){$('loginMsg').textContent='קישור האיפוס אינו תקין או פג תוקף. בקשו קישור חדש.';history.replaceState(null,'',location.pathname+location.search);return}if(access&&refresh&&type==='recovery'){const {error}=await sb.auth.setSession({access_token:access,refresh_token:refresh});history.replaceState(null,'',location.pathname+location.search);if(error){$('loginMsg').textContent='לא ניתן לפתוח את קישור האיפוס. בקשו קישור חדש.';return}$('login').classList.add('hidden');$('resetCard').classList.remove('hidden');return}const {data}=await sb.auth.getSession();if(data.session){jwt=data.session.access_token;try{await showMfaFlow()}catch(e){mfaConnectionError(e)}}}
function mfaConnectionError(error){
  if([401,403].includes(error?.status)){authorizationLost();return;}
  $("mfaCard").classList.add("hidden");$("login").classList.remove("hidden");$("loginRetry").classList.remove("hidden");
  $("loginMsg").textContent="לא ניתן להשלים כרגע את בדיקת האימות. החיבור נשמר, ואפשר לנסות שוב.";
}
let adminReady=false,adminLoadVersion=0,paymentLoadVersion=0,studentLoadVersion=0,providerLoadVersion=0,summaryLoadVersion=0,attentionLoadVersion=0;
const loadedAdminTabs=new Set(),adminTabJobs=new Map();
function authorizationLost(){
  adminReady=false;window.rdReset?.();jwt="";++adminLoadVersion;++paymentLoadVersion;++studentLoadVersion;++providerLoadVersion;++summaryLoadVersion;++attentionLoadVersion;
  ++studentDetailVersion;currentStudentDetail=null;++beltProgressPreviewVersion;clearTimeout(beltProgressPreviewTimer);
  $("studentModal").classList.add("hidden");$("openMatModal").close?.();$("gradeModal").close?.();$("loginMsg").textContent="אין הרשאת מנהל או שפג תוקף החיבור. התחברו מחדש.";
  $("login").classList.remove("hidden");$("app").classList.add("hidden");$("logout").classList.add("hidden");$("loginRetry").classList.add("hidden");
  loadedAdminTabs.clear();adminTabJobs.clear();
}
function renderSummary(summary){
  $("mAll").textContent=summary.all??0;$("mPending").textContent=summary.pending??0;$("mActive").textContent=summary.active??0;$("mMoney").textContent=money(summary.monthly_agorot||0);
  window.RyokuAdminUI?.updateSummary(summary);
}
async function loadSummary(){
  const version=++summaryLoadVersion;
  try{const x=await call({action:"admin_summary"});if(version!==summaryLoadVersion||!adminReady)return false;renderSummary(x.summary||{});return true;}
  catch(e){if(version===summaryLoadVersion&&adminReady)$("overviewUpdated").textContent="לא ניתן לעדכן כרגע את הסיכום. נסו לרענן.";return false;}
}
async function refreshOverview(){const results=await Promise.allSettled([loadSummary(),refreshAttention()]);return results.every(r=>r.status==="fulfilled"&&r.value===true);}
async function loadPayments(){
  if(!adminReady)return false;
  const version=++paymentLoadVersion;$("pageInfo").textContent="טוען בקשות…";$("prevPage").disabled=true;$("nextPage").disabled=true;
  try{
    const x=await call({action:"admin_list",page,page_size:50,search:$("search")?.value||""});
    if(version!==paymentLoadVersion||!adminReady)return false;
    items=x.requests||[];page=x.page||1;totalPages=x.total_pages||1;totalRows=x.total||0;render();return true;
  }catch(e){
    if(version!==paymentLoadVersion||!adminReady)return false;
    $("rows").innerHTML="<tr><td colspan='6'><p class='muted'>לא ניתן לטעון כרגע את הבקשות.</p><button id='paymentsRetry' class='btn soft' type='button'>ניסיון נוסף</button></td></tr>";
    $("pageInfo").textContent="טעינת הבקשות נכשלה";$("paymentsRetry").onclick=()=>loadPayments();return false;
  }
}
async function ensureAdminTab(key,{force=false}={}){
  if(!adminReady)return;
  if(!force&&loadedAdminTabs.has(key))return;
  if(!force&&adminTabJobs.has(key))return adminTabJobs.get(key);
  const loader={overview:refreshOverview,students:loadStudents,payments:loadPayments,grading:loadGradeExams,openmat:loadOpenMat,settings:loadProvider}[key];
  if(!loader)return;
  const epoch=adminLoadVersion,job=loader();adminTabJobs.set(key,job);
  try{const ok=await job;if(ok!==false&&adminReady&&epoch===adminLoadVersion)loadedAdminTabs.add(key);}
  finally{if(adminTabJobs.get(key)===job)adminTabJobs.delete(key);}
}
async function load(){
  const version=++adminLoadVersion;
  try{
    const sx=await call({action:"admin_settings"});
    if(version!==adminLoadVersion)return;
    settingsCfg=sx.settings||null;if(settingsCfg?.season_label)$("headerSeason").textContent="עונת "+settingsCfg.season_label;
    adminReady=true;$("login").classList.add("hidden");$("app").classList.remove("hidden");$("logout").classList.remove("hidden");$("loginRetry").classList.add("hidden");$("adminLoadMsg").textContent="";
  }catch(e){
    if(version!==adminLoadVersion)return;
    if(!adminReady){$("login").classList.remove("hidden");$("loginMsg").textContent="לא ניתן לטעון כרגע את המערכת. החיבור נשמר, ואפשר לנסות שוב.";$("loginRetry").classList.remove("hidden");return;}
    $("adminLoadMsg").textContent="לא ניתן לרענן כרגע את הגדרות המערכת. אפשר להמשיך לעבוד ולנסות שוב.";
  }
  loadedAdminTabs.clear();const active=window.RyokuAdminUI?.activeTab||"overview";
  await Promise.allSettled([refreshOverview(),...(active==="overview"?[]:[ensureAdminTab(active,{force:true})])]);
}
$("loginRetry").onclick=()=>showMfaFlow().catch(mfaConnectionError);$("adminRefresh").onclick=()=>load();
window.RyokuAdminUI?.onChange?.(key=>ensureAdminTab(key));
function render(summary=null){const list=items;$("rows").innerHTML=list.map(r=>{const pay=r.provider_cancellation_required?"<b>ביטול ספק ממתין</b><br><span class='muted'>"+esc(standingPaymentLabel(r))+" ב-Invoice4U</span>":esc(standingPaymentLabel(r));const cancelBtn=r.provider_cancellation_required?"<button class='btn soft' disabled>ממתין לביטול אצל הספק</button>":"<button class='btn danger' data-cancel='"+r.id+"'>ביטול במערכת</button>";return "<tr><td><b>"+esc(r.student_name)+"</b><br><span class='muted'>"+esc([r.branch,r.group_name].filter(Boolean).join(" • "))+"</span></td><td>"+esc(r.parent_name)+"<br><span class='muted'>"+esc(r.parent_phone)+"</span></td><td>"+money(r.amount_agorot)+"</td><td>"+esc(RL[r.request_status]||r.request_status)+"</td><td>"+pay+"</td><td><div class='request-actions'><button class='btn soft' data-details='"+r.id+"'>פרטים</button><details class='row-menu' name='request-actions'><summary>פעולות</summary><div class='actions'><button class='btn soft' data-link='"+r.id+"'>הפקת קישור חדש</button><button class='btn soft' data-edit='"+r.id+"'>עריכה</button><button class='btn soft' data-pay='"+r.id+"'>סטטוס תשלום</button>"+cancelBtn+"</div></details></div></td></tr>"}).join("")||"<tr><td colspan='6' class='muted'>"+($("search").value.trim()?"לא נמצאו בקשות שמתאימות לחיפוש.":"עדיין אין בקשות תשלום. אפשר ליצור בקשה חדשה.")+"</td></tr>";document.querySelectorAll("[data-details]").forEach(b=>b.onclick=()=>showDetail(b.dataset.details));document.querySelectorAll("[data-link]").forEach(b=>b.onclick=()=>makeLink(b.dataset.link));document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editReq(b.dataset.edit));document.querySelectorAll("[data-pay]").forEach(b=>b.onclick=()=>paymentStatus(b.dataset.pay));document.querySelectorAll("[data-cancel]").forEach(b=>b.onclick=()=>cancelReq(b.dataset.cancel));if(summary)renderSummary(summary);$("pageInfo").textContent="עמוד "+page+" מתוך "+totalPages+" · "+totalRows+" בקשות";$("prevPage").disabled=page<=1;$("nextPage").disabled=page>=totalPages;}function fdate(v){if(!v)return "—";try{return new Date(v).toLocaleString("he-IL")}catch{return esc(v)}}function yesno(v){return v===true?"כן":v===false?"לא":"—"}async function showDetail(id){$("detailBody").innerHTML="<p class='muted'>טוען פרטים…</p>";$("detailModal").classList.remove("hidden");const x=await call({action:"admin_detail",id});const r=x.request||{},co=x.consent||{},audit=x.audit||[],events=x.provider_events||[];$("detailBody").innerHTML="<div class='grid'><section><h3>חניך והורה</h3><p><b>חניך:</b> "+esc(r.student_name||"")+"<br><b>סניף:</b> "+esc([r.branch,r.group_name].filter(Boolean).join(" / "))+"<br><b>הורה:</b> "+esc(r.parent_name||"")+"<br><b>טלפון:</b> "+esc(r.parent_phone||"")+"<br><b>אימייל:</b> "+esc(r.parent_email||"")+"</p></section><section><h3>תשלום</h3><p><b>סכום:</b> "+money(r.amount_agorot)+"<br><b>בקשה:</b> "+esc(RL[r.request_status]||r.request_status)+"<br><b>תשלום:</b> "+esc(standingPaymentLabel(r))+"<br><b>מזהה הוראת קבע:</b> "+esc(r.provider_recurring_id||"—")+"<br><b>עסקה אחרונה:</b> "+esc(r.provider_last_transaction_id||"—")+"</p></section></div>"+(co?"<section><h3>טופס והסכמות</h3><p><b>תאריך לידה:</b> "+esc(co.student_birth_date||"—")+" · <b>צילום:</b> "+yesno(co.photo_permission)+" · <b>בעיה רפואית:</b> "+yesno(co.health_has_issue)+"</p>"+(co.health_notes||co.medications||co.allergies||co.respiratory_notes||co.orthopedic_notes||co.special_instructions?"<div class='err' style='background:#fff8e5;color:#4d3b12'><b>מידע רפואי:</b><br>"+esc([co.health_notes,co.medications,co.allergies,co.respiratory_notes,co.orthopedic_notes,co.special_instructions].filter(Boolean).join(" · "))+"</div>":"")+"<p class='muted small'>תקנון: "+esc(co.terms_version||"—")+" · Hash: <span dir='ltr'>"+esc(co.terms_content_hash||"—")+"</span></p></section>":"<section><h3>טופס והסכמות</h3><p class='muted'>הטופס עדיין לא הושלם.</p></section>")+renderChargeResults(x.charges||[])+"<section><h3>אירועי תשלום</h3>"+(events.length?events.map(e=>"<p><b>"+esc(providerEventLabels[e.event_type]||e.event_type||"אירוע")+"</b> · "+esc(e.processing_status||"")+" · "+fdate(e.received_at)+"<br><span class='muted'>"+esc(providerMatchLabel(e.match_strategy))+" · "+esc(e.manual_provider_confirmed?"אושר ידנית אצל הספק":e.verification_status==="verified"?"מקור מאומת":"ממתין לאימות אצל Invoice4U")+"</span>"+(e.error_message?"<br><span class='muted'>"+esc(providerErrorLabel(e.error_message))+"</span>":"")+"</p>").join(""):"<p class='muted'>אין אירועי ספק.</p>")+"</section><section><h3>היסטוריה</h3>"+(audit.length?audit.map(a=>"<p><b>"+esc(a.action||"")+"</b> · "+fdate(a.created_at)+" <span class='muted'>("+esc(a.actor_type||"")+")</span></p>").join(""):"<p class='muted'>אין אירועים.</p>")+"</section>"}function providerMatchLabel(strategy){const labels={confirmed_payer_alias:"משלם שויך באישור מנהל",provider_recurring_id:"מזהה הוראת קבע תואם",admin_confirmed:"שיוך שאושר ידנית",pending_mapping:"ממתין לשיוך",phone_email_unique:"טלפון ואימייל תואמים",phone_unique:"טלפון תואם לבקשה אחת",email_unique:"אימייל תואם לבקשה אחת",recent_checkout_unique:"בקשה יחידה בתהליך תשלום",phone_recent_checkout_email_mismatch:"טלפון וסכום תואמים · האימייל שונה — נדרש אימות",ambiguous:"כמה בקשות מתאימות — נדרש שיוך ידני",conflicting_email:"האימייל מתאים לבקשה אחרת — נדרש בירור",unmatched:"לא נמצאה בקשה מתאימה"};return labels[strategy]||strategy||"—";}
const providerEventLabels={ipn_received:"הודעה נקלטה",standing_order_created:"הוראת קבע נוצרה",standing_order_setup_failed:"יצירת הוראת קבע נכשלה",monthly_charge_succeeded:"חיוב חודשי אושר",monthly_charge_failed:"חיוב חודשי נכשל",monthly_charge_unknown:"תוצאת חיוב לא מוכרת"};
const providerErrorLabels={IPN_MAPPING_PENDING:"יש לאמת את ההוראה אצל Invoice4U",PAYER_MAPPING_REQUIRED:"נדרש שיוך משלם לחניך",AMBIGUOUS_PAYER:"כמה חניכים מתאימים — נדרש שיוך",CONFLICTING_PAYER_EMAIL:"פרטי המשלם מתאימים לבקשה אחרת",PLAN_MISMATCH:"הסכום או מספר החודשים אינם תואמים",CURRENCY_MISMATCH:"מטבע התשלום אינו תואם",FORM_REQUIRED:"טופס ההרשמה והאישורים אינם שלמים",STANDING_ORDER_ID_CONFLICT:"מזהה ההוראה שייך להוראה אחרת",CLOSED_STANDING_ORDER:"התקבלה הודעה על הוראה שכבר נסגרה",CHARGE_OUTSIDE_CONFIRMED_SCHEDULE:"מועד ההודעה אינו בטווח החיובים שאושר",CONFLICTING_CHARGE_RESULT:"התקבלו תוצאות סותרות לאותו חיוב — נדרש בירור",MISSING_STANDING_ORDER_ID:"מזהה הוראת הקבע חסר",PROCESSING_RETRY_REQUIRED:"ההודעה נשמרה וממתינה לניסיון עיבוד נוסף",DUPLICATE_MONTHLY_RESULT:"הודעה חוזרת — החיוב כבר נרשם",PROVIDER_EVIDENCE_REQUIRED:"יש להשלים אישור ותיאור הבדיקה ב-Invoice4U",EVENT_ALREADY_LINKED:"האירוע כבר משויך לבקשה אחרת",PAYER_CONTACT_REQUIRED:"פרטי המשלם חסרים"};
function providerErrorLabel(code){return providerErrorLabels[code]||code||""}
function standingPaymentLabel(r){if(r.provider_standing_order_status==="active"){if(r.provider_last_charge_status==="failed")return "הוראה פעילה · החיוב האחרון נכשל";if(!r.provider_last_charge_date)return "הוראה פעילה · טרם התקבל אישור חיוב";return "הוראת קבע פעילה"}return paymentLabel(r.payment_status,r.request_status)}
function renderChargeResults(charges){return "<section><h3>חיובים חודשיים</h3>"+(charges.length?charges.map(c=>"<p><b>"+esc(new Date(c.charge_date+"T12:00:00").toLocaleDateString("he-IL"))+" · "+(c.outcome==="succeeded"?"חיוב אושר":"חיוב נכשל")+"</b><br><span class='muted'>סכום חודשי בהוראה: "+money(c.reported_plan_amount_agorot)+(c.actual_amount_agorot!==null&&c.actual_amount_agorot!==undefined?" · סכום חיוב מאומת: "+money(c.actual_amount_agorot):"")+" · "+(c.document_outcome==="succeeded"?"מסמך הופק":c.document_outcome==="failed"?"הפקת מסמך נכשלה":"אין מידע על המסמך")+"</span>"+(c.clearing_error?"<br>"+esc(c.clearing_error):"")+(c.document_error?"<br><span class='muted'>"+esc(c.document_error)+"</span>":"")+"</p>").join(""):"<p class='muted'>טרם התקבלה תוצאת חיוב חודשית. אישור הוראת קבע אינו אישור לחיוב בפועל.</p>")+"</section>"}
let currentProviderLinkEvent=null;
async function loadProvider(){
  const version=++providerLoadVersion;
  try{const x=await hookCall({action:"admin_config"});
  if(version!==providerLoadVersion||!adminReady)return false;
  $("providerUrl").value=x.invoice4u_callback_url||"";
  $("providerUrlCopy").disabled=!x.invoice4u_callback_url;
  $("providerHeader").value=x.auth_header||"x-ryokudo-webhook-key";
  $("providerState").textContent=x.last_authenticated_callback_at?
    "התראות מאומתות מתקבלות · התראה אחרונה: "+fdate(x.last_authenticated_callback_at):
    x.configured?"מנגנון הסנכרון מותקן · ממתין להגדרת הכתובת המאובטחת אצל Invoice4U":"כתובת ההתראות אינה זמינה כרגע";
  const events=x.events||[];
  $("providerEvents").innerHTML=events.length?events.map(e=>"<tr><td>"+esc(fdate(e.received_at))+"</td><td>"+esc(providerEventLabels[e.event_type]||e.event_type)+"<br><span class='muted'>"+esc(PL[e.payment_status]||e.payment_status||"")+"</span></td><td>"+esc(e.processing_status==="processed"?"עובד":e.processing_status==="unmatched"?"נדרש שיוך":e.processing_status==="received"?"נקלט וממתין":e.processing_status==="failed"?"דורש בירור":e.processing_status==="ignored"?"הודעה חוזרת / לא הוחל שינוי":e.processing_status)+"<br><span class='muted'>"+esc(e.manual_provider_confirmed?"אושר ידנית אצל הספק":e.verification_status==="verified"?"כתובת התראות מאומתת":"הודעה לא מאומתת")+(e.error_message?" · "+esc(providerErrorLabel(e.error_message)):"")+"</span></td><td>"+esc(providerMatchLabel(e.match_strategy))+(e.request_id?"<br><span class='muted' dir='ltr'>"+esc(e.request_id)+"</span>":"")+(e.source==="ipn"&&["unmatched","failed","received"].includes(e.processing_status)?"<br><button type='button' class='btn soft' data-provider-link='"+esc(e.id)+"'>שיוך משלם</button>":"")+"</td><td>"+esc(e.source||"")+"</td></tr>").join(""):"<tr><td colspan='5' class='muted'>עדיין לא נקלטו אירועי תשלום.</td></tr>";
  document.querySelectorAll("[data-provider-link]").forEach(b=>b.onclick=()=>openProviderLink(events.find(e=>e.id===b.dataset.providerLink)));
  return true;
  }catch(e){if(version===providerLoadVersion&&adminReady)$("providerState").textContent="לא ניתן לטעון כרגע את מצב החיבור. נסו לרענן.";return false;}
}
async function openProviderLink(event){
  if(!event)return;
  if(!items.length&&await loadPayments()===false)return;
  currentProviderLinkEvent=event.id;
  const candidates=items.filter(r=>r.form_completed_at&&!['cancelled','finished'].includes(r.payment_status));
  $("providerLinkRequest").innerHTML='<option value="">בחרו חניך לאחר בדיקה אצל הספק</option>'+candidates.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.student_name+' · '+r.parent_name)+'</option>').join('');
  $("providerLinkRequest").value=candidates.some(r=>r.id===event.request_id)?event.request_id:"";
  $("providerLinkNote").value="";$("providerLinkConfirmed").checked=false;$("providerLinkMsg").textContent="";
  $("providerLinkModal").classList.remove("hidden");
}
$("providerLinkClose").onclick=()=>{$("providerLinkModal").classList.add("hidden");currentProviderLinkEvent=null};
$("providerLinkSave").onclick=async()=>{
  const requestId=$("providerLinkRequest").value,note=$("providerLinkNote").value.trim(),button=$("providerLinkSave");
  if(!requestId||note.length<8||!$("providerLinkConfirmed").checked){$("providerLinkMsg").textContent="בחרו חניך והשלימו את האישור ותיאור הבדיקה אצל Invoice4U.";return}
  button.disabled=true;
  try{
    const x=await hookCall({action:"admin_link_event",event_id:currentProviderLinkEvent,request_id:requestId,provider_note:note,provider_confirmed:true});
    $("providerLinkMsg").textContent=x.processing_status==="processed"?"המשלם שויך וההתראה המאומתת עובדה.":x.code==="LINKED_AWAITING_AUTHENTICATED_CALLBACK"?"המשלם שויך. ממתינים להתראה מאומתת; לא נרשם אישור חיוב.":"השיוך נשמר. "+providerErrorLabel(x.code);
    await load();
  }catch(e){$("providerLinkMsg").textContent="לא ניתן לשייך: "+providerErrorLabel(e.message)}finally{button.disabled=false}
};
$("providerRefresh").onclick=()=>loadProvider().catch(e=>alert("לא ניתן לרענן: "+e.message));
$("providerUrlCopy").onclick=async()=>{if(!$("providerUrl").value)return;try{await navigator.clipboard.writeText($("providerUrl").value);$("providerUrlCopy").textContent="הכתובת הועתקה"}catch{$("providerState").textContent="לא ניתן להעתיק כרגע. נסו שוב בדפדפן."}};
$("providerSecretBtn").onclick=async()=>{if(!confirm("ליצור מפתח Webhook פנימי / Zapier חדש? פעולה זו אינה משנה את כתובת ההתראות של Invoice4U."))return;try{const x=await hookCall({action:"admin_generate_secret"});$("providerSecret").value=x.secret;$("providerIpn").value=x.callback_url||"";$("providerSecretBox").classList.remove("hidden");await loadProvider()}catch(e){alert("לא ניתן ליצור Webhook פנימי: "+e.message)}};
$("providerCopy").onclick=async()=>{await navigator.clipboard.writeText($("providerIpn").value);$("providerCopy").textContent="הועתקה כתובת Webhook"};
function parseBulkRows(text){return String(text||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(line=>{let p=line.includes("\t")?line.split("\t"):line.includes(";")?line.split(";"):line.split(",");p=p.map(x=>x.trim());return {student_name:p[0]||"",parent_name:p[1]||"",parent_phone:p[2]||"",parent_email:p[3]||"",branch:p[4]||"",group_name:p[5]||""}})}function renderBulkResults(x){bulkCreated=x.created||[];const errs=x.errors||[];$("bulkMsg").innerHTML="<div class='"+(bulkCreated.length?"muted":"err")+"'>נוצרו "+bulkCreated.length+" קישורים"+(errs.length?" · "+errs.length+" שורות דולגו":"")+".</div>"+(errs.length?"<p class='muted small'>שורות שדולגו: "+errs.map(e=>e.row+" ("+(e.code==="DUPLICATE"?"כפילות":"נתונים לא תקינים")+")").join(", ")+"</p>":"");$("bulkCopyAll").classList.toggle("hidden",!bulkCreated.length);$("bulkResults").innerHTML=bulkCreated.length?"<table><thead><tr><th>חניך</th><th>הורה</th><th>טלפון</th><th>פעולה</th></tr></thead><tbody>"+bulkCreated.map(r=>{const link=PARENT+"?token="+encodeURIComponent(r.token);return "<tr><td>"+esc(r.student_name)+"</td><td>"+esc(r.parent_name)+"</td><td>"+esc(r.parent_phone)+"</td><td><div class='actions'><button class='btn soft' data-bulk-copy='"+esc(link)+"'>העתק קישור</button><button class='btn gold' data-bulk-wa='"+esc(r.id)+"'>WhatsApp</button></div></td></tr>"}).join("")+"</tbody></table>":"";document.querySelectorAll("[data-bulk-copy]").forEach(b=>b.onclick=async()=>{await navigator.clipboard.writeText(b.dataset.bulkCopy);b.textContent="הועתק"});document.querySelectorAll("[data-bulk-wa]").forEach(b=>b.onclick=()=>{const r=bulkCreated.find(x=>x.id===b.dataset.bulkWa);if(!r)return;let ph=String(r.parent_phone||"").replace(/\D/g,"");if(ph.startsWith("0"))ph="972"+ph.slice(1);const link=PARENT+"?token="+encodeURIComponent(r.token);const msg="שלום "+(r.parent_name||"")+", מצורף קישור אישי להסדרת ההשתתפות והתשלום בנבחרת Ryoku-Do עבור "+(r.student_name||"")+": "+link+"\n\nלאחר השלמת ההרשמה ניתן להיכנס לאזור האישי כאן: "+PORTAL;open("https://wa.me/"+ph+"?text="+encodeURIComponent(msg),"_blank")})}async function createBulk(){const rows=parseBulkRows($("bulkInput").value);if(!rows.length)throw new Error("לא הוזנו שורות");if(rows.length>100)throw new Error("ניתן לייבא עד 100 שורות בכל פעם");$("bulkCreate").disabled=true;try{const x=await call({action:"admin_bulk_create",rows});renderBulkResults(x);await load()}finally{$("bulkCreate").disabled=false}}async function loadPeople(force=false){if(people.length&&!force)return;const x=await call({action:"admin_people"});people=x.people||[];$("cExisting").innerHTML='<option value="">הזנה ידנית / חניך שאינו במאגר</option>'+people.map(p=>'<option value="'+esc(p.child_id)+'">'+esc(p.student_name+" · "+[p.branch,p.group_name].filter(Boolean).join(" / "))+'</option>').join("")}function applySettings(){if(!settingsCfg)return;const locked=settingsCfg.checkout_mode==="static_product";$("cAmount").value=(Number(settingsCfg.monthly_amount_agorot||15000)/100);$("cEnd").value=settingsCfg.billing_end_date||"";$("cCheckout").value=settingsCfg.provider_checkout_url||"";$("cAmount").readOnly=locked;$("cEnd").readOnly=locked;$("cCheckout").readOnly=locked;$("cAmount").title=locked?"נקבע לפי דף המכירה הקבוע של Invoice4U":"";$("cEnd").title=$("cAmount").title;$("cCheckout").title=$("cAmount").title}function fillExisting(){
  clearCreateDetails();
  const p=people.find(x=>x.child_id===$("cExisting").value);
  if(!p)return;
  $("cStudent").value=p.student_name||"";
  $("cGroup").value=p.group_name||"";
  const branch=String(p.branch||"");
  if(branch&&![...$("cBranch").options].some(o=>o.value===branch)){
    const option=document.createElement("option");
    option.value=branch;option.textContent=branch;$("cBranch").appendChild(option);
  }
  $("cBranch").value=branch;
  $("cParent").value=p.parent?.full_name||"";
  $("cPhone").value=p.parent?.phone||"";
  $("cEmail").value=p.parent?.email||"";
}
function renderAttention(a){const alerts=a.alerts||[],health=a.health||null,stale=!!a.health_stale,count=Number(a.count||0);$("attentionCount").textContent=count?"("+count+")":"";const needsReview=stale||health?.last_maintenance_status==="error";$("attentionCard").classList.toggle("hidden",count===0&&!needsReview);window.RyokuAdminUI?.updateAttention({count,needsReview});let html="";if(stale||health?.last_maintenance_status==="error"){html+="<div class='err'><b>תקינות המערכת דורשת בדיקה</b><div>"+(health?.last_maintenance_at?"ריצת התחזוקה האחרונה: "+new Date(health.last_maintenance_at).toLocaleString("he-IL"):"לא נמצאה ריצת תחזוקה תקינה")+(health?.last_maintenance_error?" · "+esc(health.last_maintenance_error):"")+"</div></div>"}if(alerts.length){html+="<h3>התראות פתוחות</h3>"+alerts.map(x=>{const sev=x.severity==="critical"?"קריטי":x.severity==="warning"?"אזהרה":"מידע";return "<div class='row' style='padding:10px 0;border-bottom:1px solid #eee'><div><b>"+esc(x.title||x.alert_type)+"</b><div class='muted'>"+esc(sev)+" · "+new Date(x.last_seen_at).toLocaleString("he-IL")+"</div></div>"+(x.request_id?"<button class='btn soft' data-attention-detail='"+esc(x.request_id)+"'>פרטים</button>":"")+"</div>"}).join("")}if(!html)html="<div class='muted'>אין חריגות פתוחות. התחזוקה פועלת כרגיל.</div>";$("attentionList").innerHTML=html;document.querySelectorAll("[data-attention-detail]").forEach(b=>b.onclick=()=>showDetail(b.dataset.attentionDetail).catch(e=>alert("לא ניתן לטעון פרטים: "+e.message)))}async function refreshAttention(){
  const version=++attentionLoadVersion;
  try{const x=await call({action:"admin_attention"});if(version!==attentionLoadVersion||!adminReady)return false;renderAttention(x.attention||{});return true;}
  catch(e){if(version===attentionLoadVersion&&adminReady){$("attentionCard").classList.remove("hidden");$("attentionList").textContent="לא ניתן לטעון כרגע את הפריטים לטיפול. נסו לרענן.";window.RyokuAdminUI?.updateAttention({needsReview:true});}return false;}
}function buildParentShareMessage(row,link){
  const parent=String(row?.parent_name||"").trim();
  const student=String(row?.student_name||"").trim();
  const season=String(row?.season_label||settingsCfg?.season_label||"").trim();
  const amount=Number(row?.amount_agorot||settingsCfg?.monthly_amount_agorot||0);
  const lines=[
    "שלום"+(parent?" "+parent:"")+" 👋",
    "",
    "מצורף קישור אישי להסדרת ההשתתפות"+(student?" של "+student:"")+" בנבחרת Ryoku-Do"+(season?" לעונת "+season:"")+".",
    "",
    "בקישור ניתן להשלים את פרטי החניך והאישורים, ליצור או להתחבר לאזור האישי ולהסדיר את התשלום"+(amount>0?" החודשי בסך "+money(amount):"")+".",
    "",
    "קישור אישי להרשמה ותשלום:",
    link,
    "",
    "לאחר השלמת ההרשמה ניתן להיכנס לאזור האישי כאן:",
    PORTAL,
    "",
    "בכל שאלה אפשר לפנות אליי.",
    "תודה,",
    "סנסאי רפי סיטרוק",
    "Ryoku-Do Karate Academy"
  ];
  return lines.join("\n");
}
function openShareMessage(row,link){
  shareRow=row;
  $("shareLink").value=link;
  $("shareMessage").value=buildParentShareMessage(row,link);
  $("shareMsg").textContent="";
  $("copyMessageBtn").textContent="העתק הודעה";
  $("copyBtn").textContent="העתק קישור בלבד";
  $("shareModal").classList.remove("hidden");
}
async function makeLink(id){const row=items.find(x=>x.id===id);if(!row)throw new Error("הבקשה לא נמצאה");if(row.request_status==="completed"||["active","finished"].includes(row.payment_status))throw new Error("לא ניתן להפיק קישור חדש לבקשה שכבר הושלמה");if(!confirm("להפיק קישור חדש? הקישור הקודם יפסיק לעבוד."))return;const x=await call({action:"admin_rotate",id:id});const link=PARENT+"?token="+encodeURIComponent(x.token);openShareMessage(row,link);await load()}async function editReq(id){const r=items.find(x=>x.id===id);if(!r)throw new Error("הבקשה לא נמצאה");currentEdit=r;const locked=settingsCfg?.checkout_mode==="static_product";$("eAmount").value=Number(r.amount_agorot||0)/100;$("eEnd").value=r.billing_end_date||"";$("eCheckout").value=r.provider_checkout_url||"";$("eAmount").readOnly=locked;$("eEnd").readOnly=locked;$("eCheckout").readOnly=locked;$("eParentNote").value=r.parent_note||"";$("eInternalNote").value=r.internal_note||"";$("editModal").classList.remove("hidden")}async function saveEdit(){if(!currentEdit)return;const payload={action:"admin_update",id:currentEdit.id,parent_note:$("eParentNote").value.trim(),internal_note:$("eInternalNote").value.trim()};if(settingsCfg?.checkout_mode!=="static_product"){const amount=Math.round(Number($("eAmount").value)*100),url=$("eCheckout").value.trim();if(!Number.isInteger(amount)||amount<=0)throw new Error("סכום לא תקין");if(url&&!validURL(url))throw new Error("קישור Invoice4U אינו תקין");Object.assign(payload,{amount_agorot:amount,billing_end_date:$("eEnd").value||null,provider_checkout_url:url||null})}await call(payload);$("editModal").classList.add("hidden");currentEdit=null;await load()}async function paymentStatus(id){const r=items.find(x=>x.id===id);if(!r)throw new Error("הבקשה לא נמצאה");currentPay=r;$("paymentSelect").value=r.payment_status||"not_started";$("providerConfirmed").checked=false;$("paymentCancelConfirm").classList.toggle("hidden",$("paymentSelect").value!=="cancelled");$("paymentModal").classList.remove("hidden")}async function savePayment(){if(!currentPay)return;const status=$("paymentSelect").value,providerConfirmed=$("providerConfirmed").checked;if(status==="cancelled"&&!providerConfirmed)throw new Error("יש לאשר שהביטול בוצע בפועל ב-Invoice4U");await call({action:"admin_payment_status",id:currentPay.id,payment_status:status,provider_confirmed:providerConfirmed});$("paymentModal").classList.add("hidden");currentPay=null;await load()}async function cancelReq(id){if(confirm("לסגור את הבקשה במערכת Ryoku-Do?\n\nאם קיימת הוראת קבע פעילה, סטטוס התשלום יישאר פעיל עד שתבצע ביטול גם ב-Invoice4U ותאשר כאן את מצב הספק.")){const x=await call({action:"admin_cancel",id:id});if(x.provider_cancellation_required)alert("הבקשה נסגרה אצלנו. כעת יש לבצע ביטול ב-Invoice4U. עד לאישור הביטול, המערכת תציג שהתשלום עדיין פעיל אצל הספק.");await load()}}$("logout").onclick=async()=>{await sb.auth.signOut();jwt="";location.reload()};$("search").oninput=()=>{++paymentLoadVersion;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{page=1;loadPayments()},300)};$("prevPage").onclick=()=>{if(page>1){page--;loadPayments()}};$("nextPage").onclick=()=>{if(page<totalPages){page++;loadPayments()}};$("detailClose").onclick=()=>$("detailModal").classList.add("hidden");$("editClose").onclick=()=>$("editModal").classList.add("hidden");$("editSave").onclick=()=>saveEdit().catch(e=>alert("לא ניתן לשמור: "+e.message));$("paymentClose").onclick=()=>$("paymentModal").classList.add("hidden");$("paymentSelect").onchange=()=>$("paymentCancelConfirm").classList.toggle("hidden",$("paymentSelect").value!=="cancelled");$("paymentSave").onclick=()=>savePayment().catch(e=>alert("לא ניתן לעדכן: "+e.message));$("attentionRefresh").onclick=()=>refreshAttention().catch(e=>alert("לא ניתן לרענן: "+e.message));$("bulkBtn").onclick=()=>{$("bulkInput").value="";$("bulkMsg").innerHTML="";$("bulkResults").innerHTML="";$("bulkCopyAll").classList.add("hidden");bulkCreated=[];$("bulkModal").classList.remove("hidden")};$("bulkClose").onclick=()=>$("bulkModal").classList.add("hidden");$("bulkCreate").onclick=()=>createBulk().catch(e=>alert("היבוא לא הושלם: "+e.message));$("bulkCopyAll").onclick=async()=>{const text=bulkCreated.map(r=>r.student_name+" | "+r.parent_name+" | "+PARENT+"?token="+r.token).join("\n");await navigator.clipboard.writeText(text);$("bulkCopyAll").textContent="הועתקה הרשימה"};let createInFlight=false;
const CREATE_FIELD_IDS={
  student_name:"cStudent",parent_name:"cParent",parent_phone:"cPhone",parent_email:"cEmail",
  child_id:"cExisting",amount_agorot:"cAmount",billing_end_date:"cEnd",provider_checkout_url:"cCheckout"
};
const CREATE_FIELD_MESSAGES={
  student_name:"יש להזין שם חניך באורך של 2 עד 120 תווים.",
  parent_name:"יש להזין שם הורה באורך של 2 עד 120 תווים.",
  parent_phone:"מספר הטלפון של ההורה אינו תקין. הזינו מספר ישראלי מלא, למשל 0501234567.",
  parent_email:"כתובת האימייל אינה תקינה. תקנו אותה או השאירו את השדה ריק.",
  child_id:"החניך שנבחר אינו פעיל או לא נמצא. בחרו חניך מחדש מתוך הרשימה.",
  amount_agorot:"יש להזין סכום חודשי תקין וגדול מאפס.",
  billing_end_date:"תאריך סיום החיוב אינו תקין. בדקו את תקופת החיוב.",
  provider_checkout_url:"קישור התשלום אינו תקין. יש להשתמש בקישור מאובטח של Invoice4U."
};
function clearCreateErrors(){
  $("createMsg").textContent="";
  for(const id of Object.values(CREATE_FIELD_IDS))$(id).removeAttribute("aria-invalid");
}
function clearCreateDetails(){
  for(const id of ["cStudent","cGroup","cBranch","cParent","cPhone","cEmail"])$(id).value="";
  clearCreateErrors();
}
function resetCreateForm(){
  $("cExisting").value="";
  clearCreateDetails();
  applySettings();
}
function normalizedCreatePhone(value){
  let phone=String(value||"").replace(/\D/g,"");
  if(phone.startsWith("972"))phone="0"+phone.slice(3);
  return phone;
}
function createValidationError(field){
  return Object.assign(new Error("INVALID_INPUT"),{code:"INVALID_INPUT",field});
}
function createPayload(){
  const b={
    action:"admin_create",child_id:$("cExisting").value||null,
    student_name:$("cStudent").value.trim(),group_name:$("cGroup").value.trim(),branch:$("cBranch").value,
    parent_name:$("cParent").value.trim(),parent_phone:normalizedCreatePhone($("cPhone").value),
    parent_email:$("cEmail").value.trim().toLowerCase()
  };
  if(b.student_name.length<2||b.student_name.length>120)throw createValidationError("student_name");
  if(b.parent_name.length<2||b.parent_name.length>120)throw createValidationError("parent_name");
  if(!/^0\d{8,9}$/.test(b.parent_phone))throw createValidationError("parent_phone");
  if(b.parent_email&&!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.parent_email)&&b.parent_email.length<=254))throw createValidationError("parent_email");
  if(settingsCfg?.checkout_mode!=="static_product"){
    const amountText=$("cAmount").value.trim();
    if(!amountText)throw createValidationError("amount_agorot");
    b.amount_agorot=Math.round(Number(amountText)*100);
    b.billing_end_date=$("cEnd").value||null;
    b.provider_checkout_url=$("cCheckout").value.trim()||null;
    if(!Number.isInteger(b.amount_agorot)||b.amount_agorot<=0)throw createValidationError("amount_agorot");
    if(b.provider_checkout_url&&!validURL(b.provider_checkout_url))throw createValidationError("provider_checkout_url");
  }
  return b;
}
function showCreateError(error){
  const code=error.code||error.message||"ERROR";
  const messages={
    DUPLICATE_REQUEST:"כבר קיימת בקשה לחניך זה בעונה הנוכחית. השתמשו בבקשה הקיימת או הפיקו לה קישור חדש.",
    PARENT_BLOCKED:"חשבון ההורה חסום. יש לפתוח את הגישה לפני יצירת בקשה חדשה.",
    INVALID_CHILD:CREATE_FIELD_MESSAGES.child_id,
    INVALID_INPUT:"אחד מפרטי הבקשה אינו תקין. בדקו את שם החניך, שם ההורה, הטלפון והאימייל.",
    UNAUTHORIZED:"החיבור למערכת פג תוקף או שחסר אימות דו־שלבי. התחברו מחדש עם חשבון המנהל.",
    SERVICE_UNAVAILABLE:"אירעה תקלה בשמירת הבקשה. בדקו ברשימת הבקשות אם היא נוצרה לפני ניסיון נוסף."
  };
  const field=error.field||(code==="INVALID_CHILD"?"child_id":null);
  const message=CREATE_FIELD_MESSAGES[field]||messages[code]||"לא ניתן להשלים כרגע את הפעולה. בדקו את החיבור ואת רשימת הבקשות לפני ניסיון נוסף.";
  $("createMsg").innerHTML="<div class='err'>"+esc(message)+"</div>";
  const id=CREATE_FIELD_IDS[field];
  if(id){$(id).setAttribute("aria-invalid","true");$(id).focus();}
}
$("newBtn").onclick=async()=>{
  if(createInFlight||$("newBtn").disabled)return;
  $("newBtn").disabled=true;
  resetCreateForm();
  try{
    await loadPeople(true);
    $("createModal").classList.remove("hidden");
    $("cExisting").focus();
  }catch(e){
    alert(e.message==="UNAUTHORIZED"?"יש להתחבר מחדש עם חשבון המנהל ולהשלים אימות דו־שלבי.":"לא ניתן לטעון את רשימת החניכים. נסו לרענן את המערכת.");
  }finally{$("newBtn").disabled=false;}
};
$("cExisting").onchange=fillExisting;
$("createClose").onclick=()=>{if(!createInFlight)$("createModal").classList.add("hidden");};
$("shareClose").onclick=()=>$("shareModal").classList.add("hidden");
$("createBtn").onclick=async()=>{
  if(createInFlight)return;
  clearCreateErrors();
  let b;
  try{b=createPayload();}catch(e){showCreateError(e);return;}
  createInFlight=true;
  $("createBtn").disabled=true;
  $("createClose").disabled=true;
  $("newBtn").disabled=true;
  $("createBtn").textContent="יוצר בקשה…";
  $("createModal").setAttribute("aria-busy","true");
  try{
    const x=await call(b);
    const shareData={...b,...(x.request||{}),season_label:settingsCfg?.season_label||x.request?.season_label||""};
    const link=PARENT+"?token="+encodeURIComponent(x.token);
    resetCreateForm();
    $("createModal").classList.add("hidden");
    openShareMessage(shareData,link);
    try{await call({action:"admin_mark_sent",id:x.request.id});}
    catch{$("shareMsg").textContent="הבקשה נוצרה והקישור תקין, אך סימון 'נשלח' לא נשמר. ניתן לשלוח את הקישור כרגיל ולרענן אחר כך.";}
    await load();
  }catch(e){showCreateError(e);}
  finally{
    createInFlight=false;
    $("createBtn").disabled=false;
    $("createClose").disabled=false;
    $("newBtn").disabled=false;
    $("createBtn").textContent="צור בקשה וקישור";
    $("createModal").removeAttribute("aria-busy");
  }
};
$("copyMessageBtn").onclick=async()=>{await navigator.clipboard.writeText($("shareMessage").value);$("copyMessageBtn").textContent="ההודעה הועתקה ✓";setTimeout(()=>{$("copyMessageBtn").textContent="העתק הודעה"},1800)};$("copyBtn").onclick=async()=>{await navigator.clipboard.writeText($("shareLink").value);$("copyBtn").textContent="הקישור הועתק ✓";setTimeout(()=>{$("copyBtn").textContent="העתק קישור בלבד"},1800)};$("waBtn").onclick=()=>{if(!shareRow)return;let ph=String(shareRow.parent_phone||"").replace(/\D/g,"");if(ph.startsWith("0"))ph="972"+ph.slice(1);const text=$("shareMessage").value||buildParentShareMessage(shareRow,$("shareLink").value);open("https://wa.me/"+ph+"?text="+encodeURIComponent(text),"_blank")};function validURL(s){try{const u=new URL(s);return u.protocol==='https:'&&(u.hostname==='invoice4u.co.il'||u.hostname.endsWith('.invoice4u.co.il'))}catch{return false}}for(const name of ['makeLink','editReq','paymentStatus','cancelReq']){const fn=window[name];window[name]=async(...args)=>{try{await fn(...args)}catch(e){alert('הפעולה לא הושלמה: '+e.message)}}}sb.auth.onAuthStateChange((_event,session)=>{if(session?.access_token)jwt=session.access_token;else jwt=""});completeLogin();


function approvalLabel(v){return ({approved:"מאושר",pending:"ממתין",rejected:"חסום"}[v]||v||"—")}
function paymentBadge(v,requestStatus){return paymentLabel(v,requestStatus)}
async function loadStudents(){
  const version=++studentLoadVersion;
  try{const x=await call({action:"admin_students"});if(version!==studentLoadVersion||!adminReady)return false;students=x.students||[];renderStudents();return true;}
  catch(e){if(version===studentLoadVersion&&adminReady){$("studentRows").innerHTML="<tr><td colspan='7' class='muted'>לא ניתן לטעון את רשימת החניכים. נסו לרענן.</td></tr>";$("studentListSummary").textContent="טעינת החניכים נכשלה";}return false;}
}
function renderStudents(){
  const body=$("studentRows");if(!body)return;
  const term=String($("studentSearch")?.value||"").trim().toLowerCase();
  const visible=students.filter(s=>{
    const p=s.parent||{};
    return !term||[s.first_name,s.last_name,s.branch,s.group_name,s.mother_name,s.father_name,s.contact_phone,s.contact_email,p.full_name,p.phone,p.email].filter(Boolean).join(" ").toLowerCase().includes(term);
  });
  const summary=$("studentListSummary");
  if(summary)summary.textContent=term?visible.length+" מתוך "+students.length+" חניכים":students.length+" חניכים";
  body.innerHTML=visible.length?visible.map(s=>{
    const p=s.parent||{},g=s.progress||{},pay=s.payment||{};
    const name=(String(s.first_name||"")+" "+String(s.last_name||"")).trim();
    return "<tr><td><b>"+esc(name)+"</b>"+(!s.active?"<br><span class='muted'>לא פעיל</span>":"")+"</td><td>"+esc([s.branch,s.group_name].filter(Boolean).join(" / ")||"—")+"</td><td>"+esc(p.full_name||s.mother_name||s.father_name||"—")+"<br><span class='muted'>"+esc(s.contact_phone||p.phone||"")+"</span></td><td>"+esc(s.parent_id?approvalLabel(p.approval_status):"ממתין לפתיחת חשבון")+(Array.isArray(s.data_review)&&s.data_review.length?"<br><span class='muted'>יש פרטים לאימות</span>":"")+"</td><td class='belt-gauge-cell'>"+window.RyokuBeltGauge.markup({percent:g.progress_percent,rank:s.current_rank,compact:true})+(s.next_rank?"<span class='belt-gauge-next'>הדרגה הבאה: "+esc(s.next_rank)+"</span>":"")+"</td><td>"+esc(paymentBadge(pay.payment_status,pay.request_status))+"</td><td><button class='btn soft' data-student='"+esc(s.id)+"'>ניהול אזור אישי</button></td></tr>"
  }).join(""):"<tr><td colspan='7' class='muted'>"+(term?"לא נמצאו חניכים שמתאימים לחיפוש.":"עדיין אין חניכים במאגר האזור האישי.")+"</td></tr>";
  document.querySelectorAll("[data-student]").forEach(b=>b.onclick=()=>openStudent(b.dataset.student));
}
function renderConsentFull(co){
  if(!co)return "<p class='muted'>עדיין אין שאלון רישום משויך לחניך.</p>";
  const e=co.extra_details||{};
  const row=(label,val)=>"<div class='list-item'><b>"+esc(label)+":</b> "+esc(val===true?"כן":val===false?"לא":val||"—")+"</div>";
  return "<div class='grid'><section><h4>פרטי חניך</h4>"+
    row(co.student_id_type==="passport"?"מספר דרכון":co.student_id_type==="foreign_id"?"מספר מזהה לתושב/ת זר/ה":"תעודת זהות",co.student_id_number)+row("תאריך לידה",co.student_birth_date)+row("מין",e.gender)+row("עיר",e.city)+row("כתובת",e.address)+row("בית ספר",e.school)+row("כיתה",e.school_grade)+
    "</section><section><h4>פרטי הורה</h4>"+row("שם",co.parent_name)+row(co.parent_id_type==="passport"?"מספר דרכון":co.parent_id_type==="foreign_id"?"מספר מזהה לתושב/ת זר/ה":"תעודת זהות",co.parent_id_number)+row("קרבה",co.parent_relationship)+row("טלפון",co.parent_phone)+row("אימייל",co.parent_email)+
    "</section><section><h4>איש קשר לחירום</h4>"+row("שם",co.emergency_name)+row("קרבה",co.emergency_relationship)+row("טלפון",co.emergency_phone)+
    "</section><section><h4>בריאות</h4>"+row("בעיה / מגבלה רפואית",co.health_has_issue)+row("פירוט כללי",co.health_notes)+row("תרופות",co.medications)+row("אלרגיות",co.allergies)+row("נשימה / אסתמה",co.respiratory_notes)+row("אורתופדי",co.orthopedic_notes)+row("הנחיות מיוחדות",co.special_instructions)+row("הצהרת בריאות אושרה",co.health_confirmed)+
    "</section><section><h4>אישורים</h4>"+row("צילום ופרסום",co.photo_permission)+row("תקנון נבחרת",co.team_rules_accepted)+row("תנאי תשלום",co.payment_terms_accepted)+row("שינויים דרך הנהלה בלבד",co.admin_only_changes_accepted)+row("אין ביטול אוטומטי",co.no_auto_cancel_accepted)+row("פרטיות",co.privacy_accepted)+row("אפוטרופוס",co.guardian_confirmed)+row("שם לחתימה",co.signature_name)+
    "</section><section><h4>תיעוד</h4>"+row("גרסת תקנון",co.terms_version)+row("גרסת פרטיות",co.privacy_version)+row("מועד אישור",co.accepted_at)+"</section></div>";
}
function renderRosterReview(s){
  const labels={student_id_number:"מספר מסמך זיהוי",student_id_type:"סוג מסמך זיהוי",birth_date:"תאריך לידה",contact_email:"אימייל קשר"};
  const items=Array.isArray(s.data_review)?s.data_review:[];
  return (s.roster_source?"<p class='muted'>מקור הפרטים: "+esc(s.roster_source)+"</p>":"")+(items.length?"<div class='err' style='background:#fff8e5;color:#4d3b12'><b>פרטים לאימות מול ההורה</b>"+items.map(v=>"<p><b>"+esc(labels[v.field]||v.field)+"</b><br>ברשימה: <span dir='auto'>"+esc(v.imported_value)+"</span><br>בטופס ההרשמה: <span dir='auto'>"+esc(v.form_value)+"</span></p>").join("")+"<p>הטופס החתום נשמר כפי שהוגש.</p></div>":"");
}
let studentDetailVersion=0,studentDetailLoading=false,studentMutationInFlight=false;
const studentFieldIds=["sStudentIdType","sStudentId","sBirthDate","sMotherName","sFatherName","sContactPhone","sContactEmail","sBranch","sGroup","sCurrentRank","sNextRank","sJoinedOn","sActive","sMonthlyGoal","sCoachFeedback","sPersonalPlan","sNextRankMaterial","sParentName","sParentEmail","sParentStatus"];
function lockStudentEditor(locked){
  studentFieldIds.forEach(id=>{$(id).disabled=locked||(["sParentName","sParentEmail","sParentStatus"].includes(id)&&!currentStudentDetail?.child?.parent_id);});
  $("studentSave").disabled=locked||!currentStudentDetail?.child?.id;
  $("studentResetPassword").disabled=locked||!currentStudentDetail?.child?.parent_id;
}
async function openStudent(id,{saved=false}={}){
  if(studentMutationInFlight)return false;
  const version=++studentDetailVersion;studentDetailLoading=true;currentStudentDetail=null;
  ++beltProgressPreviewVersion;clearTimeout(beltProgressPreviewTimer);
  studentFieldIds.forEach(key=>{$(key).value="";$(key).checked=false;});
  $("sProgress").value="";window.RyokuBeltGauge.render($("sProgressGauge"),{percent:null,rank:null,state:"loading"});
  $("studentModalTitle").textContent="טוען תיק חניך…";$("studentAccountMeta").textContent="";$("studentImportReview").innerHTML="";$("sProgressHint").textContent="טוען נתוני התקדמות…";
  lockStudentEditor(true);$("studentClose").disabled=false;
  $("studentMore").innerHTML="<p class='muted'>טוען נתונים…</p>";$("studentSaveMsg").textContent="";$("studentPasswordResult").classList.add("hidden");$("studentPasswordResult").innerHTML="";$("studentModal").classList.remove("hidden");
  let x;
  try{x=await call({action:"admin_student_detail",child_id:id});if(version!==studentDetailVersion)return false;if(x.child?.id!==id)throw new Error("NOT_FOUND");}
  catch(e){if(version===studentDetailVersion){studentDetailLoading=false;$("studentMore").innerHTML="<p class='muted'>לא ניתן לטעון כרגע את תיק החניך.</p><button id='studentRetry' type='button' class='btn soft'>ניסיון נוסף</button>";$("studentRetry").onclick=()=>openStudent(id);lockStudentEditor(true);}return false;}
  currentStudentDetail=x;studentDetailLoading=false;
  const s=x.child||{},p=x.parent||{},g=x.progress||{};
  $("studentModalTitle").textContent="אזור אישי — "+((s.first_name||"")+" "+(s.last_name||"")).trim();
  $("studentAccountMeta").textContent=[p.full_name||s.mother_name||s.father_name,s.contact_phone||p.phone,s.contact_email||p.email].filter(Boolean).join(" · ")+(!s.parent_id?" · ממתין לפתיחת חשבון הורה":"");
  $("sStudentIdType").value=s.student_id_type||"israeli_id";updateStudentDocument();
  for(const [id,key] of [["sStudentId","student_id_number"],["sBirthDate","birth_date"],["sMotherName","mother_name"],["sFatherName","father_name"],["sContactPhone","contact_phone"],["sContactEmail","contact_email"]])$(id).value=s[key]||"";
  for(const key of ["sParentName","sParentEmail","sParentStatus","studentResetPassword"])$(key).disabled=!s.parent_id;
  $("studentImportReview").innerHTML=renderRosterReview(s);
  $("sBranch").value=s.branch||"";$("sGroup").value=s.group_name||"";$("sCurrentRank").value=s.current_rank||"";$("sNextRank").value=s.next_rank||"";$("sJoinedOn").value=s.joined_on||"";$("sActive").checked=!!s.active;
  $("sProgress").value=g.progress_percent??"";window.RyokuBeltGauge.render($("sProgressGauge"),{percent:g.progress_percent,rank:s.current_rank});$("sMonthlyGoal").value=g.monthly_goal||"";$("sCoachFeedback").value=g.coach_feedback||"";$("sPersonalPlan").value=g.personal_plan||"";$("sNextRankMaterial").value=g.next_rank_material||"";$("sProgressHint").textContent="מחושב לפי החגורה הנוכחית · לבנה 0% · שחורה 100%.";
  $("sParentName").value=p.full_name||"";$("sParentEmail").value=p.email||"";$("sParentStatus").value=p.approval_status||"pending";
  const co=(x.consents||[])[0]||null,att=x.attendance||[],ach=x.achievements||[],bill=x.billing||[],req=x.requests||[];
  $("studentMore").innerHTML="<section><h3>כל תשובות שאלון ההרשמה</h3>"+renderConsentFull(co)+"</section>"+
    "<section><h3>נוכחות אחרונה</h3>"+(att.length?att.map(v=>"<p><b>"+esc(v.training_date)+"</b> · "+esc(v.status)+(v.note?" · "+esc(v.note):"")+"</p>").join(""):"<p class='muted'>אין נתוני נוכחות.</p>")+"</section>"+
    "<section><h3>הישגים</h3>"+(ach.length?ach.map(v=>"<p><b>"+esc(v.title)+"</b>"+(v.achieved_on?" · "+esc(v.achieved_on):"")+(v.note?" · "+esc(v.note):"")+"</p>").join(""):"<p class='muted'>אין הישגים.</p>")+"</section>"+
    "<section><h3>חיובים באזור האישי</h3>"+(bill.length?bill.map(v=>"<p><b>"+esc(v.period_label)+"</b> · "+money(v.amount_agorot)+" · "+esc(v.status)+"</p>").join(""):"<p class='muted'>אין רשומות חיוב.</p>")+"</section>"+
    "<section><h3>בקשות תשלום מקושרות</h3>"+(req.length?req.map(v=>"<p><b>"+esc(v.student_name)+"</b> · "+esc(RL[v.request_status]||v.request_status)+" · "+esc(paymentLabel(v.payment_status,v.request_status))+" · "+money(v.amount_agorot)+"</p>").join(""):"<p class='muted'>אין בקשות תשלום.</p>")+"</section>";
  lockStudentEditor(false);if(saved)$("studentSaveMsg").textContent="נשמר בהצלחה.";return true;
}
$("studentSave").onclick=async()=>{
  if(studentDetailLoading||studentMutationInFlight||!currentStudentDetail?.child?.id)return;
  const id=currentStudentDetail.child.id,version=studentDetailVersion;studentMutationInFlight=true;lockStudentEditor(true);$("studentClose").disabled=true;$("studentSaveMsg").textContent="שומר…";
  try{
    await call({action:"admin_student_update",child_id:id,child:{student_id_type:$("sStudentIdType").value,student_id_number:$("sStudentId").value.trim(),birth_date:$("sBirthDate").value||null,mother_name:$("sMotherName").value.trim(),father_name:$("sFatherName").value.trim(),contact_phone:$("sContactPhone").value.trim(),contact_email:$("sContactEmail").value.trim(),branch:$("sBranch").value.trim(),group_name:$("sGroup").value.trim(),current_rank:$("sCurrentRank").value.trim(),next_rank:$("sNextRank").value.trim(),joined_on:$("sJoinedOn").value||null,active:$("sActive").checked},progress:{monthly_goal:$("sMonthlyGoal").value.trim(),coach_feedback:$("sCoachFeedback").value.trim(),personal_plan:$("sPersonalPlan").value.trim(),next_rank_material:$("sNextRankMaterial").value.trim()},parent:{full_name:$("sParentName").value.trim(),email:$("sParentEmail").value.trim(),approval_status:$("sParentStatus").value}});
    await loadStudents();studentMutationInFlight=false;
    if(version===studentDetailVersion&&currentStudentDetail?.child?.id===id)await openStudent(id,{saved:true});
  }catch(e){if(version===studentDetailVersion)$("studentSaveMsg").innerHTML="<div class='err'>לא ניתן לשמור את האזור האישי.</div>";}
  finally{studentMutationInFlight=false;if(version===studentDetailVersion){lockStudentEditor(studentDetailLoading);$("studentClose").disabled=false;}}
};
$("studentResetPassword").onclick=async()=>{if(studentDetailLoading||studentMutationInFlight||!currentStudentDetail?.child?.parent_id)return;if(!confirm("לאפס את סיסמת ההורה? תיווצר סיסמה זמנית חדשה והסיסמה הקודמת תפסיק לעבוד."))return;const id=currentStudentDetail.child.id,version=studentDetailVersion;studentMutationInFlight=true;lockStudentEditor(true);$("studentClose").disabled=true;try{const x=await call({action:"admin_parent_password_reset",child_id:id});if(version!==studentDetailVersion||currentStudentDetail?.child?.id!==id)return;const box=$("studentPasswordResult");box.classList.remove("hidden");box.innerHTML="<div class='err' style='background:#fff8e5;color:#4d3b12'><b>סיסמה זמנית — מוצגת פעם אחת</b><br>שם משתמש: <span dir='ltr'>"+esc(x.username||"")+"</span><br>סיסמה: <code dir='ltr'>"+esc(x.temp_password||"")+"</code><br><span class='muted small'>יש לשלוח להורה באופן פרטי ולבקש ממנו לשנות את הסיסמה לאחר הכניסה.</span><br><button id='copyTempPassword' class='btn soft' type='button' style='margin-top:8px'>העתקת הסיסמה</button></div>";$("copyTempPassword").onclick=async()=>{await navigator.clipboard.writeText(x.temp_password||"");$("copyTempPassword").textContent="הועתק"};}catch(e){if(version!==studentDetailVersion)return;$("studentPasswordResult").classList.remove("hidden");$("studentPasswordResult").innerHTML="<div class='err'>לא ניתן לאפס כרגע את סיסמת ההורה.</div>"}finally{studentMutationInFlight=false;if(version===studentDetailVersion){lockStudentEditor(studentDetailLoading);$("studentClose").disabled=false;}}};
$("studentClose").onclick=()=>{if(studentMutationInFlight)return;++studentDetailVersion;++beltProgressPreviewVersion;clearTimeout(beltProgressPreviewTimer);studentDetailLoading=false;$("studentModal").classList.add("hidden");currentStudentDetail=null;$("studentPasswordResult").innerHTML="";lockStudentEditor(true);};
$("studentsRefresh").onclick=()=>loadStudents().catch(()=>alert("לא ניתן לרענן את רשימת החניכים."));
$("studentSearch").oninput=()=>renderStudents();



const openMatLabels={payment:{awaiting_payment:"ממתין לתשלום",reported_unverified:"דווח · טרם אומת",verified:"תשלום אומת"},booking:{pending_approval:"ממתין לאישור רפי",approved:"המועד אושר",cancelled:"בוטל"}};
let openMatPage=1,openMatPages=1,openMatSearchTimer,openMatLoadVersion=0,openMatItems=[],openMatEdit=null,openMatSaving=false;
function openMatError(){ $("openMatRows").innerHTML="<tr><td colspan='8' class='muted'>לא ניתן לטעון כרגע את הזמנות האולם. אפשר לנסות לרענן.</td></tr>";$("openMatPageInfo").textContent="טעינת ההזמנות נכשלה"; }
function openMatMailLabel(registration,kind){
  const n=(registration.open_mat_notifications||[]).find(x=>x.kind===kind);
  return ({pending:"ממתין לשליחה",processing:"בשליחה",sent:"נשלח דרך Gmail",retry:"ממתין לניסיון נוסף",blocked:"נדרש טיפול בחיבור",uncertain:"יש לבדוק אם נשלח"}[n?.state]||"לא הוגדר")+(n?.sent_at?" · "+fdate(n.sent_at):"");
}
async function loadOpenMat(){
  const version=++openMatLoadVersion;$("openMatPageInfo").textContent="טוען הזמנות…";$("openMatPrev").disabled=true;$("openMatNext").disabled=true;
  try{
    const x=await call({action:"admin_open_mat_list",page:openMatPage,page_size:50,search:$("openMatSearch").value,training_date:$("openMatDate").value});
    if(version!==openMatLoadVersion||!adminReady)return false;
    openMatPage=x.page||1;openMatPages=x.total_pages||1;openMatItems=x.registrations||[];
    $("openMatRows").innerHTML=openMatItems.length?openMatItems.map(r=>"<tr><td><b dir='ltr'>"+esc(r.reference)+"</b><br><span class='muted small'>"+esc(fdate(r.created_at))+"</span></td><td><b>"+esc(r.full_name)+"</b><br><span dir='ltr'>"+esc(r.phone)+"</span><br><span dir='ltr'>"+esc(r.email)+"</span></td><td>"+esc(String(r.training_date).split("-").reverse().join("."))+"<br><b dir='ltr'>"+esc(r.training_time)+"</b></td><td>"+money(r.amount_agorot)+"<br>"+esc(openMatLabels.payment[r.payment_status]||r.payment_status)+"<br><span class='muted small'>"+esc(r.payment_reference||"")+"</span></td><td>"+esc(openMatLabels.booking[r.booking_status]||r.booking_status)+"</td><td>"+esc(openMatMailLabel(r,"participant"))+"</td><td>"+esc(openMatMailLabel(r,"admin"))+"</td><td><button class='btn soft' type='button' data-openmat-edit='"+esc(r.reference)+"'>ניהול הזמנה</button></td></tr>").join(""):"<tr><td colspan='8' class='muted'>אין הזמנות להצגה לפי הסינון.</td></tr>";
    $("openMatPageInfo").textContent="עמוד "+openMatPage+" מתוך "+openMatPages+" · "+(x.total||0)+" הזמנות";
    $("openMatPrev").disabled=openMatPage<=1;$("openMatNext").disabled=openMatPage>=openMatPages;return true;
  }catch(e){if(version===openMatLoadVersion&&adminReady)openMatError();return false;}
}
$("openMatRefresh").onclick=()=>loadOpenMat();
$("openMatSearch").oninput=()=>{++openMatLoadVersion;clearTimeout(openMatSearchTimer);openMatSearchTimer=setTimeout(()=>{openMatPage=1;loadOpenMat()},300)};
$("openMatDate").onchange=()=>{openMatPage=1;loadOpenMat()};
$("openMatClear").onclick=()=>{$("openMatSearch").value="";$("openMatDate").value="";openMatPage=1;loadOpenMat()};
$("openMatPrev").onclick=()=>{if(openMatPage>1){openMatPage--;loadOpenMat()}};
$("openMatNext").onclick=()=>{if(openMatPage<openMatPages){openMatPage++;loadOpenMat()}};
$("openMatRows").onclick=event=>{
  const button=event.target.closest("[data-openmat-edit]");if(!button||openMatSaving)return;
  openMatEdit=openMatItems.find(r=>r.reference===button.dataset.openmatEdit);if(!openMatEdit)return;
  $("openMatModalTitle").textContent=openMatEdit.full_name+" · "+openMatEdit.reference;
  $("openMatModalSummary").textContent=String(openMatEdit.training_date).split("-").reverse().join(".")+" בשעה "+openMatEdit.training_time+" · "+money(openMatEdit.amount_agorot)+" · "+(openMatEdit.payment_reference||"טרם נמסרה אסמכתה");
  $("openMatEditPayment").value=openMatEdit.payment_status;$("openMatEditBooking").value=openMatEdit.booking_status;$("openMatConfirmed").checked=false;$("openMatNote").value="";$("openMatSaveMsg").textContent="";$("openMatModal").showModal();
};
function closeOpenMatEditor(){if(openMatSaving)return;$("openMatModal").close();openMatEdit=null;}
$("openMatModalClose").onclick=closeOpenMatEditor;
$("openMatModal").onclick=event=>{if(event.target===$("openMatModal"))closeOpenMatEditor()};
$("openMatModal").addEventListener("cancel",event=>{if(openMatSaving)event.preventDefault();else openMatEdit=null;});
$("openMatEditForm").onsubmit=async event=>{
  event.preventDefault();if(openMatSaving||!openMatEdit||!$("openMatEditForm").reportValidity())return;
  const payload={action:"admin_open_mat_update",reference:openMatEdit.reference,expected_updated_at:openMatEdit.updated_at,payment_status:$("openMatEditPayment").value,booking_status:$("openMatEditBooking").value,payment_confirmed:$("openMatConfirmed").checked,note:$("openMatNote").value.trim()};
  if(payload.payment_status==="verified"&&openMatEdit.payment_status!=="verified"&&!payload.payment_confirmed){$("openMatSaveMsg").textContent="יש לאשר שבדקת שהתשלום התקבל בפועל.";return;}
  if(payload.booking_status==="approved"&&payload.payment_status!=="verified"){$("openMatSaveMsg").textContent="אישור המועד מחייב תשלום מאומת.";return;}
  openMatSaving=true;for(const id of ["openMatSave","openMatModalClose","openMatEditPayment","openMatEditBooking","openMatConfirmed","openMatNote"])$(id).disabled=true;$("openMatSaveMsg").textContent="שומרים עדכון…";
  try{await call(payload);$("openMatModal").close();openMatEdit=null;await loadOpenMat();}
  catch(error){const labels={STALE_RECORD:"ההזמנה עודכנה בינתיים. סגרו את החלון, רעננו ובדקו את המידע העדכני.",PAYMENT_EVIDENCE_REQUIRED:"יש לאשר קבלת תשלום בפועל.",PAYMENT_REQUIRED:"אישור המועד מחייב תשלום מאומת.",UNAUTHORIZED:"החיבור פג או שאין הרשאה. התחברו מחדש.",INVALID:"בדקו את השדות וכתבו הערת בדיקה של 3–500 תווים."};$("openMatSaveMsg").textContent=labels[error.code]||"לא ניתן לשמור כרגע. נסו שוב.";}
  finally{openMatSaving=false;for(const id of ["openMatSave","openMatModalClose","openMatEditPayment","openMatEditBooking","openMatConfirmed","openMatNote"])$(id).disabled=false;}
};

const gradeLabels={branch:{herzog:"הרצוג",agamim:"אגמים",waldberg:"וולדנברג"},group:{beginners:"מתחילים",advanced:"מתקדמים",youth:"נוער",adults:"בוגרים"},rank:{white:"לבן",yellow:"צהוב",orange:"כתום",green:"ירוק",blue:"כחול"},method:{bit:"Bit",paybox:"PayBox",cash:"מזומן"},payment:{awaiting_payment:"ממתין לתשלום",reported_unverified:"דווח · טרם אומת",verified:"תשלום אומת"},registration:{pending:"ממתין לאישור",approved:"השתתפות אושרה",cancelled:"בוטל"}};
let gradePage=1,gradePages=1,gradeItems=[],gradeEdit=null,gradeSearchTimer,gradeLoadVersion=0;
function gradeError(){$("gradeRows").innerHTML="<tr><td colspan='8' class='muted'>לא ניתן לטעון כרגע הרשמות למבחני דרגה. נסו לרענן.</td></tr>";$("gradePageInfo").textContent="טעינת הרשמות נכשלה";}
async function loadGradeExams(){
  window.rdRefresh?.();gradeDirectory??=setupGradeDirectory();gradeDirectory?.();
  const version=++gradeLoadVersion;$("gradePageInfo").textContent="טוען הרשמות…";
  try{const x=await call({action:"admin_grade_exam_list",page:gradePage,page_size:50,search:$("gradeSearch").value,branch:$("gradeBranch").value,group_name:$("gradeGroup").value,current_rank:$("gradeRank").value,payment_status:$("gradePayment").value,registration_status:$("gradeRegistration").value});
  if(version!==gradeLoadVersion||!adminReady)return false;
  gradePage=x.page||1;gradePages=x.total_pages||1;gradeItems=x.registrations||[];
  $("gradeRows").innerHTML=gradeItems.length?gradeItems.map(r=>"<tr><td><b dir='ltr'>"+esc(r.reference)+"</b><br><span class='muted small'>"+esc(fdate(r.created_at))+"<br>עונה "+esc(r.exam_season)+"</span></td><td><b>"+esc(r.full_name)+"</b></td><td>"+esc(r.contact_name)+"<br><span dir='ltr'>"+esc(r.contact_phone)+"</span><br><span dir='ltr'>"+esc(r.contact_email)+"</span></td><td>"+esc(gradeLabels.branch[r.branch])+"<br>"+esc(gradeLabels.group[r.group_name])+"</td><td>"+esc(gradeLabels.rank[r.current_rank])+"</td><td>"+money(r.amount_agorot)+" · "+esc(gradeLabels.method[r.payment_method])+"<br><b>"+esc(gradeLabels.payment[r.payment_status])+"</b><br><span class='muted small'>"+esc(r.payment_reference)+"</span></td><td>"+esc(gradeLabels.registration[r.registration_status])+"</td><td><button class='btn soft' type='button' data-grade-edit='"+esc(r.id)+"'>ניהול בקשה</button></td></tr>").join(""):"<tr><td colspan='8' class='muted'>אין הרשמות להצגה לפי הסינון.</td></tr>";
  $("gradePageInfo").textContent="עמוד "+gradePage+" מתוך "+gradePages+" · "+(x.total||0)+" הרשמות";
  $("gradePrev").disabled=gradePage<=1;$("gradeNext").disabled=gradePage>=gradePages;return true;
  }catch(e){if(version===gradeLoadVersion&&adminReady)gradeError();return false;}
}
$("gradeRefresh").onclick=()=>loadGradeExams().catch(gradeError);
$("gradeSearch").oninput=()=>{clearTimeout(gradeSearchTimer);gradeSearchTimer=setTimeout(()=>{gradePage=1;loadGradeExams().catch(gradeError)},300)};
for(const id of ["gradeBranch","gradeGroup","gradeRank","gradePayment","gradeRegistration"])$(id).onchange=()=>{gradePage=1;loadGradeExams().catch(gradeError)};
$("gradeClear").onclick=()=>{for(const id of ["gradeSearch","gradeBranch","gradeGroup","gradeRank","gradePayment","gradeRegistration"])$(id).value="";gradePage=1;loadGradeExams().catch(gradeError)};
$("gradePrev").onclick=()=>{if(gradePage>1){gradePage--;loadGradeExams().catch(gradeError)}};
$("gradeNext").onclick=()=>{if(gradePage<gradePages){gradePage++;loadGradeExams().catch(gradeError)}};
$("gradeRows").onclick=event=>{
  const button=event.target.closest("[data-grade-edit]");if(!button)return;
  gradeEdit=gradeItems.find(r=>r.id===button.dataset.gradeEdit);if(!gradeEdit)return;
  $("gradeModalTitle").textContent=gradeEdit.full_name+" · "+gradeEdit.reference;
  $("gradeModalSummary").textContent=[gradeLabels.branch[gradeEdit.branch],gradeLabels.group[gradeEdit.group_name],"דרגה נוכחית: "+gradeLabels.rank[gradeEdit.current_rank],"100 ₪ ב־"+gradeLabels.method[gradeEdit.payment_method],gradeEdit.payment_reference||"טרם נמסרה אסמכתה"].join(" · ");
  $("gradeEditPayment").value=gradeEdit.payment_status;$("gradeEditRegistration").value=gradeEdit.registration_status;$("gradeConfirmed").checked=false;$("gradeNote").value="";$("gradeSaveMsg").textContent="";$("gradeModal").showModal();
};
$("gradeModalClose").onclick=()=>$("gradeModal").close();
$("gradeModal").onclick=event=>{if(event.target===$("gradeModal"))$("gradeModal").close()};
$("gradeEditForm").onsubmit=async event=>{
  event.preventDefault();if(!gradeEdit||!$("gradeEditForm").reportValidity())return;
  if($("gradeEditPayment").value==="verified"&&gradeEdit.payment_status!=="verified"&&!$("gradeConfirmed").checked){$("gradeSaveMsg").textContent="יש לאשר שבדקת וקיבלת את התשלום בפועל.";return;}
  $("gradeSave").disabled=true;$("gradeSaveMsg").textContent="שומרים עדכון…";
  try{await call({action:"admin_grade_exam_update",id:gradeEdit.id,expected_updated_at:gradeEdit.updated_at,payment_status:$("gradeEditPayment").value,registration_status:$("gradeEditRegistration").value,payment_confirmed:$("gradeConfirmed").checked,note:$("gradeNote").value.trim()});$("gradeModal").close();gradeEdit=null;await loadGradeExams();}
  catch(error){const labels={STALE_RECORD:"הבקשה עודכנה בינתיים. סגרו את החלון, רעננו ובדקו את המידע העדכני.",PAYMENT_EVIDENCE_REQUIRED:"יש לאשר קבלת תשלום בפועל.",PAYMENT_REQUIRED:"אישור השתתפות מחייב תשלום מאומת.",UNAUTHORIZED:"החיבור פג או שאין הרשאה. התחברו מחדש.",INVALID:"בדקו את השדות וכתבו הערת בדיקה של 3–500 תווים."};$("gradeSaveMsg").textContent=labels[error.code]||"לא ניתן לשמור כרגע. נסו שוב.";}
  finally{$("gradeSave").disabled=false;}
};


let beltProgressPreviewVersion=0,beltProgressPreviewTimer;
async function syncBeltProgressPreview(){
  const version=++beltProgressPreviewVersion,rank=$("sCurrentRank").value.trim(),childId=currentStudentDetail?.child?.id;
  if(!childId||studentDetailLoading)return;
  const hint=$("sProgressHint");
  if(!rank){$("sProgress").value="";window.RyokuBeltGauge.render($("sProgressGauge"),{percent:null,rank});hint.textContent="יש לבחור דרגת חגורה לחישוב ההתקדמות.";return;}
  try{
    const {data,error}=await sb.rpc("belt_progress_percent",{rank});
    if(version!==beltProgressPreviewVersion||currentStudentDetail?.child?.id!==childId||$("sCurrentRank").value.trim()!==rank)return;
    if(error)throw error;
    $("sProgress").value=data===null?"":Number(data);
    window.RyokuBeltGauge.render($("sProgressGauge"),{percent:data,rank});
    hint.textContent=data===null?"דרגת החגורה טרם זוהתה. אפשר להשתמש בשם הצבע בעברית או באנגלית.":"מחושב לפי החגורה הנוכחית · לבנה 0% · שחורה 100%.";
  }catch{
    if(version===beltProgressPreviewVersion){window.RyokuBeltGauge.render($("sProgressGauge"),{percent:null,rank});hint.textContent="מחושב אוטומטית לפי החגורה לאחר השמירה.";}
  }
}
$("sCurrentRank").addEventListener("input",()=>{
  ++beltProgressPreviewVersion;
  clearTimeout(beltProgressPreviewTimer);
  $("sProgress").value="";
  window.RyokuBeltGauge.render($("sProgressGauge"),{percent:null,rank:$("sCurrentRank").value,state:"loading"});
  $("sProgressHint").textContent="מחשב לפי החגורה…";
  beltProgressPreviewTimer=setTimeout(()=>syncBeltProgressPreview(),250);
});


function updateStudentDocument(){const passport=$("sStudentIdType").value==="passport",foreign=$("sStudentIdType").value==="foreign_id";$("sStudentIdLabel").textContent=passport?"מספר דרכון החניך":foreign?"מספר מזהה לתושב/ת זר/ה":"מספר תעודת זהות החניך";$("sStudentId").setAttribute("inputmode",passport?"text":"numeric");$("sStudentId").setAttribute("maxlength",passport?"20":"9");$("sStudentId").setAttribute("pattern",passport?"[A-Za-z0-9]{5,20}":foreign?"[0-9]{9}":"[0-9]{5,9}")}
$("sStudentIdType").onchange=updateStudentDocument;


// Keep verified ranks separate from the belt declared at registration.
function setupGradeDirectory(){
 const panel=document.getElementById('panel-grading');
 if(!panel)return;
 const section=document.createElement('section');
 section.className='card';
 section.innerHTML=`<h2>חניכים ודרגות</h2>
 <p>הדרגה המאושרת מסתנכרנת עם כרטיסי החניכים במערכת הנוכחות. ביטול הרשמה למבחן אינו מבטל מנוי.</p>
 <div class="row"><input type="search" aria-label="חיפוש בכרטיסים" placeholder="שם, סניף או קבוצה">
 <select aria-label="מצב מנוי"><option>פעילים</option><option>ארכיון</option></select>
 <button type="button" class="btn soft">רענון כרטיסים</button></div>
 <p role="status"></p><div style="overflow:auto"><table><thead><tr><th>חניך/ה</th><th>סניף וקבוצה</th><th>דרגה מאושרת</th><th>מנוי</th></tr></thead><tbody></tbody></table></div>`;
 panel.append(section);
 const [search,filter,refresh,status,body]=['input','select','button','p[role]','tbody'].map(q=>section.querySelector(q));
 let rows=[],busy=false;
 function renderDirectory(){
  body.replaceChildren();
  for(const r of rows){
   const name=[r.first_name,r.last_name].join(' ').trim();
   const location=r.branch+' · '+r.group_name;
   if(r.archived!==Boolean(filter.selectedIndex)||!(name+' '+location).includes(search.value.trim()))continue;
   const tr=body.insertRow();
   tr.insertCell().textContent=name;
   tr.insertCell().textContent=location;
   const rank=tr.insertCell(),membership=tr.insertCell();
   rank.textContent=r.rank||'טרם הוזנה';
   function button(cell,label,action){
    const b=document.createElement('button');
    b.type='button';b.className='btn soft';b.textContent=label;b.onclick=action;cell.append(' ',b);
   }
   if(!r.archived)button(rank,'עדכון',()=>{
    const value=prompt('דרגה מאושרת עבור '+name,r.rank);
    if(value===null||value.trim()===r.rank)return;
    if(!value.trim()||value.trim().length>80){status.textContent='יש להזין דרגה באורך עד 80 תווים';return;}
    syncDirectory([{id:r.id,base:r.rank,rank:value.trim()}]);
   });
   if(r.id.length===36)membership.textContent='לפי מנויי האקדמיה';
   else button(membership,r.archived?'חידוש מנוי':'סימון ביטול מנוי',()=>{
    if(confirm((r.archived?'להחזיר לפעילים את ':'המנוי כבר בוטל ולהעביר לארכיון את ')+name+'? פעולה זו אינה משנה חיובים.'))syncDirectory([{id:r.id,archived:!r.archived}]);
   });
  }
  status.textContent=body.rows.length+' כרטיסים';
 }
 async function syncDirectory(edits=[]){
  if(busy)return;
  busy=true;refresh.disabled=true;status.textContent='מסנכרן כרטיסים…';
  try{
   const {data,error}=await sb.rpc('sync_grade_roster',{secret:'',edits});
   if(error)throw error;
   rows=data.rows;renderDirectory();
   if(data.conflicts.length)status.textContent='הדרגה השתנתה במקביל. בדקו את הערך העדכני לפני שמירה נוספת.';
  }catch{status.textContent='לא ניתן לסנכרן את הכרטיסים. יש לרענן ולבדוק את החיבור.';}
  finally{busy=false;refresh.disabled=false;}
 }
 search.oninput=filter.onchange=renderDirectory;
 refresh.onclick=()=>syncDirectory();
 return syncDirectory;
}
let gradeDirectory;

