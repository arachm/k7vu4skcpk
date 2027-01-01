// Čeština obrazem: offline support.
// v33.3: every data file has its own version stamp (?v=…), so the page and its data files always match.
// The new version is installed only when ALL files arrived; unchanged big files are copied from the old cache, not downloaded again.
const APP = 'cz-app-v36-8';
const FILES = {'speak-audio.js':'1','extra-audio.js':'1','book-audio.js':'1','book-audio2.js':'1','fix-audio.js':'32.6','real-audio.js':'34.1','real-audio2.js':'36.3','real-audio3.js':'36.6','pics-data3.js':'34.5','pics-data.js':'35.2','pics-data2.js':'35.2','avatars-data.js':'32.6','icons-data.js':'33.1','banners-data.js':'33.1'};
const CORE = ['./index.html', './manifest.webmanifest', './icon-v2-192.png', './icon-v2-512.png', ...Object.entries(FILES).map(([f,v]) => `./${f}?v=${v}`)];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => Promise.all(CORE.map(async u => {
    if (!u.endsWith('.html') && u.includes('?v=')) { const old = await caches.match(u) || (u.endsWith('?v=1') ? await caches.match(u.split('?')[0], { ignoreSearch: true }) : null); if (old) { await c.put(u, old); return; } }
    const r = await fetch(new Request(u, { cache: 'reload' }));
    if (!r.ok) throw new Error('missing ' + u);
    await c.put(u, r);
  }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== APP && k !== 'cz-photos' && k !== 'cz-fonts' && k !== 'cz-state').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // the page itself: newest from the internet first (4 s), the saved copy when offline
    if (req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname)) {
      e.respondWith(caches.open(APP).then(async c => {
        const net = fetch(new Request(url.origin + url.pathname, { cache: 'no-cache' })).then(res => { if (res.ok) c.put('./index.html', res.clone()); return res.ok ? res : null; }).catch(() => null);
        const quick = await Promise.race([net, new Promise(r => setTimeout(() => r(null), 4000))]);
        return quick || await c.match('./index.html') || await net || new Response('Offline', { status: 503 });
      }));
      return;
    }
    // data files: the exact version the page asks for
    e.respondWith(caches.open(APP).then(async c => {
      const hit = await c.match(req) || await caches.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; } catch (err) { return new Response('Offline', { status: 503 }); }
    }));
    return;
  }
  const isPhoto = /(^|\.)wikimedia\.org$/.test(url.hostname) && !url.pathname.includes('/api.php');
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (isPhoto || isFont) {
    e.respondWith(caches.open(isPhoto ? 'cz-photos' : 'cz-fonts').then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); c.put(req, res.clone()); return res; } catch (err) { return Response.error(); }
    }));
  }
});

// daily reminder: Android may wake the app about once a day; remind only if today has no practice yet
self.addEventListener('periodicsync', e => {
  if (e.tag !== 'cz-remind') return;
  e.waitUntil(caches.open('cz-state').then(c => c.match('./__state')).then(r => r ? r.json() : null).then(st => {
    if (!st || !st.on) return;
    const d = new Date(), today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, [h, m] = String(st.remind || '19:00').split(':').map(Number);
    if (st.last === today || d.getHours() * 60 + d.getMinutes() < h * 60 + m) return;
    return self.registration.showNotification('Čeština obrazem', { body: 'Dnes ještě nemáš češtinu. Stačí 5 minut!', icon: 'icon-v2-192.png', badge: 'icon-v2-192.png', tag: 'cz-remind' });
  }).catch(() => null));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./')));
});
