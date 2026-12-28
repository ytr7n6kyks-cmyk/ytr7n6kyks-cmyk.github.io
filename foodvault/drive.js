// Google Drive direkt aus dem Browser. Kein eigener Server, kein Geheimnis im Code.
// Berechtigung "drive.file": FoodVault sieht ausschließlich Dateien, die es selbst angelegt hat.
import {readableText,inboxTemplate} from './share.js';
const SCOPE='https://www.googleapis.com/auth/drive.file';
const API='https://www.googleapis.com/drive/v3',UPLOAD='https://www.googleapis.com/upload/drive/v3';
const CONFIG='foodvault-drive',TOKEN='foodvault-drive-token',PENDING='foodvault-drive-pending';
const FOLDER='application/vnd.google-apps.folder',DOC='application/vnd.google-apps.document';
export const FILES={folder:'FoodVault',data:'FoodVault-Daten.json',readable:'FoodVault Nährwerte',inbox:'FoodVault Vorschläge'};
const get=k=>{try{return JSON.parse(localStorage.getItem(k)||'null');}catch{return null;}};
const put=(k,v)=>v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));
// Öffentliche Kennung dieser Installation (kein Geheimnis). Gilt nur für die unten genannte Adresse; andere Kopien brauchen eine eigene.
const DEFAULTS={'https://ytr7n6kyks-cmyk.github.io/foodvault/':'681328334017-0pbv6v2mmdhrdonuj8il89l2edjcc0an.apps.googleusercontent.com'};
export const builtInClientId=()=>DEFAULTS[redirectUri()]||null;
export const driveConfig=()=>{const c=get(CONFIG)||{};return c.clientId||!globalThis.location||!builtInClientId()?c:{clientId:builtInClientId(),...c};};
const update=patch=>put(CONFIG,{...driveConfig(),...patch});
export const redirectUri=()=>new URL('./',location.href).href.split(/[?#]/)[0];
export const hasToken=()=>{const t=get(TOKEN);return !!t&&t.expires>Date.now()+30000;};
export const folderLink=()=>driveConfig().folder?'https://drive.google.com/drive/folders/'+driveConfig().folder:null;
export const inboxLink=()=>driveConfig().inbox?'https://docs.google.com/document/d/'+driveConfig().inbox+'/edit':null;
export const validClientId=id=>/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(id);
export function setClientId(id){id=id.trim();if(!validClientId(id))throw Error('Das ist keine gültige Client-ID. Sie endet auf .apps.googleusercontent.com.');update({clientId:id});}

export function authUrl(config,state,redirect,silent){
 const p=new URLSearchParams({client_id:config.clientId,redirect_uri:redirect,response_type:'token',scope:SCOPE,state});
 if(silent)p.set('prompt','none');if(config.email)p.set('login_hint',config.email);
 return 'https://accounts.google.com/o/oauth2/v2/auth?'+p;
}
export function login(silent=false){
 const config=driveConfig();if(!config.clientId)throw Error('Bitte zuerst die Google-Client-ID eintragen.');
 const state=crypto.randomUUID();put(PENDING,{state,silent,at:Date.now()});location.assign(authUrl(config,state,redirectUri(),silent));
}
/** Nach der Rückkehr von Google. Rückgabe: 'ok', 'retry', null oder wirft einen verständlichen Fehler. */
export function handleRedirect(){
 const hash=new URLSearchParams(location.hash.slice(1));if(!hash.has('state')||!hash.has('access_token')&&!hash.has('error'))return null;
 const pending=get(PENDING);put(PENDING,null);history.replaceState(null,'',redirectUri());
 if(!pending||pending.state!==hash.get('state')||Date.now()-pending.at>15*60000)throw Error('Die Google-Anmeldung konnte nicht zugeordnet werden. Bitte erneut verbinden.');
 const error=hash.get('error');
 if(error){if(pending.silent)return 'retry';throw Error(error==='access_denied'?'Die Verbindung wurde bei Google abgebrochen.':'Google-Anmeldung fehlgeschlagen ('+error+').');}
 if(hash.has('scope')&&!hash.get('scope').split(' ').includes(SCOPE))throw Error('Bitte bei Google den Haken für den Zugriff auf die FoodVault-Dateien setzen.');
 put(TOKEN,{value:hash.get('access_token'),expires:Date.now()+Number(hash.get('expires_in')||3600)*1000});update({connected:true});return 'ok';
}
/** Trennt nur dieses Gerät. Dateien in Drive bleiben unverändert. */
export function disconnect(){put(TOKEN,null);const {clientId}=driveConfig();put(CONFIG,clientId?{clientId}:null);}

function fail(message,code){const e=Error(message);e.code=code;return e;}
async function call(url,options={}){
 const token=get(TOKEN);if(!token)throw fail('Bitte bei Google anmelden.','login');
 const r=await fetch(url,{...options,cache:'no-store',headers:{...options.headers,Authorization:'Bearer '+token.value},signal:AbortSignal.timeout(45000)});
 if(r.status===401){put(TOKEN,null);throw fail('Bitte bei Google anmelden.','login');}
 if(r.status===404)throw fail('Datei nicht gefunden.','missing');
 if(!r.ok){let reason='';try{const b=await r.json();reason=b.error?.errors?.[0]?.reason||b.error?.status||'';}catch{}
  if(/accessNotConfigured|SERVICE_DISABLED/.test(reason))throw fail('Die Google Drive API ist im Google-Projekt noch nicht aktiviert.','setup');
  if(/storageQuotaExceeded/.test(reason))throw fail('Dein Google-Speicher ist voll.','quota');
  if(r.status===429||/rateLimit/i.test(reason))throw fail('Google bremst gerade. Bitte in einer Minute erneut versuchen.','rate');
  throw fail('Google Drive antwortet mit Fehler '+r.status+(reason?' ('+reason+')':'')+'.','api');}
 return r;
}
const json=async(url,options)=>(await call(url,options)).json();
const post=(url,body,method='POST')=>json(url,{method,headers:{'Content-Type':'application/json; charset=UTF-8'},body:JSON.stringify(body)});
async function checkAccount(){
 const {user}=await json(API+'/about?fields=user(emailAddress,permissionId)'),config=driveConfig();
 if(config.account&&config.account!==user.permissionId)throw fail('Du bist mit einem anderen Google-Konto angemeldet als bisher ('+config.email+'). Bitte das bisherige Konto wählen oder die Verbindung in den Einstellungen trennen.','account');
 update({account:user.permissionId,email:user.emailAddress});
}
async function find(role,parent){
 const q=[`appProperties has { key='foodvault' and value='${role}' }`,'trashed=false',...(parent?[`'${parent}' in parents`]:[])].join(' and ');
 return (await json(API+'/files?'+new URLSearchParams({q,orderBy:'createdTime',pageSize:'1',fields:'files(id)'}))).files[0]?.id;
}
async function alive(id){try{return !(await json(API+'/files/'+id+'?fields=trashed')).trashed;}catch(e){if(e.code==='missing')return false;throw e;}}
let verified=false;
async function ensureFolder(){
 const config=driveConfig();if(config.folder&&verified)return config.folder;
 await checkAccount();
 let id=config.folder&&await alive(config.folder)?config.folder:await find('folder');
 id??=(await post(API+'/files?fields=id',{name:FILES.folder,mimeType:FOLDER,appProperties:{foodvault:'folder'}})).id;
 if(id!==config.folder)update({folder:id,data:null,readable:null,inbox:null,readableHash:null});
 verified=true;return id;
}
async function ensureFile(role,mimeType,initial){
 const folder=await ensureFolder(),config=driveConfig();if(config[role])return config[role];
 let id=await find(role,folder);
 if(!id){id=(await post(API+'/files?fields=id',{name:FILES[role],mimeType,parents:[folder],appProperties:{foodvault:role}})).id;if(initial)await upload(id,initial,'text/plain');}
 update({[role]:id});return id;
}
/** Bis 4 MB direkt, darüber fortsetzbar – so wie Google es vorsieht. */
async function upload(id,body,type){
 const blob=new Blob([body],{type}),fields='fields=id,headRevisionId';
 if(blob.size<4e6)return json(`${UPLOAD}/files/${id}?uploadType=media&${fields}`,{method:'PATCH',headers:{'Content-Type':type},body:blob});
 const start=await call(`${UPLOAD}/files/${id}?uploadType=resumable&${fields}`,{method:'PATCH',headers:{'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':type},body:'{}'});
 return json(start.headers.get('Location'),{method:'PUT',headers:{'Content-Type':type},body:blob});
}
const head=async id=>{const f=await json(API+'/files/'+id+'?fields=headRevisionId,size,trashed');if(f.trashed)throw fail('Papierkorb','missing');return f;};
async function forgetIfMissing(role,fn){try{return await fn();}catch(e){if(e.code!=='missing')throw e;update({[role]:null});verified=false;return fn();}}
export const loadRemote=()=>forgetIfMissing('data',async()=>{
 const id=await ensureFile('data','application/json'),f=await head(id);
 if(!Number(f.size))return {data:null,revision:f.headRevisionId??null};
 const text=await (await call(API+'/files/'+id+'?alt=media')).text();
 try{return {data:JSON.parse(text),revision:f.headRevisionId};}catch{throw fail('Die Datendatei in Google Drive ist beschädigt. Es wurde nichts überschrieben. Über „Versionen verwalten“ in Google Drive lässt sich ein früherer Stand holen.','broken');}
});
/** Schreibt nur, wenn die Datei seit dem Lesen unverändert ist. Rückgabe null = bitte neu zusammenführen. */
export async function saveRemote(data,expected){
 const id=await ensureFile('data','application/json');
 if(((await head(id)).headRevisionId??null)!==(expected??null))return null;
 return (await upload(id,JSON.stringify(data),'application/json')).headRevisionId;
}
async function digest(text){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,'0')).join('');}
/** Gut lesbares Google-Dokument für ChatGPT und Claude. Wird nur bei Änderungen neu geschrieben. */
export const saveReadable=records=>forgetIfMissing('readable',async()=>{
 const body=readableText(records),hash=await digest(body),config=driveConfig();
 if(config.readable&&config.readableHash===hash)return;
 const id=await ensureFile('readable',DOC);
 await upload(id,readableText(records,new Date()),'text/plain');update({readableHash:hash});
});
/** Legt das Vorschlagsdokument gleich beim ersten Abgleich an, damit der Chat es findet. */
export const ensureInbox=()=>forgetIfMissing('inbox',()=>ensureFile('inbox',DOC,inboxTemplate));
export const readInbox=()=>forgetIfMissing('inbox',async()=>{const id=await ensureInbox();return (await call(API+'/files/'+id+'/export?mimeType=text/plain')).text();});
