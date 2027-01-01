/* PDE: push web (FCM) em segundo plano.
   A configuração pública do app Web vem na query do registro
   (src/lib/push-web.ts). Sem configuração, não faz nada. */
const params = new URL(self.location.href).searchParams;
const config = {
  apiKey: params.get("apiKey"),
  authDomain: params.get("authDomain"),
  projectId: params.get("projectId"),
  messagingSenderId: params.get("messagingSenderId"),
  appId: params.get("appId"),
};

if (config.apiKey && config.projectId && config.messagingSenderId && config.appId) {
  importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js");
  importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js");
  firebase.initializeApp(config);
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const titulo = (payload.notification && payload.notification.title) || "PDE";
    self.registration.showNotification(titulo, {
      body: (payload.notification && payload.notification.body) || "",
      icon: "/icon-192.png",
      data: { destino: (payload.data && payload.data.destino) || "/app" },
    });
  });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = (event.notification.data && event.notification.data.destino) || "/app";
  if (!destino.startsWith("/app")) return;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
      for (const janela of janelas) {
        if (new URL(janela.url).origin === self.location.origin && "focus" in janela) {
          janela.navigate(destino);
          return janela.focus();
        }
      }
      return clients.openWindow(destino);
    }),
  );
});
