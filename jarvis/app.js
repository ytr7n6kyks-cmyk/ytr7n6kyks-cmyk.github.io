import * as g from './google.js?v=2.7';
import {berlin,addDays,watt,dayEntries,parseInvitation,parseNote,orderStatus,orderField,urgency} from './logic.js?v=2.7';
import * as post from './post.js?v=2.7';
import {loadEnergy,energyView,isOld} from './energy.js?v=2.7';
const VERSION='2.7';
const $=id=>document.getElementById(id);
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(props))if(v!==undefined&&v!==null){if(k==='class')e.className=v;else if(k.startsWith('on'))e[k]=v;else e.setAttribute(k,v)}e.append(...kids.flat().filter(x=>x!==null&&x!==undefined&&x!==false).map(x=>x instanceof Node?x:String(x)));return e};
const card=(...k)=>el('div',{class:'card'},...k),sub=t=>el('p',{class:'s'},t),h2=t=>el('h2',{},t);
const btn=(label,onclick,cls)=>el('button',{type:'button',class:cls,onclick},label);
const link=(href,label,cls='btn')=>/^https:\/\//.test(href||'')?el('a',{href,target:'_blank',rel:'noopener',class:cls},label):null;
const WD=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const nice=d=>WD[new Date(d+'T12:00:00Z').getUTCDay()]+', '+d.slice(8,10)+'.'+d.slice(5,7)+'.';
const today=()=>berlin().slice(0,10);
const week=iso=>{const d=new Date(iso+'T12:00:00Z'),day=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-day+3);const first=new Date(Date.UTC(d.getUTCFullYear(),0,4));return 1+Math.round(((d-first)/864e5-3+(first.getUTCDay()+6)%7)/7)};
let toastTimer;
function toast(text){const t=$('toast');($('sheet').open?$('sheet'):document.body).append(t);t.textContent=text;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,4000)}
function problem(e){if(e.code==='login'){S.error='Die Anmeldung ist abgelaufen.';render()}toast(e.message||'Das hat nicht geklappt.')}

const S={tab:'heute',config:null,cals:null,all:[],state:{done:{}},orders:null,mails:null,parcels:null,news:null,energy:{failed:{}},open:new Set(),dayTab:'heute',energyTab:'house',period:'month',shift:10,costs:'month',media:'heat',errors:{},loading:false,stamp:''};
const DEFAULT={empfaenger:['KI (Claude/ChatGPT)','Ich'],ausblenden:['Überraschungen'],regeln:[],aufgaben:[]};

