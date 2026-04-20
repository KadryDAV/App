// Minimal service worker: just enables installability.
// Live data goes over WebSocket; push arrives via the ntfy iOS app.
self.addEventListener("install", (event) => {
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener("fetch", () => {
  // Default network behaviour.
});
