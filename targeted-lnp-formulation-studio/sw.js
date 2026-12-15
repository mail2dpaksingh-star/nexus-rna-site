/* Static-only offline cache. Formulation records remain local to the user's browser. */
const CACHE='targeted-lnp-formulation-studio-v11';
const ASSETS=['./','./index.html','./core.js?v=11','./reverse-np.js?v=11','./ui.js?v=11','./reverse-np-ui.js?v=11','./bayesian.js?v=11','./bayesian-ui.js?v=11','./multi-bayesian.js?v=11','./multi-bayesian-ui.js?v=11','./style.css?v=11','./manifest.webmanifest?v=11','./icon.svg'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('targeted-lnp-formulation-studio-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
 event.respondWith(fetch(event.request).then(response=>{
  if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
  return response;
 }).catch(()=>caches.match(event.request)));
});