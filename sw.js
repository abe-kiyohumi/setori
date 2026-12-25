// セトリ記録帳のサービスワーカー
// ・ホーム画面からアプリとして開けるようにするためのもの
// ・ページは毎回ネットから最新を読み込み、圏外のときだけ前回保存したものを表示する
const CACHE = 'setori-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  // 認証ヘルパー（/__/auth/*、Issue #88のプロキシ）はキャッシュせず素通しする
  if (req.method !== 'GET' || u.origin !== self.location.origin || u.pathname.startsWith('/__/')) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('./')))
  );
});
