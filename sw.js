// Кэш: программа открывается сразу из памяти телефона, новая версия скачивается в фоне (данные хранит Firebase). Кнопка «Новая версия» — только если текст программы реально изменился
const C='sps-v5';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.json','icon-192.png','icon-512.png','icon-maskable-512.png']).catch(()=>{})))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 const html=e.request.mode==='navigate'||/\/$|index\.html$/.test(u.pathname);
 if(!html){e.respondWith(caches.match(e.request).then(c=>c||fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(x=>x.put(e.request,cp));return r})));return}
 const key=new Request(u.origin+u.pathname);
 const net=fetch(e.request,{cache:'no-cache'}).then(async r=>{if(r&&r.ok){const c=await caches.open(C),old=await c.match(key);let diff=false;try{if(old){const [a,b]=await Promise.all([old.clone().text(),r.clone().text()]);diff=a!==b}}catch(_){}await c.put(key,r.clone());
   if(diff){const cl=await self.clients.matchAll({type:'window'});cl.forEach(x=>x.postMessage({spsUpd:1}))}}return r});
 e.respondWith(caches.match(key).then(c=>{if(c){e.waitUntil(net.catch(()=>{}));return c}return net.catch(()=>caches.match('index.html'))}))});
