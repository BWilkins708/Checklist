// Service worker: keeps a copy of the app so it opens and works offline.
// Bump VERSION when you want installed copies to drop their old cache.
const VERSION = "v10";
const CACHE = "checklist-" + VERSION;

const APP_FILES = [
  "./",
  "./checklist.html",
  "./styles.css",
  "./script.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon.png"
];

self.addEventListener("install", (event) => {
  // cache: "reload" skips the phone's own short-term copy, so an update always gets the newest files
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(APP_FILES.map((file) => new Request(file, { cache: "reload" })))
  ));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith("checklist-") && k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Serve from the cache straight away, then refresh the cache in the background,
// so the app is instant and offline-friendly but still picks up your updates.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isOwn = url.origin === self.location.origin;
  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (!isOwn && !isFont) return;

  // Calendar reminders: "reminder.ics?ics=..." is answered here with the calendar event itself,
  // as a real calendar file. iPhone only shows its "Add to Calendar" screen for a real file
  // address like this, so the app makes one without needing a server.
  if (isOwn && url.pathname.endsWith("/reminder.ics")) {
    event.respondWith(new Response(url.searchParams.get("ics") || "", {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'attachment; filename="reminder.ics"'
      }
    }));
    return;
  }

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: isOwn });
      // For the app's own files, check with the website for a newer version each time
      const fresh = fetch(isOwn ? new Request(req.url, { cache: "no-cache" }) : req)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached || (req.mode === "navigate" ? cache.match("./checklist.html") : undefined));
      return cached || fresh;
    })
  );
});
