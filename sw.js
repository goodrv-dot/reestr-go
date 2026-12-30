// ============================================================
// Сервіс-воркер «Реєстру»: зберігає на пристрої ЛИШЕ ФАЙЛИ ПРОГРАМИ (код, стилі, картинки) —
// щоб на слабкому зв’язку програма відкривалась за 1–2 с, а без зв’язку взагалі відкривалась.
// Даних (справ, осіб, телефонів) тут НЕМАЄ: запити до бази (supabase.co) він не чіпає зовсім.
// Сторінка (index.html) — спершу з мережі (щоб нові версії приходили одразу), без зв’язку — збережена копія.
// Файли з ?v=… — з пристрою (нова версія = нова адреса, тож застаріти не можуть); старі версії прибираються.
// ============================================================
const CACHE = 'reestr-app-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const STATIC = /\.(js|css|webp|png|svg|ico|woff2?|json)$/i;

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;                 // база, шрифти, інші сайти — як завжди, повз нас
  if (req.cache === 'reload' || req.cache === 'no-store') return;  // «⟳ Оновити» і перевірка нової версії — лише мережа
  if (url.searchParams.has('_vc') || url.searchParams.has('_r')) return;

  if (req.mode === 'navigate') {   // сторінка: мережа (до 4 с), інакше — збережена
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const net = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
        if (net && net.ok) cache.put(url.pathname, net.clone());
        return net;
      } catch (_) {
        return (await cache.match(url.pathname)) || (await cache.match(self.registration.scope)) || fetch(req);
      }
    })());
    return;
  }

  if (!STATIC.test(url.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    const net = await fetch(req);
    if (net && net.ok) {
      await cache.put(req, net.clone());
      // та сама адреса з іншою ?v= — стара версія файлу, прибираємо
      if (url.searchParams.has('v')) for (const k of await cache.keys()) { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) await cache.delete(k); }
    }
    return net;
  })());
});

// натиск на системне сповіщення — відкрити (або підняти) реєстр
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = all.find((c) => c.url.startsWith(self.registration.scope));
    if (w) return w.focus();
    return self.clients.openWindow(self.registration.scope);
  })());
});
