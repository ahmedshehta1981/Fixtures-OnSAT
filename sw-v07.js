const CACHE='fixtures-onsat-static-v8';
const PREFIX='fixtures-onsat-static-';
const ASSETS=['./index.html','./app-v07.js','./manifest.webmanifest','./icons/icon.svg','./catalog-fallback.json'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(ASSETS);
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(url.origin!==location.origin||request.method!=='GET')return;
 const path=url.pathname;
 const isAppShell=request.mode==='navigate'||
  path.endsWith('/index.html')||
  path.endsWith('/app-v07.js')||
  path.endsWith('/manifest.webmanifest')||
  path.endsWith('/catalog-fallback.json');
 if(isAppShell){
  event.respondWith(fetch(request,{cache:'no-store'}).then(response=>{
   if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}
   return response;
  }).catch(async()=>{
   const cached=await caches.match(request);
   return cached||caches.match('./index.html');
  }));
 }else{
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
   if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}
   return response;
  })));
 }
});
