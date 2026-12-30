import * as g from './google.js';
import {berlin,addDays,watt,dayEntries,parseInvitation,orderStatus,orderField,urgency} from './logic.js';
import {loadEnergy,energyView,isOld} from './energy.js';
const $=id=>document.getElementById(id);
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(props))if(v!==undefined&&v!==null){if(k==='class')e.className=v;else if(k.startsWith('on'))e[k]=v;else e.setAttribute(k,v)}e.append(...kids.flat().filter(x=>x!==null&&x!==undefined&&x!==false).map(x=>x instanceof Node?x:String(x)));return e};
const card=(...k)=>el('div',{class:'card'},...k),sub=t=>el('p',{class:'s'},t),h2=t=>el('h2',{},t);
const btn=(label,onclick,cls)=>el('button',{type:'button',class:cls,onclick},label);
const link=(href,label,cls='btn')=>/^https:\/\//.test(href||'')?el('a',{href,target:'_blank',rel:'noopener',class:cls},label):null;
const WD=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const nice=d=>WD[new Date(d+'T12:00:00Z').getUTCDay()]+', '+d.slice(8,10)+'.'+d.slice(5,7)+'.';
const today=()=>berlin().slice(0,10);
let toastTimer;
function toast(text){const t=$('toast');($('sheet').open?$('sheet'):document.body).append(t);t.textContent=text;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,4000)}
function problem(e){if(e.code==='login'){S.error='Die Anmeldung ist abgelaufen.';render()}toast(e.message||'Das hat nicht geklappt.')}

const S={tab:'heute',config:null,cals:null,all:[],state:{done:{}},orders:null,mails:null,energy:{failed:{}},open:new Set(),dayTab:'heute',energyTab:'house',period:'month',errors:{},loading:false,stamp:''};
const DEFAULT={empfaenger:['KI (Claude/ChatGPT)','Ich'],ausblenden:['Überraschungen'],regeln:[],aufgaben:[]};

