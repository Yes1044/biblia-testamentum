/* Caché de la app (HTML, iconos…): se renueva en cada versión. */
const SHELL_CACHE='biblia-testamentum-shell-v4';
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

/* Navegación: se abre SIEMPRE la copia guardada (arranca al instante aunque la red sea mala o esté colgada)
   y, si tiene más de 6 h, se actualiza en segundo plano. Solo se guardan respuestas correctas y directas
   (nunca un 404, un portal de wifi ni una redirección), para no pisar la copia buena. */
const MAX_EDAD_MS = 6 * 3600 * 1000;
function esBuena(r){ return r && r.ok && r.type === 'basic' && !r.redirected; }
function esVieja(r){ const d = Date.parse(r.headers.get('date') || ''); return !d || Date.now() - d > MAX_EDAD_MS; }
async function navegar(e, nombreCache){
  const cache = await caches.open(nombreCache);
  const copia = await cache.match('./index.html');
  const actualizar = () => fetch(e.request).then(r => esBuena(r) ? cache.put('./index.html', r.clone()).then(() => r) : r).catch(() => null);
  if (copia){ if (esVieja(copia)) e.waitUntil(actualizar()); return copia; }
  return (await actualizar()) || Response.error();
}
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET') return;
  if(req.mode==='navigate' && new URL(req.url).origin===self.location.origin){ e.respondWith(navegar(e,SHELL_CACHE)); return; }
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
