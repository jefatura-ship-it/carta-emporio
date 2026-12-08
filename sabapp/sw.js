// SabAPP: recibe el aviso de una tarea nueva aunque la app esté cerrada y lo muestra en el equipo.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (evento) => evento.waitUntil(self.clients.claim()));

self.addEventListener("push", (evento) => {
  let datos = { titulo: "SabAPP", cuerpo: "Tienes una tarea nueva.", enlace: "" };
  try { datos = { ...datos, ...evento.data.json() }; } catch (e) { /* aviso sin datos: se muestra el texto por defecto */ }
  evento.waitUntil(self.registration.showNotification(datos.titulo, {
    body: datos.cuerpo,
    icon: "icono-192.png",
    badge: "icono-192.png",
    data: { enlace: datos.enlace || "./?tareas=1" },
  }));
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  evento.waitUntil(self.clients.openWindow(evento.notification.data.enlace));
});
