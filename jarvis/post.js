// Post: Lieferungen aus den Versandmails ablesen und das Postfach bereinigen. Alles läuft im Browser, nichts geht an Dritte.
import * as g from './google.js?v=2.6';

const INVOICE=/rechnung|invoice|beleg|quittung|steuer|mahnung|vertrag/i;
const SHIP='subject:(Versand OR versendet OR versandt OR verschickt OR Sendung OR Paket OR Lieferung OR Zustellung OR zugestellt OR unterwegs OR Bestellung OR shipped OR delivered)';
const CARRIERS={DHL:n=>'https://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode='+n,DPD:n=>'https://tracking.dpd.de/status/de_DE/parcel/'+n,
 Hermes:n=>'https://www.myhermes.de/empfangen/sendungsverfolgung/sendungsinformation#'+n,GLS:n=>'https://gls-group.com/DE/de/paketverfolgung?match='+n,UPS:n=>'https://www.ups.com/track?loc=de_DE&tracknum='+n};
export const carrierNames=Object.keys(CARRIERS);
export const trackUrl=(carrier,num)=>num&&CARRIERS[carrier]?CARRIERS[carrier](encodeURIComponent(num)):null;
export const STEPS=['Bestellt','Versendet','In Zustellung','Zugestellt'];

export function trackingNumber(text){
 const fixed=text.match(/\b1Z[0-9A-Z]{16}\b|\bJJD\d{14,22}\b|\b00340\d{15}\b/);if(fixed)return fixed[0];
 const hit=text.match(/[?&](?:piececode|idc|tracknum|trackingnumber|parcelno|parcelnumber|trackingid)=([A-Z0-9]{10,30})/i)
  ||text.match(/(?:sendungs(?:verfolgungs)?nummer|paket(?:schein)?nummer|tracking[- ]?(?:nummer|number|id|code)|sendungs-?id)[^A-Z0-9]{0,20}(?:lautet[^A-Z0-9]{0,5})?([A-Z0-9]{10,30})/i);
 return hit&&(hit[1].match(/\d/g)||[]).length>=8?hit[1].toUpperCase():null;
}
export function carrierOf(num,from,text){
 if(/^1Z/.test(num||''))return 'UPS';if(/^(JJD|00340)/.test(num||''))return 'DHL';
 for(const hay of [from,text])for(const [name,re] of [['DHL',/\bdhl\b|deutsche post/i],['DPD',/\bdpd\b/i],['Hermes',/hermes/i],['GLS',/\bgls\b/i],['UPS',/\bups\b/i]])if(re.test(hay))return name;
 return null;
}
export function stepOf(s){
 if(/nicht zugestellt|zustellung nicht möglich/i.test(s))return 3;
 if(/wurde .{0,30}(zugestellt|geliefert|abgegeben)|erfolgreich zugestellt|\bzugestellt:|ist angekommen|\bdelivered\b/i.test(s))return 4;
 if(/in (der )?zustellung|wird heute|heute .{0,30}(zugestellt|geliefert)|out for delivery|abholbereit|zur abholung|liegt .{0,30}bereit/i.test(s))return 3;
 if(/wird .{0,40}(zugestellt|geliefert)|kommt (morgen|am |bald)/i.test(s))return 2;
 if(/zugestellt|geliefert:/i.test(s))return 4;
 if(/versendet|versandt|verschickt|unterwegs|auf dem weg|shipped|versandbestätigung|sendung|\bpaket\b/i.test(s))return 2;
 if(/bestell|\border\b/i.test(s))return 1;
 return 0;
}
/** Mails zu Sendungen zusammenfassen: gleiche Sendungsnummer oder Bestellnummer = ein Paket. */
export function groupParcels(mails){
 const list=[];
 for(const m of [...mails].sort((a,b)=>a.date-b.date)){
  if(INVOICE.test(m.subject))continue;
  const text=m.subject+' '+m.text,num=trackingNumber(text),order=text.match(/\b\d{3}-\d{7}-\d{7}\b/)?.[0]||null;
  let step=stepOf(m.subject)||stepOf(m.snippet);if(num&&step<2)step=2;
  if(!step||(step===1&&!order))continue;
  let p=list.find(x=>(num&&x.num===num)||(order&&x.order===order&&(!num||!x.num))||x.thread===m.thread);
  if(!p)list.push(p={key:num||order||m.thread,step:0});
  p.num=num||p.num;p.order=order||p.order;p.key=p.key||num;p.step=Math.max(p.step,step);p.thread=m.thread;p.date=m.date;p.subject=m.subject;p.shop=p.shop||m.from;
  p.carrier=carrierOf(p.num,m.from,text)||p.carrier;
 }
 return list;
}
const sender=v=>v.replace(/<.*>/,'').replace(/"/g,'').trim()||v;
const header=(d,n)=>d.payload?.headers?.find(x=>x.name.toLowerCase()===n)?.value||'';
function bodyText(part){
 if(!part)return '';const data=part.body?.data;let own='';
 if(data&&/^text\//.test(part.mimeType||'')){const bin=atob(data.replace(/-/g,'+').replace(/_/g,'/'));own=new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0)))}
 if(part.mimeType==='text/html')own=(own.match(/href="[^"]+"/g)||[]).join(' ').replace(/&amp;/g,'&')+' '+own.replace(/<(style|script)[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ');
 return own+' '+(part.parts||[]).map(bodyText).join(' ');
}
export async function loadParcels(){
 const found=await g.searchMails('newer_than:21d in:anywhere -in:spam -category:promotions '+SHIP,40);
 const full=await Promise.all(found.map(async m=>{const d=await g.message(m.id,'full');return {thread:d.threadId,date:+d.internalDate,from:sender(header(d,'from')),subject:header(d,'subject'),snippet:d.snippet||'',text:bodyText(d.payload).slice(0,60000)}}));
 return groupParcels(full);
}

/** Vorschläge zum Aufräumen. Rechnungen, Steuerliches, Markiertes und Wichtiges bleiben außen vor. */
export async function findJunk(){
 const sets=[['Werbung & Netzwerke','in:inbox {category:promotions category:social} -is:starred -is:important'],['Alte Versandmeldungen','in:inbox older_than:5d -is:starred -is:important '+SHIP.replace(' OR Bestellung','')]];
 const seen=new Set(),out=[];
 for(const [group,query] of sets){
  const found=(await g.searchMails(query,60)).filter(m=>!seen.has(m.threadId)&&seen.add(m.threadId));
  const items=await Promise.all(found.map(async m=>{const d=await g.message(m.id,'metadata');return {thread:d.threadId,from:sender(header(d,'from')),subject:header(d,'subject')||'(ohne Betreff)'}}));
  out.push([group,items.filter(x=>!INVOICE.test(x.subject))]);
 }
 return out;
}
