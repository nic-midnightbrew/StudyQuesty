self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const tabs = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const tab = tabs.find(client => client.url.startsWith(self.registration.scope));
    if (tab) return tab.focus();
    return clients.openWindow('./#pomodoro');
  })());
});
