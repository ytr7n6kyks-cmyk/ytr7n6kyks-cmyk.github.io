// Seite „Energie“: Haus, Wallbox, Tesla und Strom. Liest nur; geschaltet wird ausschließlich auf den eigenen Freigabeseiten.
import * as g from './google.js?v=1.3';
import {berlin,addDays,num,watt,ageMinutes,tariffNow} from './logic.js?v=1.3';
const today=()=>berlin().slice(0,10);
export const isOld=t=>{const a=ageMinutes(t);return a===null||a>30};

export async function loadEnergy(c,out){
 const jobs=[];const job=(name,fn)=>jobs.push(fn().then(v=>{out[name]=v;delete out.failed[name]},e=>{if(e.code==='login')throw e;out.failed[name]=e.message}));
 out.failed??={};
 const last=async(id,range)=>(await g.sheet(id,range)).at(-1);
 if(c.alpha){
  job('pv',async()=>{const n=await g.sheetRows(c.alpha,'Messwerte');const r=await last(c.alpha,'Messwerte!A'+Math.max(2,n-300)+':I'+(n+200));return r&&{time:r[0],pv:num(r[1]),house:num(r[2]),soc:num(r[3]),battery:num(r[4]),grid:num(r[5]),wallbox:num(r[6]),status:r[7]}});
  job('days',async()=>(await g.sheet(c.alpha,'Alpha_Tage!A2:K1000')).filter(r=>/^\d{4}-\d\d-\d\d$/.test(r[0])).sort((a,b)=>a[0].localeCompare(b[0])));
  job('balance',()=>g.sheet(c.alpha,'Bilanz!A2:AB60'));
  job('tariffs',()=>g.sheet(c.alpha,'Tarife!A2:F40'));
 }
 if(c.tesla){
  job('car',async()=>{const r=await last(c.tesla,'Fahrzeugdaten!A2:M5000');return r&&{time:r[1],soc:num(r[2]),range:r[3],status:r[5],limit:num(r[6]),inside:r[7],outside:r[8],software:r[9]}});
  job('carState',()=>last(c.tesla,'Fahrzeugstatus!A2:T5000'));
  job('km',()=>last(c.tesla,'Kilometerhistorie!A2:E5000'));
 }
 await Promise.all(jobs);
}

