/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

// Read Firebase config passed via service worker registration query string
const swUrl = new URL(self.location.href);
const firebaseConfig = {
  apiKey: swUrl.searchParams.get('apiKey') || '',
  authDomain: swUrl.searchParams.get('authDomain') || '',
  projectId: swUrl.searchParams.get('projectId') || '',
  storageBucket: swUrl.searchParams.get('storageBucket') || '',
  messagingSenderId: swUrl.searchParams.get('messagingSenderId') || '',
  appId: swUrl.searchParams.get('appId') || '',
};

if (firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.messagingSenderId && firebaseConfig.appId) {
  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    const title = data.title || (payload.notification && payload.notification.title) || '🛒 নতুন অর্ডার এসেছে!';
    const body = data.body || (payload.notification && payload.notification.body) || 'অর্ডারটি দেখতে ক্লিক করুন।';
    const targetUrl = data.url || '/admin/orders';
    const badgeCount = parseInt(data.badgeCount || '1', 10);

    const tasks = [
      self.registration.showNotification(title, {
        body,
        icon: '/icon.png',
        badge: '/icon.png',
        tag: data.orderId ? `order-${data.orderId}` : 'new-order',
        renotify: true,
        requireInteraction: true,
        vibrate: [200, 100, 200],
        data: { url: targetUrl },
      }),
    ];

    // Update PWA App Icon Badge Count in background
    if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
      tasks.push(
        self.navigator.setAppBadge(isNaN(badgeCount) ? 1 : badgeCount).catch(() => {})
      );
    }

    return Promise.all(tasks);
  });
}

// Open or focus the admin orders page when notification is clicked
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/admin/orders';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes('/admin') && 'focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
