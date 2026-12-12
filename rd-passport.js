async function rdPassport(c,version){
 const area=document.getElementById('passport');
 area.textContent='טוענים דרכון…';
 const valid=()=>selectionVersion===version&&selected===c.id&&profile;
 const {data,error}=await sb.rpc('rd_passport',{kid:c.id});
 if(!valid())return;
 if(error){area.textContent='לא ניתן לטעון את הדרכון. נסו לרענן.';return}
 area.innerHTML=`<div class="rdHero"><small>RYOKU–DO · KARATE PASSPORT</small><h2>הדרכון של ${rdEsc(c.first_name+' '+c.last_name)}</h2>באקדמיה מ־${rdEsc(c.joined_on||'מועד לא מתועד')}</div>
 <div class="rdPad"><div class="rdMetrics"><div>דרגה נוכחית<strong>${rdEsc(c.current_rank||'טרם נקבעה')}</strong></div><div>ימי אימון מתועדים<strong>${data.days}</strong></div><div>היעד הבא<strong>${rdEsc(c.next_rank||'בהנחיית המאמן')}</strong></div></div>
 <h3>מבחנים ותעודות</h3>${data.history.map(r=>`<div class="rdItem">${rdStripe(r.belt)} · ${rdEsc(r.day.split('-').reverse().join('/'))} · ${({passed:'עבר/ה',failed:'לא עבר/ה',absent:'נעדר/ה'})[r.result]} ${r.serial?'<button type="button" data-num="'+r.serial+'">הורדת תעודה · RD-'+String(r.serial).padStart(7,'0')+'</button>':''}</div>`).join('')||'<p>כאן תופיע היסטוריית המבחנים המקושרים לכרטיס זה.</p>'}<p role="status"></p></div>`;
 for(const btn of area.querySelectorAll('button'))btn.onclick=async()=>{
 btn.disabled=true;
 try{
 const {data:pdf,error}=await sb.rpc('rd_passport',{kid:c.id,num:Number(btn.dataset.num)});
 if(!valid())return;if(error||!pdf)throw Error();
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([Uint8Array.from(atob(pdf),x=>x.charCodeAt(0))],{type:'application/pdf'}));
 a.download='RD-'+btn.dataset.num.padStart(7,'0')+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }catch{if(valid())area.querySelector('[role=status]').textContent='ההורדה נכשלה. נסו שוב.'}finally{btn.disabled=false}
 };
}