/* Laden: jeder Bereich für sich, damit ein Fehler nicht alles leert */
async function part(name,fn){try{await fn();delete S.errors[name]}catch(e){S.errors[name]=e.message;if(e.code==='login')throw e}render()}
async function load(){
 if(S.loading||!g.hasToken())return;S.loading=true;$('reload').className='spin';S.error=null;
 try{
  await part('Startdatei',async()=>{const f=await g.ownFileByName('JARVIS-App-Start.json');if(!f)throw Error('Startdatei nicht in Drive gefunden.');S.config={...DEFAULT,...JSON.parse(await g.readText(f.id))}});
  const c=S.config||DEFAULT;
  await Promise.all([
   part('Kalender',async()=>{await g.rememberAccount();const list=(await g.calendars()).filter(k=>!c.ausblenden.includes(k.summaryOverride||k.summary));S.all=list;
    const from=today()+'T00:00:00Z',to=addDays(today(),8)+'T00:00:00Z';const got=await Promise.allSettled(list.map(async k=>({name:k.summaryOverride||k.summary,events:await g.events(k.id,addDays(from.slice(0,10),-1)+'T00:00:00Z',to)})));
    S.cals=got.filter(r=>r.status==='fulfilled').map(r=>r.value);const bad=got.length-S.cals.length;if(bad)throw Error(bad+' von '+got.length+' Kalendern nicht geladen.')}),
   part('Aufgaben',async()=>{S.state=(await g.loadState()).data}),
   part('Aufträge',loadOrders),
   part('Mails',async()=>{S.mails=await g.mails()}),
   part('Energie & Tesla',()=>loadEnergy(c,S.energy))
  ]);
  S.stamp='Aktualisiert '+berlin().slice(11,16)+' Uhr';
 }catch(e){problem(e)}
 S.loading=false;$('reload').className='';render();
}
async function loadOrders(){
 const files=await g.findFiles("appProperties has { key='jarvis' and value='order' }",{orderBy:'createdTime desc',pageSize:'25'});
 S.orders=await Promise.all(files.map(async f=>{const text=await g.exportText(f.id);return {name:f.name,link:f.webViewLink,status:orderStatus(text),who:orderField(text,'Für'),task:orderField(text,'Auftrag'),result:orderField(text,'Ergebnis')}}));
}
/* Ansichten */
const tasks=()=>(S.config?.aufgaben||[]).filter(t=>!S.state.done?.[t.id]);
const entries=d=>dayEntries(d,S.cals||[],S.config?.regeln);
const evCard=x=>card(el('div',{class:'row'},el('span',{class:'t'},x.time),el('div',{class:'grow'},el('p',{},x.title),sub(x.cal))));
const dayBlock=d=>{const l=entries(d);return l.length?l.map(evCard):[card(sub('Keine Einträge'))]};
const errorCards=()=>Object.entries(S.errors).map(([k,v])=>card(el('p',{class:'am'},k+': nicht geladen'),sub(v)));
const tile=(value,label,tab,inner)=>el('button',{type:'button',onclick:()=>{if(inner)S.energyTab=inner;if(tab==='heute'){document.querySelector('[data-day]')?.scrollIntoView({behavior:'smooth'});return}go(tab)}},el('b',{},value),el('span',{class:'s'},label));
function taskRow(t){const u=urgency(t,today());return card(el('div',{class:'row'},btn('✓',async ev=>{const b=ev.currentTarget;b.disabled=true;try{S.state=await g.setDone(t.id,true);toast('✓ Erledigt: '+t.titel);render()}catch(e){b.disabled=false;problem(e)}},'check'),el('div',{class:'grow'},el('p',{},t.titel),u.label?el('p',{class:u.days<=0?'s rd':'s am'},u.label):null,sub([t.bereich,t.hinweis,t.id].filter(Boolean).join(' · ')))))}
const critical=()=>tasks().map(t=>({t,u:urgency(t,today())})).filter(x=>x.u.critical).sort((a,b)=>(a.u.days??99)-(b.u.days??99)).map(x=>x.t);
/* Aufklappbarer Titel mit Anzahl */
function group(name,count,rows){const open=S.open.has(name);const head=el('button',{type:'button',class:'group','aria-expanded':String(open),onclick:()=>{open?S.open.delete(name):S.open.add(name);render()}},el('span',{},name),el('b',{},String(count)),el('i',{},open?'▾':'▸'));return el('section',{},head,open?el('div',{class:'inside'},...rows()):null)}
const orderCard=o=>card(el('p',{},o.task||o.name),sub(['Für '+(o.who||'?'),o.status==='erledigt'?'✓ erledigt':'offen'].join(' · ')),o.result?sub('Ergebnis: '+o.result):null,el('div',{class:'actions'},link(o.link,'Öffnen'),navigator.share&&o.status!=='erledigt'?btn('Weiterleiten',()=>navigator.share({text:o.task}).catch(()=>{})):null));
const VIEWS={
 heute(){
  const tabs=el('div',{class:'seg'},...[['heute','Heute'],['woche','Woche']].map(([v,l])=>{const b=btn(l,()=>{S.dayTab=v;render()});b.setAttribute('aria-pressed',S.dayTab===v);return b}));
  if(S.dayTab==='woche')return [tabs,...Array.from({length:7},(_,i)=>addDays(today(),i)).flatMap(d=>[h2(nice(d)),...dayBlock(d)]),...errorCards()];
  const car=S.energy.car,pv=S.energy.pv,open=(S.orders||[]).filter(o=>o.status==='offen').length,urgent=critical();
  return [tabs,el('div',{class:'tiles'},tile(S.cals?String(entries(today()).length):'–','Termine heute','heute'),tile(S.mails?String(S.mails.length):'–','Mails, 2 Tage','mehr'),tile(S.config?String(tasks().length):'–','offene Aufgaben','aufgaben'),tile(String(open),'offene Aufträge','aufgaben'),
    car?tile((car.soc??'–')+' %','Tesla · '+String(car.time).slice(0,6),'energie','tesla'):null,pv?tile(watt(pv.pv),'PV · '+(isOld(pv.time)?'veraltet':'aktuell'),'energie','house'):null),
   urgent.length?h2('Kritisch'):null,urgent.length?group('Jetzt anstehend',urgent.length,()=>urgent.map(taskRow)):null,
   el('h2',{'data-day':''},'Heute · '+nice(today())),...dayBlock(today()),h2('Morgen · '+nice(addDays(today(),1))),...dayBlock(addDays(today(),1)),...errorCards()]},
 energie(){return energyView({el,card,sub,h2,link,btn,S,render})},
 aufgaben(){const orders=S.orders||[],areas=[...new Set(tasks().map(t=>t.bereich))],urgent=critical();
  return [h2('Kritisch & zeitnah · '+urgent.length),...(urgent.length?urgent.map(taskRow):[card(sub('Nichts Dringendes.'))]),
   h2('Alle Aufgaben · '+tasks().length),group('Aufträge',orders.filter(o=>o.status==='offen').length,()=>orders.length?orders.map(orderCard):[card(sub('Noch keine. Mit ＋ anlegen.'))]),...areas.map(a=>{const list=tasks().filter(t=>t.bereich===a);return group(a,list.length,()=>list.map(taskRow))}),...errorCards()]},
 mehr(){return [h2('Mails'),...(S.mails?.length?S.mails.map(mailCard):[card(sub(S.mails?'Keine neuen Mails.':'Noch nicht geladen.'))]),
   h2('System'),el('div',{class:'menu'},btn('Checkpoint anlegen',checkpoint),btn('Neu bei Google anmelden',g.login),btn('Abmelden',()=>{g.logout();location.reload()},'danger')),...errorCards()]}
};
function mailCard(m){let armed=false;const del=btn('Löschen',async()=>{if(!armed){armed=true;del.textContent='Wirklich in den Papierkorb?';return}del.disabled=true;try{await g.trashMail(m.thread);S.mails=S.mails.filter(x=>x.thread!==m.thread);toast('✓ Im Papierkorb');render()}catch(e){del.disabled=false;problem(e)}},'danger');
 return card(el('p',{class:m.unread?'':'s'},m.subject),sub(m.from),el('div',{class:'actions'},link('https://mail.google.com/mail/u/0/#inbox/'+m.thread,'Öffnen'),del))}
