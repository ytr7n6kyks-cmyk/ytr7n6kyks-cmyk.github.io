import {validate} from './core.js';
import {mergeRemote,buildRemote} from './merge.js';
import {hasToken,loadRemote,saveRemote,saveReadable,ensureInbox,driveConfig} from './drive.js';
let db,channel,running=false;
export async function openStore(owner){
 db?.close();channel?.close();
 db=await new Promise((res,rej)=>{const q=indexedDB.open('foodvault-v1-'+owner,1);q.onupgradeneeded=()=>q.result.createObjectStore('state');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});
 if('BroadcastChannel' in window){channel=new BroadcastChannel('foodvault-'+owner);channel.onmessage=()=>window.dispatchEvent(new Event('vaultchange'));}
 return read();
}
const empty=()=>({records:[],history:[],queue:[],conflicts:{},cursor:0,recent:[],lastSync:null,handled:[]});
export function read(){return new Promise((res,rej)=>{const q=db.transaction('state').objectStore('state').get('vault');q.onsuccess=()=>res({...empty(),...q.result});q.onerror=()=>rej(q.error);});}
export function transaction(fn){return new Promise((res,rej)=>{const t=db.transaction('state','readwrite'),st=t.objectStore('state'),q=st.get('vault');let value;
 q.onsuccess=()=>{try{const s={...empty(),...q.result};value=fn(s);st.put(s,'vault');}catch(e){rej(e);t.abort();}};
 t.oncomplete=()=>{channel?.postMessage('changed');window.dispatchEvent(new Event('vaultchange'));res(value);};t.onerror=()=>rej(t.error);});}
export async function save(record,expectedVersion){validate(record);await transaction(s=>{const old=s.records.find(x=>x.id===record.id);if((old?.version||0)!==expectedVersion)throw Error('Der Eintrag wurde zwischenzeitlich geändert. Bitte erneut öffnen.');if(s.conflicts[record.id])throw Error('Bitte zuerst den Konflikt bei diesem Eintrag lösen.');if(old)s.history.push(old);s.records=s.records.filter(x=>x.id!==record.id);s.records.unshift(record);s.queue.push({op:crypto.randomUUID(),baseVersion:expectedVersion,record});});}
export async function resolveConflict(id,mode){await transaction(s=>{const local=s.records.find(r=>r.id===id),cloud=s.conflicts[id];if(!local||!cloud)throw Error('Konflikt nicht mehr vorhanden.');s.history.push({...local,recovery:true});s.queue=s.queue.filter(q=>q.record.id!==id);s.records=s.records.filter(r=>r.id!==id);s.records.unshift(cloud);delete s.conflicts[id];if(mode==='both'){const now=new Date().toISOString(),copy={...local,id:crypto.randomUUID(),name:local.name+' (Kopie von diesem Gerät)',version:1,createdAt:now,updatedAt:now};s.records.unshift(copy);s.queue.push({op:crypto.randomUUID(),baseVersion:0,record:copy});}if(mode==='local'){const next={...local,version:cloud.version+1,updatedAt:new Date().toISOString()};s.history.push(cloud);s.records=s.records.filter(r=>r.id!==id);s.records.unshift(next);s.queue.push({op:crypto.randomUUID(),baseVersion:cloud.version,record:next});}});}
async function exclusive(fn){return navigator.locks?navigator.locks.request('foodvault-sync',{ifAvailable:true},lock=>lock?fn():undefined):fn();}
/** Holen, zusammenführen, bei Bedarf zurückschreiben. */
export async function sync(notify=()=>{}){
 if(running||!driveConfig().connected)return;
 if(!navigator.onLine){notify('offline');return;}
 if(!hasToken()){notify('login');return;}
 running=true;
 try{await exclusive(async()=>{
  notify('running');
  for(let attempt=0;attempt<4;attempt++){
   const before=await read(),remote=await loadRemote();
   let upload=!remote.data;
   if(remote.data&&(remote.revision!==before.remoteRevision||before.queue.length))upload=await transaction(s=>mergeRemote(s,remote.data));
   const s=await read(),ops=new Set(s.queue.filter(q=>!s.conflicts[q.record.id]).map(q=>q.op));
   let revision=remote.revision;
   if(upload||ops.size){revision=await saveRemote(buildRemote(s),remote.revision);if(revision===null)continue;}
   await transaction(v=>{v.queue=v.queue.filter(q=>!ops.has(q.op));v.remoteRevision=revision;v.lastSync=new Date().toISOString();});
   await saveReadable((await read()).records);await ensureInbox();
   notify('ok');return;
  }
  throw Error('Gerade ändert ein anderes Gerät die Daten. Bitte gleich noch einmal abgleichen.');
 });}catch(e){notify(e.code==='login'?'login':'error',e.message||'Verbindung unterbrochen.');}
 finally{running=false;}
}
