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
