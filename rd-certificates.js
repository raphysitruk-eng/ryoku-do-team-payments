// Only the authenticated grading panel calls these functions.
const rdBelts={yellow:'צהובה · קיו 8',orange:'כתומה · קיו 7',green:'ירוקה · קיו 6',blue:'כחולה · קיו 5',brown:'חומה · קיו 3'};
const rdResults={passed:'עבר/ה',failed:'לא עבר/ה',absent:'נעדר/ה'};
const rdSerial=n=>'RD-'+String(n).padStart(7,'0');
const rdDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jerusalem'}).format(new Date());
const rdDay=d=>d.split('-').reverse().join('/');
async function rdCall(op,p={}){
 const auth=adminLoadVersion;
 const {data,error}=await sb.rpc('rd_exams',{op,p});
 if(error||!adminReady||auth!==adminLoadVersion)throw Error(error?.message||'SESSION');
 return data;
}
function rdPDF(c){
 const jpg=atob(c.toDataURL('image/jpeg',.96).split(',')[1]);
 let file='%PDF-1.4\n', offsets=[];
 function obj(data){offsets.push(file.length);file+=offsets.length+' 0 obj\n'+data+'\nendobj\n'}
 obj('<< /Type /Catalog /Pages 2 0 R >>');
 obj('<< /Type /Pages /Count 1 /Kids [3 0 R] >>');
 obj('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >>');
 obj('<< /Type /XObject /Subtype /Image /Width '+c.width+' /Height '+c.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n'+jpg+'\nendstream');
 const paint='q 595.28 0 0 841.89 0 0 cm /Im Do Q';
 obj('<< /Length '+paint.length+' >>\nstream\n'+paint+'\nendstream');
 const pos=file.length;
 file+='xref\n0 6\n0000000000 65535 f \n'+offsets.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF\n';
 return btoa(file);
}
async function rdCanvas(info){
 const res=await fetch('assets/rd-'+info.belt+'.bin');
 if(!res.ok)throw Error('TEMPLATE');
 const bytes=new Uint8Array(await res.arrayBuffer());
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(info.key.match(/../g),x=>parseInt(x,16)),'AES-GCM',false,['decrypt']);
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.subarray(12));
 const image=await createImageBitmap(new Blob([raw],{type:'image/png'}));
 const c=document.createElement('canvas'),w=c.width=image.width,h=c.height=image.height,ctx=c.getContext('2d');
 ctx.drawImage(image,0,0);image.close();
 ctx.fillStyle='#182332';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.direction='rtl';ctx.font='bold '+h*.0264+'px Arial, sans-serif';
 ctx.fillText(info.name,w*.5,h*.4133,w*.47);
 ctx.direction='ltr';ctx.font='bold '+h*.0169+'px Arial, sans-serif';
 ctx.fillText(rdSerial(info.serial),w*.524,h*.9344,w*.2);
 ctx.fillText(rdDay(info.day),w*.813,h*.9344,w*.2);
 if(info.proof)rdCode(ctx,new URL("exams.html#"+info.proof,location.href).href,Math.round(w*.054),Math.round(h*.041),Math.round(w*.127));
 return c;
}
function rdDownload(pdf,n){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([Uint8Array.from(atob(pdf),x=>x.charCodeAt(0))],{type:'application/pdf'}));
 a.download=rdSerial(n)+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
