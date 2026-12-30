// service worker: מאפשר התקנה כאפליקציה ושיתוף מוואטסאפ ללו"ז. בלי מטמון של הדף, כדי שעדכונים יופיעו מיד.
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.pathname.endsWith('/share')) {
    e.respondWith((async () => {
      const back = new URL('./?a=share', self.registration.scope).href;
      try {
        const f = await e.request.formData();
        const c = await caches.open('share');
        const text = [f.get('title'), f.get('text'), f.get('url')].filter(x => x && typeof x === 'string').join('\n');
        await c.put('share-text', new Response(text));
        const file = f.get('image');
        if (file && file.size) await c.put('share-file', new Response(file, { headers: { 'content-type': file.type || 'image/jpeg' } }));
        else await c.delete('share-file');
      } catch (err) {}
      return Response.redirect(back, 303);
    })());
  }
});

// התראה קופצת: עדכון מבן/בת הזוג, או סיכום הבוקר. ההתראה מגיעה בלי תוכן, והטלפון עצמו שואל את הלו"ז מה לכתוב.
// כך פרטי הלו"ז לא עוברים דרך שרתים חיצוניים. אם השאלה נכשלת, מוצגת הודעה כללית.
self.window = self; try { importScripts('config.js'); } catch (e) {}
async function pushContent() {
  const generic = { title: 'הלו״ז שלנו', body: 'יש עדכון חדש בלו"ז. לחצו כדי לראות.', tag: 'luz-update', sticky: true };
  try {
    const c = await caches.open('cfg'); const r = await c.match('cfg'); if (!r || !self.LUZ_API) return generic;
    const cfg = await r.json(); if (!cfg.k) return generic;
    const res = await fetch(self.LUZ_API, { method: 'POST', body: JSON.stringify({ fn: 'pushText', args: [cfg.k, cfg.me || ''] }) });
    const j = await res.json(); if (!j.ok) return generic;
    const lines = j.data.lines || [], kind = j.data.kind || 'update';
    if (kind === 'test') return { title: 'בדיקת התראות', body: lines.join('\n'), tag: 'luz-test', sticky: false };
    if (kind === 'weekly') return { title: 'השבוע הקרוב בלו"ז', body: lines.join('\n'), tag: 'luz-week', sticky: false };
    if (kind === 'remind' && lines.length) return { title: 'תזכורת', body: lines.join('\n'), tag: 'luz-remind', sticky: true };
    if (j.data.unseen && kind === 'update') {
      const ch = j.data.changes || [], all = [];
      ch.forEach(c => (c.lines || []).forEach(l => { if (l) all.push(l); }));
      if (!all.length) return { title: 'יש עדכון חדש בלו"ז', body: 'לחצו כדי לראות.', tag: 'luz-update', sticky: true };
      const who = ch.map(c => c.who).filter((w, i, a) => w && a.indexOf(w) === i);
      const title = all.length > 1 ? all.length + ' עדכונים חדשים' + (who.length === 1 ? ' מ' + who[0] : '') : 'עדכון חדש' + (who.length === 1 ? ' מ' + who[0] : '');
      return { title: title, body: all.slice(0, 4).join('\n') + (all.length > 4 ? '\n ועוד ' + (all.length - 4) : ''), tag: 'luz-update', sticky: true };
    }
    if (lines.length) return { title: 'היום בלו"ז', body: lines.join('\n'), tag: 'luz-today', sticky: false };
  } catch (e) {}
  return generic;
}
// מוריד ברקע את הגרסה האחרונה של האפליקציה, כך שהפתיחה הבאה כבר תהיה מעודכנת. בלי שום חיווי.
async function warmApp() {
  try {
    const urls = [self.registration.scope, 'config.js'];
    try { const c = await caches.open('cfg'); const r = await c.match('cfg'); const cfg = r && await r.json(); if (cfg && cfg.k) urls.push(self.registration.scope + '?k=' + encodeURIComponent(cfg.k)); } catch (e) {}
    await Promise.all(urls.map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
  } catch (e) {}
}
self.addEventListener('periodicsync', e => { if (e.tag === 'luz-refresh') e.waitUntil(warmApp()); });
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    warmApp();
    const n = await pushContent();
    await self.registration.showNotification(n.title, {
      body: n.body, icon: 'icon-192.png', badge: 'icon-192.png', tag: n.tag, renotify: true,
      requireInteraction: n.sticky, vibrate: [200, 100, 200], dir: 'rtl', lang: 'he'
    });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) { c.postMessage({ type: 'refresh' }); return c.focus(); } }
    return self.clients.openWindow(self.registration.scope);
  })());
});
