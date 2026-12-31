// Fitness-Cockpit als eigenständige Web-App. Alle Werte stehen in der privaten Google-Tabelle, im Code stehen keine.
import * as g from './google.js?v=1.3';
const VERSION='1.3',DAY=864e5,CACHE='fitness-daten';
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=s=>{s=String(s??'').trim();if(!s)return null;const n=Number(s.includes(',')?s.replace(/\./g,'').replace(',','.'):s);return isFinite(n)?n:null};
const de=(n,d=0)=>n==null?'–':n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d,useGrouping:'always'});
const sign=(n,d,u)=>n==null?'–':(n>0?'+':n<0?'−':'±')+de(Math.abs(n),d)+' '+u;
const nowParts=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',dateStyle:'short',timeStyle:'short'}).format(new Date());
const today=()=>nowParts().slice(0,10),D=s=>/^\d{4}-\d\d-\d\d/.test(s||'')?Date.parse(s.slice(0,10)+'T00:00Z')/DAY:NaN,iso=d=>new Date(d*DAY).toISOString().slice(0,10),wd=d=>new Date(d*DAY).getUTCDay();
const say=(d,o={weekday:'long',day:'numeric',month:'long'})=>new Date(d*DAY).toLocaleDateString('de-DE',{...o,timeZone:'UTC'}),short=d=>say(d,{day:'numeric',month:'short'});
const monday=d=>d-(wd(d)+6)%7,week=d=>{const t=monday(d)+3,y=new Date(t*DAY).getUTCFullYear();return 1+Math.floor((t-Date.UTC(y,0,1)/DAY)/7)};
const N=[['Kalorien','#5CF0AA','kcal'],['Protein','#5FDDF7','g'],['Kohlenhydrate','#35A5CF','g'],['Fett','#B9F1FF','g'],['Ballaststoffe','#45C4CE','g']];
const P=[['Ruhetag','Erholung','Ruhe','moon'],['Unterkörper 1','Quadrizeps','Kraft','squat'],['Oberkörper 2','Rücken, Brust, Schultern','Kraft','bar'],['Zone 2','Lockerer Ausdauerlauf','Kardio','heart'],['Unterkörper 2','Hintere Muskelkette','Kraft','squat'],['Oberkörper 1','Rücken, Brust, Schultern','Kraft','bar'],['Sprinttraining','Intensive Intervalle','Kardio','bolt']];
const O={Ruhe:['Ruhetag','laut Tracker','Ruhe','moon'],Kraft:['Krafttraining','laut Tracker','Kraft','bar'],Kardio:['Kardio','laut Tracker','Kardio','heart']};
const HUE=n=>/^Ruhe/.test(n)?'#7F9AA9':'#5FDDF7',OPEN='#F58A94',hue=(d,u)=>u.done?'#5CF0AA':d<=D(today())&&u.type!=='Ruhe'?OPEN:HUE(u.name),SHADE=n=>({Unterkörper:'#35A5CF','Zone 2':'#5CF0AA',Sprint:'#B9F1FF',Sonstige:'#7F9AA9'})[n]||'#5FDDF7';
const I={squat:'M2 7h20M4.5 4v6M19.5 4v6M13.4 3.400a1.400 1.400 0 1 1-2.800 0 1.400 1.400 0 0 1 2.800 0zM12 8v5.500l-4.500 2.500 1 5.500M12 13.500l4.500 2.500-1 5.500',bar:'M7 12h10M4 9v6M7 6v12M17 6v12M20 9v6',heart:'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11zM6 11.5h3l1.5-2.5 2.5 5 1.5-2.500H18',bolt:'M13 2 5 13.500h6L10 22l9-12h-6.500z',moon:'M20 14.500A8.500 8.500 0 1 1 9.500 4 7 7 0 0 0 20 14.500z',home:'M4 11l8-7 8 7v9h-5v-6H9v6H4z',food:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',body:'M4 4h16v16H4zM8 9.500a5.500 5.500 0 0 1 8 0L14 12h-4z',stat:'M5 20v-7M12 20V5M19 20v-11',gear:'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',sync:'M20 11a8 8 0 0 0-14.500-3.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14.500 3.500L20 15M20 20v-5h-5',l:'M15 5l-7 7 7 7',r:'M9 5l7 7-7 7',ok:'M5 12.500l4.500 4.500L19 7.500'};
const ic=n=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
const TABS=[['uebersicht','home','Übersicht'],['training','bar','Training'],['ernaehrung','food','Ernährung'],['koerper','body','Körper'],['statistik','stat','Statistik']];
let db=null,at=0,stand='',err='',again=false,update=null,tab='uebersicht',wk=0,day=0,metric='kg',span=30,sspan=30,busy=false,fview='tag',per='woche',off=0,mper='alle',moff=0,query='',more=40,nut=-1,tview='plan',wtype='Zone 2',wmet='eff',wspan=365;

// Daten
const RANGES={tage:'Tage!A2:S',mahl:'Mahlzeiten!A2:N',ziele:'Ziele!A2:I',phasen:'Phasen!A2:G',koerper:'Körper!A2:J',training:'Training!A2:I',start:'Startstand!A2:D',work:'Workouts!A2:Y'};
const DATES={tage:[0],mahl:[1],ziele:[2],phasen:[2,3],koerper:[0],training:[1],start:[2],work:[1]}; // Spalten mit Datum: auch als Tabellen-Zahl lesbar
const dates=(k,rows)=>rows.map(r=>r.map((v,i)=>DATES[k]?.includes(i)&&/^\d{5}(\.\d+)?$/.test(v)?iso(Math.floor(v)-25569):v));
const clock=t=>{const p=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',dateStyle:'short',timeStyle:'short'}).format(new Date(t));return p.slice(0,10)===today()?p.slice(11):short(D(p))+', '+p.slice(11)};
const height=()=>num(db.start.find(r=>r[0]==='Körpergröße m')?.[1]);
async function load(){
  if(busy){again=true;return}
  if(!g.hasToken()){light();return}
  busy=true;document.body.classList.add('busy');light();
  do{again=false;try{
    const got=await g.read(Object.values(RANGES)),d=Object.fromEntries(Object.keys(RANGES).map((k,i)=>[k,dates(k,got[i])]));
    if(!d.tage.length)throw Error('Das Blatt „Tage“ ist leer');
    db=d;at=Date.now();stand=clock(at);err='';try{localStorage.setItem(CACHE,JSON.stringify({at,db}))}catch{}
  }catch(e){err=e.name==='TimeoutError'||e instanceof TypeError?'Keine Internetverbindung.':e.message||'Die Tabelle ist gerade nicht erreichbar.'}}while(again);
  busy=false;document.body.classList.remove('busy');render();
}
async function write(kind,range,values,ok){
  if(!g.hasToken()){toast('Bitte zuerst bei Google anmelden. Nichts gespeichert.');return false}
  try{await g[kind](range,values);toast(ok);load();return true}
  catch(e){toast('Nicht bestätigt: '+(e instanceof TypeError?'keine Internetverbindung':e.message||'Fehler')+'. Stand wird geprüft.');load();return false}
}
let tt;const toast=s=>{$('toast').textContent=s;clearTimeout(tt);tt=setTimeout(()=>$('toast').textContent='',4000)};

// Modell
const tag=d=>db.tage.find(r=>r[0]===iso(d)),log=d=>db.training.filter(r=>r[1]===iso(d)).at(-1);
function unit(d){const l=log(d),t=tag(d)?.[1],p=P[wd(d)];
  if(l&&(l[4]==='absolviert'||l[4]==='eingeplant')){const k0=P.find(x=>x[0]===l[3]||x[0].startsWith('Sprint')&&l[3]==='Sprints'),q=k0||O[l[2]]||p,k=q;return{name:k0?k0[0]:l[3],focus:k[1],type:l[2]||k[2],icon:k[3],done:l[4]==='absolviert',planned:l[4]==='eingeplant'}}
  const x=t&&O[t]&&t!==p[2]?O[t]:p;return{name:x[0],focus:x[1],type:x[2],icon:x[3],done:false}}
const plan=d=>{const x=new Date(d*DAY),y=x.getUTCFullYear(),m=x.getUTCMonth()+1;return m===5||m===6?['MC-'+y,'Mini-Cut']:['LB-'+(m<5?y-1:y),'Lean Bulk']};
const phaseAt=d=>db.phasen.filter(p=>D(p[2])<=d&&D(p[3])>=d).sort((a,b)=>b[4]-a[4])[0]||plan(d);
function phase(d){const p=phaseAt(d);if(!p)return null;let a=d,b=d+1;while(phaseAt(a-1)?.[0]===p[0])a--;while(b-d<800&&phaseAt(b)?.[0]===p[0])b++;return{name:p[1],from:a,to:b-1,len:b-a,nr:d-a+1,left:b-d,next:phaseAt(b)?.[1]}}
function food(d){const r=tag(d),ph=phaseAt(d),u=unit(d);
  const m=db.mahl.filter(x=>x[1]===iso(d)&&x[13]!=='gelöscht').sort((a,b)=>String(a[2]).localeCompare(b[2]));
  const g=db.ziele.filter(z=>z[0]===ph?.[1]&&z[1]===(r?.[1]||u.type)&&z[8]==='bestätigt'&&(!z[2]||D(z[2])<=d)).sort((a,b)=>D(b[2])-D(a[2]))[0];
  const goal=r?.[4]?r.slice(4,9).map(num):g?g.slice(3,8).map(num):null;
  const eaten=m.length?[6,7,8,9,10].map(i=>m.reduce((s,x)=>s+(num(x[i])||0),0)):r?.[9]?r.slice(9,14).map(num):null;
  return{r,m,goal,eaten,least:m.some(x=>x[11]==='ja'||!x[10])||r?.[14]==='ja',type:r?.[1]||u.type,state:r?.[3]}}
const bodies=()=>db.koerper.map(r=>({d:D(r[0]),time:r[1],kg:num(r[2]),fat:num(r[3]),est:r[5]!=='Messung',how:r[6],waist:num(r[9])})).filter(b=>b.kg||b.fat||b.waist);
const dated=()=>bodies().filter(b=>b.d).sort((a,b)=>a.d-b.d||String(a.time).localeCompare(b.time));
function latest(){const s=dated(),ref=bodies().find(b=>!b.d);return{kg:s.filter(b=>b.kg).at(-1)||ref,fat:s.filter(b=>b.fat).at(-1)||ref}}

// Bausteine
const card=(h,label='')=>`<section class="card"${label?` aria-label="${label}"`:''}>${h}</section>`;
const head=(t,r='')=>`<div class="row"><h2>${t}</h2><small>${r}</small></div>`;
const kpi=(v,l)=>`<div><div class="big">${v}</div><small>${l}</small></div>`;
const tile=(u,h=HUE(u.name))=>`<div class="tile" style="background:${h}26;color:${h}">${ic(u.icon)}</div>`;
const week7=t=>`<div class="week">${[...Array(7)].map((_,i)=>{const e=monday(t)+i,u=unit(e),h=hue(e,u);return`<button data-plan="${e}" aria-label="${say(e)}: ${esc(u.name)}${u.done?', erledigt':''}, ändern"><${e===t?'b':'span class="sub"'}>${say(e,{weekday:'short'})}</${e===t?'b':'span'}><div class="dot" style="background:${u.done?'#5CF0AA':h+'33'};color:${u.done?'#0B0C0F':h};border-color:${e===t?'#FFF':'transparent'}">${ic(u.done?'ok':u.icon)}</div></button>`}).join('')}</div>`;
function ringSvg(v,size,label,only=-1,delay=0){let o='';const list=only<0?N.map((n,i)=>[n[1],64-11*i,v[i]]):[[N[only][1],58,v[only]]];
  list.forEach(([c,r,s],i)=>{const C=2*Math.PI*r;s=s||0;o+=`<circle cx="70" cy="70" r="${r}" stroke="${c}" opacity=".22"/>`;if(!(s>0))return;let g=`<circle class="sw" cx="70" cy="70" r="${r}" stroke="${c}" stroke-dasharray="${(Math.min(s,1)*C).toFixed(1)} ${(C+1).toFixed(1)}"/>`;
    if(s>1.005){const a=(s%1||1)*2*Math.PI;g+=`<circle class="dt" cx="${(70+r*Math.cos(a)).toFixed(1)}" cy="${(70+r*Math.sin(a)).toFixed(1)}" r="${only<0?2.6:5}" fill="#101318" stroke="none"/>`}
    o+=`<g class="sp" style="--d:${delay+i*70}ms">${g}</g>`});
  return`<svg width="${size}" height="${size}" viewBox="0 0 140 140" fill="none" stroke-width="${only<0?9:17}" stroke-linecap="round" role="img" aria-label="${label}" style="flex:none"><g transform="rotate(-90 70 70)">${o}</g>${only>=0&&v[only]!=null?`<text x="70" y="70" dy=".35em" text-anchor="middle" fill="#F1FAFF" stroke="none" font-size="${size<120?36:27}" font-weight="700">${Math.round(100*v[only])}${size<120?'':' %'}</text>`:''}</svg>`}
const ringSay=v=>N.map(([n],i)=>n+' '+(v[i]!=null?Math.round(100*v[i])+' Prozent':'ohne Wert')).join(', ');
const rings=(f,size)=>{const v=N.map((_,i)=>f.goal&&f.eaten?f.eaten[i]/f.goal[i]:null);return ringSvg(v,size,ringSay(v))};
const val=(f,i,d)=>f.eaten?(i===4&&f.least?'≥ ':'')+de(f.eaten[i],d):f.r?'0':'–';
const seg=(k,list,cur)=>`<div class="seg">${list.map(([v,l])=>`<button data-${k}="${v}" aria-pressed="${v==cur}">${l}</button>`).join('')}</div>`;
const act=(d,u)=>d>D(today())?`<small>geplant</small>`:u.done?`<button class="ic done" data-undo="${d}" aria-label="Bestätigung für ${esc(u.name)} zurücknehmen">${ic('ok')}</button>`:u.type==='Ruhe'?`<small>frei</small>`:`<button class="open" data-done="${d}">Bestätigen</button>`;
const status=f=>f.state==='abgeschlossen'?'Tag abgeschlossen':f.m.length?'Tag offen':f.eaten?'Tagessumme':f.r?'Noch keine Mahlzeit erfasst':'Vom Tracker noch nicht geöffnet';
const count=d=>{const a=monday(d),all=[...Array(7)].map((_,i)=>unit(a+i));return[all.filter(u=>u.done).length,all.filter(u=>u.type!=='Ruhe').length]};

// Gesamtzahl: Startstand aus dem alten Widget ohne Datum, danach datierte Einheiten. Nachgetragene ältere Tage zählen nicht doppelt.
function total(t){const cat=n=>/^Unter/.test(n)?'Unterkörper':/^Ober/.test(n)?'Oberkörper':n==='Zone 2'?n:/^Sprint/.test(n)?'Sprint':'Sonstige',o={};
  for(const n of['Oberkörper','Unterkörper','Zone 2','Sprint','Sonstige']){const s=db.start.find(r=>r[0]===n);o[n]={base:num(s?.[1])||0,cut:D(s?.[2])||0,old:0,neu:0}}
  for(const d of new Set(db.training.map(r=>D(r[1])).filter(d=>d<=t))){const u=unit(d);if(u.done){const c=o[cat(u.name)];d<=c.cut?c.old++:c.neu++}}
  const v=Object.fromEntries(Object.entries(o).map(([n,c])=>[n,Math.max(c.base,c.old)+c.neu]));
  return{v,all:Object.values(v).reduce((a,b)=>a+b,0),base:Object.values(o).reduce((a,c)=>a+c.base,0),cut:Math.max(...Object.values(o).map(c=>c.cut))}}

// Bilanz je Nährstoff. Der laufende Tag zählt erst, wenn er abgeschlossen ist. Tage ohne bestätigtes Ziel zählen nicht.
const LEVEL={hi:'drüber',ok:'im Ziel',lo:'drunter'},TOL=[.05,.1,.1,.1],SHORT=['kcal','Protein','KH','Fett','Ballast.'];
const level=(e,g,i)=>i===4?(e>=g?'ok':'lo'):Math.abs(e-g)<=TOL[i]*g?'ok':e>g?'hi':'lo',word=(l,i)=>i===4&&l==='ok'?'erreicht':LEVEL[l];
const ms=(y,m)=>Date.UTC(y,m,1)/DAY,ym=d=>{const x=new Date(d*DAY);return[x.getUTCFullYear(),x.getUTCMonth()]};
function period(k,o,t){const[y,m]=ym(t);if(k==='woche'){const a=monday(t)+7*o;return{a,z:a+6,name:'Woche '+week(a),sub:short(a)+' bis '+short(a+6)+' '+ym(a+6)[0]}}
  if(k==='monat'){const a=ms(y,m+o);return{a,z:ms(y,m+o+1)-1,name:say(a,{month:'long',year:'numeric'}),sub:''}}
  if(k==='jahr')return{a:ms(y+o,0),z:ms(y+o+1,0)-1,name:String(y+o),sub:''};return{a:-1e6,z:t,name:'Alle Mahlzeiten',sub:''}}
const firstDay=()=>Math.min(...db.tage.map(r=>D(r[0])),...db.mahl.map(r=>D(r[1])).filter(Boolean));
function balance(a,z,t){const o={list:[],open:0,nogoal:0};
  for(let d=Math.max(a,firstDay());d<=Math.min(z,t);d++){const f=food(d),g=f.r&&!f.r[4]?null:f.goal;if(!f.eaten)continue;if(d===t&&f.state!=='abgeschlossen'){o.open=d;continue}
    if(!g?.[0])o.nogoal++;o.list.push({d,e:f.eaten.map(v=>v||0),g:g?.[0]?g:null,unk:f.least&&(f.eaten[4]||0)<(g?.[4]||0)})}return o}
const one=(x,i)=>!x?.g||!x.g[i]||i===4&&x.unk?null:{d:x.d,e:x.e[i],g:x.g[i],diff:x.e[i]-x.g[i],l:level(x.e[i],x.g[i],i)};
function sum(list,i){const o={n:0,e:0,g:0,hi:0,ok:0,lo:0,unk:0};for(const x of list){const c=one(x,i);if(!c){if(x.g)o.unk++;continue}o.n++;o.e+=c.e;o.g+=c.g;o[c.l]++}o.diff=o.e-o.g;o.l=o.n?level(o.e,o.g,i):null;return o}
const pager=(p,o,first)=>`<div class="row"><button class="ic" data-off="-1" aria-label="Zurück"${p.a<=first?' disabled':''}>${ic('l')}</button><div style="text-align:center"><b>${p.name}</b>${p.sub?`<br><small>${p.sub}</small>`:''}</div><button class="ic" data-off="1" aria-label="Weiter"${o>=0?' disabled':''}>${ic('r')}</button></div>`;
const PER=[['woche','Woche'],['monat','Monat'],['jahr','Jahr']];
function bilanz(t){const p=period(per,off,t),b=balance(p.a,p.z,t),first=firstDay(),by=Object.fromEntries(b.list.map(x=>[x.d,x])),i=Math.max(0,nut),u=N[i][2],S=N.map((_,k)=>sum(b.list,k)),T=S[i];let slots=[],parts=[];
  if(per==='jahr'){const y=ym(p.a)[0],[ty,tm]=ym(t);for(let m=0;m<12;m++)parts.push({a:ms(y,m),z:ms(y,m+1)-1,name:say(ms(y,m),{month:'long'}),go:`data-zoom="monat" data-o="${(y-ty)*12+m-tm}"`})}
  if(per==='monat')for(let a=monday(p.a);a<=p.z;a+=7)parts.push({a:Math.max(a,p.a),z:Math.min(a+6,p.z),name:'Woche '+week(a),go:`data-zoom="woche" data-o="${(a-monday(t))/7}"`});
  parts.forEach(q=>q.list=b.list.filter(x=>x.d>=q.a&&x.d<=q.z));
  const pct=list=>N.map((_,k)=>{const c=sum(list,k);return c.n?c.e/c.g:null}),mean=list=>{const c=sum(list,i);return c.n?de(c.e/c.n)+(i?' g':''):''};
  if(per==='jahr')slots=parts.map(q=>({v:pct(q.list),label:say(q.a,{month:'short'}).replace('.',''),name:q.name,sub:mean(q.list),go:q.list.length?q.go:''}));
  else for(let d=p.a;d<=p.z;d++){const f=d===b.open?food(d):null,v=by[d]?pct([by[d]]):f?.goal?f.eaten.map((e,k)=>f.goal[k]?e/f.goal[k]:null):N.map(()=>null),n=new Date(d*DAY).getUTCDate();
    slots.push({v,label:per==='woche'?say(d,{weekday:'short'}).replace('.',''):n,now:d===t,name:say(d)+(f?', läuft noch':''),sub:f?'läuft noch':by[d]?mean([by[d]])||'?':'',go:by[d]||f?`data-goto="${d}"`:''})}
  const all=pct(b.list);if(per==='woche')slots.push({v:all,label:'Ø',name:'Schnitt der Woche',sub:mean(b.list),go:'',sum:1});
  const px={woche:66,monat:38,jahr:64}[per],lead=per==='monat'?(wd(p.a)+6)%7:0;
  const grid=`<div class="rg ${per}">${per==='monat'?['Mo','Di','Mi','Do','Fr','Sa','So'].map(x=>`<small>${x}</small>`).join('')+'<i></i>'.repeat(lead):''}${slots.map((q,k)=>`<button ${q.go||'disabled'} class="${q.now?'now ':''}${q.sum?'sum':''}" aria-label="${q.name}">${ringSvg(q.v,px,ringSay(q.v),nut,120+k*(per==='monat'?14:45))}<b>${q.label}</b>${per==='monat'?'':`<small>${q.sub||'&nbsp;'}</small>`}</button>`).join('')}</div>`;
  const hit=k=>`${S[k].ok} von ${S[k].n} Tagen ${k===4?'erreicht':'im Ziel'}`,rate=S.map((x,k)=>({k,r:x.n?x.ok/x.n:null})).filter(x=>x.r!=null),best=rate.reduce((a,x)=>!a||x.r>a.r?x:a,null),bad=rate.reduce((a,x)=>!a||x.r<a.r?x:a,null);
  const find=best&&best.r!==bad.r?`<div class="note">Am besten getroffen: <b>${N[best.k][0]}</b>, ${hit(best.k)}. Am schwächsten: <b>${N[bad.k][0]}</b>, ${hit(bad.k)}, ${S[bad.k].hi>S[bad.k].lo?'meist drüber':S[bad.k].hi<S[bad.k].lo?'meist drunter':'mal drüber, mal drunter'}.</div>`:'';
  const row=(go,name,sub,l,v,note)=>`<button class="day" ${go}><span class="grow"><b>${name}</b><br><small>${sub}</small></span><span style="text-align:right">${l?`<b>${sign(v,0,u)}</b><br>`:''}<small>${note}</small></span></button>`;let rows='';
  if(per==='woche')for(let d=Math.min(p.z,t);d>=p.a;d--){const x=by[d],c=one(x,i),w=unit(d);if(x||d===b.open)rows+=row(`data-goto="${d}"`,say(d,{weekday:'long',day:'numeric',month:'numeric'}),(x?de(x.e[i])+(x.g?' von '+de(x.g[i]):' '+u):'läuft noch')+' · '+esc(w.name)+(w.done?' ✓':''),c?.l,c?.diff,c?word(c.l,i):x?x.g?'Wert unvollständig':'Ziel nicht bestätigt':'offen')}
  else for(const q of parts){const c=sum(q.list,i);if(c.n)rows=row(q.go,q.name,`${per==='monat'?(q.a===q.z?'':say(q.a,{day:'numeric'}).replace('.','')+'. bis ')+short(q.z)+' · ':''}${c.n} ${c.n===1?'Tag':'Tage'}`,c.l,i?c.diff/c.n:c.diff,i?'pro Tag':sign(c.diff/c.n,0,u)+' pro Tag')+rows}
  const q=period(per,off-1,t),B=sum(balance(q.a,q.z,t).list,i),prev={woche:'Vorwoche',monat:'Vormonat',jahr:'Vorjahr'}[per],D7=n=>n+(n===1?' Tag':' Tage');
  return card(seg('per',PER,per)+pager(p,off,first)+(b.list.length?seg('nut',[[-1,'Alle'],...SHORT.map((n,k)=>[k,n])],nut)+`<div style="display:grid;justify-items:center">${ringSvg(all,212,ringSay(all),nut)}</div>`+
    (T.n?`<div style="text-align:center"><div style="font-size:34px;line-height:1.15;font-weight:700">${sign(i?T.diff/T.n:T.diff,0,u)}${i?'<span class="sub"> pro Tag</span>':''}</div><span class="sub">${i?`im Schnitt ${de(T.e/T.n)} ${u}, ${i===4?'mindestens ':'Ziel '}${de(T.g/T.n)} ${u}${B.n?`<br>${prev}: ${de(B.e/B.n)} ${u}`:''}`:`Kalorienbilanz aus ${T.n} ${T.n===1?'Tag':'Tagen'}<br>${de(T.e)} gegessen, ${de(T.g)} geplant${B.n?`<br>Schnitt ${de(T.e/T.n)} pro Tag, ${prev} ${de(B.e/B.n)}`:''}`}</span></div>`:'<span class="sub">Für diesen Nährstoff fehlen Werte oder Ziele.</span>')+
    (nut<0?`<div class="lgd">${N.map(([n,c,x],k)=>`<button data-nut="${k}"><b style="color:${c}">${n}</b><span>${S[k].n?`<b>${de(S[k].e/S[k].n)}</b> <span class="sub">/ ${de(S[k].g/S[k].n)} ${x}</span>`:'–'}</span><em>${S[k].n?de(100*S[k].e/S[k].g)+' %':''}</em></button>`).join('')}</div>`:T.n?`<div class="two three" style="text-align:center">${(i===4?['ok','lo']:['lo','ok','hi']).map(k=>`<div data-k="${k}"><div class="big">${T[k]}</div><small>${T[k]===1?'Tag':'Tage'} ${word(k,i)}</small></div>`).join('')}${T.unk?`<div><div class="big">${T.unk}</div><small>${T.unk===1?'Tag':'Tage'} unvollständig</small></div>`:''}</div>`:'')
    :'<span class="sub">In diesem Zeitraum gibt es noch keine abgeschlossenen Tage.</span>'))+
   (b.list.length||b.open?card(head(per==='jahr'?'Monate':'Tage',nut<0?'alle Nährstoffe':N[i][0]+', % vom Ziel')+grid+'<small>Voller Ring heißt Ziel erreicht, der dunkle Punkt zeigt, wie weit du darüber liegst. Tippe auf einen Ring für Details.</small>'+(b.nogoal?`<small>${D7(b.nogoal)} ohne bestätigten Tagestyp ${b.nogoal===1?'zählt':'zählen'} nicht mit.</small>`:'')+find):'')+
   (rows?card(head(N[i][0]+' '+({woche:'nach Tagen',monat:'nach Wochen',jahr:'nach Monaten'}[per]))+rows):'')+
   '<small>„Im Ziel“ heißt höchstens 5 % neben dem Kalorienziel und höchstens 10 % neben dem Ziel für Protein, Kohlenhydrate und Fett. Bei Ballaststoffen zählt das Mindestziel.</small>'}
// Workouts aus Apple Fitness: eine Zeile je Einheit im Blatt „Workouts“
const WK=['id','date','start','end','art','what','min','km','kcal','act','hr','max','hm','cad','rpe','z1','z2','z3','z4','z5','paces','vol','note','src'],TXT=['id','date','start','end','art','what','paces','note','src'];
const works=()=>(db.work||[]).map(r=>{const o=Object.fromEntries(WK.map((k,i)=>[k,TXT.includes(k)?r[i]||'':num(r[i])]));o.d=D(o.date);return o}).filter(w=>w.d).sort((a,b)=>a.d-b.d||a.start.padStart(5,'0').localeCompare(b.start.padStart(5,'0')));
const mmss=m=>{const x=Math.round(m*60);return Math.floor(x/60)+':'+String(x%60).padStart(2,'0')},hours=m=>m>=60?Math.floor(m/60)+' h '+String(Math.round(m%60)).padStart(2,'0'):Math.round(m)+' min';
const WM={eff:['Effizienz',w=>w.km&&w.min&&w.hr&&w.km*1000/(w.min*w.hr),v=>de(v,2)+' m',1,'Meter pro Herzschlag: Je höher, desto schneller bist du bei gleichem Puls.'],pace:['Pace',w=>w.km&&w.min&&w.min/w.km,v=>mmss(v)+' /km',-1,'Weiter oben ist schneller.'],hr:['Puls',w=>w.hr,v=>de(v)+' bpm',0,'Durchschnittspuls der Einheit.'],km:['Distanz',w=>w.km,v=>de(v,2)+' km',0,''],min:['Dauer',w=>w.min,v=>hours(v),0,''],kcal:['Verbrauch',w=>w.kcal||w.act,v=>de(v)+' kcal',0,'Kalorien laut Apple Watch, nicht auf dein Tagesziel angerechnet.'],vol:['Volumen',w=>w.vol,v=>de(v)+' kg',1,'Bewegtes Gesamtgewicht.']};
const ZC=['#7F9AA9','#5FDDF7','#5CF0AA','#E9C46A','#F58A94'];
function trend(p,m){const[,,f,dir]=WM[m],W=360,H=190,L=8,vs=p.map(q=>q.v),a=p[0].d,z=p.at(-1).d,span=Math.max(...vs)-Math.min(...vs)||Math.abs(vs[0])*.02||1,lo=Math.min(...vs)-span*.15,hi=Math.max(...vs)+span*.15,X=d=>z===a?W/2:L+8+(W-2*L-16)*(d-a)/(z-a),Y=v=>{const k=(v-lo)/(hi-lo);return 22+(H-54)*(dir<0?k:1-k)};
  const avg=p.map((q,i)=>{const w=p.slice(Math.max(0,i-4),i+1);return{d:q.d,v:w.reduce((s,x)=>s+x.v,0)/w.length}}),mx=p.reduce((s,x)=>dir<0?x.v<s.v?x:s:x.v>s.v?x:s),end=p.at(-1),lab=(q,c)=>`<text x="${Math.min(W-44,Math.max(44,X(q.d)))}" y="${Y(q.v)-10}" fill="${c}" font-size="13" font-weight="600" text-anchor="middle">${f(q.v)}</text>`;
  return`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${WM[m][0]} über ${p.length} Einheiten, zuletzt ${f(end.v)}">${[0,.5,1].map(k=>`<line x1="0" x2="${W}" y1="${22+(H-54)*k}" y2="${22+(H-54)*k}" stroke="#1C4A5F" opacity=".6"/>`).join('')}<path d="${avg.map((q,i)=>(i?'L':'M')+X(q.d).toFixed(1)+' '+Y(q.v).toFixed(1)).join('')}" fill="none" stroke="#5FDDF7" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${p.map(q=>`<circle cx="${X(q.d)}" cy="${Y(q.v)}" r="${p.length>60?2:3.5}" fill="#F1FAFF"/>`).join('')}${lab(end,'#F1FAFF')}${mx!==end&&Math.abs(X(mx.d)-X(end.d))>90?lab(mx,'#5CF0AA'):''}<text x="${L}" y="${H-6}" fill="#9DB4C1" font-size="13">${say(a,{day:'numeric',month:'short',year:'2-digit'})}</text><text x="${W-L}" y="${H-6}" fill="#9DB4C1" font-size="13" text-anchor="end">${say(z,{day:'numeric',month:'short',year:'2-digit'})}</text></svg>`}
function workItem(w){const zs=[w.z1,w.z2,w.z3,w.z4,w.z5],zt=zs.reduce((s,x)=>s+(x||0),0),km=w.paces.split('/').map(x=>{const[m,c]=x.trim().split(':');return c?+m+ +c/60:null}).filter(Boolean),lo=Math.min(...km),hi=Math.max(...km);
  return`<details class="meal"><summary><b>${esc(w.art)}</b><b style="white-space:nowrap">${w.km?de(w.km,2)+' km':w.min?hours(w.min):''}</b><small>${say(w.d,{day:'numeric',month:'numeric',year:'2-digit'})}${w.min?' · '+hours(w.min):''}${w.km&&w.min?' · '+mmss(w.min/w.km)+' /km':''}${w.hr?' · Ø '+de(w.hr)+' bpm':''}</small></summary><div class="sub" style="display:grid;gap:12px">${zt?`<div><div style="display:flex;gap:2px;height:14px">${zs.map((v,i)=>v?`<i style="flex:${v};background:${ZC[i]};border-radius:4px"></i>`:'').join('')}</div><div class="lg" style="margin-top:6px">${zs.map((v,i)=>v?`<span><i style="background:${ZC[i]}"></i>Z${i+1} ${mmss(v)}</span>`:'').join('')}</div></div>`:''}${km.length>1?`<div><span>Pace je Kilometer</span><div class="km">${km.map(v=>`<span><i style="height:${14+30*(hi===lo?1:(hi-v)/(hi-lo))}px"></i><small>${mmss(v)}</small></span>`).join('')}</div></div>`:''}<span>${[w.start&&w.start+(w.end?' bis '+w.end:'')+' Uhr',w.what,w.kcal&&de(w.kcal)+' kcal'+(w.act?', davon '+de(w.act)+' aktiv':''),w.max&&'max. '+de(w.max)+' bpm',w.hm&&de(w.hm)+' Höhenmeter',w.cad&&'Kadenz '+de(w.cad),w.rpe&&'Anstrengung '+de(w.rpe)+' von 10',w.vol&&de(w.vol)+' kg Volumen'].filter(Boolean).map(esc).join(' · ')}</span>${w.note?`<span>${esc(w.note)}</span>`:''}</div></details>`}
function auswertung(t){const all=works();if(!all.length)return card('<h2>Noch keine Workouts</h2><span class="sub">Schick Claude deinen Export oder Screenshot aus Apple Fitness. Danach erscheint die Einheit hier.</span>');
  const types=[...new Set(all.map(w=>w.art))].sort((a,b)=>all.filter(w=>w.art===b).length-all.filter(w=>w.art===a).length),ty=wtype==='alle'||types.includes(wtype)?wtype:types[0],sel=all.filter(w=>(ty==='alle'||w.art===ty)&&(!wspan||w.d>t-wspan)),ms2=Object.keys(WM).filter(k=>(ty!=='alle'||!['eff','pace'].includes(k))&&sel.some(WM[k][1])),m=ms2.includes(wmet)?wmet:ms2[0],M=WM[m];
  const pts=m?sel.map(w=>({d:w.d,v:M[1](w)})).filter(x=>x.v):[],k=Math.min(5,Math.floor(pts.length/2)),mean=a=>a.reduce((s,x)=>s+x.v,0)/a.length,ch=k>=2?100*(mean(pts.slice(-k))/mean(pts.slice(0,k))-1):null,good=ch!=null&&M[3]?ch*M[3]>0:null,S=f=>sel.reduce((s,w)=>s+(w[f]||0),0);
  return card(seg('wtype',[...types.map(x=>[esc(x),esc(x)]),...(types.length>1?[['alle','Alle']]:[])],ty)+seg('wspan',[[91,'3 M'],[182,'6 M'],[365,'1 J'],[1095,'3 J'],[0,'Alle']],wspan)+(sel.length?`<div class="two">${kpi(sel.length,sel.length===1?'Einheit':'Einheiten')}${kpi(hours(S('min')),'Gesamtzeit')}${S('km')?kpi(de(S('km'),1)+' km','Gesamtdistanz'):''}${S('kcal')?kpi(de(S('kcal'))+' kcal','laut Apple Watch'):''}</div>`:'<span class="sub">In diesem Zeitraum gibt es keine Einheit.</span>'))+
   (pts.length?card(head('Trend',ty==='alle'?'alle Einheiten':esc(ty))+seg('wmet',ms2.map(x=>[x,WM[x][0]]),m)+(ch!=null?`<div><span class="big"${good==null||Math.abs(ch)<2?'':` style="color:${good?'#5CF0AA':'#F58A94'}"`}>${Math.abs(ch)<2?'stabil':sign(m==='pace'?-ch:ch,1,'%')+(m==='pace'?' Tempo':'')}</span><br><small>letzte ${k} gegen erste ${k} Einheiten im Zeitraum${Math.abs(ch)<2?', Unterschied unter 2 %':''}</small></div>`:'<small>Ein Trend erscheint ab vier Einheiten.</small>')+trend(pts,m)+`<small>Punkte: Einheiten, Linie: Schnitt der letzten fünf. ${M[4]}</small>`):'')+
   (sel.length?card(head('Einheiten',sel.length+' erfasst')+sel.slice().reverse().slice(0,more).map(workItem).join('')+(sel.length>more?`<button data-morew>Weitere anzeigen</button>`:'')):'')}
const mealItem=x=>`<details class="meal"><summary><b>${esc(x[3])}</b><b style="white-space:nowrap">${de(num(x[6]))} kcal</b><small>${esc(x[2])} · P ${de(num(x[7]),1)} · KH ${de(num(x[8]),1)} · F ${de(num(x[9]),1)} g</small></summary><div class="sub">${x[4]?esc(x[4])+'<br>':''}${num(x[5])?de(num(x[5]))+' g gesamt · ':''}Ballaststoffe ${x[10]?de(num(x[10]),1)+' g':'unbekannt'}</div></details>`;
function mealList(t){const p=period(mper,moff,t),w=query.toLowerCase().split(/\s+/).filter(Boolean),key=x=>D(x[1])*1e4+Number(String(x[2]).replace(':',''));
  const all=db.mahl.filter(x=>x[13]!=='gelöscht'&&D(x[1])>=p.a&&D(x[1])<=p.z&&w.every(q=>(x[3]+' '+x[4]).toLowerCase().includes(q))).sort((a,b)=>key(b)-key(a));
  if(!all.length)return card(`<b>${w.length?'Nichts gefunden':'Keine einzelnen Mahlzeiten'}</b><span class="sub">${w.length?'Gesucht wird in Namen und Zutaten im gewählten Zeitraum.':'Für diesen Zeitraum gibt es höchstens Tagessummen. Die siehst du unter „Bilanz“.'}</span>`);
  const sum=all.reduce((s,x)=>s+(num(x[6])||0),0),c={};all.forEach(x=>c[x[3]]=(c[x[3]]||0)+1);const top=Object.entries(c).filter(x=>x[1]>1).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const days=[];for(const x of all.slice(0,more)){if(days.at(-1)?.d!==D(x[1]))days.push({d:D(x[1]),m:[]});days.at(-1).m.push(x)}
  return card(`<div class="two">${kpi(de(all.length),all.length===1?'Mahlzeit':'Mahlzeiten')}${kpi(de(sum/all.length)+' kcal','Schnitt pro Mahlzeit')}</div>`+(top.length&&!w.length?`<div><small>Am häufigsten</small>${top.map(([n,k])=>`<button class="day" data-find="${esc(n)}" style="width:100%"><span class="grow">${esc(n)}</span><b>${k}×</b></button>`).join('')}</div>`:''))+
   days.map(q=>card(`<button class="day" data-goto="${q.d}" aria-label="${say(q.d)} öffnen"><h2 class="grow">${say(q.d,{weekday:'long',day:'numeric',month:'long',...(ym(q.d)[0]!==ym(t)[0]&&{year:'numeric'})})}</h2><small>${w.length?'':de(food(q.d).eaten?.[0])+' kcal'}</small></button>`+q.m.map(mealItem).join(''))).join('')+(all.length>more?`<button data-more>Weitere ${Math.min(40,all.length-more)} anzeigen</button>`:'')}
function archiv(t){const p=period(mper,moff,t),since=Math.min(...db.mahl.map(r=>D(r[1])).filter(Boolean));
  return card(`<input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Mahlzeit oder Zutat suchen" aria-label="Mahlzeit oder Zutat suchen" value="${esc(query)}">`+seg('mper',[...PER,['alle','Alle']],mper)+(mper==='alle'?'':pager(p,moff,firstDay())))+`<div id="meals" style="display:grid;gap:14px">${mealList(t)}</div>`+(isFinite(since)?`<small>Einzelne Mahlzeiten gibt es seit ${say(since,{day:'numeric',month:'long',year:'numeric'})}, davor nur Tagessummen.</small>`:'')}

// Tage umplanen: ein Eintrag „eingeplant“ gilt vor dem Wochenplan, auch im Widget
const moved=d=>unit(d).name!==P[wd(d)][0];
const shift=d=>{const so=monday(d)+6;if(d>=so||unit(d).done||unit(d).type==='Ruhe'||unit(so).type!=='Ruhe')return null;for(let e=d+1;e<=so;e++)if(unit(e).done)return null;const o=[[d,'Ruhe','Ruhetag']];for(let e=d;e<so;e++){const u=unit(e);o.push([e+1,u.type,u.name])}return o};
function openPlan(d){const u=unit(d),z=shift(d),p=P[wd(d)][0];$('plTitle').textContent=say(d);
  $('plText').textContent=u.done?'Schon bestätigt. Deine Auswahl ersetzt die bestätigte Einheit.':moved(d)?'Laut Wochenplan: '+p:'Was steht an diesem Tag an?';
  $('plList').innerHTML=[1,2,3,4,5,6,0].map(i=>{const x=P[i],on=x[0]===u.name;return`<button data-set="${i}" data-d="${d}" aria-pressed="${on}">${tile({name:x[0],icon:x[3]})}<span class="grow"><b>${x[0]}</b><br><small>${x[1]}</small></span>${on?ic('ok'):''}</button>`}).join('');
  $('plMore').innerHTML=(z?`<button data-shift="${d}">Rest der Woche einen Tag später</button><small>${z.map(([e,,n])=>say(e,{weekday:'short'}).replace('.','')+' '+n).join(' · ')}</small>`:'')+(moved(d)&&!u.done?`<button data-set="${wd(d)}" data-d="${d}">Zurück zum Wochenplan</button>`:'');
  if(!$('dPlan').open)$('dPlan').showModal()}

// Seiten
const KIND={Kraft:'Krafttag',Kardio:'Kardiotag',Ruhe:'Ruhetag'};
const V={
uebersicht(t){const u=unit(t),m=unit(t+1),f=food(t),p=phase(t),b=latest(),[n,all]=count(t);
  return{title:'Heute',kicker:say(t),html:
   `<section class="card stage" aria-label="Training heute" style="--c:${hue(t,u)}"><div class="row"><span style="zoom:1.6">${ic(u.done?'ok':u.icon)}</span><button class="day" data-plan="${t}" aria-label="Heute: ${esc(u.name)}, ändern"><span class="grow"><b style="font-size:19px">${esc(u.name)}</b><br><small>${moved(t)?'statt '+P[wd(t)][0]:esc(u.focus)}</small></span></button>${act(t,u)}</div></section>`+
   card(week7(t)+`<div class="row sub"><span>Morgen: <b style="color:var(--ink)">${esc(m.name)}</b></span><span>${n} von ${all} diese Woche</span></div>`)+
   card(head('Ernährung',status(f))+`<div class="row" style="justify-content:flex-start;gap:16px">${rings(f,142)}<div class="grow" style="display:grid;gap:8px">${N.map(([n,c,x],i)=>`<div class="row" style="gap:6px;font-size:14px"><b style="color:${c}">${['kcal','Protein','KH','Fett','Ballast.'][i]}</b><span><b>${val(f,i)}</b> <span class="sub">/ ${f.goal?de(f.goal[i]):'–'}${i?' g':''}</span></span></div>`).join('')}</div></div>`+
     (f.goal?`<span class="sub">${rest(f)}</span>`:`<span class="note">Für diese Phase gibt es noch keine bestätigten Ziele.</span>`)+(f.r&&f.state!=='abgeschlossen'&&f.r[1]!==u.type?`<span class="note">Heute ist ${KIND[u.type]}, dein Tracker rechnet noch mit ${KIND[f.r[1]]||esc(f.r[1])}. Sag ChatGPT Bescheid, dann passen die Ziele.</span>`:''))+
   (p&&p.left<=14?`<section class="note"><b>${esc(p.next||'Nächste Phase')} beginnt in ${p.left} ${p.left===1?'Tag':'Tagen'}.</b> Prüfe und bestätige die neuen Ziele mit deinem Tracker.</section>`:'')+
   (p?card(head(esc(p.name),`Tag ${p.nr} von ${p.len}`)+`<div><span style="font-size:34px;font-weight:700">${p.left}</span> <span class="sub">${p.left===1?'Tag':'Tage'} bis ${esc(p.next||'zum Ende der Planung')}</span></div><div class="bar" style="background:var(--well)"><i style="width:${100*p.nr/p.len}%;background:var(--ink)"></i></div><div class="row sub"><span>${short(p.from)}</span><span>${short(p.to)}</span></div>`):card(head('Phase')+'<span class="sub">Für heute ist keine Phase eingetragen.</span>'))+
   card(head('Körper',b.kg?.d?'gemessen '+short(b.kg.d):'Referenz, kein Messdatum')+`<div class="two">${kpi(de(b.kg?.kg,1)+' kg','Gewicht')}${kpi((b.fat?.est?'ca. ':'')+de(b.fat?.fat,1)+' %','Körperfett'+(b.fat?.est?', geschätzt':''))}</div>`)}},
training(t){const tv=seg('tv',[['plan','Wochenplan'],['werte','Auswertung']],tview);if(tview==='werte')return{title:'Training',kicker:'Workouts aus Apple Fitness',html:tv+auswertung(t)};const a=monday(t)+wk*7,[n,all]=count(a),so=a+6,z=unit(so);
  const rows=[...Array(7)].map((_,i)=>{const d=a+i,u=unit(d);return`<div class="row"><button class="day" data-plan="${d}" aria-label="${say(d)}: ${esc(u.name)}, ändern">${tile(u,hue(d,u))}<span class="grow"><b>${esc(u.name)}</b><br><small>${say(d,{weekday:'short',day:'numeric',month:'numeric'})}${d===t?' · heute':''} · ${moved(d)?'statt '+P[wd(d)][0]:esc(u.focus)}</small></span></button>${act(d,u)}</div>`}).join('');
  return{title:'Training',kicker:`Woche ${week(a)} · ${short(a)} bis ${short(a+6)}`,html:tv+
   card(`<div class="row">${kpi(`${n} von ${all}`,'Einheiten bestätigt')}<div class="row"><button class="ic" data-wk="-1" aria-label="Vorherige Woche">${ic('l')}</button><button class="ic" data-wk="1" aria-label="Nächste Woche">${ic('r')}</button></div></div>`)+card(rows+'<small>Tippe auf einen Tag, um ihn zu ändern.</small>')+
   (z.done?'':card(head(say(so),'nur dieser Sonntag')+`<div class="seg"><button data-so="Ruhe" data-d="${so}" aria-pressed="${z.type==='Ruhe'}">Ruhetag</button><button data-so="Kardio" data-d="${so}" aria-pressed="${z.name==='Zone 2'}">Zone 2</button></div>`))+
   `<button data-open="dTrain">Training nachtragen</button>`}},
ernaehrung(t){const views=seg('fv',[['tag','Tag'],['bilanz','Bilanz'],['mahl','Mahlzeiten']],fview);if(fview==='bilanz')return{title:'Ernährung',kicker:'Kalorien und Nährstoffe',html:views+bilanz(t)};if(fview==='mahl')return{title:'Ernährung',kicker:'Alle erfassten Mahlzeiten',html:views+archiv(t)};
  const d=t+day,f=food(d);
  const wo=works().filter(w=>w.d===d);return{title:'Ernährung',kicker:[phaseAt(d)?.[1],{Kraft:'Krafttag',Kardio:'Kardiotag',Ruhe:'Ruhetag'}[f.type],status(f)].filter(Boolean).join(' · '),html:views+
   card(`<div class="row"><button class="ic" data-day="-1" aria-label="Vorheriger Tag">${ic('l')}</button><b style="text-align:center">${say(d)}</b><button class="ic" data-day="1" aria-label="Nächster Tag"${day>=0?' disabled':''}>${ic('r')}</button></div><div style="display:grid;justify-items:center">${rings(f,216)}</div>`)+
   card(N.map(([n,c,u],i)=>{const e=f.eaten?.[i]||0,g=f.goal?.[i],q=i?2:0,r=g-e;return`<div style="display:grid;gap:7px"><div class="row"><b style="color:${c}">${n}</b><span><b>${val(f,i,q)}</b> <span class="sub">/ ${g?de(g,q):'–'} ${u}</span></span></div><div class="bar" style="background:${c}33"><i style="width:${g?Math.min(100,100*e/g):0}%;background:${c}"></i></div>${g?`<div class="row sub"><span>${de(100*e/g,1)} %</span><span>${i===4&&r<=0?'Mindestziel erreicht':r>=0?'noch '+de(r,q)+' '+u:de(-r,q)+' '+u+' über Ziel'}</span></div>`:''}</div>`}).join(''))+
   card(head('Mahlzeiten',f.m.length?f.m.length+' erfasst':'')+(f.m.length?f.m.map(mealItem).join(''):`<span class="sub">${f.eaten?'Für diesen Tag liegt nur die Tagessumme vor.':'Sobald ChatGPT eine Mahlzeit einträgt, erscheint sie hier.'}</span>`))+(wo.length?card(head('Training',wo.length>1?wo.length+' Workouts':'')+wo.map(workItem).join('')+'<small>Verbrauchte Kalorien zählen nicht auf dein Tagesziel.</small>'):'')}},
koerper(t){const b=latest(),s=dated(),kg=s.filter(x=>x.kg),last=kg.at(-1),prev=kg.at(-2),wa=s.filter(x=>x.waist),wl=wa.at(-1),wp=wa.at(-2);
  const avg=(a,z)=>{const v=kg.filter(x=>x.d>=a&&x.d<=z);return v.length?v.reduce((q,x)=>q+x.kg,0)/v.length:null},near=n=>last&&kg.filter(x=>x.d<=last.d-n).at(-1);
  const w=b.kg?.kg,f=b.fat?.fat,lean=w&&f?w*(1-f/100):null,H=height(),ffmi=lean&&H?lean/H**2:null,mixed=b.kg&&b.fat&&b.kg.d!==b.fat.d;
  const pts=s.map(x=>({d:x.d,v:metric==='kg'?x.kg:metric==='fat'?x.fat:metric==='waist'?x.waist:x.kg&&x.fat?(metric==='lean'?x.kg*(1-x.fat/100):metric==='fm'?x.kg*x.fat/100:H&&x.kg*(1-x.fat/100)/H**2):null})).filter(p=>p.v&&(span==0||p.d>=t-span));
  const unitOf={kg:'kg',fat:'%',waist:'cm',lean:'kg',fm:'kg',ffmi:''}[metric];
  return{title:'Körper',kicker:s.length?'Letzte Messung '+say(s.at(-1).d,{day:'numeric',month:'long',year:'numeric'})+(s.at(-1).time?', '+esc(s.at(-1).time):''):'Referenzwerte ohne Messdatum',html:
   card(`<div class="two">${kpi(de(w,1)+' kg','Gewicht')}${kpi((b.fat?.est?'ca. ':'')+de(f,1)+' %','Körperfett'+(b.fat?.est?', geschätzt':', gemessen'))}${kpi(wl?de(wl.waist,1)+' cm':'–',wl?'Bauch, '+short(wl.d):'Bauchumfang, noch nicht gemessen')}${wp?kpi(sign(wl.waist-wp.waist,1,'cm'),'Bauch seit '+short(wp.d)):''}</div><button class="pri" data-open="dBody">Messung eintragen</button>`)+
   card(head('Verlauf')+seg('metric',[['kg','Gewicht'],['fat','KFA'],['waist','Bauch'],['lean','FFM'],['fm','Fett'],['ffmi','FFMI']],metric)+seg('span',[[7,'7 T'],[30,'30 T'],[90,'90 T'],[182,'6 M'],[365,'1 J'],[0,'Alle']],span)+line(pts,unitOf,t))+
   (last?card(head('Veränderung')+`<div class="two">${kpi(prev?sign(last.kg-prev.kg,1,'kg'):'–','zur vorherigen')}${kpi(de(avg(last.d-6,last.d),2)+' kg','7-Tage-Schnitt')}${kpi(near(7)?sign(last.kg-near(7).kg,1,'kg'):'–','in 7 Tagen')}${kpi(near(30)?sign(last.kg-near(30).kg,1,'kg'):'–','in 30 Tagen')}</div>`):'')+
   card(head('Berechnet',mixed?'verschiedene Messtage':'')+`<div class="two">${kpi(de(lean,2)+' kg','Fettfreie Masse')}${kpi(w&&f?de(w*f/100,2)+' kg':'–','Fettmasse')}${kpi(de(ffmi,2),'FFMI')}${kpi(ffmi?de(ffmi+6.1*(1.8-H),2):'–','FFMI, größennormiert')}</div><span class="sub">Fettfreie Masse enthält auch Wasser und Glykogen. Sie ist nicht gleich Muskelmasse.</span>`)}},
statistik(t){const first=Math.min(...db.training.map(r=>D(r[1])).filter(Boolean)),from=sspan?t-sspan+1:Math.min(first||t,...db.tage.map(r=>D(r[0])).filter(Boolean));
  const st=(a,z)=>{let k={all:0,ok:0,ub:0,ob:0,z2:0,sp:0,kr:0,ka:0,plan:0,hit:0};for(let d=a;d<=z;d++){const u=unit(d);if(u.done){k.all++;if(/^Unter/.test(u.name))k.ub++;if(/^Ober/.test(u.name))k.ob++;if(u.name==='Zone 2')k.z2++;if(/^Sprint/.test(u.name))k.sp++;u.type==='Kraft'?k.kr++:k.ka++}if(d>=first&&u.type!=='Ruhe'&&(d<t||u.done)){k.plan++;if(u.done)k.hit++}}return k};
  const k=st(from,t),mo=today().slice(0,8)+'01',yr=today().slice(0,5)+'01-01',before=sspan?st(from-sspan,from-1).all:null;
  const days=[];for(let d=from;d<t;d++){const f=food(d);if(f.eaten&&f.goal)days.push({d,e:f.eaten,g:f.goal})}
  const mean=i=>days.length?days.reduce((s,x)=>s+x.e[i],0)/days.length:null,near=days.filter(x=>Math.abs(x.e[0]/x.g[0]-1)<=.05).length;
  const g=total(t);
  return{title:'Statistik',kicker:`${short(from)} bis ${short(t)}`,html:
   card(head('Gesamt','seit Beginn')+`<div style="font-size:56px;line-height:1;font-weight:700">${g.all} <span class="sub">${g.all===1?'Einheit':'Einheiten'}</span></div><div style="display:flex;gap:3px;height:12px">${Object.entries(g.v).filter(x=>x[1]).map(([n,v])=>`<i style="flex:${v};background:${SHADE(n)};border-radius:4px"></i>`).join('')}</div><div class="two">${Object.entries(g.v).filter(([n,v])=>v||n!=='Sonstige').map(([n,v])=>`<div class="row" style="justify-content:flex-start;gap:8px"><i style="width:12px;height:12px;flex:none;border-radius:4px;background:${SHADE(n)}"></i><span><b>${v}</b> <span class="sub">${n==='Sprint'?'HIIT / Sprint':n}</span></span></div>`).join('')}</div>`+(g.base?`<small>${g.base} davon aus dem alten Widget übernommen, Stand ${say(g.cut,{day:"numeric",month:"long"})}. Sie haben kein Datum und zählen deshalb nur hier.</small>`:''))+
   seg('sspan',[[7,'7 T'],[30,'30 T'],[90,'90 T'],[365,'1 J'],[0,'Alle']],sspan)+
   card(head('Training im Zeitraum',before==null?'':`Zeitraum davor: ${before}`)+`<div class="two three">${kpi(k.all,'Einheiten')}${kpi(k.kr,'Kraft')}${kpi(k.ka,'Ausdauer')}${kpi(k.ob,'Oberkörper')}${kpi(k.ub,'Unterkörper')}${kpi(k.z2,'Zone 2')}${kpi(k.sp,'Sprint')}${kpi(de(k.all/Math.max(1,(t-Math.max(from,first||from)+1)/7),1),'pro Woche')}${kpi(k.plan?de(100*k.hit/k.plan)+' %':'–','Planerfüllung')}</div><div class="row sub"><span>Woche <b>${st(monday(t),t).all}</b></span><span>Monat <b>${st(D(mo),t).all}</b></span><span>Jahr <b>${st(D(yr),t).all}</b></span></div>`)+
   card(head('Kalorien und Tagesziel',days.length+' Tage')+cal(days.slice(-31)))+
   card(`<div class="two">${kpi(de(mean(0))+' kcal','Schnitt pro Tag')}${kpi(de(mean(1))+' g','Protein pro Tag')}${kpi(`${near} von ${days.length}`,'Tage höchstens 5 % neben dem Kalorienziel')}${kpi(de(mean(4),1)+' g','Ballaststoffe pro Tag, bekannter Teil')}</div>`)}},
einstellungen(t){const v=db.phasen.find(p=>p[0]==='ER-2027-URLAUB');
  return{title:'Einstellungen',kicker:'Letzter Abruf '+stand,html:
   card(head('Phasen')+db.phasen.map(p=>`<div class="row"><div><b>${esc(p[1])}</b><br><small>${esc(p[5])}</small></div><small style="text-align:right">${p[2]?short(D(p[2]))+' '+p[2].slice(0,4)+'<br>bis '+short(D(p[3]))+' '+p[3].slice(0,4):'Datum fehlt'}</small></div>`).join('')+(v?`<button data-open="dPhase">Urlaub eintragen</button>`:''))+
   card(head('Tagesziele','Ruhe / Kardio / Kraft')+[...new Set(db.ziele.map(z=>z[0]))].map(n=>{const z=db.ziele.filter(x=>x[0]===n);return`<div><b>${esc(n)}</b> <small>${esc(z.at(-1)[8])}</small><br><span>${['Ruhe','Kardio','Kraft'].map(k=>de(num(z.filter(x=>x[1]===k).at(-1)?.[3]))).join(' / ')} kcal</span><br><small>Protein ${de(num(z.at(-1)[4]))} g · Fett ${de(num(z.at(-1)[6]))} g · Ballaststoffe ab ${de(num(z.at(-1)[7]))} g</small></div>`}).join('')+'<span class="sub">Ziele ändert dein Tracker erst nach deiner Zustimmung.</span>')+
   card(head('Wochenplan')+[1,2,3,4,5,6,0].map(i=>`<div class="row"><span>${['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'][i]}</span><b>${P[i][0]}</b></div>`).join(''))+
   card(head('Daten')+`<span class="sub">Alles liegt in deiner Google-Tabelle „Fitness-Cockpit Datenbank“. Ältere Stände stellst du dort über den Versionsverlauf wieder her.</span><button id="backup">Sicherung speichern</button><button id="logout">Von Google abmelden</button><small>Abmelden löscht nur die Kopie auf diesem Gerät. Die Tabelle bleibt unverändert.</small>`)+card(head('App','v'+VERSION)+'<span class="sub">created by Babak</span>')}}
};
const rest=f=>{const e=f.eaten||[0,0,0,0,0],r=f.goal[0]-e[0],p=f.goal[1]-e[1];return(r>=0?`Noch <b style="color:var(--ink)">${de(r)} kcal</b> offen`:`<b style="color:var(--ink)">${de(-r)} kcal</b> über Ziel`)+(p>0?`, <b style="color:var(--ink)">${de(p)} g Protein</b> fehlen`:', Proteinziel erreicht')};
function cal(x){if(!x.length)return'<span class="sub">In diesem Zeitraum gibt es keine abgeschlossenen Tage.</span>';const top=Math.max(4000,...x.map(q=>q.e[0])),h=150,every=Math.ceil(x.length/8);
  return`<div role="img" aria-label="Kalorien je Tag mit Tagesziel" style="display:flex;gap:${x.length>16?2:4}px">${x.map((q,i)=>`<div style="flex:1;text-align:center"><div style="position:relative;height:${h}px" title="${short(q.d)}: ${de(q.e[0])} von ${de(q.g[0])} kcal"><i style="position:absolute;inset:auto 0 0;height:${q.e[0]/top*h}px;background:${HUE(unit(q.d).name)};border-radius:4px"></i><i style="position:absolute;left:-1px;right:-1px;bottom:${q.g[0]/top*h}px;height:2px;background:var(--ink)"></i></div><small style="font-size:13px;white-space:nowrap;display:block;height:20px;overflow:visible;width:0;margin:auto"><span style="display:inline-block;transform:translateX(-50%)">${i%every?'':new Date(q.d*DAY).getUTCDate()+'.'}</span></small></div>`).join('')}</div>`}
function line(p,u,t){if(!p.length)return`<div style="background:var(--bg);border-radius:16px;padding:44px 24px;text-align:center"><b>Noch keine datierte Messung</b><br><span class="sub">Der Verlauf startet mit deiner ersten Messung in diesem Zeitraum.</span></div>`;
  const W=600,H=230,L=52,a=Math.min(p[0].d,t-(span||0)),z=t,vs=p.map(q=>q.v),lo=Math.min(...vs)-.6,hi=Math.max(...vs)+.6,X=d=>L+(W-L-10)*(z===a?1:(d-a)/(z-a)),Y=v=>H-34-(H-50)*(v-lo)/(hi-lo);
  let bands='',d=a;while(d<=z){const q=phaseAt(d);let e=d;while(e<=z&&phaseAt(e)?.[0]===q?.[0])e++;if(q)bands+=`<rect x="${X(d)}" y="8" width="${Math.max(0,X(Math.min(e,z))-X(d))}" height="${H-42}" fill="${q[1]==='Mini-Cut'?'#5CF0AA':q[1]==='Erhaltung'?'#B9F1FF':'#5FDDF7'}" opacity=".10"/><text x="${X(d)+6}" y="26" fill="#9DB4C1" font-size="18">${X(Math.min(e,z))-X(d)>110?esc(q[1]):''}</text>`;d=e}
  const roll=p.map(q=>{const w=p.filter(x=>x.d<=q.d&&x.d>q.d-7);return{d:q.d,v:w.reduce((s,x)=>s+x.v,0)/w.length}}),path=r=>r.map((q,i)=>(i?'L':'M')+X(q.d).toFixed(1)+' '+Y(q.v).toFixed(1)).join('');
  return`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Verlauf mit ${p.length} Messungen">${bands}${[lo+.6,hi-.6].filter((v,i,q)=>!i||v-q[0]>.3).map(v=>`<line x1="${L}" x2="${W-10}" y1="${Y(v)}" y2="${Y(v)}" stroke="#1C4A5F"/><text x="0" y="${Y(v)+6}" fill="#9DB4C1" font-size="18">${de(v,1)}</text>`).join('')}<path d="${path(roll)}" fill="none" stroke="#5FDDF7" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${p.map(q=>`<circle cx="${X(q.d)}" cy="${Y(q.v)}" r="5" fill="#F1FAFF"/>`).join('')}<text x="${L}" y="${H-6}" fill="#9DB4C1" font-size="18">${short(a)}</text><text x="${W-10}" y="${H-6}" fill="#9DB4C1" font-size="18" text-anchor="end">${short(z)}</text></svg><small>Punkte: Messungen${u?' in '+u:''}, Linie: 7-Tage-Schnitt</small>`}

let drawn='';const seen=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){e.target.classList.add('on');seen.unobserve(e.target)}}),{rootMargin:'0px 0px -110px'});
const connect=()=>card(`<h2>Mit Google verbinden</h2><span class="sub">Google fragt nach dem Zugriff auf deine Tabellen. Das Cockpit nutzt davon nur „Fitness-Cockpit Datenbank“. Nach etwa einer Stunde wird die Anmeldung erneuert.</span><button class="pri" data-login>Mit Google anmelden</button>`);
function render(){
  $('tabs').innerHTML=TABS.map(([k,i,l])=>`<button data-tab="${k}"${tab===k?' aria-current="page"':''}>${ic(i)}${l}</button>`).join('');light();
  if(!db){$('title').textContent='Willkommen';$('kicker').textContent='Fitness-Cockpit';drawn='';$('view').innerHTML=(err?`<div class="note">${esc(err)}</div>`:'')+(g.hasToken()?busy?card('<h2>Daten werden geladen</h2><span class="sub">Einen Moment …</span>'):card('<h2>Keine Daten</h2><button class="pri" data-retry>Erneut versuchen</button>'):connect());return}
  const had=document.activeElement?.id==='q'?document.activeElement.selectionStart:null,t=D(today()),v=V[tab](t);$('title').textContent=v.title;$('kicker').textContent=v.kicker;stand=clock(at);
  const page=(g.hasToken()?'':`<div class="note"><div class="row"><span>${err?esc(err)+' ':''}Die Anmeldung ist abgelaufen. Du siehst den Stand von <span data-stand></span>.</span><button class="pri" data-login>Anmelden</button></div></div>`)+(err&&g.hasToken()?`<div class="note">${esc(err)} Du siehst den Stand von <span data-stand></span>.</div>`:'')+v.html+`<small style="text-align:center">Stand <span data-stand></span></small>`;
  if(page!==drawn){$('view').innerHTML=page;drawn=page;document.querySelectorAll('.rg').forEach(x=>seen.observe(x))}document.querySelectorAll('[data-stand]').forEach(x=>x.textContent=stand);
  if(had!=null&&$('q')){$('q').focus();$('q').setSelectionRange(had,had)}
}
/* Ampel: grün = abgeglichen, gelb = lädt, älter oder neue Version, rot = getrennt */
function lamp(){
  if(!g.hasToken())return['red',navigator.onLine?'Getrennt':'Offline'];if(busy)return['amber','Lädt …'];if(err)return[db?'amber':'red',db?'Älterer Stand':'Nicht geladen'];
  if(update)return['amber','Update da'];if(!at||Date.now()-at>9e5)return['amber','Älterer Stand'];return['green','Abgeglichen']}
