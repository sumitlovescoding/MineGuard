const cacheName='mineguard-VERSION'
const assets=/*FILES*/[]
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 await cache.addAll(assets)
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('mineguard-')&&key!==cacheName)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(url.origin!==location.origin||req.method!=='GET')return
 const key=req.mode==='navigate'?'/index.html':url.pathname
 if(assets.includes(key))event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(key))||fetch(req)))
})
