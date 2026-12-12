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
 const [open,future]=await Promise.all([publicCall('rd_schedule'),publicCall('rd_upcoming')]);
 const dates=[...open,...future];
 const d=dates.find(x=>x.id===slot);
 const info=x=>'<div class="rdItem"><h2>'+rdEsc(x.title)+'</h2><strong>'+rdWhen(x.starts)+' · '+rdEsc(x.venue)+'</strong><p>'+(x.opens?'פתיחת הרשמה · '+rdWhen(x.opens)+' · עד '+x.capacity+' חניכים':x.left?'נותרו '+x.left+' מקומות':'המועד מלא')+'<br>סיום הרשמה · '+rdWhen(Date.parse(x.closes)-1000)+' לפי שעון ישראל</p></div>';
 publicBox.innerHTML='<p>ההרשמה מיועדת לחניכים פעילים בלבד. יש להזין את השם המלא כפי שמופיע בכרטיס החניך, את סניף האימונים ואת הקבוצה. חניכי אגמים משתי הקבוצות בוחרים במתחילים ובסניף אגמים. השיבוץ למבחן נעשה אוטומטית עם שמירת ההרשמה.</p>';
 if(!d){
 if(slot)publicBox.innerHTML+='<p>המועד המבוקש אינו זמין.</p>';
 publicBox.innerHTML+=dates.map(x=>info(x)+(x.left?'<a class="rdAction" href="?event='+x.id+'">לפרטי ההרשמה</a>':'')).join('')||'<p>אין כרגע מועדים זמינים.</p>';return;
 }
 publicBox.innerHTML+=info(d);
 if(d.left)publicBox.innerHTML+='<p>עלות המבחן 100 ₪. יש לבחור בטופס בקבוצת '+rdEsc(d.audience)+'. ההשתתפות מותנית באישור הצוות. אם כבר נרשמתם, אין לשלם שוב.</p><a class="rdAction" href="https://ryokudoacademy.com/grade-exams">להרשמה באתר</a>';
 publicBox.innerHTML+='<p><a href="exams.html">לכל המועדים</a></p>';
}
schedule().catch(()=>publicBox.textContent='לא ניתן להתחבר. נסו שוב בעוד רגע.');