function light(){const[c,l]=lamp();$('light').dataset.color=c;$('light-label').textContent=l;$('light-time').textContent=at&&!busy?clock(at):''}
function freshness(){const[c,l]=lamp(),last=(a,f)=>a.map(f).filter(x=>/^\d{4}/.test(x||'')).sort().at(-1),show=x=>x?short(D(x))+(x.length>10?', '+x.slice(11,16):''):'kein Stand',line=(n,v,k='')=>`<div class="row"><span class="sub">${n}</span><b class="${k}">${v}</b></div>`;
  $('frBody').innerHTML=`<b class="${c}" style="font-size:19px">${l}</b>`+(db?line('Tabelle geladen',clock(at))+line('Letzte Mahlzeit',show(last(db.mahl,r=>r[1]+' '+r[2])))+line('Letztes Training',show(last(db.training.filter(r=>r[4]==='absolviert'),r=>r[1])))+line('Letzte Messung',show(last(db.koerper,r=>r[0]))):'')+line('App-Version',update?'v'+update+' verfügbar':'v'+VERSION)+`<span class="sub">Mahlzeiten trägt ChatGPT ein. Fehlt etwas, liegt es noch nicht in der Tabelle.</span>`;
  $('frGo').textContent=g.hasToken()?'Jetzt aktualisieren':'Mit Google anmelden';$('dFresh').showModal()}
