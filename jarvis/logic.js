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
/* Freie Eingabe: aus einem gesprochenen oder getippten Satz Datum, Uhrzeit, Ort und Titel lesen. Kein KI-Dienst, alles im Gerät. */
const DAYS=['sonntag','montag','dienstag','mittwoch','donnerstag','freitag','samstag'];
const WORDS={ein:1,eins:1,zwei:2,drei:3,vier:4,fünf:5,sechs:6,sieben:7,acht:8,neun:9,zehn:10,elf:11,zwölf:12};
const pad=n=>String(n).padStart(2,'0');
export function parseNote(input,today){
 let text=' '+String(input).replace(/\s+/g,' ').trim()+' ';const out={title:'',date:'',time:'',end:'',place:''};
 const cut=m=>{text=text.replace(m,' ')};let m;
 // Uhrzeiten mit Zahlwörtern („um drei“, „halb acht“) zuerst in Ziffern wandeln
 text=text.replace(new RegExp('\\b(um|ab|gegen|bis|von|halb|nach|vor) ('+Object.keys(WORDS).join('|')+')(?= uhr| bis |[ ,.!?])(?! (?:tage|wochen|leute|personen|stunden))','gi'),(a,p,w)=>p+' '+WORDS[w.toLowerCase()]);
 const later=/(nachmittags?|abends?)(?![a-zäöü])/i.test(text);
 const clock=(h,min)=>{h=+h;if(later&&h<12)h+=12;return h<24&&+(min||0)<60?pad(h)+':'+pad(min||0):''};
 const iso=(y,mo,d,given)=>{let r=`${y}-${pad(mo)}-${pad(d)}`;if(!given&&r<today)r=`${y+1}-${pad(mo)}-${pad(d)}`;return r};
 // Datum
 if(m=text.match(/\b(?:am |den )?(\d{1,2})\.\s?(\d{1,2})\.(\d{4}|\d{2})?(?!\d)(?! ?uhr)/i)){if(+m[2]>=1&&+m[2]<=12&&+m[1]>=1&&+m[1]<=31){out.date=iso(m[3]?(m[3].length===2?2000+ +m[3]:+m[3]):+today.slice(0,4),+m[2],+m[1],m[3]);cut(m[0])}}
 if(!out.date&&(m=text.match(new RegExp('\\b(?:am |den )?(\\d{1,2})\\.? ?('+MONTHS.join('|')+')(?: (\\d{4}))?','i')))){out.date=iso(m[3]?+m[3]:+today.slice(0,4),MONTHS.indexOf(m[2].toLowerCase())+1,+m[1],m[3]);cut(m[0])}
 if(!out.date&&(m=text.match(/(?<![a-zäöüß])übermorgen\b/i))){out.date=addDays(today,2);cut(m[0])}
 if(!out.date&&(m=text.match(/\bin (\d{1,2}|einem|zwei|drei|vier|fünf) (tagen?|wochen?)\b/i))){const n=+m[1]||WORDS[m[1].toLowerCase()]||1;out.date=addDays(today,n*(/woche/i.test(m[2])?7:1));cut(m[0])}
 if(!out.date&&(m=text.match(new RegExp('\\b(?:am |nächsten |nächste woche |kommenden |diesen )?('+DAYS.join('|')+')(?:morgen|mittag|nachmittag|abend)?\\b','i')))){const now=new Date(today+'T12:00:00Z').getUTCDay();out.date=addDays(today,(DAYS.indexOf(m[1].toLowerCase())-now+7)%7||7);cut(m[0])}
 if(!out.date&&(m=text.match(/(?<!guten )\b(heute|morgen)\b( früh| vormittag| mittag| nachmittag| abend)?/i))){out.date=addDays(today,m[1].toLowerCase()==='morgen'?1:0);cut(m[0])}
 // Uhrzeit: Bereich, halb/viertel, einzelne Angabe
 const T='(\\d{1,2})(?:[:.](\\d{2}))?';
 if(m=text.match(new RegExp('\\b(?:von |ab |um )?'+T+'(?: uhr)? ?(?:bis|-|–) ?(?:um )?'+T+'(?: ?uhr)?\\b','i'))){out.time=clock(m[1],m[2]);out.end=clock(m[3],m[4]);cut(m[0])}
 else if(m=text.match(/\b(?:um |gegen |ab )?(halb|viertel vor|viertel nach) (\d{1,2})(?: uhr)?\b/i)){let h=+m[2],min=0;const k=m[1].toLowerCase();if(k==='halb'){h-=1;min=30}else if(k==='viertel vor'){h-=1;min=45}else min=15;if(h>0&&h<8&&!/früh|morgens/i.test(input))h+=12;out.time=clock(h,min);cut(m[0])}
 else if(m=text.match(new RegExp('\\b(?:um |gegen |ab |bis )'+T+'(?: ?uhr)?\\b(?! ?(?:tage|wochen|leute|personen|\\.))','i'))||text.match(new RegExp('\\b'+T+' ?uhr\\b','i'))||text.match(/\b(\d{1,2}):(\d{2})\b/)){out.time=clock(m[1],m[2]);cut(m[0])}
 // Ort: Straße mit Hausnummer, sonst das Ziel hinter „nach/in/bei/zum …“
 const street=text.match(/((?:[A-ZÄÖÜ][\wäöüß-]*[ -])?[A-ZÄÖÜ]?[\wäöüß-]*(?:straße|str\.|strasse|weg|platz|allee|gasse|ring|ufer|damm) ?\d+ ?[a-z]?\b(?:,? \d{5} [A-ZÄÖÜ][\wäöüß-]+(?: am Main)?| in [A-ZÄÖÜ][\wäöüß-]+)?)/i);
 const goal=text.match(/(?:\b[Nn]ach|\b[Ii]n|\b[Ii]ns|\b[Ii]m|\b[Bb]ei|\b[Bb]eim|\b[Zz]um|\b[Zz]ur|\b[Aa]uf dem|\b[Aa]uf den|\b[Aa]n der|\b[Aa]m) (?:(?:der|die|das|den|dem) )?((?:[A-ZÄÖÜ0-9][\wäöüß&'.-]*)(?: (?:am |an der |im |in |de |von |der )?[A-ZÄÖÜ0-9][\wäöüß&'-]*){0,4})/);
 out.place=(street?.[1]||goal?.[1]||'').replace(/[.,!?]+$/,'').trim();
 // Titel: ohne Anrede und Füllwörter
 let t=text.replace(/\b(pass (mal )?auf|hallo|hey|hier|also|jarvis|bitte|mal|trag(e)? (mir |uns )?(bitte )?(ein|den termin)|erinner(e)? mich( daran)?|termin eintragen|neuer termin)\b,?/gi,' ')
  .replace(/^[\s,.:;!-]*(dass |und |ich (will|möchte|muss|habe?) |wir (wollen|möchten|müssen|haben|werden|fahren|gehen) )+/i,m2=>/fahren/i.test(m2)?'Fahrt ':/gehen/i.test(m2)?'':'' )
  .replace(/^\s*noch /i,'').replace(/\s+([,.!?])/g,'$1').replace(/\s+/g,' ').replace(/^[\s,.:;!-]+|[\s,.:;!-]+$/g,'').replace(/ (fahren|gehen)$/i,(a,v)=>/^Fahrt\b/.test(text)?'':a);
 if(/\bfahren\b/i.test(input)&&out.place)t='Fahrt: '+out.place;
 t=t.replace(/ eintragen$/i,'');
 out.title=(t?t[0].toUpperCase()+t.slice(1):'').slice(0,70);
 return out;
}
