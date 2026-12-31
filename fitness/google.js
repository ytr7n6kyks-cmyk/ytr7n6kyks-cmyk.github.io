// Google direkt aus dem Browser. Kein eigener Server und kein Geheimnis im Code.
// Die Client-ID ist öffentlich (sie steht in jeder Anmelde-Adresse). Die Tabelle ist privat: ihre Kennung allein gibt keinen Zugriff.
const CLIENT_ID='681328334017-0pbv6v2mmdhrdonuj8il89l2edjcc0an.apps.googleusercontent.com';
const TABLE='1O3HdZSc_V-7h5JhXaeqwnL_ySQjP0JiUAA9NBsHMS5w';
const NEED='https://www.googleapis.com/auth/spreadsheets',SCOPE='openid email '+NEED;
const API='https://sheets.googleapis.com/v4/spreadsheets/'+TABLE+'/values';
const TOKEN='fitness-token',PENDING='fitness-pending',HINT='fitness-hint',SILENT='fitness-silent';
const get=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
const put=(k,v)=>v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));
export const redirectUri=()=>new URL('./',location.href).href.split(/[?#]/)[0];
export const hasToken=()=>{const t=get(TOKEN);return !!t&&t.expires>Date.now()+30000};
export const wasConnected=()=>!!get(HINT);
/** Höchstens ein automatischer Versuch in 10 Minuten, damit nie eine Schleife entsteht. */
export const maySilent=()=>Date.now()-(get(SILENT)||0)>6e5;
export function login(silent=false,auto=false){
  const state=crypto.randomUUID();put(PENDING,{state,silent,auto,at:Date.now(),view:location.hash});if(auto)put(SILENT,Date.now());
  const p=new URLSearchParams({client_id:CLIENT_ID,redirect_uri:redirectUri(),response_type:'token',scope:SCOPE,state});
  if(silent)p.set('prompt','none');const h=get(HINT);if(h?.email)p.set('login_hint',h.email);
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?'+p);
}
/** Nach der Rückkehr von Google: 'ok', 'retry' (bitte mit Nachfrage anmelden), null oder ein verständlicher Fehler. */
export function handleRedirect(){
  const q=new URLSearchParams(location.hash.slice(1));if(!q.has('state')||!q.has('access_token')&&!q.has('error'))return null;
  const p=get(PENDING);put(PENDING,null);history.replaceState(null,'',redirectUri()+(p?.view||''));
  if(!p||p.state!==q.get('state')||Date.now()-p.at>9e5)throw Error('Die Anmeldung konnte nicht zugeordnet werden. Bitte erneut anmelden.');
  const e=q.get('error');if(e){if(p.silent)return p.auto?null:'retry';throw Error(e==='access_denied'?'Die Anmeldung wurde bei Google abgebrochen.':'Google-Anmeldung fehlgeschlagen ('+e+').')}
  if(q.has('scope')&&!q.get('scope').split(' ').includes(NEED))throw Error('Bitte bei Google den Haken für Google Tabellen setzen.');
  put(TOKEN,{value:q.get('access_token'),expires:Date.now()+Number(q.get('expires_in')||3600)*1000});put(HINT,{...get(HINT)});remember();return 'ok';
}
async function remember(){try{const u=await(await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:'Bearer '+get(TOKEN).value}})).json();if(u.email&&get(HINT))put(HINT,{email:u.email})}catch{}}
export function logout(){for(const k of[TOKEN,HINT,PENDING,SILENT])put(k,null)}
async function call(url,options={}){
  if(!hasToken())throw Error('Bitte neu bei Google anmelden.');
  const r=await fetch(url,{...options,cache:'no-store',headers:{...options.headers,Authorization:'Bearer '+get(TOKEN).value},signal:AbortSignal.timeout(30000)});
  if(r.status===401){put(TOKEN,null);throw Error('Bitte neu bei Google anmelden.')}
  if(r.status===403||r.status===404){let m='';try{m=(await r.json()).error?.message||''}catch{}throw Error(/has not been used|is disabled/i.test(m)?'Die Google-Tabellen-Schnittstelle ist im Google-Projekt nicht eingeschaltet.':'Kein Zugriff auf die Tabelle. Bist du mit dem richtigen Google-Konto angemeldet?')}
  if(r.status===429)throw Error('Google bremst gerade. Bitte in einer Minute erneut versuchen.');
  if(!r.ok)throw Error('Google meldet Fehler '+r.status+'.');
  return r.json();
}
/** Alle Blätter in einem Abruf, damit der Stand zusammenpasst. */
export const read=async ranges=>{const d=await call(API+':batchGet?'+ranges.map(r=>'ranges='+encodeURIComponent(r)).join('&'));if(d.valueRanges?.length!==ranges.length)throw Error('Unerwartete Antwort der Tabelle.');return d.valueRanges.map(v=>(v.values||[]).map(r=>r.map(String)))};
const send=(url,method,range,values)=>call(url+'?valueInputOption=USER_ENTERED',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({majorDimension:'ROWS',values})});
export const append=(range,values)=>send(API+'/'+encodeURIComponent(range)+':append','POST',range,values);
export const update=(range,values)=>send(API+'/'+encodeURIComponent(range),'PUT',range,values);
