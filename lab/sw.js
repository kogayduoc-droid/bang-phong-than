// Service worker — cho phep dung offline va "Them vao MH chinh" tren iPhone.
const CACHE = "casio-lab-v16";
const ASSETS = [
  "./",
  "./index.html",
  "./play.html",
  "./face.png",
  "./face-880.png",
  "./debug.html",
  "./manifest.webmanifest",
  "./icon-512.png",
  "./emu/runner.js",
  "./emu/pkg/casio_emu_web.js",
  "./emu/pkg/casio_emu_web_bg.wasm",
  "./sample/flappy.hex",
  "./sample/flappy-launcher.hex",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// HTML: network-first (de thay ban moi ngay), offline thi lay cache.
// Tai nguyen (wasm, js, icon): cache-first — app chay offline sau lan tai dau.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  const isDoc = req.mode === "navigate" ||
                req.destination === "document" ||
                (req.headers.get("accept") || "").includes("text/html");
  if (isDoc) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("./play.html")))
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then((hit) => {
      if (hit) return hit;
      return fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match("./index.html"));
    })
  );
});
