/* Listro service worker: shows push notifications when the dashboard is closed. */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'Listro', body: event.data ? event.data.text() : '' };
  }

  const title = payload.title || 'Listro';
  const orderId = payload.data && payload.data.orderId;
  const url =
    payload.url || (orderId ? `/orders?order=${encodeURIComponent(orderId)}` : '/dashboard');

  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || payload.message || '',
      icon: '/listro-icon.png',
      badge: '/listro-icon.png',
      tag: payload.type ? `listro-${payload.type}` : 'listro-update',
      renotify: true,
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/dashboard';

  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      for (const client of clients) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({ type: 'listro:push-click', url });
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(url);
    })(),
  );
});