/* Version: beim Server nachfragen, am Zwischenspeicher vorbei */
async function newVersion(){try{const v=(await(await fetch('./version.json?t='+Date.now(),{cache:'no-store'})).json()).version;return v!==VERSION?v:null}catch{return null}}
async function offerUpdate(){update=await newVersion();$('update').hidden=!update;$('update').textContent='Neue Version '+update+' · jetzt laden';light()}
function signIn(){if(!navigator.onLine)return toast('Du bist offline. Anmelden geht erst mit Internet.');g.login(g.wasConnected())}
async function refresh(){if(!g.hasToken())return signIn();drawn='';await Promise.all([load(),offerUpdate()]);if(!update)toast(err?'Nicht aktualisiert':'Aktuell · Version '+VERSION)}
let et;const go=k=>{tab=V[k]?k:'uebersicht';drawn='';wk=0;day=0;fview='tag';tview='plan';nut=-1;off=0;moff=0;query='';more=40;render();const v=$('view');v.classList.remove('enter');void v.offsetWidth;v.classList.add('enter');clearTimeout(et);et=setTimeout(()=>v.classList.remove('enter'),700);scrollTo(0,0)};
const save=(list,ok)=>{const rows=list.map(([d,type,name,state='eingeplant',min='',note=''])=>[iso(d),iso(d),type,name==='Sprinttraining'?'Sprints':name,state,nowParts(),min,note,'App']);return write('append','Training!A1:I1',rows,ok).then(done=>{if(done){db.training.push(...rows);render()}return done})};
const append=(d,type,name,state,min,note)=>save([[d,type,name,state,min,note]],{absolviert:'Training gespeichert',zurückgenommen:'Bestätigung zurückgenommen',eingeplant:name+' eingeplant'}[state]||'Gespeichert');
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const x=b.dataset,t=D(today());
  if(x.tab){if(location.hash==='#'+x.tab)go(x.tab);else location.hash=x.tab}
  else if(b.id==='gear')location.hash='einstellungen';
  else if(b.id==='sync'||'retry'in x)refresh();
  else if('login'in x)signIn();else if(b.id==='light')freshness();else if(b.id==='frGo'){$('dFresh').close();refresh()}
  else if(b.id==='update')location.replace('./?v='+encodeURIComponent(update)+location.hash);
  else if(b.id==='logout'){g.logout();localStorage.removeItem(CACHE);db=null;at=0;err='';location.hash='';render()}
  else if(x.wk){wk+=+x.wk;render()}else if(x.day){day=Math.min(0,day+ +x.day);render()}
  else if(x.fv){fview=x.fv;render()}else if(x.per){per=x.per;off=0;render()}else if(x.mper){mper=x.mper;moff=0;more=40;render()}
  else if(x.off){if(fview==='mahl')moff=Math.min(0,moff+ +x.off);else off=Math.min(0,off+ +x.off);more=40;render()}
  else if(x.goto){day=+x.goto-t;fview='tag';render();scrollTo(0,0)}else if(x.zoom){per=x.zoom;off=+x.o;render();scrollTo(0,0)}
  else if(x.nut){nut=+x.nut;render()}else if(x.tv){tview=x.tv;more=20;render();scrollTo(0,0)}else if(x.wtype){wtype=x.wtype;more=20;render()}else if(x.wmet){wmet=x.wmet;render()}else if(x.wspan){wspan=+x.wspan;more=20;render()}else if('morew'in x){more+=20;render()}
  else if('more'in x){more+=40;$('meals').innerHTML=mealList(t)}else if(x.find){query=x.find;render();scrollTo(0,0)}
  else if(x.metric){metric=x.metric;render()}else if(x.span){span=+x.span;render()}else if(x.sspan){sspan=+x.sspan;render()}
  else if('close'in x)b.closest('dialog').close();
  else if(x.open){const y=nowParts();if(x.open==='dTrain'){$('tDate').max=iso(t);$('tDate').value=iso(t+Math.min(0,wk*7)-1)}if(x.open==='dBody'){$('bDate').max=iso(t);$('bDate').value=iso(t);$('bTime').value=y.slice(11,16)}$(x.open).showModal()}
  else if(x.done||x.undo){const d=+(x.done||x.undo),u=unit(d);b.disabled=true;if(d<=t)await append(d,u.type,u.name,x.done?'absolviert':db.training.some(r=>r[1]===iso(d)&&r[4]==='eingeplant')?'eingeplant':'zurückgenommen');b.disabled=false}
  else if(x.plan)openPlan(+x.plan);
  else if(x.set){const d=+x.d,p=P[x.set],u=unit(d);if(p[0]===u.name)return $('dPlan').close();$('dPlan').inert=true;if(await append(d,p[2],p[0],u.done&&p[2]!=='Ruhe'?'absolviert':'eingeplant'))$('dPlan').close();$('dPlan').inert=false}
  else if(x.shift){const z=shift(+x.shift);if(!z)return;$('dPlan').inert=true;if(await save(z,'Woche verschoben'))$('dPlan').close();$('dPlan').inert=false}
  else if(x.so){const d=+x.d;if(unit(d).name!==(x.so==='Kardio'?'Zone 2':'Ruhetag')){b.disabled=true;x.so==='Kardio'?await append(d,'Kardio','Zone 2','eingeplant'):await append(d,'Ruhe','Ruhetag','eingeplant');b.disabled=false}}
  else if(b.id==='backup'){const f=new File([JSON.stringify({schema:1,stand:nowParts(),...db},null,1)],'Fitness-Cockpit-Sicherung-'+today()+'.json',{type:'application/json'});
    if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]})}catch(q){if(q.name!=='AbortError')toast('Sicherung nicht gespeichert')}}else{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}}
});
document.addEventListener('input',e=>{if(e.target.id==='q'){query=e.target.value;more=40;$('meals').innerHTML=mealList(D(today()))}});
$('fTrain').onsubmit=async e=>{e.preventDefault();const d=D($('tDate').value),p=P.find(x=>x[0]===$('tName').value);if(!(d<=D(today())))return toast('Das Datum liegt in der Zukunft');if(unit(d).done)return toast('An diesem Tag ist schon ein Training bestätigt');if(await append(d,p[2],p[0],'absolviert',num($('tMin').value)||'',$('tNote').value.replace(/^[=+@-]+/,''))){e.target.reset();$('dTrain').close()}};
$('fBody').onsubmit=async e=>{e.preventDefault();const kg=num($('bKg').value),fat=num($('bFat').value),waist=num($('bWaist').value);if(!kg&&!fat&&!waist)return toast('Trage mindestens einen Wert ein');if(waist&&(waist<50||waist>180)||kg&&(kg<40||kg>200)||fat&&(fat<3||fat>50))return toast('Der Wert sieht nicht richtig aus');if(D($('bDate').value)>D(today()))return toast('Das Datum liegt in der Zukunft');
  if(await write('append','Körper!A1:J1',[[$('bDate').value,$('bTime').value,kg??'',fat??'',kg?'Messung':'',fat?$('bKind').value:'',$('bHow').value.replace(/^[=+@-]+/,''),'App','',waist??'']],'Messung gespeichert')){e.target.reset();$('dBody').close()}};
