// Google direkt aus dem Browser. Kein eigener Server, kein Geheimnis und keine persönlichen Daten im Code.
// Die Client-ID ist öffentlich (sie steht in jeder Anmelde-Adresse).
const CLIENT_ID='681328334017-0pbv6v2mmdhrdonuj8il89l2edjcc0an.apps.googleusercontent.com';
const G='https://www.googleapis.com/auth/';
export const SCOPES=['drive.readonly','drive.file','calendar','gmail.modify','spreadsheets.readonly'].map(s=>G+s);
const DRIVE='https://www.googleapis.com/drive/v3',UPLOAD='https://www.googleapis.com/upload/drive/v3';
const CAL='https://www.googleapis.com/calendar/v3',GMAIL='https://gmail.googleapis.com/gmail/v1/users/me',SHEETS='https://sheets.googleapis.com/v4/spreadsheets';
const TOKEN='jarvis-token',PENDING='jarvis-pending',HINT='jarvis-hint';
const get=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
const put=(k,v)=>v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));
export const redirectUri=()=>new URL('./',location.href).href.split(/[?#]/)[0];
export const hasToken=()=>{const t=get(TOKEN);return !!t&&t.expires>Date.now()+30000};
export const wasConnected=()=>!!get(HINT);
export function login(){
 const state=crypto.randomUUID();put(PENDING,{state,at:Date.now()});const p=new URLSearchParams({client_id:CLIENT_ID,redirect_uri:redirectUri(),response_type:'token',scope:SCOPES.join(' '),state});
 const h=get(HINT);if(h?.email)p.set('login_hint',h.email);location.assign('https://accounts.google.com/o/oauth2/v2/auth?'+p);
}
export function handleRedirect(){
 const hash=new URLSearchParams(location.hash.slice(1));if(!hash.has('state'))return null;
 const pending=get(PENDING);put(PENDING,null);history.replaceState(null,'',redirectUri());
 if(!pending||pending.state!==hash.get('state')||Date.now()-pending.at>15*60000)throw Error('Die Anmeldung konnte nicht zugeordnet werden. Bitte erneut verbinden.');
 if(hash.get('error'))throw Error('Google-Anmeldung abgebrochen ('+hash.get('error')+').');
 put(TOKEN,{value:hash.get('access_token'),expires:Date.now()+Number(hash.get('expires_in')||3600)*1000});
 put(HINT,{...get(HINT),scope:hash.get('scope')||''});return 'ok';
}
export const missingScopes=()=>{const s=(get(HINT)?.scope||'').split(' ');return SCOPES.filter(x=>!s.includes(x)).map(x=>x.slice(G.length))};
export function logout(){put(TOKEN,null);put(HINT,null)}
export function fail(message,code){const e=Error(message);e.code=code;return e}
async function call(url,options={}){
 const token=get(TOKEN);if(!token||!hasToken())throw fail('Bitte neu bei Google anmelden.','login');
 const r=await fetch(url,{...options,cache:'no-store',headers:{...options.headers,Authorization:'Bearer '+token.value},signal:AbortSignal.timeout(45000)});
 if(r.status===401){put(TOKEN,null);throw fail('Bitte neu bei Google anmelden.','login')}
 if(!r.ok){let m='';try{m=(await r.json()).error?.message||''}catch{}
  if(/has not been used|is disabled/i.test(m))throw fail('Diese Google-Schnittstelle ist im Google-Projekt noch nicht eingeschaltet.','setup');
  throw fail('Google meldet Fehler '+r.status+(m?': '+m.slice(0,140):''),'api')}
 return r;
}
const json=async(u,o)=>{const r=await call(u,o);return r.status===204?null:r.json()};
const send=(u,body,method='POST')=>json(u,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const q=o=>'?'+new URLSearchParams(o);
export async function rememberAccount(){const c=await json(CAL+'/calendars/primary');put(HINT,{...get(HINT),email:c.id})}

/* Kalender */
export const calendars=async()=>(await json(CAL+'/users/me/calendarList'+q({maxResults:'100'}))).items||[];
export const events=async(cal,from,to)=>(await json(CAL+'/calendars/'+encodeURIComponent(cal)+'/events'+q({timeMin:from,timeMax:to,singleEvents:'true',orderBy:'startTime',maxResults:'250',timeZone:'Europe/Berlin'}))).items||[];
export const addEvent=(cal,body)=>send(CAL+'/calendars/'+encodeURIComponent(cal)+'/events',body);

/* Gmail */
export async function mails(){
 const list=await json(GMAIL+'/messages'+q({q:'in:inbox newer_than:2d -category:promotions -category:social',maxResults:'15'}));
 return Promise.all((list.messages||[]).map(async m=>{const d=await json(GMAIL+'/messages/'+m.id+'?format=metadata&metadataHeaders=From&metadataHeaders=Subject');
  const h=n=>d.payload?.headers?.find(x=>x.name===n)?.value||'';return {id:d.id,thread:d.threadId,from:h('From').replace(/<.*>/,'').replace(/"/g,'').trim()||h('From'),subject:h('Subject')||'(ohne Betreff)',unread:(d.labelIds||[]).includes('UNREAD'),important:(d.labelIds||[]).some(l=>l==='IMPORTANT'||l==='STARRED')}}));
}
export const searchMails=async(query,max)=>(await json(GMAIL+'/messages'+q({q:query,maxResults:String(max)}))).messages||[];
export const message=(id,format)=>json(GMAIL+'/messages/'+id+'?format='+format+(format==='metadata'?'&metadataHeaders=From&metadataHeaders=Subject':''));
export const trashMail=thread=>send(GMAIL+'/threads/'+thread+'/trash',{});

/* Tabellen */
export const sheet=async(id,range)=>((await json(SHEETS+'/'+id+'/values/'+encodeURIComponent(range))).values||[]).filter(r=>r.length&&r[0]);
export const sheetRows=async(id,title)=>(await json(SHEETS+'/'+id+'?fields=sheets.properties')).sheets.find(s=>s.properties.title===title)?.properties.gridProperties.rowCount;

/* Drive */
const esc=s=>String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'");
export const findFiles=async(where,extra={})=>(await json(DRIVE+'/files'+q({q:where+' and trashed=false',fields:'files(id,name,createdTime,modifiedTime,appProperties,webViewLink)',pageSize:'50',...extra}))).files||[];
export const ownFileByName=async name=>(await findFiles(`name='${esc(name)}' and 'me' in owners`,{orderBy:'modifiedTime desc'}))[0];
export const readBlob=async f=>(await call(DRIVE+'/files/'+f+'?alt=media')).blob();
export const readText=async f=>(await call(DRIVE+'/files/'+f+'?alt=media')).text();
export const exportText=async f=>(await call(DRIVE+'/files/'+f+'/export?mimeType=text/plain')).text();
const appFile=async(role,parent)=>(await findFiles(`appProperties has { key='jarvis' and value='${role}' }`+(parent?` and '${parent}' in parents`:''),{orderBy:'createdTime'}))[0];
let folderPromise;
export function folder(){return folderPromise??=(async()=>(await appFile('folder'))?.id??(await send(DRIVE+'/files',{name:'JARVIS App',mimeType:'application/vnd.google-apps.folder',appProperties:{jarvis:'folder'}})).id)().catch(e=>{folderPromise=null;throw e})}
/** Neue Datei mit Inhalt. asDoc=true ergibt ein Google-Dokument, das Claude und ChatGPT lesen können. */
export async function createFile({name,content,type='text/plain',asDoc=false,role}){
 const meta={name,parents:[await folder()],...(asDoc?{mimeType:'application/vnd.google-apps.document'}:{}),...(role?{appProperties:{jarvis:role}}:{})};
 const b='jarvis'+crypto.randomUUID(),body=new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${type}\r\n\r\n`,content,`\r\n--${b}--`]);
 return json(UPLOAD+'/files?uploadType=multipart&fields=id,name,webViewLink',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body});
}
export async function loadState(){const f=await appFile('state');if(!f)return {id:null,data:{done:{}}};return {id:f.id,data:JSON.parse(await readText(f.id))}}
export async function setDone(task,value){
 const s=await loadState();s.data.done??={};if(value)s.data.done[task]=new Date().toISOString();else delete s.data.done[task];const body=JSON.stringify(s.data);
 if(s.id)await json(UPLOAD+'/files/'+s.id+'?uploadType=media',{method:'PATCH',headers:{'Content-Type':'application/json'},body});else await createFile({name:'JARVIS-App-Stand.json',content:body,type:'application/json',role:'state'});
 return s.data;
}
export async function setNews(key,item){
 const s=await loadState();s.data.done??={};s.data.news??={};if(item)s.data.news[key]=item;else delete s.data.news[key];const body=JSON.stringify(s.data);
 if(s.id)await json(UPLOAD+'/files/'+s.id+'?uploadType=media',{method:'PATCH',headers:{'Content-Type':'application/json'},body});else await createFile({name:'JARVIS-App-Stand.json',content:body,type:'application/json',role:'state'});
 return s.data;
}
/** Stand in Drive ändern (Lieferungen, Archiv). Liest immer frisch, damit nichts überschrieben wird. */
export async function editState(change){
 const s=await loadState();s.data.done??={};change(s.data);const body=JSON.stringify(s.data);
 if(s.id)await json(UPLOAD+'/files/'+s.id+'?uploadType=media',{method:'PATCH',headers:{'Content-Type':'application/json'},body});else await createFile({name:'JARVIS-App-Stand.json',content:body,type:'application/json',role:'state'});
 return s.data;
}
