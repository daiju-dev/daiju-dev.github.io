// 移転に伴う片付け専用の Service Worker（D96）。
// 旧アドレス（/babam/）の控えを消し、自分自身の登録も外す。新しい置き場所（/）の控えには触らない。
// 開いている画面は読み直しさせ、移転ページ（このフォルダの index.html）から / へ進ませる。
"use strict";

const HOME = new URL("./", self.location).href;
const PREFIX = `event-globe ${HOME} `; // 旧 sw.js と同じ作りの控えの名前。自分の置き場所の分だけが対象

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));

self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX)) await caches.delete(name);
  await self.registration.unregister();
  for (const client of await self.clients.matchAll({ type: "window" })) client.navigate(client.url);
})()));
