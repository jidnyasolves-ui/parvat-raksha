self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = { title: 'ParvatRaksha Advisory', body: 'New landslide monitoring advisory available.', url: '/alerts' };
  try {
    const parsed = event.data.json();
    payload = {
      title: typeof parsed.title === 'string' ? parsed.title : payload.title,
      body: typeof parsed.body === 'string' ? parsed.body : payload.body,
      url: typeof parsed.url === 'string' && parsed.url.startsWith('/') ? parsed.url : '/alerts',
    };
  } catch {
    payload.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: 'parvatraksha-alert',
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/alerts';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
