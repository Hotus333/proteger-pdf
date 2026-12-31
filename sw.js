/* Service worker for Protéger PDF. PRECACHE is filled in at build time. */
const CACHE = "proteger-pdf-40830ee6a25a";
const SHARED = "proteger-pdf-shared";
const PRECACHE = ["./", "./index.html", "./assets/index-BVa1P1vW.css", "./assets/index-D7ynzFQ6.js", "./assets/qpdf-DoMQ-ZAf.wasm", "./assets/worker-CkMdLot7.js", "./favicon.svg", "./icons/apple-touch-icon.png", "./icons/favicon-32.png", "./icons/icon-192.png", "./icons/icon-512-maskable.png", "./icons/icon-512.png", "./manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE && key !== SHARED).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

async function handleShare(request) {
  const form = await request.formData();
  const incoming = form.getAll("pdfs").filter((item) => item && typeof item === "object" && "size" in item);
  const cache = await caches.open(SHARED);
  const existing = await cache.keys();
  await Promise.all(existing.map((key) => cache.delete(key)));
  let index = 0;
  for (const file of incoming) {
    const name = file.name || `document-${index + 1}.pdf`;
    await cache.put(
      `./shared/${index}`,
      new Response(file, {
        headers: {
          "Content-Type": file.type || "application/pdf",
          "X-Filename": encodeURIComponent(name),
        },
      }),
    );
    index += 1;
  }
  const redirectTo = new URL("./?shared=1", request.url);
  return Response.redirect(redirectTo.href, 303);
}

function isMutable(request, url) {
  if (request.mode === "navigate") return true;
  const path = url.pathname;
  return path.endsWith("/sw.js") || path.endsWith("/index.html") || path.endsWith("/manifest.webmanifest") || path.endsWith("/");
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method === "POST" && url.pathname.endsWith("/share-target")) {
    event.respondWith(handleShare(request));
    return;
  }

  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (isMutable(request, url)) {
        try {
          const fresh = await fetch(request);
          if (fresh.ok) cache.put(request, fresh.clone());
          return fresh;
        } catch (error) {
          const cached = await cache.match(request, { ignoreSearch: true });
          if (cached) return cached;
          if (request.mode === "navigate") {
            const fallback = (await cache.match("./index.html")) || (await cache.match("./"));
            if (fallback) return fallback;
          }
          throw error;
        }
      }

      const cached = await cache.match(request);
      if (cached) return cached;
      const fresh = await fetch(request);
      if (fresh.ok) cache.put(request, fresh.clone());
      return fresh;
    })(),
  );
});