/* Laden: jeder Bereich für sich, damit ein Fehler nicht alles leert */
async function part(name,fn){try{await fn();delete S.errors[name]}catch(e){S.errors[name]=e.message;if(e.code==='login')throw e}render()}
async function load(){
 if(S.loading||!g.hasToken())return;S.loading=true;document.body.classList.add('busy');S.error=null;
 try{
  await part('Startdatei',async()=>{const f=await g.ownFileByName('JARVIS-App-Start.json');if(!f)throw Error('Startdatei nicht in Drive gefunden.');S.config={...DEFAULT,...JSON.parse(await g.readText(f.id))}});
  const c=S.config||DEFAULT;
  await Promise.all([
   part('Kalender',async()=>{await g.rememberAccount();const list=(await g.calendars()).filter(k=>!c.ausblenden.includes(k.summaryOverride||k.summary));S.all=list;
    const from=today()+'T00:00:00Z',to=addDays(today(),8)+'T00:00:00Z';const got=await Promise.allSettled(list.map(async k=>({name:k.summaryOverride||k.summary,events:await g.events(k.id,addDays(from.slice(0,10),-1)+'T00:00:00Z',to)})));
    S.cals=got.filter(r=>r.status==='fulfilled').map(r=>r.value);const bad=got.length-S.cals.length;if(bad)throw Error(bad+' von '+got.length+' Kalendern nicht geladen.')}),
   part('Aufgaben',async()=>{S.state=(await g.loadState()).data;S.stateReady=true;if(Object.values(S.state.news||{}).some(expired))S.state=await g.editState(pruneNews)}),
   part('Lieferungen',async()=>{S.parcels=await post.loadParcels()}),
   part('Aufträge',loadOrders),
   part('Mails',async()=>{S.mails=await g.mails()}),
   part('Neuigkeiten',async()=>{const f=await g.ownFileByName('JARVIS-Neuigkeiten.json');S.news=f?JSON.parse(await g.readText(f.id)):{items:[]}}),
   part('Energie & Tesla',()=>loadEnergy(c,S.energy))
  ]);
  S.loadedAt=berlin().slice(11,16);S.stamp='Aktualisiert '+berlin().slice(11,16)+' Uhr';
 }catch(e){problem(e)}
 S.loading=false;document.body.classList.remove('busy');render();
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
const tile=(value,label,tab,inner,color)=>el('button',{type:'button',class:color,onclick:()=>{if(inner&&tab!=='heute')S.energyTab=inner;if(tab==='heute'){document.querySelector(inner==='mail'?'[data-mail]':'[data-day]')?.scrollIntoView({behavior:'smooth'});return}go(tab)}},el('b',{},value),el('span',{class:'s'},label));
// Neuigkeiten zu den Lieblingsthemen; die Datei legt Claude in Drive ab. Abgehakte wandern samt Text ins Archiv (Drive-Stand).
const newsKey=x=>String(x.id||(x.topic+'|'+x.title));
const expired=x=>!!x.title&&String(x.done).slice(0,10)<=addDays(today(),-7);
const pruneNews=data=>{for(const [k,x] of Object.entries(data.news||{}))if(expired(x))data.news[k]={done:x.done}};
async function moveNews(ev,key,item,done){const b=ev.currentTarget;b.disabled=true;try{S.state=await g.setNews(key,item);toast(done);render()}catch(e){b.disabled=false;problem(e)}}
function newsCard(x,archived){const key=newsKey(x),id='news:'+key,open=S.open.has(id);
 const head=el('button',{type:'button',class:'newshead','aria-expanded':String(open),onclick:()=>{open?S.open.delete(id):S.open.add(id);render()}},el('span',{class:'tag'},String(x.topic||'')),el('b',{},String(x.title||'')),el('span',{class:'s'},String(x.text||'')),el('span',{class:'more'},open?'Weniger ▴':'Lesen ▾'));
 return el('div',{class:'card news'},el('div',{class:'row'},archived?null:btn('✓',ev=>moveNews(ev,key,{...x,done:berlin()},'✓ Ins Archiv verschoben'),'check'),el('div',{class:'grow'},head,
  open?el('div',{class:'article'},...[x.body||[]].flat().map(t=>el('p',{},String(t))),x.source?el('p',{class:'s'},'Quelle: '+x.source):null,archived?btn('Zurückholen',ev=>moveNews(ev,key,null,'Wieder auf der Startseite')):null):null)))}
function newsSection(){const d=S.news;if(!d||!S.stateReady)return [];
 const list=(d.items||[]).filter(x=>!S.state.news?.[newsKey(x)]),stand=String(d.stand||'unbekannt').replace(' ',' um '),car=S.energy.car;
 return [h2('Neues für dich'),...(list.length?list.map(x=>newsCard(x)):[card(el('p',{},'Keine aktuellen Nachrichten.'),el('p',{class:'s small'},'Letztmalig aktualisiert am '+stand))]),
  list.length?el('p',{class:'s small'},'Letztmalig aktualisiert am '+stand+(car?.software?' · Dein Auto meldet '+car.software:'')):null]}
function newsArchive(){const list=Object.values(S.state.news||{}).filter(x=>x.title&&!expired(x)).sort((a,b)=>String(b.done).localeCompare(String(a.done)));
 return group('Nachrichten-Archiv',list.length,()=>list.length?list.map(x=>newsCard(x,true)):[card(sub('Nichts im Archiv. Einträge verschwinden nach 7 Tagen von selbst.'))])}
function taskRow(t){const u=urgency(t,today());return el('div',{class:'card stripe '+(u.days!==null&&u.days<=0?'red':u.critical?'amber':'blue')},el('div',{class:'row'},btn('✓',async ev=>{const b=ev.currentTarget;b.disabled=true;try{S.state=await g.setDone(t.id,true);toast('✓ Erledigt: '+t.titel);render()}catch(e){b.disabled=false;problem(e)}},'check'),el('div',{class:'grow'},el('p',{},t.titel),u.label?el('p',{class:u.days<=0?'s rd':'s am'},u.label):null,sub([t.bereich,t.hinweis,t.id].filter(Boolean).join(' · ')))))}
const critical=()=>tasks().map(t=>({t,u:urgency(t,today())})).filter(x=>x.u.critical).sort((a,b)=>(a.u.days??99)-(b.u.days??99)).map(x=>x.t);
/* Aufklappbarer Titel mit Anzahl */
function group(name,count,rows,color){const open=S.open.has(name);const head=el('button',{type:'button',class:'group '+(color||''),'aria-expanded':String(open),onclick:()=>{open?S.open.delete(name):S.open.add(name);render()}},el('span',{},name),el('b',{},String(count)),el('i',{},open?'▾':'▸'));return el('section',{},head,open?el('div',{class:'inside'},...rows()):null)}
const orderCard=o=>card(el('p',{},o.task||o.name),sub(['Für '+(o.who||'?'),o.status==='erledigt'?'✓ erledigt':'offen'].join(' · ')),o.result?sub('Ergebnis: '+o.result):null,el('div',{class:'actions'},link(o.link,'Öffnen'),navigator.share&&o.status!=='erledigt'?btn('Weiterleiten',()=>navigator.share({text:o.task}).catch(()=>{})):null));
const VIEWS={
 heute(){
  const tabs=el('div',{class:'seg'},...[['heute','Heute'],['woche','Woche']].map(([v,l])=>{const b=btn(l,()=>{S.dayTab=v;render()});b.setAttribute('aria-pressed',S.dayTab===v);return b}));
  if(S.dayTab==='woche')return [tabs,...Array.from({length:7},(_,i)=>addDays(today(),i)).flatMap(d=>[h2(nice(d)),...dayBlock(d)]),...errorCards()];
  const now=new Date(),hello=el('div',{class:'hello'+(S.energy.photos?.start?' pic':'')},S.energy.photos?.start?el('img',{src:S.energy.photos.start,alt:'J.A.R.V.I.S. Command Center'}):null,el('div',{},el('strong',{},'Guten Tag, Babak.'),el('p',{},new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(now)+' · KW '+week(today()))));
  const car=S.energy.car,pv=S.energy.pv,open=(S.orders||[]).filter(o=>o.status==='offen').length,urgent=critical();
  const n=S.cals?entries(today()).length:null,m=S.mails?S.mails.length:null,all=S.config?tasks().length:null,soc=car?.soc;
  const overdue=urgent.filter(t=>{const d=urgency(t,today()).days;return d!==null&&d<=0}).length;
  return [hello,tabs,el('div',{class:'tiles'},tile(n??'–','Termine heute','heute',null,n===null?'':n?'amber':'green'),tile(m??'–',m===0?'Mails · alles erledigt':'Mails, 2 Tage','heute','mail',m===null?'':m?'amber':'green'),
    tile(all??'–',urgent.length?urgent.length+' dringend'+(overdue?' · '+overdue+' fällig':''):'offene Aufgaben','aufgaben',null,all===null?'':urgent.length?'red':all?'amber':'green'),tile(open,open?'offene Aufträge':'Aufträge erledigt','aufgaben',null,S.orders?(open?'amber':'green'):''),
    car?tile((soc??'–')+' %','Tesla · '+String(car.time).slice(0,6),'energie','tesla',soc<20?'red':soc<40?'amber':'green'):null,pv?tile(watt(pv.pv),'PV · '+(isOld(pv.time)?'veraltet':'aktuell'),'energie','house',isOld(pv.time)?'amber':'green'):null),
   ...mailSection(),
   ...parcelSection(),
   ...newsSection(),
   urgent.length?h2('Kritisch'):null,urgent.length?group('Jetzt anstehend',urgent.length,()=>urgent.map(taskRow),'red'):null,
   el('h2',{'data-day':''},'Heute · '+nice(today())),...dayBlock(today()),h2('Morgen · '+nice(addDays(today(),1))),...dayBlock(addDays(today(),1)),...errorCards()]},
 energie(){return energyView({el,card,sub,h2,link,btn,S,render,enter})},
 aufgaben(){const orders=S.orders||[],areas=[...new Set(tasks().map(t=>t.bereich))],urgent=critical();
  const pic=S.energy.photos?.aufgaben;
  return [pic?el('div',{class:'hello pic'},el('img',{src:pic,alt:'J.A.R.V.I.S. Aufgaben'})):null,h2('Kritisch & zeitnah · '+urgent.length),...(urgent.length?urgent.map(taskRow):[el('div',{class:'card stripe green'},el('p',{},'✓ Nichts Dringendes.'))]),
   h2('Alle Aufgaben · '+tasks().length),group('Aufträge',orders.filter(o=>o.status==='offen').length,()=>orders.length?orders.map(orderCard):[card(sub('Noch keine. Mit ＋ anlegen.'))],orders.some(o=>o.status==='offen')?'amber':'green'),...areas.map(a=>{const list=tasks().filter(t=>t.bereich===a);const crit=list.map(t=>urgency(t,today())).filter(u=>u.critical);return group(a,list.length,()=>list.map(taskRow),crit.some(u=>u.days!==null&&u.days<=0)?'red':crit.length?'amber':'blue')}),...errorCards()]},
 mehr(){return [el('div',{class:'menu'},btn('🧹  E-Mails bereinigen',cleanMails)),newsArchive(),h2('Mails'),...(S.mails?.length?S.mails.map(mailCard):[card(sub(S.mails?'Keine neuen Mails.':'Noch nicht geladen.'))]),
   h2('System'),card(el('p',{},'JARVIS Version '+VERSION),sub(S.stamp||'Noch nicht geladen.')),el('div',{class:'menu'},btn('↻  Aktualisieren',refresh),btn('Checkpoint anlegen',checkpoint),btn('Neu bei Google anmelden',g.login),btn('Abmelden',()=>{g.logout();location.reload()},'danger')),...errorCards()]}
};
function mailCard(m){let armed=false;const del=btn('Löschen',async()=>{if(!armed){armed=true;del.textContent='Wirklich in den Papierkorb?';return}del.disabled=true;try{await g.trashMail(m.thread);S.mails=S.mails.filter(x=>x.thread!==m.thread);toast('✓ Im Papierkorb');render()}catch(e){del.disabled=false;problem(e)}},'danger');
 return card(el('p',{class:m.unread?'':'s'},m.subject),sub(m.from),el('div',{class:'actions'},link('https://mail.google.com/mail/u/0/#inbox/'+m.thread,'Öffnen'),del))}
/* E-Mail-Verwaltung */
function mailSection(){
 const list=S.mails?[...S.mails].sort((a,b)=>(b.important+b.unread*2)-(a.important+a.unread*2)).slice(0,5):null;
 return [el('h2',{'data-mail':''},'E-Mail-Verwaltung'),...(list?.length?list.map(mailCard):[card(sub(list?'Keine neuen Mails.':'Noch nicht geladen.'))]),
  el('div',{class:'menu'},btn('🧹  Mails bereinigen',cleanMails))];
}
function cleanMails(){
 const box=el('div',{},el('p',{},'Ich suche Werbung und alte Versandmeldungen …'));sheet('Mails bereinigen',box);
 post.findJunk().then(groups=>{
  const picked=new Set(groups.flatMap(([,items])=>items.map(x=>x.thread)));
  if(!picked.size){box.replaceChildren(el('p',{},'✓ Nichts zu bereinigen.'));return}
  const go=btn('',async()=>{go.disabled=true;let n=0,failed=0;for(const t of picked){go.textContent='Lösche '+(++n)+' von '+picked.size+' …';try{await g.trashMail(t)}catch(e){failed++;if(e.code==='login'){problem(e);break}}}
   box.replaceChildren(el('p',{},failed?'⚠ '+(n-failed)+' verschoben, '+failed+' nicht.':'✓ '+n+' Mails in den Papierkorb verschoben.'));try{S.mails=await g.mails()}catch(e){problem(e)}render()},'primary');
  const label=()=>{go.textContent=picked.size+' in den Papierkorb';go.disabled=!picked.size};label();
  box.replaceChildren(el('p',{class:'s'},'Haken weg = Mail bleibt. Rechnungen, Steuerliches, Markiertes und Wichtiges sind nicht dabei. Im Papierkorb 30 Tage wiederherstellbar.'),
   ...groups.filter(([,items])=>items.length).flatMap(([name,items])=>[h2(name+' · '+items.length),...items.map(x=>{const c=el('input',{type:'checkbox'});c.checked=true;c.onchange=()=>{c.checked?picked.add(x.thread):picked.delete(x.thread);label()};return el('label',{class:'pick'},c,el('span',{},el('b',{},x.from),el('span',{class:'s'},x.subject)))})]),
   el('div',{class:'actions sticky'},go));
 },e=>{box.replaceChildren(el('p',{class:'am'},'Nicht geladen: '+e.message));if(e.code==='login')problem(e)});
}
/* Lieferungen */
async function changeState(ev,change,done){const b=ev?.currentTarget;if(b)b.disabled=true;try{S.state=await g.editState(change);toast(done);render()}catch(e){if(b)b.disabled=false;problem(e)}}
function parcelCard(p){
 const url=post.trackUrl(p.carrier,p.num);
 return el('div',{class:'card parcel'+(p.step===4?' there':'')},el('p',{},p.shop),sub(p.subject),
  p.step?el('div',{class:'track','aria-label':post.STEPS[p.step-1]},...post.STEPS.map((l,i)=>el('span',{class:i<p.step?'on':''},el('i'),el('em',{},l)))):null,
  p.num?sub([p.carrier,p.num].filter(Boolean).join(' · ')):null,
  el('div',{class:'actions'},url?link(url,'Verfolgen'):null,p.thread?link('https://mail.google.com/mail/u/0/#all/'+p.thread,'Mail'):null,
   btn(p.manual?'Entfernen':'✓ Erledigt',ev=>changeState(ev,d=>{if(p.manual)delete d.manual?.[p.num];else (d.parcels??={})[p.key]=today()},'✓ Ausgeblendet'))));
}
function addParcel(){
 const num=el('input',{required:'',autocapitalize:'characters',autocomplete:'off',placeholder:'z. B. 00340434…'}),name=el('input',{placeholder:'z. B. Schuhe'}),who=el('select',{},...post.carrierNames.map(c=>el('option',{},c)));
 const ok=el('button',{type:'submit',class:'primary'},'Hinzufügen');
 sheet('Sendung verfolgen',el('form',{onsubmit:async ev=>{ev.preventDefault();const n=num.value.replace(/\s/g,'').toUpperCase();if(!/^[A-Z0-9]{8,34}$/.test(n)){toast('Bitte die Sendungsnummer prüfen.');return}ok.disabled=true;
  try{S.state=await g.editState(d=>{(d.manual??={})[n]={num:n,carrier:who.value,name:name.value.trim(),added:today()}});$('sheet').close();toast('✓ Gespeichert');render()}catch(e){ok.disabled=false;problem(e)}}},
  el('label',{},'Sendungsnummer',num),el('label',{},'Versanddienst',who),el('label',{},'Bezeichnung (freiwillig)',name),ok));
}
function parcelSection(){
 if(!S.stateReady)return [];
 const hidden=S.state.parcels||{},old=Date.now()-2*864e5;
 const found=(S.parcels||[]).filter(p=>!hidden[p.key]&&!(p.step===4&&p.date<old)).sort((a,b)=>(a.step===4)-(b.step===4)||b.step-a.step||b.date-a.date);
 const manual=Object.values(S.state.manual||{}).filter(m=>!found.some(p=>p.num===m.num)).map(m=>({...m,key:m.num,shop:m.name||'Eigene Sendung',subject:'Von dir eingetragen · Stand unter „Verfolgen“',step:0,manual:true}));
 const all=[...manual,...found];
 return [h2('Lieferungen'),...(all.length?all.map(parcelCard):[card(sub(S.parcels?'Keine offenen Lieferungen.':'Noch nicht geladen.'))]),
  all.some(p=>p.step)?el('p',{class:'s small'},'Stand laut Versandmails der letzten 3 Wochen.'):null,
  el('div',{class:'menu'},btn('＋  Sendungsnummer eintragen',addParcel))];
}
function render(){
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===S.tab?'page':'false'));
 light();
 const v=$('view'),y=window.scrollY,same=v.dataset.tab===S.tab;v.dataset.tab=S.tab;
 // Gleiche Seite neu gezeichnet: Höhe halten, bis die Bilder wieder da sind, sonst springt die Ansicht nach oben.
 if(same){v.style.minHeight=v.offsetHeight+'px';queueMicrotask(()=>{window.scrollTo(0,y);Promise.allSettled([...v.querySelectorAll('img')].map(i=>i.decode())).then(()=>{v.style.minHeight=''})})}else v.style.minHeight='';
 if(!g.hasToken()){v.replaceChildren(card(el('p',{},S.error||(g.wasConnected()?'Die Anmeldung gilt jeweils eine Stunde.':'Verbinde JARVIS mit deinem Google-Konto.')),sub('Deine Daten bleiben in Google. In dieser App liegt nichts davon auf einem fremden Server.'),el('div',{class:'actions'},btn('Mit Google anmelden',g.login,'primary'))));return}
 const missing=g.missingScopes();v.replaceChildren(...[missing.length?card(el('p',{class:'am'},'Bei der Anmeldung fehlen Haken: '+missing.join(', ')),el('div',{class:'actions'},btn('Erneut anmelden',g.login))):null,...(VIEWS[S.tab]||VIEWS.heute)()].filter(Boolean));
}
let enterTimer;
function enter(){const v=$('view');v.classList.remove('enter');void v.offsetWidth;v.classList.add('enter');clearTimeout(enterTimer);enterTimer=setTimeout(()=>v.classList.remove('enter'),800)}
function go(tab){S.tab=tab;render();enter();window.scrollTo(0,0)}
/* Ampel: grün = alles abgeglichen, gelb = lädt, teilweise oder veraltet, rot = keine Verbindung */
let update=null;
function status(){
 const failed=[...Object.keys(S.errors),...Object.keys(S.energy.failed||{})];
 if(!g.hasToken())return {color:'red',label:'Getrennt'};
 if(S.loading)return {color:'amber',label:'Lädt …'};
 if(S.errors.Startdatei||!S.loadedAt)return {color:'red',label:'Nicht geladen'};
 if(failed.length)return {color:'amber',label:'Teilweise'};
 if(update)return {color:'amber',label:'Update da'};
 if(S.energy.pv&&isOld(S.energy.pv.time))return {color:'amber',label:'PV veraltet'};
 return {color:'green',label:'Abgeglichen'};
}
function light(){const x=status(),b=$('light');b.dataset.color=x.color;$('light-label').textContent=x.label;$('light-time').textContent=S.loadedAt&&!S.loading?S.loadedAt+' Uhr':''}
function freshness(){
 const x=status(),E=S.energy,car=E.car;
 const line=(name,color,text)=>el('div',{class:'source'},el('i',{class:color}),el('span',{},name),el('b',{},text));
 const app=(name,key,have)=>S.errors[key]?line(name,'red','nicht geladen'):have?line(name,'green',S.loadedAt+' Uhr'):line(name,'amber','noch nicht geladen');
 const time=t=>{const m=String(t||'').match(/(\d\d\.\d\d\.)\d{4},? (\d\d:\d\d)/);return m?m[1]+' '+m[2]:''};
 const value=(name,t,key)=>E.failed?.[key]?line(name,'red','nicht geladen'):t?line(name,isOld(t)?'amber':'green',time(t)):line(name,'amber','kein Stand');
 sheet('Aktualität',el('p',{class:'head '+x.color},x.label),
  app('Kalender','Kalender',S.cals),app('Aufgaben','Aufgaben',S.config),app('Aufträge','Aufträge',S.orders),app('Mails','Mails',S.mails),
  value('PV und Speicher',E.pv?.time,'pv'),value('Tesla',car?.time,'car'),value('Fahrzeugstatus',E.carState?.[1],'carState'),
  line('App-Version',update?'amber':'green',update?'v'+update+' verfügbar':'v'+VERSION),
  sub('Das Auto wird zum Aktualisieren nicht geweckt. Ein älterer Tesla-Stand ist deshalb normal und färbt die Ampel nicht.'),
  el('div',{class:'actions'},btn(g.hasToken()?'↻  Jetzt aktualisieren':'Mit Google anmelden',async()=>{if(!g.hasToken()){g.login();return}$('sheet').close();await refresh()},'primary')));
}
/* Version: beim Server nachfragen, am Zwischenspeicher vorbei */
async function newVersion(){try{const r=await fetch('./version.json?t='+Date.now(),{cache:'no-store'});const {version}=await r.json();return version!==VERSION?version:null}catch{return undefined}}
function applyUpdate(v){toast('Version '+v+' wird geladen …');document.body.classList.add('busy');setTimeout(()=>location.replace('./?v='+encodeURIComponent(v)),700)}
async function offerUpdate(){const v=await newVersion();update=v||null;light();const b=$('update');b.hidden=!v;if(v){b.textContent='Neue Version '+v+' · jetzt laden';b.onclick=()=>applyUpdate(v)}}
async function refresh(){
 const b=$('reload');b.disabled=true;document.body.classList.add('busy');
 const v=await newVersion();
 if(v){applyUpdate(v);return}
 if(!g.hasToken()){document.body.classList.remove('busy');b.disabled=false;g.login();return}
 await load();document.body.classList.remove('busy');b.disabled=false;
 toast(Object.keys(S.errors).length?'Nicht alles geladen':v===undefined?'✓ Daten aktualisiert · Version nicht prüfbar':'✓ Aktuell · Version '+VERSION);
}

