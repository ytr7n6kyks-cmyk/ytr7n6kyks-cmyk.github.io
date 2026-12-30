// Seite „Energie“: Haus, Wallbox, Tesla und Strom. Liest nur; geschaltet wird ausschließlich auf den eigenen Freigabeseiten.
import * as g from './google.js?v=2.5';
import {berlin,addDays,num,watt,ageMinutes,tariffNow} from './logic.js?v=2.5';
import {flow,hub,tyres,scene} from './graphics.js?v=2.5';
const today=()=>berlin().slice(0,10);
export const isOld=t=>{const a=ageMinutes(t);return a===null||a>30};

export async function loadEnergy(c,out){
 const jobs=[];const job=(name,fn)=>jobs.push(fn().then(v=>{out[name]=v;delete out.failed[name]},e=>{if(e.code==='login')throw e;out.failed[name]=e.message}));
 out.failed??={};
 const last=async(id,range)=>(await g.sheet(id,range)).at(-1);
 if(c.alpha){
  job('pv',async()=>{const n=await g.sheetRows(c.alpha,'Messwerte');const r=await last(c.alpha,'Messwerte!A'+Math.max(2,n-300)+':I'+(n+200));const day=r&&String(r[0]).slice(0,10),hours={};
   for(const x of await g.sheet(c.alpha,'Messwerte!A'+Math.max(2,n-300)+':I'+(n+200)))if(String(x[0]).startsWith(day)){const h=+String(x[0]).match(/(\d\d):\d\d/)?.[1];if(h>=0){const s=hours[h]??={pv:0,house:0,n:0};s.pv+=num(x[1])||0;s.house+=num(x[2])||0;s.n++}}
   return r&&{day,hours,time:r[0],pv:num(r[1]),house:num(r[2]),soc:num(r[3]),battery:num(r[4]),grid:num(r[5]),wallbox:num(r[6]),status:r[7]}});
  job('days',async()=>(await g.sheet(c.alpha,'Alpha_Tage!A2:K1000')).filter(r=>/^\d{4}-\d\d-\d\d$/.test(r[0])).sort((a,b)=>a[0].localeCompare(b[0])));
  job('balance',()=>g.sheet(c.alpha,'Bilanz!A2:AB60'));
  job('tariffs',()=>g.sheet(c.alpha,'Tarife!A2:F40'));
 }
 if(c.tesla){
  job('car',async()=>{const r=await last(c.tesla,'Fahrzeugdaten!A2:M5000');return r&&{time:r[1],soc:num(r[2]),range:r[3],status:r[5],limit:num(r[6]),inside:r[7],outside:r[8],software:r[9]}});
  job('carState',()=>last(c.tesla,'Fahrzeugstatus!A2:T5000'));
  job('km',()=>last(c.tesla,'Kilometerhistorie!A2:E5000'));
 }
 out.photos||={};
 for(const [key,file] of [['angesteckt','Tesla_angesteckt'],['frei','Tesla_frei'],['haus','Titel_haus'],['strom','Titel_strom'],['fluss','Energiefluss'],['start','Titel_start'],['aufgaben','Titel_aufgaben']])if(!out.photos[key])jobs.push((async()=>{try{const f=await g.ownFileByName('JARVIS_'+file+'.webp');if(f)out.photos[key]=URL.createObjectURL(await g.readBlob(f.id))}catch(x){if(x.code==='login')throw x}})());
 await Promise.all(jobs);
}

