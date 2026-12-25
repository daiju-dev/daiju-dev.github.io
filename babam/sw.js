// オフラインでも画面が開くように、アプリの殻（下の FILES）だけを端末に控えておく Service Worker。
// 扱うのは自分のサイトの FILES だけで、ほかの通信には手を出さない。
// index.html の計測（MEASURE_CODE が入っている時だけ、出口リンクを押した瞬間に外へ送る区分）も、ここは素通りする。控えにも残さない。
//
// 更新の届き方：
//   つながっている時は、控えではなく必ず配信元の最新を出し、控えも差し替える。
//   そのため index.html（データを含む）は、置き換えるだけで次に開いた人へ届く。
//   アイコンや manifest を変えて VERSION が変わると、控えを丸ごと取り直し、古い版の控えは消す。
"use strict";

// この2行は tools/build_pwa.mjs が書く（手で直さない）
const VERSION = "f3463ccfb04b";
const FILES = ["./","manifest.json"];

const HOME = new URL("./", self.location).href;
const PREFIX = `event-globe ${HOME} `; // 控えの名前。同じドメインに別の物を置いても混ざらないよう、置き場所を含める
const CACHE = PREFIX + VERSION;
const WAIT_MS = 4000; // 電波が弱い時に、配信元の返事を待つ上限。過ぎたら控えを出し、届いた分は次回に使う

const KEYS = new Set(FILES.map(file => new URL(file, HOME).href));
// 控えの対象なら控えの鍵を、対象外なら null を返す。?utm=… などの付いた URL や index.html の直接指定も同じ画面として扱う
function keyOf(request) {
  if (request.method !== "GET") return null;
  const url = new URL(request.url), page = url.origin + url.pathname;
  const key = page === HOME + "index.html" ? HOME : page;
  return KEYS.has(key) ? key : null;
}

self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll([...KEYS].map(url => new Request(url, { cache: "no-cache" })));
  await self.skipWaiting();
})()));

self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener("fetch", event => {
  const key = keyOf(event.request);
  if (!key) return;
  // no-cache は「配信元に変わっていないか必ず確かめる」の意味。変わっていなければ中身は送られてこない。
  // 受け取った要求をそのまま使わず URL で取り直すのは、画面を開く要求に設定を足すと失敗するブラウザに備えるため
  const fresh = fetch(key, { cache: "no-cache", redirect: event.request.redirect }).then(response => {
    if (response.status >= 500) throw new Error(`配信元のエラー ${response.status}`);
    if (response.ok && !response.redirected) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(key, copy)));
    }
    return response;
  });
  event.waitUntil(fresh.catch(() => {})); // 控えを先に出した後も、届くまで待って控えを差し替える
  event.respondWith((async () => {
    const late = new Promise(resolve => setTimeout(resolve, WAIT_MS));
    const response = await Promise.race([fresh, late]).catch(() => null);
    return response || await caches.match(key, { cacheName: CACHE }) || fresh;
  })());
});
