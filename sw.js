// Spiel offline verfügbar machen: erst Netz (immer nachfragen, ob es Neues gibt), sonst gespeicherte Fassung. Daten von anderen Servern bleiben unberührt.
const NAME = 'sturmfahrt-v13';
const FILES = ['./', 'index.html', 'style.css', 'icon.png', 'manifest.webmanifest', 'js/app.js', 'js/crew.js', 'js/core.js', 'js/car.js', 'js/carview.js', 'js/carmode.js', 'js/klinge.js', 'js/klingeview.js', 'js/klingemode.js', 'js/grabdata.js', 'js/grab.js', 'js/grabview.js', 'js/grabmode.js', 'js/grabsave.js', 'js/grabcamp.js', 'js/koop.js', 'js/koopsync.js', 'js/kooplobby.js', 'js/render.js', 'js/net.js', 'js/audio.js', 'js/config.js', 'lib/three.module.min.js', 'lib/three.core.min.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('sturmfahrt-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const slow = new Promise(r => setTimeout(r, 3500));
  const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(NAME).then(c => c.put(e.request, k)); } return r; });
  e.respondWith((async () => {
    const hit = () => caches.match(e.request, { ignoreSearch: true });
    try { return (await Promise.race([net, slow])) || (await hit()) || (await net); } catch { return (await hit()) || Response.error(); }
  })());
  e.waitUntil(net.catch(() => {}));
});
