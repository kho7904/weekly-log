// 마운자로 기록 — 인터넷 없이도 열리게 · 빨리 열리게 (서비스 워커)
// 화면(HTML)은 폰에 저장해 둔 것을 바로 열고, 새 판은 뒤에서 받아 두었다가 다음에 열 때 쓴다 (12/07 1.3.0 · 열 때 흰 화면 줄이기).
// 저장해 둔 것이 없을 때 (처음) 만 인터넷에서 받는다. 아이콘 · 글꼴도 한 번 받으면 저장해 두고 쓴다.
// 새 판을 받을 때는 폰 브라우저 임시 저장 (10분) 을 건너뛰고 서버에 물어본다 — 올린 뒤 옛 판이 다시 끼어들지 않게 (12/07 1.4.0).
// 기록 자체는 폰 저장소(localStorage)에 있어 여기와 상관없다.
const CACHE = 'mj-1.4.0';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon2-180.png', './icon2-192.png', './icon2-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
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
      const net = fetch(req, { cache: 'no-cache' }).then(res => keep(req, res));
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