$('fPhase').onsubmit=async e=>{e.preventDefault();const a=$('pFrom').value,z=$('pTo').value,i=db.phasen.findIndex(p=>p[0]==='ER-2027-URLAUB');if(D(z)<D(a))return toast('Der letzte Tag liegt vor dem ersten');if(i<0)return;if(await write('update',`Phasen!C${i+2}:F${i+2}`,[[a,z,2,'Zeitraum bestätigt, Ziele offen']],'Urlaub eingetragen'))$('dPhase').close()};
$('tName').innerHTML=[1,2,3,4,5,6].map(i=>`<option>${P[i][0]}</option>`).join('');$('sync').innerHTML=ic('sync');$('version').textContent='v'+VERSION;$('gear').innerHTML=ic('gear');
const route=()=>go(location.hash.slice(1)||'uebersicht');addEventListener('hashchange',route);
const idle=()=>!document.hidden&&!document.querySelector('dialog[open]');
document.addEventListener('visibilitychange',()=>{if(idle()){render();load();offerUpdate()}});addEventListener('online',()=>{load();light()});addEventListener('offline',light);
setInterval(()=>{if(idle()){load();render()}},300000);
try{const c=JSON.parse(localStorage.getItem(CACHE)||'null');if(c?.db?.start){db=c.db;at=c.at}}catch{}
let back=null;try{back=g.handleRedirect()}catch(e){err=e.message}
if(back==='retry'){g.login()}else{
  if(V[location.hash.slice(1)])tab=location.hash.slice(1);go(tab);
  // Abgelaufene Anmeldung beim Öffnen einmal ohne Nachfrage erneuern
  if(!g.hasToken()&&!err&&g.wasConnected()&&navigator.onLine&&g.maySilent())g.login(true,true);else{load();offerUpdate()}
}
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
