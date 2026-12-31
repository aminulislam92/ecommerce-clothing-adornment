// দোকানের service worker — শুধু পুশ নোটিফিকেশন দেখানো আর চাপলে পাতা খোলা।
// (কোনো ক্যাশ নয়, তাই পুরনো পাতা আটকে থাকার ঝামেলা নেই)
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: event.data ? event.data.text() : "" };
  }
  const title = data.title || "নতুন নোটিফিকেশন";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: data.icon || undefined,
      badge: data.icon || undefined,
      tag: data.tag || undefined,
      data: { href: data.href || "/account/notifications" },
      lang: "bn",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = (event.notification.data && event.notification.data.href) || "/";
  const url = new URL(href, self.location.origin);
  // নিজের সাইটের পাতা ছাড়া অন্য কোথাও নয়
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c && new URL(c.url).origin === url.origin) {
          c.navigate(url.href);
          return c.focus();
        }
      }
      return self.clients.openWindow(url.href);
    }),
  );
});
