const publicBox=document.getElementById('publicBox');
async function publicCall(op,p={}){
 const res=await fetch('https://zwgpvwxdofjidshsiaek.supabase.co/rest/v1/rpc/'+op,{method:'POST',headers:{apikey:'sb_publishable_ghdkoJZwwRIvKTsRJXr2xA_Jhfi9NS6','Content-Type':'application/json'},body:JSON.stringify(p)});
 if(!res.ok)throw Error();return res.json();
}
async function schedule(){
 if(location.hash){
 document.querySelector('h1').textContent='אימות תעודת דרגה';
 const token=location.hash.slice(1);
 const r=/^[0-9a-f-]{36}$/.test(token)?await publicCall('rd_verify',{token}):null;
 publicBox.innerHTML=r?`<span class="rdTag ok">הנפקה רשומה באקדמיה</span><h2>${rdStripe(r.belt)}</h2><strong dir="ltr">RD-${String(r.serial).padStart(7,'0')}</strong> · ${rdEsc(r.day.split('-').reverse().join('/'))}<p>השוו את הדרגה, התאריך והמספר לתעודה שבידיכם. האימות אינו מאשר את זהות המחזיק.</p>`:'לא נמצאה תעודה תואמת.';return;
 }
 const slot=new URLSearchParams(location.search).get('event');
 const dates=await publicCall('rd_schedule');
 const d=dates.find(x=>x.id===slot);
 if(!d){
 publicBox.innerHTML=(slot?'<p>המועד אינו פתוח להרשמה כרגע.</p>':'')+'<h2>מועדים פתוחים</h2>'+ (dates.map(x=>`<div class="rdItem"><a href="?event=${x.id}">${rdEsc(x.title)} · ${rdWhen(x.starts)}</a><br>${rdEsc(x.venue)} · ${x.left} מקומות פנויים</div>`).join('')||'<p>אין כרגע מועדים פתוחים לשיבוץ.</p>')+'<a class="rdAction" href="https://ryokudoacademy.com/grade-exams">הרשמה כללית באתר</a>';return;
 }
 publicBox.innerHTML=`<h2>${rdEsc(d.title)}</h2><strong>${rdWhen(d.starts)} · ${rdEsc(d.venue)}</strong><p>${rdEsc(d.audience)} · ${d.left} מקומות פנויים<br>סיום הרשמה · ${rdWhen(d.closes)} לפי שעון ישראל</p>`;
 if(!d.left){publicBox.innerHTML+='<a href="exams.html">המועד מלא · לכל המועדים</a>';return}
 publicBox.innerHTML+=`<h3>1. הרשמה באתר · 100 ₪</h3><p>אם כבר קיבלתם קוד הרשמה, המשיכו ישירות לשלב השני. אין לשלם שוב.</p><a class="rdAction" target="_blank" rel="noopener" href="https://ryokudoacademy.com/grade-exams">פתיחת ההרשמה בלשונית חדשה</a>
 <h3>2. שיבוץ למועד זה</h3><p>חזרו לכאן אחרי ההרשמה. המקום נשמר רק לאחר אישור השיבוץ ובהתאם לזמינות. ההשתתפות כפופה לאישור הצוות.</p>
 <form><label>קוד הרשמה<input dir="ltr" required maxlength="20" name="ref" placeholder="GE-…"></label><label>הטלפון שהוזן בהרשמה<input dir="ltr" type="tel" required maxlength="16" name="phone"></label><button class="rdAction">שמירת מקום במועד זה</button></form><p role="status"></p>`;
 const f=publicBox.querySelector('form'),s=publicBox.querySelector('[role=status]');
 f.onsubmit=async e=>{e.preventDefault();f.querySelector('button').disabled=true;try{
 if(await publicCall('rd_book',{slot,...Object.fromEntries(new FormData(f))})){f.remove();s.textContent='המקום נשמר. אישור ההשתתפות יינתן על ידי צוות האקדמיה.'}
 else s.textContent='השיבוץ לא הושלם. בדקו את הפרטים, את זמינות המועד או פנו לצוות אם כבר שובצתם.'
 }catch{s.textContent='שגיאת חיבור. נסו שוב.'}finally{f.querySelector('button').disabled=false}};
}
schedule().catch(()=>publicBox.textContent='לא ניתן להתחבר. נסו שוב בעוד רגע.');
