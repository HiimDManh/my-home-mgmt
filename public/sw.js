// Service worker: nhận thông báo đẩy và hiện trang ngoại tuyến. Không cache dữ liệu của nhà.
const CACHE = "nha-minh-1"; // đổi số khi sửa offline.html
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)));
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data?.json() ?? {};
  } catch {
    // Trình duyệt bắt buộc hiện thông báo cho mỗi lần đẩy, kể cả khi nội dung hỏng.
  }
  event.waitUntil(
    self.registration.showNotification(data.title ?? "Nhà Mình", {
      body: data.body ?? "Mở app để xem.",
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      tag: data.id, // gửi lại cùng thông báo thì thay cái cũ
      data: { url: data.url ?? "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url ?? "/", self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(
    (async () => {
      const [client] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (!client) return self.clients.openWindow(url);
      try {
        await client.focus();
        await client.navigate(url);
      } catch {
        await self.clients.openWindow(url);
      }
    })(),
  );
});