/* Plus-Menü */
function sheet(title,...body){const d=$('sheet');d.replaceChildren(el('h3',{},title),...body,el('div',{class:'actions'},btn('Schließen',()=>d.close())));if(!d.open)d.showModal()}
const field=(label,input)=>el('label',{},label,input);
function menu(){sheet('Neu',el('div',{class:'menu'},btn('💬  Einfach sagen',()=>noteForm(),'primary'),btn('📅  Termin anlegen',()=>eventForm()),btn('📷  Einladung abfotografieren',photoForm),btn('✅  Aufgabe verteilen',()=>orderForm())))}
function eventForm(pre={},photo){
 const writable=S.all.filter(c=>['owner','writer'].includes(c.accessRole));if(!writable.length){toast('Kalender noch nicht geladen.');return}
 const cal=el('select',{},writable.map(c=>el('option',{value:c.id},c.summaryOverride||c.summary)));const def=writable.find(c=>(c.summaryOverride||c.summary)===S.config?.standardKalender);if(def)cal.value=def.id;if(pre.cal)cal.value=pre.cal;
 const title=el('input',{value:pre.title||'',required:''}),date=el('input',{type:'date',value:pre.date||today(),required:''}),all=el('input',{type:'checkbox'}),from=el('input',{type:'time',value:pre.time||'18:00'}),to=el('input',{type:'time',value:pre.end||''}),place=el('input',{value:pre.place||''});
 const plus2=()=>{const [h,m]=from.value.split(':').map(Number);to.value=String(Math.min(23,h+2)).padStart(2,'0')+':'+(h+2>23?'59':String(m).padStart(2,'0'))};from.onchange=plus2;if(!pre.end)plus2();
 if((pre.photo||pre.note)&&!pre.time)all.checked=true;const times=el('div',{class:'two'},field('Von',from),field('Bis',to));times.hidden=all.checked;all.onchange=()=>times.hidden=all.checked;
 const save=el('button',{type:'submit',class:'primary'},'Eintragen');
 sheet(photo?'Bitte prüfen':'Termin',el('form',{onsubmit:async ev=>{ev.preventDefault();save.disabled=true;
  const when=all.checked?{start:{date:date.value},end:{date:addDays(date.value,1)}}:{start:{dateTime:date.value+'T'+from.value+':00',timeZone:'Europe/Berlin'},end:{dateTime:(to.value<=from.value?addDays(date.value,1):date.value)+'T'+to.value+':00',timeZone:'Europe/Berlin'}};
  try{const made=await g.addEvent(cal.value,{summary:title.value.trim(),location:place.value.trim()||undefined,description:pre.notes||undefined,...when});if(!made?.id)throw Error('Google hat den Termin nicht bestätigt. Bitte im Kalender nachsehen.');$('sheet').close();toast('✓ Termin eingetragen: '+title.value);load()}catch(e){save.disabled=false;problem(e)}}},
  photo,field('Titel',title),field('Kalender',cal),field('Datum',date),el('label',{},all,'Ganztägig'),times,field('Ort',place),el('div',{class:'actions'},save)));
}
/* Freie Eingabe: ein Satz, daraus Termin oder Aufgabe */
const writableCals=()=>S.all.filter(c=>['owner','writer'].includes(c.accessRole));
const calName=c=>c.summaryOverride||c.summary;
/** Kalender aus dem Satz: genannter Name, bei „wir/uns“ der Familienkalender, sonst der übliche. */
function noteCalendar(text){
 const list=writableCals(),named=list.find(c=>calName(c).split(/\s+/).some(w=>w.length>3&&!/termine|arbeit|urlaub|babak|kalender/i.test(w)&&new RegExp('(?<![a-zäöüß])'+w.replace(/[^\wäöüÄÖÜß-]/g,'')+'(?![a-zäöüß])','i').test(text)));
 return named||(/(?<![a-zäöüß])(wir|uns)(?![a-zäöüß])/i.test(text)&&list.find(c=>/familie/i.test(calName(c))))||list.find(c=>calName(c)===S.config?.standardKalender)||list[0];
}
function noteForm(){
 const text=el('textarea',{rows:'4',placeholder:'z. B. Wir fahren morgen um 14 Uhr zum Palmengarten',autocapitalize:'sentences'}),preview=el('div',{'aria-live':'polite'});
 let cal=null;
 const show=()=>{
  const raw=text.value.trim();if(!raw){preview.replaceChildren(sub('Tippe los oder nutze das Mikrofon auf der Tastatur.'));return}
  const p=parseNote(raw,today()),c=noteCalendar(raw);cal=c?.id;
  const data={...p,title:p.title||raw.slice(0,70),cal,note:true,notes:'Eingegeben in JARVIS: '+raw};
  const task=btn('Als Aufgabe speichern',()=>orderForm({text:raw}),p.date?'':'primary');
  if(!p.date){preview.replaceChildren(sub('Kein Datum erkannt. Sag z. B. „morgen“, „Freitag“ oder „am 5.1.“ – oder speichere es als Aufgabe.'),el('div',{class:'actions'},task));return}
  const when=nice(p.date)+(p.time?' · '+p.time+(p.end?'–'+p.end:'')+' Uhr':' · ganztägig');
  const save=btn('✓ Eintragen',async()=>{if(!cal){toast('Kalender noch nicht geladen.');return}save.disabled=true;
   const end=p.end||(p.time?String(Math.min(23,+p.time.slice(0,2)+1)).padStart(2,'0')+(+p.time.slice(0,2)>=23?':59':p.time.slice(2)):'');
   const span=p.time?{start:{dateTime:p.date+'T'+p.time+':00',timeZone:'Europe/Berlin'},end:{dateTime:(end<=p.time?addDays(p.date,1):p.date)+'T'+end+':00',timeZone:'Europe/Berlin'}}:{start:{date:p.date},end:{date:addDays(p.date,1)}};
   try{const made=await g.addEvent(cal,{summary:data.title,location:p.place||undefined,description:data.notes,...span});if(!made?.id)throw Error('Google hat den Termin nicht bestätigt. Bitte im Kalender nachsehen.');
    $('sheet').close();toast('✓ Eingetragen: '+data.title+' · '+when);load()}catch(e){save.disabled=false;problem(e)}},'primary');
  preview.replaceChildren(card(el('p',{},data.title),sub(when),p.place?sub('📍 '+p.place):null,sub('Kalender: '+(c?calName(c):'noch nicht geladen'))),
   el('div',{class:'actions'},save,btn('Ändern',()=>eventForm(data))),el('div',{class:'actions'},task));
 };
 text.oninput=show;show();
 sheet('Einfach sagen',field('Was steht an?',text),preview);text.focus();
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
$('plus').onclick=()=>{if(!g.hasToken()){toast('Bitte zuerst anmelden.');return}$('plus').classList.add('open');setTimeout(menu,180)};
$('reload').onclick=refresh;
$('light').onclick=freshness;
$('version').textContent='v'+VERSION;
$('sheet').addEventListener('close',()=>$('plus').classList.remove('open'));
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('sheet').open){render();load();offerUpdate()}});
try{g.handleRedirect()}catch(e){S.error=e.message}
render();enter();load();offerUpdate();
