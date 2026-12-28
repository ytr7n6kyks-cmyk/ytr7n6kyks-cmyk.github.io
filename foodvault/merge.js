// Zusammenführen von Gerät und Google Drive. Reine Funktionen, damit sie vollständig testbar sind.
// Regel: Es wird nie still überschrieben. Bei echten Doppeländerungen entsteht ein Konflikt, den der Nutzer löst.
import {validate} from './core.js';
const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v??null);
export const same=(a,b)=>stable(a)===stable(b);
const historyKey=r=>r.id+'|'+r.version+'|'+(r.updatedAt||'')+'|'+(r.recovery?1:0);
export function checkRemote(data){
 if(!data||data.formatVersion!==1||!Array.isArray(data.records)||!Array.isArray(data.history||[]))throw Error('Die Datendatei in Google Drive ist unlesbar. Es wurde nichts überschrieben.');
 const ids=new Set();for(const r of data.records){validate(r);if(ids.has(r.id))throw Error('Die Datendatei in Google Drive enthält doppelte Einträge. Es wurde nichts überschrieben.');ids.add(r.id);}
 return data;
}
/** Führt den Stand aus Drive in den lokalen Zustand ein. Rückgabe: true, wenn danach hochgeladen werden muss. */
export function mergeRemote(s,remote){
 checkRemote(remote);let upload=false;
 const local=new Map(s.records.map(r=>[r.id,r])),remoteIds=new Set(),remoteHistory=remote.history||[];
 const put=r=>{s.records=s.records.filter(x=>x.id!==r.id);s.records.unshift(r);};
 const dequeue=id=>{s.queue=s.queue.filter(q=>q.record.id!==id);};
 for(const r of remote.records){
  remoteIds.add(r.id);const mine=local.get(r.id);
  if(!mine){put(r);continue;}
  if(same(mine,r)){dequeue(r.id);delete s.conflicts[r.id];continue;}
  if(s.conflicts[r.id]){s.conflicts[r.id]=r;continue;}
  // Meine Fassung wurde bereits hochgeladen und danach woanders weiterbearbeitet.
  if(remoteHistory.some(h=>h.id===r.id&&same(h,mine))){s.history.push(mine);dequeue(r.id);put(r);continue;}
  const pending=s.queue.filter(q=>q.record.id===r.id).map(q=>q.baseVersion);
  if(pending.length){if(r.version<=Math.min(...pending))upload=true;else s.conflicts[r.id]=r;}
  else if(r.version>mine.version){s.history.push(mine);put(r);}
  else if(r.version<mine.version)upload=true;
  else s.conflicts[r.id]=r;
 }
 for(const id of local.keys())if(!remoteIds.has(id))upload=true;
 const known=new Set(s.history.map(historyKey)),remoteKnown=new Set(remoteHistory.map(historyKey));
 for(const h of remoteHistory)if(!known.has(historyKey(h))){known.add(historyKey(h));s.history.push(h);}
 if(s.history.some(h=>!remoteKnown.has(historyKey(h))))upload=true;
 s.handled=[...new Set([...(s.handled||[]),...(remote.handledProposals||[])])];
 if(s.handled.some(k=>!(remote.handledProposals||[]).includes(k)))upload=true;
 return upload;
}
/** Inhalt der Datendatei. Einträge mit offenem Konflikt behalten bis zur Entscheidung die Drive-Fassung. */
export function buildRemote(s){
 return {formatVersion:1,app:'FoodVault',savedAt:new Date().toISOString(),hinweis:'Von FoodVault verwaltet. Bitte nicht von Hand ändern.',records:s.records.map(r=>s.conflicts[r.id]||r),history:s.history,handledProposals:s.handled||[]};
}
