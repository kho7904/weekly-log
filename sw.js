// 마운자로 기록 — 인터넷 없이도 열리게 · 빨리 열리게 (서비스 워커)
// 화면(HTML)은 폰에 저장해 둔 것을 바로 열고, 새 판은 뒤에서 받아 두었다가 다음에 열 때 쓴다 (12/07 1.3.0 · 열 때 흰 화면 줄이기).
// 저장해 둔 것이 없을 때 (처음) 만 인터넷에서 받는다. 아이콘 · 글꼴도 한 번 받으면 저장해 두고 쓴다.
// 새 판을 받을 때는 폰 브라우저 임시 저장 (10분) 을 건너뛰고 서버에 물어본다 — 올린 뒤 옛 판이 다시 끼어들지 않게 (12/07 1.4.0).
// 🔔 알림 (12/10 1.5.0 · 시안 15 가) — 알림 일꾼은 {k (종류), t (때)} 만 보낸다. 글은 앱이 캐시 'mj-note' 에 써 둔 것을 꺼내 보여 준다.
// 기록 자체는 폰 저장소(localStorage)에 있어 여기와 상관없다.
const CACHE = 'mj-1.5.0';
const NOTE = 'mj-note';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon3-180.png', './icon3-192.png', './icon3-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== NOTE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 받은 것을 저장 — 저장이 끝난 뒤에 돌려준다 (뒤에서 받을 때 워커가 먼저 꺼지지 않게)
const keep = (req, res) => {
  if (!res || !(res.ok || res.type === 'opaque')) return Promise.resolve(res);
  const c = res.clone();
  return caches.open(CACHE).then(ca => ca.put(req, c)).then(() => res, () => res);
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
      const key = url.origin + url.pathname;          // ?go= (알림) · ?demo 는 같은 화면 — 한 칸에만 저장
      const net = fetch(key, { cache: 'no-cache' }).then(res => keep(key, res));
      e.waitUntil(net.then(() => {}, () => {}));
      e.respondWith(caches.match(req, { ignoreSearch: true })
        .then(hit => hit || net.catch(() => caches.match('./index.html'))));
      return;
    }
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => keep(req, res))));
    return;
  }
  if (url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => keep(req, res))));
  }
});

/* ---------- 🔔 알림 ---------- */
// 앱이 써 둔 글이 없을 때 (캐시가 지워짐 등) 쓰는 기본 글 — 종류 첫 글자로
const BASE = {
  w: { title: '⚖️ 오늘 몸무게를 아직 안 적었어요', body: '눌러서 숫자판으로 바로 적어 주세요', go: 'weight' },
  s: { title: '💉 주사 기록을 확인해 주세요', body: '맞았다면 눌러서 적어 주세요', go: 'shot' },
  p: { title: '🖊️ 집에 남은 펜을 확인해 주세요', body: '처방 받았다면 눌러서 남은 펜 수를 늘려 주세요', go: 'pen' },
  t: { title: '🔔 알림이 잘 와요', body: '이제 안 적은 날만 잠금 화면으로 알려 드려요', go: 'set' },
};
async function notes() {
  try {
    const r = await (await caches.open(NOTE)).match(new URL('__notes', self.registration.scope).href);   // 앱이 쓴 ./__notes 와 같은 칸
    return r ? await r.json() : {};
  } catch (e) { return {}; }
}
// 알림 일꾼이 준 {k, t} → 보여 줄 글 (같은 때 · 같은 종류 → 없으면 20분 안 같은 종류 → 기본 글)
function pick(d, N) {
  const k = String(d.k || ''), t = +d.t || Date.now(), items = Array.isArray(N.items) ? N.items : [];
  if (k === 'test') return N.test || BASE.t;
  return items.find(x => x.t === t && x.k === k)
    || items.filter(x => x.k[0] === k[0] && Math.abs(x.t - t) < 20 * 60e3).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0]
    || BASE[k[0]] || { title: '마운자로 기록', body: '오늘 기록을 확인해 주세요', go: 'home' };
}
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
  e.waitUntil(notes().then(N => {
    const n = pick(d, N);
    return self.registration.showNotification(n.title, {
      body: n.body, icon: './icon3-192.png', tag: 'mj-' + String(d.k || 'x')[0], renotify: true,
      data: { go: n.go || 'home', day: n.day || '' },
    });
  }));
});
// 누르면 그 화면으로 — 앱이 열려 있으면 쪽지로 · 아니면 ?go= 로 열기
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { go = 'home', day = '' } = e.notification.data || {};
  const url = new URL(`./?go=${encodeURIComponent(go)}${day ? `&day=${day}` : ''}`, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) if ('focus' in c) { c.postMessage({ mj: 'go', go, day }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
