// セトリ記録帳のサービスワーカー
// ・ホーム画面からアプリとして開けるようにするためのもの
// ・ページは毎回ネットから最新を読み込み、圏外（機内モード等）のときだけ前回保存したものを表示する
// ・FirebaseのJSモジュール（www.gstatic.com）とフォントも保存し、通信なしでも起動できるようにする（ver 5.31.0〜 Issue #97）
const CACHE = 'setori-v2';
const PRECACHE = [
  './',
  './index.html',
  './ui/',
  './ui/index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js',
  'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js',
];
// 保存してよい外部の部品（Firebaseのモジュールとフォントだけ。データや認証の通信は保存しない）
const CACHEABLE_HOSTS = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      // 1つ失敗しても全体を止めない（UI版プロジェクトでは ./ui/ が無い場合がある）
      .then(c => Promise.allSettled(PRECACHE.map(u => c.add(u))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  // 認証ヘルパー（/__/auth/*、Issue #88のプロキシ）はキャッシュせず素通しする
  if (req.method !== 'GET' || u.pathname.startsWith('/__/')) return;
  const sameOrigin = u.origin === self.location.origin;
  if (!sameOrigin && !CACHEABLE_HOSTS.includes(u.hostname)) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(async () => {
      const hit = await caches.match(req, { ignoreSearch: sameOrigin && req.mode === 'navigate' });
      if (hit) return hit;
      if (req.mode === 'navigate') return (await caches.match('./index.html')) || (await caches.match('./'));
      throw new Error('offline and not cached: ' + req.url);
    })
  );
});
