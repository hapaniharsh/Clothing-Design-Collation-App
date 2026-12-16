const CACHE = 'm-tanish-shell-v4';
const OFFLINE = '/offline.html';
const CORE = [OFFLINE,'/offline.css','/brand.svg','/icon-192.png','/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE && (key.startsWith('m-tanish-shell-') || key.startsWith('mahalaxmi-shell-'))).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
    return;
  }
  const versioned = url.pathname.startsWith('/assets/');
  if (versioned || CORE.includes(url.pathname) || url.pathname.startsWith('/media/')) {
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