const CHARGE={Disconnected:'Nicht verbunden',Charging:'Lädt',Complete:'Fertig geladen',Stopped:'Angeschlossen, pausiert',NoPower:'Ohne Strom'};
const MON=['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
const de=(n,d=2)=>n===null?'–':n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
const kwh=v=>num(v)===null?'–':de(num(v),1)+' kWh';

const MONTH_LONG=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const age=m=>m===null?'':m<2?'gerade eben':m<60?'vor '+m+' Min.':m<2880?'vor '+Math.round(m/60)+' Std.':'vor '+Math.round(m/1440)+' Tagen';

export function energyView({el,card,sub,h2,link,btn,S,render,enter}){
 const E=S.energy,c=S.config||{};
 const fact=(label,value,cls)=>el('div',{class:'fact'},el('span',{class:'s'},label),el('b',{class:cls},value));
 const facts=(...f)=>el('div',{class:'facts'},...f);
 const seg=(key,options)=>el('div',{class:'seg'},...options.map(([v,l])=>{const b=btn(l,()=>{S[key]=v;render();enter()});b.setAttribute('aria-pressed',S[key]===v);return b}));
 const stamp=(t,extra)=>sub((extra?extra+' · ':'')+(t?'Stand '+t+(isOld(t)?' · veraltet':''):'Kein Stand'));
 const bars=(list,unit)=>{const max=Math.max(...list.map(x=>x.v||0),0.001);return el('div',{class:'bars'},...list.map(x=>el('div',{class:x.hot?'hot':''},el('span',{},x.v===null?'–':de(x.v,x.v<20?1:0)),el('i',{style:'height:'+Math.round((x.v||0)/max*90)+'px'}),el('small',{},x.l))),el('em',{class:'s'},unit))};
 const failed=Object.entries(E.failed||{}).map(([k,v])=>card(el('p',{class:'am'},({pv:'Live-Werte',days:'Tageswerte',balance:'Verbrauch',tariffs:'Tarife',car:'Tesla',carState:'Fahrzeugstatus',km:'Kilometer'}[k]||k)+': nicht geladen'),sub(v)));

 const traffic=rows=>{const rank={green:0,amber:1,red:2},list=rows.map(([name,t,key])=>{const bad=E.failed?.[key],color=bad||!t?'red':isOld(t)?'amber':'green';return {name,color,text:bad?'nicht gelesen':t?String(t).replace(',','')+' · '+age(ageMinutes(t)):'noch nicht gelesen'}}),worst=list.reduce((a,b)=>rank[b.color]>rank[a]?b.color:a,'green');
  return el('div',{class:'card status '+worst},el('div',{class:'statushead'},el('span',{class:'dots','data-color':worst},el('i'),el('i'),el('i')),el('b',{},{green:'Aktuell gelesen',amber:'Gelesen, aber älter',red:'Nicht vollständig gelesen'}[worst])),...list.map(x=>el('div',{class:'source'},el('i',{class:x.color}),el('span',{},x.name),el('b',{},x.text))))};
 // Jede Seite zeigt, was ihre eigene Quelle meldet: Wallbox-Seite die Wallbox, Tesla-Seite das Fahrzeug (letzter Stand).
 const boxState=()=>{const s=String(E.pv?.status||'').toLowerCase(),charging=(E.pv?.wallbox||0)>5;
  return {charging,plugged:charging||(/lädt|angeschlossen|verbunden|charging|preparing|suspended|finishing/.test(s)&&!/nicht|disconnected/.test(s))}};
 const title=(key,alt)=>E.photos?.[key]?el('img',{class:'title',src:E.photos[key],alt}):null;
 function house(){
  const p=E.pv,period=S.period,key=period==='day'?today():period==='month'?today().slice(0,7):today().slice(0,4),r=(E.balance||[]).find(x=>x[0]===key);
  const pic=E.photos?.fluss;
  // Diagramme passend zur Auswahl: Heute je Stunde (W), Monat je Tag, Jahr je Monat (kWh).
  const spark=(label,cls,total,list)=>{const max=Math.max(...list.map(v=>v||0),0.001);
   return el('div',{class:'curve '+cls},el('div',{},el('span',{class:'s'},label),el('b',{},total)),el('div',{class:'spark'+(list.length===12?' wide':'')},...list.map(v=>el('i',{style:'height:'+Math.max(2,Math.round((v||0)/max*38))+'px'}))))};
  const chart=()=>{let pv,house,axis;
   if(period==='day'){const h=p?.day===today().split('-').reverse().join('.')?p.hours:{},hour=k=>[...Array(24).keys()].map(i=>h[i]?h[i][k]/h[i].n:0);pv=hour('pv');house=hour('house');axis=['0 Uhr','6','12','18','24']}
   else if(period==='month'){const n=new Date(Date.UTC(+key.slice(0,4),+key.slice(5,7),0)).getUTCDate(),day=i=>(E.days||[]).find(d=>d[0]===key+'-'+String(i).padStart(2,'0'));
    const list=col=>Array.from({length:n},(_,i)=>num(day(i+1)?.[col]));pv=list(1);house=list(7);axis=['1.','8.','15.','22.',n+'.']}
   else{const list=col=>MON.map((_,i)=>num((E.balance||[]).find(x=>x[0]===key+'-'+String(i+1).padStart(2,'0'))?.[col]));pv=list(1);house=list(6);axis=MON}
   const when={day:'heute',month:MONTH_LONG[+key.slice(5,7)-1],year:key}[period];
   return card(spark('PV-Erzeugung '+when,'sun',kwh(r?.[1]),pv),spark('Hausverbrauch '+when,'home',kwh(r?.[6]),house),el('div',{class:'ax'+(period==='year'?' months':'')},...axis.map(a=>el('span',{},period==='year'?a[0]:a))))};
  return [pic?null:title('haus','Haus mit PV-Anlage, Speicher, Wallbox und Fahrzeug'),traffic([['PV, Speicher und Netz',p?.time,'pv']]),h2('Energiefluss'),
   p&&pic?el('div',{},hub({photo:pic,p,watt}),stamp(p.time)):card(p?el('div',{},flow(p,watt),stamp(p.time)):sub('Noch keine Werte.')),
   h2('Verbrauch'),seg('period',[['day','Heute'],['month','Monat'],['year','Jahr']]),
   chart(),
   card(r?el('div',{},facts(fact('Hausverbrauch',kwh(r[6])),fact('PV-Ertrag',kwh(r[1]),'gr'),fact('Netzbezug',kwh(r[2]),'am'),fact('Einspeisung',kwh(r[3])),fact('Speicher geladen',kwh(r[4])),fact('Speicher entladen',kwh(r[5]))),sub([r[15],r[14]?r[7]+' von '+r[14]+' Tagen':''].filter(Boolean).join(' · '))):sub('Für diesen Zeitraum liegt nichts vor.')),
  ];
 }
 function wallbox(){
  // Ein Tipp: erst beim Antippen kommen Befehl, Schlüssel und Zeitstempel in den Link (jeder Tipp gilt nur einmal).
  const schalten=(befehl,label)=>{const a=link(c.wallboxSteuerung,label);if(c.wallboxSchluessel&&c.wallboxSteuerung)a.onclick=()=>{a.href=c.wallboxSteuerung+'?jarvis='+befehl+'&k='+c.wallboxSchluessel+'&t='+Date.now();setTimeout(()=>{a.href=c.wallboxSteuerung},800)};return a};
  const p=E.pv,days=E.days||[],month=days.filter(d=>d[0].startsWith(today().slice(0,7)));const sum=month.reduce((a,d)=>a+(num(d[10])||0),0),week=days.slice(-7);
  return [traffic([['Wallbox (AlphaESS)',p?.time,'pv']]),h2('Wallbox'),p?el('div',{class:'hero'},el('div',{class:'headline'},el('div',{class:'big '+(p.wallbox>5?'gr':'white')},watt(p.wallbox)),el('p',{class:'s'},boxState().charging?'Lädt':boxState().plugged?'Angeschlossen, lädt nicht':'Kein Ladevorgang')),scene({photos:E.photos||{},plugged:true,charging:boxState().charging})):null,card(p?el('div',{},facts(fact('Ladeleistung',watt(p.wallbox),p.wallbox>0?'gr':null),fact('Status',p.status||'–')),stamp(p.time)):sub('Noch keine Werte.'),el('div',{class:'grid2'},schalten('start','⚡ Laden starten'),schalten('stopp','■ Laden stoppen')),sub(c.wallboxSchluessel?'Ein Tipp schaltet sofort. Die Wallbox-Seite öffnet sich und zeigt nach etwa 40 Sekunden das Ergebnis. Start geht nur angesteckt bei 0 W.':'Beide öffnen deine Wallbox-Seite. Dort prüfen und bestätigen.')),
   month.length?card(facts(fact('Geladen diesen Monat',de(sum,1)+' kWh'),fact('Heute',kwh(month.find(d=>d[0]===today())?.[10]))),sub('EV-Zähler von AlphaESS, als Rohwert noch nicht bestätigt.')):null,
   week.length?h2('Ladung, letzte '+week.length+' Tage'):null,week.length?card(bars(week.map(d=>({v:num(d[10]),l:d[0].slice(8)+'.'+d[0].slice(5,7)+'.'})),'kWh')):null];
 }
 function tesla(){
  const a=E.car,s=E.carState,k=E.km;
  const control=(q,label)=>link(c.teslaSteuerung?c.teslaSteuerung+'?command='+q:'',label);
  const warn=s&&[6,7,8,9].some(i=>s[i]&&s[i]!=='Keine');
  const names=['vorne links','vorne rechts','hinten links','hinten rechts'],open=s?names.filter((n,i)=>s[11+i]&&s[11+i]!=='Geschlossen'):[];
  const level=a?.soc<20?'low':a?.soc<40?'mid':'';
  return [traffic([['Akku und Fahrt',a?.time,'car'],['Status und Reifen',s?.[1],'carState']]),h2('Fahrzeug'),a?el('div',{class:'hero'},el('div',{class:'headline'},el('div',{class:'big '+(level||'white')},(a.soc??'–')+' %'),el('p',{class:'s'},(a.range?a.range+' km · ':'')+(CHARGE[a.status]||a.status||''))),el('div',{class:'meter '+level+(a.status==='Charging'?' charging':'')},el('i',{style:'width:'+Math.min(100,a.soc||0)+'%'}),el('u',{style:'left:'+Math.min(100,a.limit||100)+'%'})),scene({photos:E.photos||{},plugged:false,charging:false})):null,card(a?el('div',{},facts(fact('Reichweite',a.range?a.range+' km':'–'),fact('Ladelimit',(a.limit??'–')+' %'),fact('Ladestatus',CHARGE[a.status]||a.status||'–'),fact('Kilometerstand',k?.[2]?num(k[2]).toLocaleString('de-DE')+' km':'–'),fact('Innen',a.inside?a.inside+' °C':'–'),fact('Außen',a.outside?a.outside+' °C':'–')),stamp(a.time,a.software?'Software '+a.software:''),k?sub('Kilometer vom '+String(k[0]).slice(0,10)):null):sub('Noch keine Werte.')),
   s?card(facts(fact('Verriegelung',s[10]||'–'),fact('Wächtermodus',s[17]||'–'),fact('Türen',open.length?'Offen: '+open.join(', '):s[11]?'Geschlossen':'–',open.length?'am':null),fact('Frunk',s[15]||'–'),fact('Kofferraum',s[16]||'–'),fact('Software-Update',(s[18]||'').trim()||'Keins gemeldet')),stamp(s[1])):null,
   s?h2('Reifendruck'):null,s?card(tyres([0,1,2,3].map(i=>({value:num(s[2+i])===null?'–':num(s[2+i]).toLocaleString('de-DE',{maximumFractionDigits:3}),warn:!!(s[6+i]&&s[6+i]!=='Keine')}))),el('p',{class:warn?'rd':'gr'},warn?'Reifendruckwarnung gemeldet':'Keine Warnung gemeldet')):null,
   h2('Mobility Control'),card(el('div',{class:'grid2'},control('set_charge_limit&value=80','Zuhause 80 %'),control('set_charge_limit&value=95','Dienst 95 %'),control('set_charge_limit&value=100','Reise 100 %'),control('set_charging_amps&value=16','Strom 16 A'),control('charge_start','Laden starten'),control('charge_stop','Laden stoppen')),el('div',{class:'actions'},link(c.teslaSteuerung,'Freigabeseite öffnen')),sub('Ein Tipp öffnet deine Freigabeseite mit diesem Befehl. Geschaltet wird erst, wenn du dort freigibst.'))];
 }
 function power(){
  const t=tariffNow(E.tariffs||[],berlin()),cur=t.current,next=t.next,bal=E.balance||[];
  const month=bal.find(x=>x[0]===today().slice(0,7)),year=[...bal].reverse().find(x=>/^\d{4}$/.test(x[0])&&num(x[8])!==null);
  const ct=v=>num(v)===null?'–':de(num(v)*100)+' ct',eur=v=>de(v)+' €',day=d=>d.split('-').reverse().join('.');
  const split=(ht,nt,title,source)=>{if(ht===null||nt===null||!(ht+nt)||!cur)return [card(sub('Für diesen Zeitraum liegen noch keine Werte vor.'))];
   const max=Math.max(ht,nt),col=(v,cls,label)=>el('div',{class:'col '+cls},el('div',{class:'plot'},el('b',{},de(v)),el('i',{style:'height:'+Math.round(v/max*120)+'px'})),el('span',{},label),el('span',{class:'share'},de(v/(ht+nt)*100,1)+' %'));
   const a=ht*num(cur[1]),b=nt*num(cur[2]),line=(l,v,cls)=>el('div',{class:'kv'},el('span',{class:cls},l),el('b',{},eur(v)));
   return [card(el('p',{class:'s'},'NETZBEZUG · TARIFLICH ERFASST'),el('div',{class:'big white'},de(ht+nt)+' kWh'),el('div',{class:'cols'},col(ht,'ht','Hochtarif'),col(nt,'nt','Niedertarif')),sub(source)),
    card(el('p',{class:'s'},title),line('Hochtarif',a,'blue'),line('Niedertarif',b,'orange'),el('hr'),el('div',{class:'kv total'},el('span',{},'Gesamtkosten'),el('b',{},eur(a+b))),sub('Schätzung ohne Grundgebühr.'))];};
  const rate=(cls,label,i,from,to)=>el('div',{class:'rate '+cls+(t.high===(i===1)?' now':'')},el('span',{},label+(t.high===(i===1)?' · JETZT':'')),el('strong',{},ct(cur[i])),el('small',{},cur[from]+' – '+cur[to]+' Uhr'),next?el('hr'):null,next?el('small',{},'Ab '+day(next[0])):null,next?el('b',{},ct(next[i])+'/kWh'):null);
  const hours=x=>+x.slice(0,2)+ +x.slice(3,5)/60;
  const profile=()=>{const a=hours(cur[3]),b=hours(cur[4]),now=hours(berlin().slice(11,16));return card(el('div',{class:'profile'},el('i',{class:'nt',style:'flex:'+a}),el('i',{class:'ht',style:'flex:'+(b-a)}),el('i',{class:'nt',style:'flex:'+(24-b)}),el('u',{style:'left:'+(now/24*100)+'%'})),el('div',{class:'axis'},...[0,a,b,24].map(h=>el('span',{style:'left:'+(h/24*100)+'%'},String(Math.round(h)).padStart(2,'0')))),el('p',{class:'s center'},'TAGES-TARIFPROFIL'))};
  const saving=()=>{const diff=r=>num(r[1])-num(r[2]),label=el('b',{},S.shift+' kWh'),now=el('strong',{}),later=el('strong',{});
   const calc=()=>{label.textContent=S.shift+' kWh';now.textContent=eur(S.shift*30*diff(cur));if(next)later.textContent=eur(S.shift*30*diff(next))};
   const range=el('input',{type:'range',min:'0',max:'20',step:'1',value:String(S.shift),'aria-label':'kWh pro Tag',oninput:ev=>{S.shift=+ev.target.value;calc()}});calc();
   return card(el('div',{class:'kv'},el('span',{},'Täglich in den Niedertarif verschieben'),label),range,el('div',{class:'two'},el('div',{class:'save'},el('small',{},'Aktuell · je 30 Tage'),now,el('small',{},'Mögliche Ersparnis')),next?el('div',{class:'save'},el('small',{},'Ab '+day(next[0]).slice(0,6)+' · je 30 Tage'),later,el('small',{},'Mögliche Ersparnis')):null))};
  const ove=bal.filter(x=>/^\d{4}-\d\d$/.test(x[0])&&(num(x[11])!==null||num(x[12])!==null)).sort((a,b)=>a[0].localeCompare(b[0])).slice(-8);
  const i=S.media==='water'?12:11,unit=S.media==='water'?'m³':'kWh',values=ove.filter(x=>num(x[i])!==null),last=values.at(-1);
  const range=values.length?MON[+values[0][0].slice(5)-1]+'–'+MON[+last[0].slice(5)-1]:'';
  const mname=MONTH_LONG[+today().slice(5,7)-1];
  return [title('strom','PV-Module auf dem Dach am Abend'),h2('Strompreis'),cur?el('div',{class:'two'},rate('ht','HOCHTARIF',1,3,4),rate('nt','NIEDERTARIF',2,4,3)):card(sub('Noch keine Tarife.')),cur?profile():null,
   h2('Verbrauch und Kosten'),seg('costs',[['month',mname],['ove','OVE-Monate']]),
   ...(S.costs==='month'?split(num(month?.[22]),num(month?.[23]),'GESCHÄTZTE KOSTEN '+mname.toUpperCase(),'AlphaESS · '+(month?.[24]||0)+' Tage · geschätzt'):split(num(year?.[8]),num(year?.[9]),'KOSTEN, MIT AKTUELLEM TARIF GERECHNET','OVE-Monatsberichte · '+(year?.[13]||''))),
   cur?h2('Einsparpotenzial'):null,cur?saving():null,
   next?.[5]?sub('Quelle: '+next[5]):null,
   ove.length?h2('Wärme & Wasser'):null,ove.length?seg('media',[['heat','Wärme'],['water','Wasser']]):null,
   values.length?card(el('p',{class:'s'},'Verbrauch in '+unit+' · '+range),bars(values.map((x,n)=>({v:num(x[i]),l:MON[+x[0].slice(5)-1],hot:n===values.length-1})),'')):null,
   values.length?el('div',{class:'two'},el('div',{class:'card'},fact((S.media==='water'?'Wasser':'Wärme')+' · '+range,de(values.reduce((a,x)=>a+num(x[i]),0),S.media==='water'?2:0)+' '+unit)),el('div',{class:'card'},fact('Zuletzt · '+MON[+last[0].slice(5)-1],de(num(last[i]),S.media==='water'?3:0)+' '+unit,'orange'))):null];
 }
 return [seg('energyTab',[['house','Haus'],['wallbox','Wallbox'],['tesla','Tesla'],['power','Strom']]),...({house,wallbox,tesla,power})[S.energyTab](),...failed];
}
