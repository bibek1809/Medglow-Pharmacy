// Shows the notifications of the MedGlow team on a phone. It saves no pages and changes nothing else on the website.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let message = {}
  try { message = event.data.json() } catch { /* shown without words below */ }
  event.waitUntil(self.registration.showNotification(message.title || 'MedGlow Pharmacy', {
    body: message.body || 'Please open the staff page.', icon: '/icon-192.png', badge: '/icon-192.png',
    tag: message.tag || undefined, renotify: !!message.tag, data: { url: message.url || '/staff' }, vibrate: [200, 100, 200],
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // Only pages of this website.
  const url = new URL(event.notification.data?.url || '/staff', self.location.origin)
  if (url.origin !== self.location.origin) return
  event.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find((page) => /^\/(staff|admin)(\/|$)/.test(new URL(page.url).pathname))
    if (!open) return self.clients.openWindow(url.href)
    await open.focus().catch(() => undefined)
    open.postMessage({ open: url.pathname + url.search })
  })())
})
