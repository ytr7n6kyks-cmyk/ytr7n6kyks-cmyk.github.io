// Immer zuerst aus dem Netz, ohne Netz aus dem Speicher. Google-Daten werden hier nie abgelegt.
const CACHE='fitness-app-2.0.1',SHELL=['./','./app.js?v=2.0.1','./google.js?v=2.0.1','./lift.js?v=2.0.1','./style.css?v=2.0.1','./manifest.webmanifest','./icon-180.png','./icon-192.png'];
const root=new URL('./',self.location).href;
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(p=>new Request(p,{cache:'reload'})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('fitness-app-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(root)||e.request.url.includes('version.json'))return;
  const page=e.request.mode==='navigate';
  e.respondWith(fetch(e.request).catch(async()=>await(await caches.open(CACHE)).match(page?'./':e.request)||Response.error()));
});
