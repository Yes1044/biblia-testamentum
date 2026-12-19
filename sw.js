/* Caché de la app (HTML, iconos…): se renueva en cada versión. */
const SHELL_CACHE='biblia-testamentum-shell-v1';
/* Caché de los textos bíblicos ya consultados: nunca se borra al actualizar,
   para no perder lo que el lector ya guardó para leer sin conexión. */
const DATA_CACHE='biblia-testamentum-data-v1';
const ARCHIVOS=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable-192.png','./icon-maskable-512.png'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(SHELL_CACHE).then(c=>c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(claves=>Promise.all(
    claves.filter(c=>c!==SHELL_CACHE && c!==DATA_CACHE).map(c=>caches.delete(c))
  )));
  self.clients.claim();
});

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET') return;
  const esMismoOrigen = new URL(req.url).origin===self.location.origin;
  const destino = esMismoOrigen ? SHELL_CACHE : DATA_CACHE;
  e.respondWith(
    caches.match(req).then(cacheado=>{
      if(cacheado) return cacheado;
      return fetch(req).then(res=>{
        if(res && res.ok){
          const copia=res.clone();
          caches.open(destino).then(c=>c.put(req,copia));
        }
        return res;
      }).catch(err=>{
        if(req.mode==='navigate') return caches.match('./index.html');
        throw err;
      });
    })
  );
});

/* El propio index.html pide aquí precargar una traducción completa para
   leerla sin conexión; basta con pedir las mismas URLs que usa la app
   para que queden guardadas en DATA_CACHE igual que cualquier otra visita. */
self.addEventListener('message',e=>{
  if(!e.data || e.data.tipo!=='precargar') return;
  const urls=e.data.urls||[];
  e.waitUntil(precargar(urls,e.source));
});

async function precargar(urls, cliente){
  const cache=await caches.open(DATA_CACHE);
  let hechas=0;
  for(const url of urls){
    try{
      const yaEsta=await cache.match(url);
      if(!yaEsta){
        const res=await fetch(url);
        if(res && res.ok) await cache.put(url,res.clone());
      }
      hechas++;
    }catch(err){ /* se informa igualmente el progreso y se sigue con el resto */ }
    if(cliente) cliente.postMessage({tipo:'progreso',hechas,total:urls.length});
  }
  if(cliente) cliente.postMessage({tipo:'listo',hechas,total:urls.length});
}
