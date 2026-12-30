/* App-shell cache.
   The page and its data are fetched from the network first, so a new release
   shows up the next time someone opens the app online. The saved copy is used
   when they are offline or the connection is very slow.
   Audio files are large, so they stream from the network and are never cached here.
   Recordings a person chose to save are in AUDIO_CACHE, which index.html manages. */
const AUDIO_CACHE = "efoh-audio-v1";
const CACHE = "efoh-shell-v3";
const SHELL = ["./", "./index.html", "./manifest.json", "./timings.json", "./icon-192.png", "./icon-512.png"];
const SLOW_MS = 4000;

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL.map(u => new Request(u, {cache: "reload"}))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(
    ks.filter(k => k !== CACHE && k !== AUDIO_CACHE).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

async function networkFirst(e) {
  const saved = await caches.match(e.request)
    || (e.request.mode === "navigate" ? await caches.match("./index.html") : undefined);
  const network = fetch(e.request, {cache: "no-cache"}).then(async res => {
    if (res.ok) {
      const copy = res.clone();
      const c = await caches.open(CACHE);
      await c.put(e.request, copy);
    }
    return res;
  });
  if (!saved) return network;
  e.waitUntil(network.catch(() => {}));   // let a slow download finish updating the saved copy
  const slow = new Promise(resolve => setTimeout(() => resolve(saved), SLOW_MS));
  return Promise.race([network.then(res => res.ok ? res : saved).catch(() => saved), slow]);
}

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Never intercept audio: let the browser handle range requests / streaming.
  if (url.pathname.endsWith(".mp3")) return;
  e.respondWith(networkFirst(e));
});
