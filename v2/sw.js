// Version 2 ist umgezogen: dieser Service Worker meldet sich selbst ab.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.registration.unregister().then(() => self.clients.matchAll()).then(c => c.forEach(x => x.navigate(x.url)))));
