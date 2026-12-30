// Reine Rechen- und Lese-Funktionen (ohne Netz und Oberfläche).
export const TZ='Europe/Berlin';
export const berlin=(d=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:TZ,dateStyle:'short',timeStyle:'short'}).format(d);
export const addDays=(s,n)=>{const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
export const num=v=>{const n=parseFloat(String(v??'').replace(/[^\d,.-]/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.'));return Number.isFinite(n)?n:null};
export const watt=n=>n===null?'–':Math.abs(n)>=1000?(Math.abs(n)/1000).toLocaleString('de-DE',{maximumFractionDigits:2})+' kW':Math.abs(n).toLocaleString('de-DE')+' W';
export function ageMinutes(t,now=berlin()){const x=String(t||'').match(/(\d\d)\.(\d\d)\.(\d{4}),? (\d\d):(\d\d)/),n=now.match(/(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/);if(!x||!n)return null;return Math.round((Date.UTC(n[1],n[2]-1,n[3],n[4],n[5])-Date.UTC(x[3],x[2]-1,x[1],x[4],x[5]))/6e4)}
/** Termine eines Tages. cals: [{name,events}], rules: [{urlaub,ersetzt}] */
export function dayEntries(day,cals,rules=[]){
 const covers=e=>e.start.date?e.start.date<=day&&day<e.end.date:e.start.dateTime.slice(0,10)<=day&&(e.end.dateTime.slice(0,10)>day||e.end.dateTime.slice(0,10)===day&&e.end.dateTime.slice(11,16)>'00:00');
 const has=name=>cals.some(c=>c.name===name&&c.events.some(covers));const hidden=new Set(rules.filter(r=>has(r.urlaub)).map(r=>r.ersetzt));const out=[];
 for(const c of cals){if(hidden.has(c.name))continue;for(const e of c.events){if(!covers(e))continue;let time='Ganztägig',sort='0';
  if(e.start.dateTime){const a=e.start.dateTime.slice(0,10)===day,b=e.end.dateTime.slice(0,10)===day;time=a&&b?e.start.dateTime.slice(11,16)+'–'+e.end.dateTime.slice(11,16):a?'ab '+e.start.dateTime.slice(11,16):b?'bis '+e.end.dateTime.slice(11,16):'Ganztägig';sort=a?e.start.dateTime.slice(11,16):b?'00:00':'0'}
  const title=e.summary||'(ohne Titel)';if(!out.some(o=>o.title===title&&o.time===time))out.push({time,title,cal:c.name,sort,link:e.htmlLink})}}
 return out.sort((a,b)=>a.sort.localeCompare(b.sort));
}
const MONTHS=['januar','februar','märz','april','mai','juni','juli','august','september','oktober','november','dezember'];
/** Vorschlag aus dem Text einer fotografierten Einladung. Immer prüfen lassen. */
export function parseInvitation(text,today){
 const out={title:'',date:'',time:'',place:''};const lines=String(text).split('\n').map(l=>l.trim()).filter(Boolean);const all=lines.join(' ');
 let d,m,y;let x=all.match(/\b(\d{1,2})\s?\.\s?(\d{1,2})\s?\.\s?(\d{4}|\d{2})?/);
 if(x&&+x[2]<=12&&+x[1]<=31&&+x[2]>0&&+x[1]>0){d=+x[1];m=+x[2];y=x[3]?(x[3].length===2?2000+ +x[3]:+x[3]):null}
 else{x=all.match(new RegExp('\\b(\\d{1,2})\\.?\\s*('+MONTHS.join('|')+')\\s*(\\d{4})?','i'));if(x){d=+x[1];m=MONTHS.indexOf(x[2].toLowerCase())+1;y=x[3]?+x[3]:null}}
 if(d&&m){const p=n=>String(n).padStart(2,'0');y??=+today.slice(0,4);let iso=`${y}-${p(m)}-${p(d)}`;if(!x[3]&&iso<today)iso=`${y+1}-${p(m)}-${p(d)}`;out.date=iso}
 const t=all.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*uhr/i)||all.match(/\b(?:um|ab)\s+([01]?\d|2[0-3])(?:[:.]([0-5]\d))?\s*uhr/i)||all.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
 if(t)out.time=String(t[1]).padStart(2,'0')+':'+(t[2]||'00');
 out.title=lines.find(l=>/einladung|geburtstag|hochzeit|feier|party|fest|taufe|einschulung/i.test(l))||lines.find(l=>l.replace(/[^a-zäöüß]/gi,'').length>5)||'';
 const place=lines.find(l=>/^(wo|ort|adresse)\s*[:?]/i.test(l))||lines.find(l=>/(straße|str\.|weg|platz|allee|gasse)\s*\d/i.test(l));if(place)out.place=place.replace(/^(wo|ort|adresse)\s*[:?]\s*/i,'');
 return out;
}
export const orderStatus=text=>/^\s*Status:\s*erledigt/im.test(text)?'erledigt':'offen';
export const orderField=(text,name)=>(String(text).match(new RegExp('^'+name+':\\s*(.*)$','m'))||[])[1]||'';
/** Gültiger Tarif und ob gerade Hochtarif ist. Zeilen: [gültig ab, HT, NT, HT ab, NT ab, Quelle] */
export function tariffNow(rows,now){
 const day=now.slice(0,10),time=now.slice(11,16),list=rows.filter(r=>/^\d{4}-\d\d-\d\d$/.test(r[0])).sort((a,b)=>a[0].localeCompare(b[0]));
 const current=list.filter(r=>r[0]<=day).at(-1),next=list.find(r=>r[0]>day);if(!current)return {next};
 const high=time>=current[3]&&time<current[4];return {current,next,high,until:high?current[4]:current[3]};
}
/** Fälligkeit aus Text wie „bis 31.01.“ oder „30.06.2027“. Bei mehreren zählt die nach „bis“, sonst die früheste. */
export function dueDate(text,today){
 const found=[...String(text).matchAll(/(bis\s+)?\b(\d{1,2})\.(\d{1,2})\.(\d{4})?/g)].filter(m=>+m[2]>=1&&+m[2]<=31&&+m[3]>=1&&+m[3]<=12).map(m=>{
  const p=n=>String(n).padStart(2,'0'),year=+today.slice(0,4);let iso=`${m[4]||year}-${p(m[3])}-${p(m[2])}`;
  if(!m[4]){const diff=(Date.parse(iso)-Date.parse(today))/864e5;if(diff<-180)iso=(year+1)+iso.slice(4);else if(diff>180)iso=(year-1)+iso.slice(4)}
  return {iso,until:!!m[1]}});
 return (found.find(f=>f.until)||found.sort((a,b)=>a.iso.localeCompare(b.iso))[0])?.iso||null;
}
/** Kritisch: als wichtig markiert, kurzfristig oder in höchstens 14 Tagen fällig bzw. überfällig. */
export function urgency(task,today){
 const text=task.titel+' '+(task.hinweis||''),due=dueDate(text,today);
 const days=due?Math.round((Date.parse(due)-Date.parse(today))/864e5):null;
 const critical=!!task.wichtig||/kurzfristig|hohe priorität|dringend/i.test(text)||days!==null&&days<=14;
 const label=days===null?'':days<0?'überfällig':days===0?'heute fällig':days===1?'morgen fällig':days<=14?'in '+days+' Tagen':'';
 return {critical,due,days,label};
}