let rdGeneration=0;
function rdReset(){rdBoard=null;++rdEpoch;document.getElementById('rdHub')?.remove();++rdGeneration;document.getElementById('rdArchive')?.remove()}
async function rdRefresh(){
 if(!adminReady)return;
 const generation=++rdGeneration;rdLoad();
 let box=document.getElementById('rdArchive');
 if(!box){
  box=document.createElement('section');box.id='rdArchive';box.className='card';
  document.getElementById('gradeExamsCard').after(box);
 }
 box.innerHTML=`<h2>תוצאות ותעודות דרגה</h2>
 <p>לאחר אישור ההשתתפות ואימות התשלום, בחרו את כרטיס החניך ותעדו את התוצאה. הנפקה רשמית מעדכנת את הדרגה ונועלת את התעודה.</p>
 <div class="row"><input type="search" aria-label="חיפוש תעודה" placeholder="שם, מספר תעודה או הרשמה"><select aria-label="סינון תעודות"><option>כל הרשומות</option><option>ממתינים לתוצאה</option><option>עברו וממתינים להנפקה</option><option>ארכיון תעודות</option></select><button type="button" class="btn soft">רענון</button></div>
 <p role="status">טוען נתונים…</p><div style="overflow:auto"><table><thead><tr><th>חניך והרשמה</th><th>מבחן</th><th>תוצאה</th><th>תעודה</th><th>פעולות</th></tr></thead><tbody></tbody></table></div>
 <dialog dir="rtl" style="max-width:min(92vw,600px);max-height:92vh;border:0;border-radius:16px;padding:20px;color:#182332;background:white"></dialog>`;
 const [search,filter,reload,status,body,modal]=['input','select','button','p[role]','tbody','dialog'].map(q=>box.querySelector(q));
 reload.onclick=rdRefresh;
 const current=()=>adminReady&&generation===rdGeneration;
 function fail(e){status.textContent=e.message==='DUPLICATE'?'כבר קיימת תעודה לדרגה זו בכרטיס שנבחר.':'הפעולה לא הושלמה. רעננו ובדקו את התשלום, הכרטיס, הדרגה והרשאות הניהול לפני ניסיון נוסף.'}
 function button(parent,text,fn){
  const b=document.createElement('button');b.type='button';b.className='btn soft';b.textContent=text;parent.append(b,' ');
  b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){modal.close();fail(e)}finally{b.disabled=false}};
 }
 function open(title){
  modal.replaceChildren();const h=document.createElement('h3');h.textContent=title;modal.append(h);
  button(modal,'סגירה',()=>modal.close());modal.showModal();
 }
 async function edit(r){
  const {data,error}=await sb.rpc('sync_grade_roster',{secret:'',edits:[]});
  if(error||!current())throw Error();
  open(r.name+' · '+r.ref);
  const f=document.createElement('form');f.style='display:grid;gap:10px;margin-top:16px';
  f.innerHTML=`<label>כרטיס לעדכון הדרגה<select required name="student" style="max-width:100%"><option value="">בחירת כרטיס לאחר בדיקת זהות</option></select></label>
  <label>תאריך מבחן<input required type="date" name="day"></label>
  <label>דרגת היעד<select required name="belt"><option value="">בחירת דרגה</option></select></label>
  <label>תוצאת המבחן<select required name="result"><option value="">בחירת תוצאה</option></select></label>
  <label><input type="checkbox" required> בדקתי את זהות החניך ואת דרגת היעד</label><button class="btn">שמירת תוצאה</button>`;
  modal.append(f);
  const fields=f.elements;const plan=rdBoard?.entries.find(x=>x.id===r.id);const slot=rdBoard?.dates.find(x=>x.id===plan?.event);
  const rows=data.rows.filter(x=>!x.archived&&(!x.id.startsWith('exam-')||x.id==='exam-'+r.id));
  for(const x of rows)fields.student.add(new Option([x.first_name,x.last_name,x.branch,x.group_name,x.rank||'ללא דרגה',x.id.startsWith('exam-')?'כרטיס הרשמה חדש':x.id.slice(-6)].join(' '),x.id));
  for(const [k,label] of Object.entries(rdBelts))fields.belt.add(new Option(label,k));
  for(const [k,label] of Object.entries(rdResults))fields.result.add(new Option(label,k));
  fields.student.value=r.student||plan?.student||'';fields.day.max=rdDate();fields.day.value=r.day||(slot?(slot.starts?rdLocal(slot.starts).slice(0,10):slot.draft_day):rdDate());fields.belt.value=r.belt||plan?.belt||'';fields.result.value=r.result||'';
  f.onsubmit=async e=>{
   e.preventDefault();f.querySelector('button').disabled=true;
   try{
    const p=Object.fromEntries(new FormData(f));
    await rdCall('save',{...p,id:r.id,version:r.version,base:rows.find(x=>x.id===p.student).rank});
    modal.close();await rdRefresh();
   }catch(err){modal.close();fail(err)}
  };
 }
 async function preview(r){
  const p={id:r.id,version:r.version},info=await rdManage('prepare',p);
  const {data,error}=await sb.rpc('sync_grade_roster',{secret:'',edits:[]});
  const card=data?.rows.find(x=>x.id===r.student&&!x.archived);
  if(error||!card)throw Error('STALE');
  const c=await rdCanvas(info);if(!current())return;
  open('תצוגה מקדימה · '+r.name+' · '+rdBelts[r.belt]);
  const detail=document.createElement('p');
  detail.textContent='הכרטיס שיתעדכן · '+[card.first_name,card.last_name,card.branch,card.group_name,card.rank||'ללא דרגה',card.id.slice(-6)].filter(Boolean).join(' · ');
  modal.append(detail);
  const frame=document.createElement('div');frame.style='position:relative;margin:12px auto;max-width:45vh';
  c.style='display:block;width:100%';frame.append(c);
  const mark=document.createElement('strong');mark.textContent='טיוטה בלבד';mark.style='position:absolute;top:55%;left:15%;width:70%;background:#fff9;color:#872020;font-size:24px;text-align:center;transform:rotate(-16deg)';
  frame.append(mark);modal.append(frame);
  button(modal,'הנפקה רשמית ושמירה בארכיון',async()=>{
   if(!confirm('להנפיק תעודה סופית עבור '+r.name+' ולעדכן את דרגת החניך?'))return;
   const pdf=rdPDF(c);
   await rdCall('issue',{...p,pdf,serial:info.serial,date:info.day});
   modal.close();rdDownload(pdf,info.serial);gradeDirectory?.();await rdRefresh();
  });
 }
 try{
  const rows=await rdCall('list');if(!current())return;
  function draw(){
   body.replaceChildren();
   for(const r of rows){
    const serial=r.serial?rdSerial(r.serial):'';
    if(![true,!r.result,r.result==='passed'&&!serial,!!serial][filter.selectedIndex]||![r.name,r.ref,serial,rdBelts[r.belt]].join(' ').toLowerCase().includes(search.value.trim().toLowerCase()))continue;
    const tr=body.insertRow();
    for(const value of [r.name+' · '+r.ref+' · '+(gradeLabels.branch[r.branch]||r.branch),r.day?rdDay(r.day)+' · '+rdBelts[r.belt]:'דרגה מדווחת · '+gradeLabels.rank[r.rank],rdResults[r.result]||'טרם נרשמה',serial?serial+' · '+new Date(r.issued).toLocaleDateString('he-IL',{timeZone:'Asia/Jerusalem'}):'—'])tr.insertCell().textContent=value;
    const cell=tr.insertCell();
    if(serial)button(cell,'הורדת המקור',async()=>rdDownload(await rdCall('download',{id:r.id}),r.serial));
    else if(r.eligible){
     button(cell,r.result?'עריכת תוצאה':'תיעוד מבחן',()=>edit(r));
     if(r.result==='passed')button(cell,'תצוגה והנפקה',()=>preview(r));
    }else cell.textContent='נדרש אישור ותשלום';
   }
   status.textContent=body.rows.length?'מוצגות '+body.rows.length+' רשומות':'אין רשומות להצגה. הרשמות שאושרו יופיעו כאן.';
  }
  search.oninput=filter.onchange=draw;draw();
 }catch(e){fail(e)}
}
