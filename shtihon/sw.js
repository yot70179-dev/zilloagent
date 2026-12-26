// Offline play: network first, the saved copy when there is no connection.
const C = 'shtihon-1', F = ['./index.html', 'game.js', 'sim.js', 'data.js', 'audio.js', 'models/shtihon.js', 'lib/three.module.min.js', 'lib/three.core.min.js', 'lib/loaders/GLTFLoader.js', 'lib/utils/BufferGeometryUtils.js', 'icon.png', 'manifest.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }))); });
