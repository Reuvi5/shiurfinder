// The service worker: the only part of ShiurFinder that runs when the site
// isn't open. The browser wakes it when a notification arrives (FR-15).
//
// Plain JavaScript, served as it is from /sw.js. It isn't bundled, so it has
// no imports and nothing from the rest of the website.

/** A notification arrived. The body is what the server sent (PushPayload). */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    // Something we didn't send. Show nothing rather than an empty notification.
    return;
  }
  if (!payload.title) return;

  // waitUntil, or the browser may stop the worker before the notification shows.
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body ?? '',
      // One notification per shiur: a second for the same one replaces it.
      tag: payload.url ?? 'shiurfinder',
      data: { url: payload.url ?? '/' },
    }),
  );
});

/** Clicking it opens the shiur, reusing a tab that's already on the site. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const window of windows) {
        if (window.url.includes(url) && 'focus' in window) return window.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