const CHARGE={Disconnected:'Nicht verbunden',Charging:'Lädt',Complete:'Fertig geladen',Stopped:'Angeschlossen, pausiert',NoPower:'Ohne Strom'};
const MON=['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
const de=(n,d=2)=>n===null?'–':n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
const kwh=v=>num(v)===null?'–':de(num(v),1)+' kWh';

export function energyView({el,card,sub,h2,link,btn,S,render,enter}){
 const E=S.energy,c=S.config||{};
 const fact=(label,value,cls)=>el('div',{class:'fact'},el('span',{class:'s'},label),el('b',{class:cls},value));
 const facts=(...f)=>el('div',{class:'facts'},...f);
 const seg=(key,options)=>el('div',{class:'seg'},...options.map(([v,l])=>{const b=btn(l,()=>{S[key]=v;render();enter()});b.setAttribute('aria-pressed',S[key]===v);return b}));
 const stamp=(t,extra)=>sub((extra?extra+' · ':'')+(t?'Stand '+t+(isOld(t)?' · veraltet':''):'Kein Stand'));
 const bars=(list,unit)=>{const max=Math.max(...list.map(x=>x.v||0),0.001);return el('div',{class:'bars'},...list.map(x=>el('div',{},el('span',{},x.v===null?'–':de(x.v,x.v<20?1:0)),el('i',{style:'height:'+Math.round((x.v||0)/max*90)+'px'}),el('small',{},x.l))),el('em',{class:'s'},unit))};
 const failed=Object.entries(E.failed||{}).map(([k,v])=>card(el('p',{class:'am'},({pv:'Live-Werte',days:'Tageswerte',balance:'Verbrauch',tariffs:'Tarife',car:'Tesla',carState:'Fahrzeugstatus',km:'Kilometer'}[k]||k)+': nicht geladen'),sub(v)));

 function house(){
  const p=E.pv,period=S.period,key=period==='day'?today():period==='month'?today().slice(0,7):today().slice(0,4),r=(E.balance||[]).find(x=>x[0]===key);
  const days=(E.days||[]).slice(-7);
  return [h2('Jetzt'),card(p?el('div',{},facts(fact('PV',watt(p.pv),'gr'),fact('Haus',watt(p.house)),fact('Speicher',(p.soc??'–')+' %'),
     fact(p.battery<0?'Speicher lädt':p.battery>0?'Speicher entlädt':'Speicherleistung',watt(p.battery)),fact(p.grid<0?'Einspeisung':'Netzbezug',watt(p.grid),p.grid>0?'am':'gr'),fact('Wallbox',watt(p.wallbox))),stamp(p.time)):sub('Noch keine Werte.')),
   h2('Verbrauch'),seg('period',[['day','Heute'],['month','Monat'],['year','Jahr']]),
   card(r?el('div',{},facts(fact('Hausverbrauch',kwh(r[6])),fact('PV-Ertrag',kwh(r[1]),'gr'),fact('Netzbezug',kwh(r[2]),'am'),fact('Einspeisung',kwh(r[3])),fact('Speicher geladen',kwh(r[4])),fact('Speicher entladen',kwh(r[5]))),sub([r[15],r[14]?r[7]+' von '+r[14]+' Tagen':''].filter(Boolean).join(' · '))):sub('Für diesen Zeitraum liegt nichts vor.')),
   days.length?h2('Hausverbrauch, letzte '+days.length+' Tage'):null,days.length?card(bars(days.map(d=>({v:num(d[7]),l:d[0].slice(8)+'.'+d[0].slice(5,7)+'.'})),'kWh')):null];
 }
 function wallbox(){
  const p=E.pv,days=E.days||[],month=days.filter(d=>d[0].startsWith(today().slice(0,7)));const sum=month.reduce((a,d)=>a+(num(d[10])||0),0),week=days.slice(-7);
  return [h2('Wallbox'),card(p?el('div',{},facts(fact('Ladeleistung',watt(p.wallbox),p.wallbox>0?'gr':null),fact('Status',p.status||'–')),stamp(p.time)):sub('Noch keine Werte.'),el('div',{class:'actions'},link(c.wallboxSteuerung,'Wallbox-Steuerung öffnen'))),
   month.length?card(facts(fact('Geladen diesen Monat',de(sum,1)+' kWh'),fact('Heute',kwh(month.find(d=>d[0]===today())?.[10]))),sub('EV-Zähler von AlphaESS, als Rohwert noch nicht bestätigt.')):null,
   week.length?h2('Ladung, letzte '+week.length+' Tage'):null,week.length?card(bars(week.map(d=>({v:num(d[10]),l:d[0].slice(8)+'.'+d[0].slice(5,7)+'.'})),'kWh')):null];
 }
 function tesla(){
  const a=E.car,s=E.carState,k=E.km;
  const control=(q,label)=>link(c.teslaSteuerung?c.teslaSteuerung+'?command='+q:'',label);
  const warn=s&&[6,7,8,9].some(i=>s[i]&&s[i]!=='Keine');
  const names=['vorne links','vorne rechts','hinten links','hinten rechts'],open=s?names.filter((n,i)=>s[11+i]&&s[11+i]!=='Geschlossen'):[];
  return [h2('Fahrzeug'),card(a?el('div',{},el('div',{class:'big'},(a.soc??'–')+' %'),el('div',{class:'meter'},el('i',{style:'width:'+Math.min(100,a.soc||0)+'%'})),facts(fact('Reichweite',a.range?a.range+' km':'–'),fact('Ladelimit',(a.limit??'–')+' %'),fact('Ladestatus',CHARGE[a.status]||a.status||'–'),fact('Kilometerstand',k?.[2]?num(k[2]).toLocaleString('de-DE')+' km':'–'),fact('Innen',a.inside?a.inside+' °C':'–'),fact('Außen',a.outside?a.outside+' °C':'–')),stamp(a.time,a.software?'Software '+a.software:''),k?sub('Kilometer vom '+String(k[0]).slice(0,10)):null):sub('Noch keine Werte.')),
   s?card(facts(fact('Verriegelung',s[10]||'–'),fact('Wächtermodus',s[17]||'–'),fact('Türen',open.length?'Offen: '+open.join(', '):s[11]?'Geschlossen':'–',open.length?'am':null),fact('Frunk',s[15]||'–'),fact('Kofferraum',s[16]||'–'),fact('Software-Update',(s[18]||'').trim()||'Keins gemeldet')),stamp(s[1])):null,
   s?h2('Reifendruck'):null,s?card(facts(...['Vorne links','Vorne rechts','Hinten links','Hinten rechts'].map((n,i)=>fact(n,s[2+i]?s[2+i]+' bar':'–',s[6+i]&&s[6+i]!=='Keine'?'rd':null))),el('p',{class:warn?'rd':'gr'},warn?'Reifendruckwarnung gemeldet':'Keine Warnung gemeldet')):null,
   h2('Mobility Control'),card(el('div',{class:'grid2'},control('set_charge_limit&value=80','Zuhause 80 %'),control('set_charge_limit&value=95','Dienst 95 %'),control('set_charge_limit&value=100','Reise 100 %'),control('set_charging_amps&value=16','Strom 16 A'),control('charge_start','Laden starten'),control('charge_stop','Laden stoppen')),el('div',{class:'actions'},link(c.teslaSteuerung,'Freigabeseite öffnen')),sub('Ein Tipp öffnet deine Freigabeseite mit diesem Befehl. Geschaltet wird erst, wenn du dort freigibst.'))];
 }
 function power(){
  const t=tariffNow(E.tariffs||[],berlin()),month=(E.balance||[]).find(x=>x[0]===today().slice(0,7));
  const ct=v=>num(v)===null?'–':de(num(v)*100)+' ct';
  const ove=(E.balance||[]).filter(x=>/^\d{4}-\d\d$/.test(x[0])&&num(x[10])!==null).sort((a,b)=>a[0].localeCompare(b[0])).slice(-8);
  const series=i=>ove.map(x=>({v:num(x[i]),l:MON[+x[0].slice(5)-1]}));
  return [h2('Strompreis'),card(t.current?el('div',{},el('div',{class:'big'},ct(t.current[t.high?1:2])),sub('je kWh, jetzt '+(t.high?'Hochtarif':'Niedertarif')+' · wechselt um '+t.until+' Uhr'),facts(fact('HT ab '+t.current[3],ct(t.current[1]),'am'),fact('NT ab '+t.current[4],ct(t.current[2]),'gr'))):sub('Noch keine Tarife.')),
   t.next?card(el('p',{},'Ab '+t.next[0].split('-').reverse().join('.')),facts(fact('HT',ct(t.next[1]),'am'),fact('NT',ct(t.next[2]),'gr')),sub(t.next[5]||'')):null,
   month?h2('Kosten diesen Monat'):null,month?card(facts(fact('Netzbezug',kwh(month[2])),fact('Arbeitspreis geschätzt',month[25]||'–'),fact('davon HT',kwh(month[22])),fact('davon NT',kwh(month[23]))),sub('Schätzung ohne Grundgebühr.')):null,
   ove.length?h2('Strom laut OVE'):null,ove.length?card(bars(series(10),'kWh')):null,
   ove.length?h2('Wärme'):null,ove.length?card(bars(series(11),'kWh')):null,
   ove.length?h2('Wasser'):null,ove.length?card(bars(series(12),'m³')):null];
 }
 return [seg('energyTab',[['house','Haus'],['wallbox','Wallbox'],['tesla','Tesla'],['power','Strom']]),...({house,wallbox,tesla,power})[S.energyTab](),...failed];
}
