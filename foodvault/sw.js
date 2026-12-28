// Hält ausschließlich die App-Dateien offline bereit. Persönliche Daten liegen in IndexedDB, nie im Cache.
const CACHE='foodvault-app-3.0.0',OCR='foodvault-ocr-1';
const SHELL=['./','./index.html','./startup.js','./style.css','./app.js','./next.js','./recipe-options.js','./core.js','./search.js','./usability.js','./barcode.js','./categories.js','./meal-entry.js','./store.js','./merge.js','./drive.js','./share.js','./dialog.js','./photo-reader.js','./photo-crop.js','./ocr.js','./ocr-parser.js','./ocr-layout.js','./manifest.webmanifest','./icon.svg','./emblem.svg','./icon-180.png','./icon-192.png','./icon-512.png','./anleitung.html'];
const root=new URL('./',self.location).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(p=>new Request(p,{cache:'reload'}))))));
self.addEventListener('message',e=>{if(e.data?.type==='ACTIVATE_UPDATE')self.skipWaiting();});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('foodvault-')&&k!==CACHE&&k!==OCR).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);if(e.request.method!=='GET'||!url.href.startsWith(root))return;
 // Texterkennung (rund 6 MB) wird erst beim ersten Foto geladen und danach offline behalten.
 if(url.href.startsWith(root+'ocr/')){e.respondWith(caches.open(OCR).then(async c=>{const hit=await c.match(e.request);if(hit)return hit;const r=await fetch(e.request);if(r.ok)await c.put(e.request,r.clone());return r;}));return;}
 url.search='';url.hash='';
 e.respondWith(caches.open(CACHE).then(c=>c.match(url.href)).then(hit=>hit||fetch(e.request)));
});
