const base=new URL(self.registration.scope).pathname;
const prefix=base==='/'?'m-tanish-shell-':'m-tanish:'+base+':';
const CACHE = prefix+'v7';
const OFFLINE = base+'offline.html';
const CORE = ['offline.html','offline.css','manifest.json?v=6','favicon.ico?v=6','icons/m-16.png','icons/m-32.png','icons/m-48.png',
  'apple-touch-icon.png','icon-192.png?v=6','icon-512.png?v=6','icons/m-maskable.png','media/m-tanish-logo.png?v=6'].map(path=>base+path);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE && (key.startsWith(prefix) || (base==='/' && key.startsWith('mahalaxmi-shell-')))).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(base) || url.pathname.startsWith(base+'api/') || url.pathname.startsWith(base+'uploads/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request,{cache:'no-cache'}).catch(() => caches.match(OFFLINE)));
    return;
  }
  const versioned = url.pathname.startsWith(base+'assets/');
  if (versioned || CORE.includes(url.pathname+url.search) || url.pathname.startsWith(base+'media/')) {
    event.respondWith(caches.open(CACHE).then(async cache => {
      if (versioned) {
        const cached = await cache.match(request);
        if (cached) return cached;
      }
      try {
        const response = await fetch(request);
        if (response.ok && response.status!==206) await cache.put(request,response.clone()).catch(()=>undefined);
        return response;
      } catch {
        return await cache.match(request) || Response.error();
      }
    }));
  }
});

