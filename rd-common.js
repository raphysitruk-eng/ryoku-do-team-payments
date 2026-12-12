const rdNames={yellow:'צהובה · קיו 8',orange:'כתומה · קיו 7',green:'ירוקה · קיו 6',blue:'כחולה · קיו 5',brown:'חומה · קיו 3'};
const rdEsc=v=>String(v??'').replace(/[&<>"']/g,k=>'&#'+k.charCodeAt(0)+';');
const rdWhen=t=>new Date(t).toLocaleString('he-IL',{timeZone:'Asia/Jerusalem',dateStyle:'short',timeStyle:'short'});
const rdStripe=b=>'<i class="rdBand" style="background:'+({yellow:'#efc431',orange:'#e97721',green:'#18804c',blue:'#1b54ad',brown:'#663b22'}[b]||'#eee')+'"></i> '+rdEsc(rdNames[b]);
function rdCode(ctx,url,x,y,w){
 const qr=qrcode(0,'M');qr.addData(url);qr.make();
 const count=qr.getModuleCount(),scale=Math.floor(w/(count+8)),start=Math.floor((w-scale*count)/2);
 ctx.fillStyle='white';ctx.fillRect(x,y,w,w);ctx.fillStyle='#101820';
 for(let i=0;i<count;i++)for(let j=0;j<count;j++)if(qr.isDark(i,j))ctx.fillRect(x+start+j*scale,y+start+i*scale,scale,scale);
}