function render(){
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===S.tab?'page':'false'));
 $('stand').textContent=S.loading?'Lädt …':g.hasToken()?S.stamp||'Verbunden':'Nicht verbunden';
 const v=$('view');
 if(!g.hasToken()){v.replaceChildren(card(el('p',{},S.error||(g.wasConnected()?'Die Anmeldung gilt jeweils eine Stunde.':'Verbinde JARVIS mit deinem Google-Konto.')),sub('Deine Daten bleiben in Google. In dieser App liegt nichts davon auf einem fremden Server.'),el('div',{class:'actions'},btn('Mit Google anmelden',g.login,'primary'))));return}
 const missing=g.missingScopes();v.replaceChildren(...[missing.length?card(el('p',{class:'am'},'Bei der Anmeldung fehlen Haken: '+missing.join(', ')),el('div',{class:'actions'},btn('Erneut anmelden',g.login))):null,...VIEWS[S.tab]()].filter(Boolean));
}
function go(tab){S.tab=tab;render();window.scrollTo(0,0)}

/* Plus-Menü */
function sheet(title,...body){const d=$('sheet');d.replaceChildren(el('h3',{},title),...body,el('div',{class:'actions'},btn('Schließen',()=>d.close())));if(!d.open)d.showModal()}
const field=(label,input)=>el('label',{},label,input);
function menu(){sheet('Neu',el('div',{class:'menu'},btn('📅  Termin anlegen',()=>eventForm()),btn('📷  Einladung abfotografieren',photoForm),btn('✅  Aufgabe verteilen',()=>orderForm())))}
function eventForm(pre={},photo){
 const writable=S.all.filter(c=>['owner','writer'].includes(c.accessRole));if(!writable.length){toast('Kalender noch nicht geladen.');return}
 const cal=el('select',{},writable.map(c=>el('option',{value:c.id},c.summaryOverride||c.summary)));const def=writable.find(c=>(c.summaryOverride||c.summary)===S.config?.standardKalender);if(def)cal.value=def.id;
 const title=el('input',{value:pre.title||'',required:''}),date=el('input',{type:'date',value:pre.date||today(),required:''}),all=el('input',{type:'checkbox'}),from=el('input',{type:'time',value:pre.time||'18:00'}),to=el('input',{type:'time'}),place=el('input',{value:pre.place||''});
 const plus2=()=>{const [h,m]=from.value.split(':').map(Number);to.value=String(Math.min(23,h+2)).padStart(2,'0')+':'+(h+2>23?'59':String(m).padStart(2,'0'))};from.onchange=plus2;plus2();
 if(pre.photo&&!pre.time)all.checked=true;const times=el('div',{class:'two'},field('Von',from),field('Bis',to));times.hidden=all.checked;all.onchange=()=>times.hidden=all.checked;
 const save=el('button',{type:'submit',class:'primary'},'Eintragen');
 sheet(photo?'Bitte prüfen':'Termin',el('form',{onsubmit:async ev=>{ev.preventDefault();save.disabled=true;
  const when=all.checked?{start:{date:date.value},end:{date:addDays(date.value,1)}}:{start:{dateTime:date.value+'T'+from.value+':00',timeZone:'Europe/Berlin'},end:{dateTime:(to.value<=from.value?addDays(date.value,1):date.value)+'T'+to.value+':00',timeZone:'Europe/Berlin'}};
  try{const made=await g.addEvent(cal.value,{summary:title.value.trim(),location:place.value.trim()||undefined,...when});if(!made?.id)throw Error('Google hat den Termin nicht bestätigt. Bitte im Kalender nachsehen.');$('sheet').close();toast('✓ Termin eingetragen: '+title.value);load()}catch(e){save.disabled=false;problem(e)}}},
  photo,field('Titel',title),field('Kalender',cal),field('Datum',date),el('label',{},all,'Ganztägig'),times,field('Ort',place),el('div',{class:'actions'},save)));
}
/* Foto: Texterkennung auf dem Gerät */
let ocrLib;
const loadOcr=()=>ocrLib??=new Promise((ok,no)=>{const s=el('script',{src:'./ocr/tesseract.min.js'});s.onload=()=>ok(window.Tesseract);s.onerror=()=>{ocrLib=null;no(Error('Texterkennung nicht geladen.'))};document.head.append(s)});
async function shrink(file){const bmp=await createImageBitmap(file),k=Math.min(1,2000/Math.max(bmp.width,bmp.height)),c=el('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);return {canvas:c,blob:await new Promise(ok=>c.toBlob(ok,'image/jpeg',.85))}}
function photoForm(){
 const input=el('input',{type:'file',accept:'image/*'}),info=sub('Foto aufnehmen oder aus der Mediathek wählen. Die Schrift wird auf deinem Gerät gelesen.'),actions=el('div',{class:'actions'});
 input.onchange=async()=>{const file=input.files[0];if(!file)return;try{
  info.textContent='Ich lese die Einladung … beim ersten Mal dauert das etwas.';actions.replaceChildren();const {canvas,blob}=await shrink(file);const img=el('img',{class:'preview',src:URL.createObjectURL(blob),alt:'Einladung'});
  const toAi=btn('Foto an die KI geben',()=>orderForm({text:'Termin aus dem Foto in den Kalender eintragen.',blob}));actions.append(toAi);
  let text='';try{const T=await loadOcr(),base=new URL('./ocr/',location.href).href;const w=await T.createWorker('deu',1,{workerPath:base+'worker.min.js',corePath:base.slice(0,-1),langPath:base.slice(0,-1),workerBlobURL:false,gzip:true});try{text=(await w.recognize(canvas)).data.text}finally{w.terminate()}}catch(e){info.textContent='Die Schrift konnte nicht gelesen werden. Du kannst das Foto an die KI geben.';return}
  if(!$('sheet').open||!input.isConnected)return;const p=parseInvitation(text,today());
  info.textContent=p.date?'Datum erkannt. Bitte prüfe den Vorschlag.':'Kein Datum erkannt. Trage es selbst ein oder gib das Foto an die KI.';
  actions.prepend(btn('Vorschlag prüfen',()=>eventForm({...p,photo:true},img),'primary'));
 }catch(e){info.textContent='Das Foto ließ sich nicht öffnen.'}};
 sheet('Einladung',field('Foto',input),info,actions);
}
/* Aufträge */
const GUIDE=`ANLEITUNG FÜR CLAUDE UND CHATGPT – Ordner „JARVIS App“
Die Dokumente „AUFTRAG …“ in diesem Ordner sind Aufträge, die der Besitzer in seiner JARVIS-App angelegt hat.
Bearbeiten, wenn er im Chat darum bittet („Arbeite meine JARVIS-Aufträge ab“). Nur Zeilen „Für: KI…“ sind für die KI.
Nach der Erledigung im selben Dokument „Status: offen“ in „Status: erledigt“ ändern und hinter „Ergebnis:“ eine kurze Zeile schreiben. Erst nach geprüfter Ausführung.
Zahlungen, Verträge, Kündigungen und Fahrzeug- oder Energieschaltungen nie ohne ausdrückliche Zustimmung im Chat.
`;
async function ensureGuide(){const have=await g.findFiles("appProperties has { key='jarvis' and value='guide' }");if(!have.length)await g.createFile({name:'ANLEITUNG für die KI',content:GUIDE,asDoc:true,role:'guide'})}
function orderForm(pre={}){
 const who=el('select',{},(S.config?.empfaenger||DEFAULT.empfaenger).map(x=>el('option',{},x))),text=el('textarea',{rows:'4',required:''}),due=el('input',{type:'date'}),save=el('button',{type:'submit',class:'primary'},'Speichern');text.value=pre.text||'';
 sheet('Aufgabe verteilen',el('form',{onsubmit:async ev=>{ev.preventDefault();save.disabled=true;try{
  await ensureGuide();const stamp=berlin();let photo='';if(pre.blob){const f=await g.createFile({name:'FOTO '+stamp.replace(':','-')+'.jpg',content:pre.blob,type:'image/jpeg'});photo=f.webViewLink}
  const one=text.value.trim().replace(/\s+/g,' ');
  await g.createFile({name:'AUFTRAG '+stamp.replace(':','-')+' – '+one.slice(0,40),asDoc:true,role:'order',content:['Status: offen','Für: '+who.value,'Angelegt: '+stamp,due.value?'Bis: '+due.value:'','Auftrag: '+one,photo?'Foto: '+photo:'','Ergebnis:'].filter(Boolean).join('\n')+'\n'});
  $('sheet').close();toast(who.value.startsWith('KI')?'✓ Gespeichert. Sag im Chat: „Arbeite meine JARVIS-Aufträge ab“.':'✓ Gespeichert für '+who.value);await part('Aufträge',loadOrders)}catch(e){save.disabled=false;problem(e)}}},
  field('Für wen',who),field('Was ist zu tun?',text),field('Bis wann (freiwillig)',due),pre.blob?sub('Das Foto wird mitgespeichert.'):null,el('div',{class:'actions'},save)));
}
async function checkpoint(ev){
 const b=ev.currentTarget;b.disabled=true;b.textContent='Lege an …';
 try{if(!S.config?.checkpointOrdner)throw Error('Checkpoint-Ordner fehlt in der Startdatei.');
  const found=await g.findFiles(`name contains 'CHECKPOINT' and ('${S.config.checkpointOrdner}' in parents or '${await g.folder()}' in parents)`,{pageSize:'100'});
  const nums=found.map(f=>+(f.name.match(/^CHECKPOINT (\d+)/)||[])[1]).filter(Boolean);if(!nums.length)throw Error('Kein früherer Checkpoint lesbar. Es wurde nichts angelegt.');
  const n=Math.max(...nums)+1,name='CHECKPOINT '+n+' – Delta – '+today()+' – App';
  const body=[name,'','Angelegt in der JARVIS-App: '+berlin()+' (Europe/Berlin)','Vorgänger: CHECKPOINT '+(n-1),'','IN DER APP ERLEDIGT',Object.keys(S.state.done||{}).join(', ')||'keine','','OFFENE AUFTRÄGE',...(S.orders||[]).filter(o=>o.status==='offen').map(o=>'- '+o.task)].join('\n');
  const made=await g.createFile({name,content:body});if(!(await g.readText(made.id)).startsWith(name))throw Error('Angelegt, aber die Kontrolle schlug fehl. Bitte in Drive prüfen.');
  b.textContent='✓ Checkpoint '+n;toast('✓ Checkpoint '+n+' im Ordner „JARVIS App“')}catch(e){b.textContent='Checkpoint anlegen';problem(e)}b.disabled=false;
}

/* Start */
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>go(b.dataset.tab));
$('plus').onclick=()=>g.hasToken()?menu():toast('Bitte zuerst anmelden.');
$('reload').onclick=async()=>{if(!g.hasToken()){g.login();return}await load();toast(Object.keys(S.errors).length?'Nicht alles geladen':'✓ Aktualisiert')};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('sheet').open){render();load()}});
try{g.handleRedirect()}catch(e){S.error=e.message}
render();load();
