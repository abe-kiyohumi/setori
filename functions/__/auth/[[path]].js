// Firebase Authentication のヘルパー（/__/auth/*）を自ドメインで配信するための透明プロキシ
// （Issue #88 / Firebase公式 Option 3）
// アプリ本体（idol-live-64a.pages.dev）と authDomain（idol-live.firebaseapp.com）が
// 別ドメインだと、Safari等のサードパーティストレージ遮断でリダイレクト方式の
// 認証結果が読めず、エラーなしで未ログインのまま戻ってしまう。
// そのため /__/auth/* を firebaseapp.com へそのまま中継し、
// authDomain を idol-live-64a.pages.dev にして同一ドメインで完結させる。
// 302リダイレクトでは不可（公式明記）のため、レスポンスをそのまま返す。
const AUTH_ORIGIN = 'https://idol-live.firebaseapp.com';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const target = AUTH_ORIGIN + url.pathname + url.search;
  const init = {
    method: context.request.method,
    headers: context.request.headers,
    redirect: 'manual',
  };
  if (context.request.method !== 'GET' && context.request.method !== 'HEAD') {
    init.body = context.request.body;
  }
  const res = await fetch(target, init);
  // レスポンスはそのまま返す（ステータス・ヘッダー・本文を変えない）
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers,
  });
}
