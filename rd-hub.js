let rdBoard,rdView='נרשמים',rdEvent='',rdFocus='',rdEpoch=0,rdSearch='';
const rdOpt=(v,t,x)=>'<option value="'+rdEsc(v)+'" '+(v===x?'selected':'')+'>'+rdEsc(t)+'</option>';
const rdBOpts=b=>Object.entries(rdNames).map(([v,t])=>rdOpt(v,t,b)).join('');
const rdInput=(name,t,value='',type='text',extra='')=>`<label>${t}<input required type="${type}" name="${name}" value="${rdEsc(value)}" ${extra}></label>`;
const rdBtn=(label,act,id='')=>`<button type="button" data-do="${act}" data-id="${rdEsc(id)}">${label}</button>`;
const rdLocal=t=>t?new Date(t).toLocaleString('sv-SE',{timeZone:'Asia/Jerusalem'}).slice(0,16).replace(' ','T'):'';
const rdLink=id=>new URL('exams.html?event='+id,location.href).href;
function rdEligibility(s,coach){
 const q=rdBoard.rules,problems=[],missing=[];
 if(!s)return '<span class="rdTag">נדרש שיוך כרטיס</span>';
 if(s.membership===false)problems.push('מנוי אינו פעיל');
 if(s.membership==null)missing.push('מנוי לא מאומת');
 if(!coach)missing.push('אישור מדריך');
 if(!q.days)missing.push('הגדרת ספים');
 else{
 if(!s.total&&(q.minimum||q.pct))missing.push('אין נתוני נוכחות');
 else if(s.att<q.minimum||s.att*100<s.total*q.pct)problems.push('נוכחות מתחת לסף');
 if(q.tenure){
 if(!s.last)missing.push('חסר תאריך קבלת דרגה');
 else{const start=new Date(s.last);start.setUTCMonth(start.getUTCMonth()+q.tenure);if(start.toISOString().slice(0,10)>rdDate())problems.push('ותק קצר');}
 }}
 return '<span class="rdTag '+(problems.length?'warn':missing.length?'':'ok')+'">'+([...problems,...missing].join(' · ')||'עומד בתנאים')+'</span> '+(s.total?s.att+' מתוך '+s.total+' ימי אימון · '+Math.round(s.att*100/s.total)+'%':'')+' '+rdEsc(s.rank)+' '+(s.next?' ← '+rdEsc(s.next):'');
}
async function rdManage(op,p={}){
 const {data,error}=await sb.rpc('rd_manager',{op,p});if(error||!adminReady)throw Error(error?.message);return data;
}
async function rdLoad(){
 if(!adminReady)return;
 const seq=++rdEpoch;
 let box=document.getElementById('rdHub');
 if(!box){box=document.createElement('section');box.id='rdHub';document.getElementById('gradeExamsCard').before(box);box.textContent='טוען את לוח המבחנים…'}
 try{const data=await rdManage('board');if(seq!==rdEpoch||!box.isConnected)return;rdBoard=data;rdDraw()}
 catch{if(seq===rdEpoch){box.innerHTML='טעינת הנתונים נכשלה. '+rdBtn('ניסיון נוסף','reload');box.onclick=rdLoad}}
}
function rdDraw(){
 const box=document.getElementById('rdHub');if(!box||!rdBoard)return;
 const {people,entries,stock,dates,rules}=rdBoard;
 const all=entries.filter(r=>!rdEvent||r.event===rdEvent||(rdEvent==='none'&&!r.event));
 const money=r=>r.reduce((sum,x)=>sum+x.fee/100,0).toLocaleString('he-IL')+' ₪';
 const metrics={'נרשמים':all,'ממתינים לאישור':all.filter(x=>!x.approved),'לגבייה':all.filter(x=>!x.paid),'שולם':all.filter(x=>x.paid),'עברו':all.filter(x=>x.result==='passed'),'להנפקה':all.filter(x=>x.result==='passed'&&!x.issued),'הונפקו':all.filter(x=>x.issued)};
 const dateLabel=d=>d.starts?rdWhen(d.starts):rdDay(d.draft_day)+' · שעה טרם נקבעה';
 const dateOpts=id=>dates.map(d=>rdOpt(d.id,d.title+' · '+dateLabel(d),id)).join('');
 const match=t=>t.toLowerCase().includes(rdSearch.toLowerCase());
 const person=r=>people.find(s=>s.id===r.student);
 const selected=entries.find(x=>x.id===rdFocus);
 const detail=dates.find(d=>d.id===rdFocus);
 const field=rdInput;
 let html='';
 if(rdView==='מועדים'){
 const d=detail||{};
 html=`<h3>${d.id?'עריכת מועד':'יצירת מועד'}</h3><form data-op="event"><div class="rdGrid">${field('title','שם המבחן',d.title,'text','maxlength=90')}${field('venue','סניף ואולם',d.venue)}<label>קבוצת מבחן<select name="audience" required>${rdOpt('','בחרו קבוצה')+['מתחילים','מתקדמים','נוער','בוגרים'].map(v=>rdOpt(v,v,d.audience)).join('')}</select></label><label>בוחנים (אפשר להשלים בהמשך)<input name="examiner" value="${rdEsc(d.examiner)}"></label>${field('starts','מועד המבחן'+(!d.starts&&d.draft_day?' · '+rdDay(d.draft_day):''),rdLocal(d.starts),'datetime-local')}${field('opens','פתיחת הרשמה',rdLocal(d.opens||Date.now()),'datetime-local')}${field('closes','סגירת הרשמה',rdLocal(d.closes),'datetime-local')}${field('capacity','מספר מקומות',d.capacity,'number','min=1 max=2000')}</div>
 <p>שעון ישראל · מחיר ההרשמה באתר 100 ₪</p><label><input type="checkbox" name="enabled" ${d.enabled?'checked':''}> פרסום אוטומטי בטווח שנבחר</label><button class="rdAction">שמירת מועד</button> ${d.id?rdBtn('ביטול עריכה','edit'):''}</form>`;
 for(const x of dates){
 const count=entries.filter(r=>r.event===x.id).length;
 const state=x.draft_day?'טיוטה':!x.enabled?'מוסתר':Date.now()<Date.parse(x.opens)?'טרם נפתח':Date.now()>=Date.parse(x.closes)?'סגור':count>=x.capacity?'מלא':'פתוח';
 html+=`<div class="rdItem"><strong>${rdEsc(x.title)} · ${dateLabel(x)}</strong> <span class="rdTag">${state} · ${x.capacity?count+'/'+x.capacity:'טרם נקבעה מכסה'}</span><br>${rdEsc([x.venue,x.audience,x.examiner||'בוחנים טרם נקבעו'].filter(Boolean).join(' · '))}<br>${rdBtn('עריכה','edit',x.id)}${rdBtn('רשימת נבחנים','slot',x.id)}${x.enabled?rdBtn('קישור וקוד QR','qr',x.id):''}<div id="qr-${x.id}"></div></div>`;
 }
 }else if(rdView==='זכאות'){
 html=`<h3>תנאי המלצה למבחן</h3><p>בדיקה לפי נוכחות מתועדת, מנוי, ותק מהתעודה האחרונה ואישור מדריך. ההכרעה נשארת בידי המדריך. נתון חסר מצריך בדיקה.</p>
 <form data-op="rules"><div class="rdGrid">${field('days','תקופת בדיקה בימים',rules.days,'number','min=1 max=3650')}${field('minimum','מינימום ימי אימון',rules.minimum,'number','min=0')}${field('pct','אחוז נוכחות נדרש',rules.pct,'number','min=0 max=100')}${field('tenure','חודשי ותק בדרגה',rules.tenure,'number','min=0 max=120')}</div><button class="rdAction">שמירת תנאים</button></form>`;
 for(const s of people.filter(x=>match(x.name+' '+x.branch)&&(!rdEvent||all.some(r=>r.student===x.id)))){
 const plans=all.filter(r=>r.student===s.id);
 html+='<div class="rdItem"><strong>'+rdEsc(s.name+' · '+s.branch)+'</strong><br>'+rdEligibility(s,plans.length===1&&plans[0].coach)+' '+plans.map(r=>rdBtn('בדיקת '+rdEsc(r.ref),'plan',r.id)).join('')+'</div>';
 }
 }else if(rdView==='מלאי ומסירה'){
 html=`<h3>מלאי חגורות מרכזי</h3><details><summary>ייבוא מגיבוי המלאי המקומי</summary><p>בחרו קובץ JSON של המלאי. רק שורות חגורה מזוהות יוצגו לבדיקה. אשרו כל שינוי כמות בנפרד.</p><input type="file" id="rdFile" accept=".json"><div id="rdReview"></div></details><p>ניפוק מהמלאי מתבצע בעת מסירה בלבד. הזינו כמות חיובית לקליטה או שלילית לתיקון. החוסרים מוצגים לפי הסינון שנבחר.</p>
 <form data-op="stock"><div class="rdGrid"><label>חגורה<select name="belt">${rdBOpts()}</select></label>${field('size','מידה בס״מ','','text','maxlength=16')}${field('delta','שינוי בכמות','','number','min=-50000 max=50000')}</div><button class="rdAction">עדכון מלאי</button></form>`;
 const need=all.filter(x=>x.approved&&!x.delivered&&!['failed','absent'].includes(x.result));
 const pairs=new Map([...stock,...need.filter(x=>x.size&&x.belt)].map(x=>[x.belt+'|'+x.size,x]));
 for(const {belt,size} of pairs.values()){
 const qty=stock.find(x=>x.belt===belt&&x.size===size)?.qty||0;
 const demand=need.filter(r=>r.belt===belt&&r.size===size).length;
 html+='<div class="rdItem">'+rdStripe(belt)+' · '+rdEsc(size)+' · נדרש '+demand+' · במלאי '+qty+' <span class="rdTag '+(qty<demand?'warn':'ok')+'">להזמין '+Math.max(0,demand-qty)+'</span></div>';
 }
 html+='<h3>הכנה לטקס · '+need.length+' חניכים</h3>'+rdBtn('הדפסת רשימה','print');
 for(const r of need.filter(r=>match(r.name)))html+='<div class="rdItem">'+rdEsc(r.name)+' '+(r.belt?rdStripe(r.belt):'חסרה דרגה')+' · '+rdEsc(r.size||'חסרה מידה')+' '+rdBtn('הכנה','plan',r.id)+(r.issued&&r.size?rdBtn('מסירת חגורה','deliver',r.id):'')+'</div>';
 }else{
 if(selected){
 const r=selected;
 html=`<form data-op="plan"><h3>${rdEsc(r.name)} · ${rdEsc(r.ref)}</h3><div class="rdGrid"><label>מועד<select name="slot">${rdOpt('','טרם שובץ')+dateOpts(r.event)}</select></label><label>כרטיס חניך<select name="student">${rdOpt('','טרם שויך')+people.filter(s=>!s.id.startsWith('exam-')||s.id==='exam-'+r.id).map(s=>rdOpt(s.id,s.name+' · '+s.branch+' · '+s.rank+' · '+s.id.slice(-6),r.student)).join('')}</select></label><label>דרגת יעד<select name="belt">${rdOpt('','טרם נקבעה')+rdBOpts(r.belt)}</select></label><label>מידת חגורה בס״מ<input name="size" maxlength="16" value="${rdEsc(r.size)}"></label></div>
 <label><input type="checkbox" name="coach" ${r.coach?'checked':''}> אישור מקצועי של המדריך</label><p>לאחר תיעוד תוצאה, הכרטיס והדרגה מתעדכנים במסך התוצאות.</p><button class="rdAction">שמירת שיבוץ</button>${rdBtn('סגירה','edit')}</form>`;
 }
 const list=(metrics[rdView]||all).filter(r=>match(r.name+' '+r.ref));
 html+='<h3>'+rdView+' · '+list.length+'</h3>';
 for(const r of list)html+=`<div class="rdLine rdItem"><div><strong>${rdEsc(r.name)} · ${rdEsc(gradeLabels.branch[r.branch]||r.branch)}</strong> · ${rdEsc(dates.find(d=>d.id===r.event)?.title||'ללא מועד')}<br>${r.paid?'שולם':'ממתין לתשלום'} · ${r.approved?'מאושר':'ממתין לאישור'} · ${r.belt?rdStripe(r.belt):'דרגת יעד טרם נקבעה'}<br>${rdEligibility(person(r),r.coach)}</div><div>${r.delivered?'נמסרה חגורה':rdBtn('שיבוץ ומידה','plan',r.id)}${rdBtn(r.issued?'לתעודה':r.approved?'לתוצאה':'לבקשה',r.approved?'result':'registration',r.id)}</div></div>`;
 if(!list.length)html+='<p>אין הרשמות להצגה בבחירה זו.</p>';
 }
 box.innerHTML=`<div class="rdHero"><small>RYOKU–DO · GRADING</small><h2>מרכז מבחני הדרגה</h2>תכנון, זכאות ומסירת חגורות${dates.filter(x=>x.draft_day>=rdDate()).sort((a,b)=>(a.starts||a.draft_day).localeCompare(b.starts||b.draft_day)).map(x=>"<div>"+rdEsc(x.title)+" · "+dateLabel(x)+" · טיוטה"+(x.closes?' · הרשמה עד '+rdWhen(new Date(Date.parse(x.closes)-1000)):'')+"</div>").join("")}</div><div class="rdPad">
 <div class="rdFlex"><label>מועד<select id="rdSlot">${rdOpt('','כל המועדים',rdEvent)+rdOpt('none','ללא שיבוץ',rdEvent)+dateOpts(rdEvent)}</select></label>${rdBtn('רענון','reload')}<a href="exams.html" target="_blank" rel="noopener">לוח מועדים להורים</a>${rdBtn('הרשמות ותשלומים','registration')}${rdBtn('תוצאות וארכיון','result')}</div>
 <div class="rdMetrics">${Object.entries(metrics).map(([k,v])=>`<button data-do="view" data-id="${k}">${k}<strong>${v.length}</strong>${['שולם','לגבייה'].includes(k)?money(v):''}</button>`).join('')}</div>
 <div class="rdFlex">${['נרשמים','מועדים','זכאות','מלאי ומסירה'].map(k=>`<button data-do="view" data-id="${k}" aria-pressed="${k===rdView}">${k}</button>`).join('')}</div>
 <p role="status"></p>${rdView==='מועדים'?'':'<input id="rdSearch" type="search" aria-label="חיפוש" placeholder="חיפוש לפי שם" value="'+rdEsc(rdSearch)+'">'}<div class="rdContent">${html}</div></div>`;
 const file=box.querySelector('#rdFile');
 if(file)file.onchange=async()=>{
 const review=box.querySelector('#rdReview');
 try{
 const data=JSON.parse(await file.files[0].text()),rows=data.inventory||data.modules?.inventory?.inventory;
 const seen=new Map();
 for(const row of rows){
 const name=String(row.productName||row.name||'').toLowerCase();
 if(!/חגור|belt/.test(name))continue;
 const belt=Object.keys(rdNames).find(k=>name.includes(k)||name.includes(rdNames[k].split(' ')[0].slice(0,-1))||(k==='orange'&&name.includes('כתום'))||(k==='brown'&&name.includes('חום')));
 const size=String(row.size||'').trim(),qty=Number(row.quantity);
 if(!belt||!size||!Number.isInteger(qty)||qty<0||row.quantity==null)continue;
 const key=belt+'|'+size;seen.set(key,{belt,size,qty:qty+(seen.get(key)?.qty||0)});
 }
 review.textContent=seen.size?'השוו מול המלאי באתר לפני אישור.':'לא זוהו חגורות עם צבע ומידה.';
 for(const {belt,size,qty} of seen.values()){
 const old=stock.find(x=>x.belt===belt&&x.size===size)?.qty||0;
 const row=document.createElement('div');row.className='rdItem';
 row.innerHTML=rdStripe(belt)+' · '+rdEsc(size)+' · באתר '+old+' · בקובץ '+qty+' ';
 if(qty!==old){
 const b=document.createElement('button');b.type='button';b.textContent='החלת כמות';
 b.onclick=async()=>{if(!confirm('לעדכן את הכמות מ־'+old+' ל־'+qty+'?'))return;b.disabled=true;
 try{await rdManage('stock',{belt,size,delta:qty-old,expected:old});b.textContent='נשמר · רעננו בסיום';}
 catch{b.textContent='לא נשמר · רעננו ובדקו שוב'}};
 row.append(b);
 }review.append(row)
 }
 }catch{review.textContent='לא ניתן לקרוא את גיבוי המלאי.'}
 };
 const message=t=>box.querySelector('[role=status]').textContent=t;
 box.querySelector('#rdSlot').onchange=e=>{rdEvent=e.target.value;rdFocus='';rdDraw()};
 box.classList.toggle('printingStock',rdView==='מלאי ומסירה');const search=box.querySelector('#rdSearch');
 if(search)search.oninput=()=>{rdSearch=search.value;rdDraw();const next=box.querySelector('#rdSearch');next.focus({preventScroll:true});next.setSelectionRange(rdSearch.length,rdSearch.length)};
 async function save(op,p,b){
 b.disabled=true;
 try{await rdManage(op,p);rdFocus='';await rdLoad();message('השינויים נשמרו')}
 catch(e){message(({FULL:'אין די מקומות במועד',STOCK:'אין מלאי זמין במידה ובצבע שנבחרו',LOCKED:'הרשומה נעולה'})[e.message]||'השמירה נכשלה. בדקו את הנתונים, טווח התאריכים והכמויות.');box.querySelector('[role=status]').scrollIntoView({block:'center'})}
 finally{b.disabled=false}
 }
 box.onsubmit=e=>{
 e.preventDefault();const f=e.target,p=Object.fromEntries(new FormData(f)),op=f.dataset.op;
 if(op==='event'){p.slot=detail?.id||null;p.enabled=f.elements.enabled.checked}
 if(op==='plan'){p.id=selected.id;p.coach=f.elements.coach.checked;for(const k of ['student','slot','belt'])p[k]=p[k]||null}
 save(op,p,e.submitter)
 };
 box.onclick=e=>{
 const b=e.target.closest('button[data-do]');if(!b)return;
 const {do:action,id}=b.dataset;
 if(action==='reload')return rdLoad();
 if(action==='print')return window.print();
 if(action==='deliver'){if(confirm('לאשר מסירת חגורה עבור '+entries.find(r=>r.id===id).name+' והפחתה מהמלאי?'))save(action,{id},b);return}
 if(action==='qr'){
 const url=rdLink(id),area=document.getElementById('qr-'+id);
 area.innerHTML='<canvas width="320" height="320"></canvas><a target="_blank" rel="noopener" href="'+rdEsc(url)+'">פתיחת דף המועד</a><input readonly aria-label="קישור להעתקה" value="'+rdEsc(url)+'">';
 rdCode(area.firstChild.getContext('2d'),url,0,0,320);area.lastChild.select();return;
 }
 if(action==='registration'||action==='result'){
 const el=document.getElementById(action==='result'?'rdArchive':'gradeExamsCard');
 if(!el)return message('יש לרענן את הרשימות');
 const input=action==='result'?el.querySelector('input'):document.getElementById('gradeSearch');
 if(input){if(action==='registration')for(const id of ['gradeBranch','gradeGroup','gradeRank','gradePayment','gradeRegistration'])document.getElementById(id).value='';input.value=entries.find(x=>x.id===id)?.ref||'';if(action==='result')el.querySelector('select').selectedIndex=0;input.dispatchEvent(new Event('input'))}
 el.scrollIntoView({block:'start'});return;
 }
 rdFocus='';rdSearch='';
 if(action==='view')rdView=id;
 if(action==='slot'){rdEvent=id;rdView='נרשמים'}
 if(action==='edit')rdFocus=id;
 if(action==='plan'){rdView='נרשמים';rdFocus=id}
 rdDraw();box.querySelector('.rdContent').scrollIntoView({block:'start'});
 };
}

