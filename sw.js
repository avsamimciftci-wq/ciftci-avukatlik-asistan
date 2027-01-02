// Bildirimleri gösterir ve uygulama kabuğunu önbellekte tutar.
const SURUM = "ca-v120";
const KABUK = ["./", "index.html", "style.css", "app.js", "config.js", "manifest.json", "logo.png", "logo-koyu-zemin.png", "icons/ikon-192.png", "icons/ozel-logo.png", "icons/durusma.png", "icons/ekip.svg", "icons/ekip-logo.svg"];
const PAYLASIM = "paylasim"; // galeriden / dosyalardan "Paylaş" ile gelenler, uygulama açılıp alana kadar burada bekler

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SURUM)
    .then((c) => c.addAll(KABUK.map((u) => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((adlar) => Promise.all(adlar.filter((a) => a !== SURUM && a !== PAYLASIM).map((a) => caches.delete(a))))
    .then(() => self.clients.claim()));
});
// Önce ağ, olmazsa önbellek
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === "POST" && url.origin === location.origin && url.pathname.endsWith("/paylas")) return e.respondWith(paylasimAl(e.request));
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" })
    .then((r) => { const k = r.clone(); caches.open(SURUM).then((c) => c.put(e.request, k)); return r; })
    .catch(() => caches.match(e.request)));
});

// Telefonun Paylaş menüsünden gelen dosyalar (Android): saklanır, uygulama "Kime gönderilsin" ekranıyla açılır
async function paylasimAl(istek) {
  try {
    const f = await istek.formData();
    await caches.delete(PAYLASIM);
    const c = await caches.open(PAYLASIM), dosyalar = f.getAll("dosyalar").filter((d) => d && typeof d !== "string" && d.size);
    const yazi = (ad) => String(f.get(ad) || "").trim();
    for (let i = 0; i < dosyalar.length; i++) await c.put(`paylasilan/${i}`, new Response(dosyalar[i]));
    await c.put("paylasilan/liste", new Response(JSON.stringify({ an: Date.now(), baslik: yazi("baslik"), metin: yazi("metin"), adres: yazi("adres"), dosyalar: dosyalar.map((d) => ({ ad: d.name, tip: d.type })) })));
  } catch {}
  return Response.redirect("./#paylas-b", 303);
}

self.addEventListener("push", (e) => {
  let v = {};
  try { v = e.data.json(); } catch { v = { baslik: "Çiftçi Avukatlık Bürosu", govde: e.data ? e.data.text() : "" }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(v.baslik || "Çiftçi Avukatlık Bürosu", {
      body: v.govde || "",
      icon: "icons/ikon-192.png",
      badge: "icons/ikon-192.png",
      tag: (v.sayfa || "genel") + "-" + Date.now(),
      renotify: true,
      requireInteraction: !!v.durt || !String(v.sayfa || "").startsWith("sohbet"),
      silent: false, // her mesajda telefonun bildirim sesi çalar (her bildirimin etiketi ayrı olduğu için iPhone'da da)
      vibrate: v.durt ? [700, 200, 700, 200, 700, 200, 700] : String(v.sayfa || "").startsWith("sohbet") ? [300, 120, 300, 120, 300] : [400, 150, 400],
      data: { sayfa: v.sayfa },
    });
    // Gönderene "telefona ulaştı" bilgisi (mesajın içeriği değil, yalnız bildirim numarası gider)
    if (v.no && v.adres) await fetch(v.adres, { method: "POST", mode: "no-cors", body: JSON.stringify({ eylem: "bildirim_ulasti", no: v.no }) }).catch(() => {});
    try { await self.navigator.setAppBadge?.((await self.registration.getNotifications()).length); } catch {}
    for (const p of await clients.matchAll({ type: "window", includeUncontrolled: true })) p.postMessage({ tip: "bildirim", sayfa: v.sayfa });
  })());
});

async function temizle() {
  try { for (const b of await self.registration.getNotifications()) b.close(); } catch {}
  // Simge rozetini uygulama ana ekranda açık görev + yakın iş sayısına göre kendisi ayarlar
}
self.addEventListener("message", (e) => { if (e.data?.tip === "temizle") e.waitUntil(temizle()); });

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const s = e.notification.data?.sayfa;
  const hedef = "./" + (s && s !== "ana" ? "#" + s + "-b" : ""); // "-b": bildirimden gelindi, ana ekran yerine bu ekran açılsın
  e.waitUntil((async () => {
    await temizle();
    for (const p of await clients.matchAll({ type: "window", includeUncontrolled: true })) {
      if ("focus" in p) { p.navigate(hedef); return p.focus(); }
    }
    return clients.openWindow(hedef);
  })());
});
