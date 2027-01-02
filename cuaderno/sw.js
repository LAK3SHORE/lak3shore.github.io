// Keeps a copy of the empty app so that it opens without signal. Never touches private data.
const C = 'cuaderno-app-11';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('cuaderno-app-') && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // no-cache: always asks the site whether there is something newer
  e.respondWith(fetch(new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })).then(r => {
    if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || Response.error())));
});

// Notifications. The text arrives already encrypted for this phone.
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.t || 'Cuaderno', { body: m.b || 'Hay algo nuevo', icon: 'icon.png', data: { ir: m.ir || 'inicio' } }));
});
self.addEventListener('notificationclick', e => {
  const ir = e.notification.data?.ir || 'inicio'; e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async all => {
    const home = all.find(c => !c.url.includes('tanque')); 
    if (home) { home.postMessage({ ir }); return home.focus(); }
    return self.clients.openWindow('./#ir=' + ir);
  }));
});
