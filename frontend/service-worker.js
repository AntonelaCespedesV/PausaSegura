// Solo guarda archivos estáticos de la aplicación y las guías generales.
// Nunca guarda mensajes, correos, imágenes ni respuestas de la API.
const CACHE = "pausasegura-v6";
const ASSETS = [
  "./", "index.html", "manifest.json",
  "assets/css/app.css", "assets/vendor/bootstrap.min.css", "assets/vendor/lucide.min.js",
  "assets/vendor/fonts/nunito-sans-latin-400-normal.woff2", "assets/vendor/fonts/nunito-sans-latin-600-normal.woff2",
  "assets/vendor/fonts/nunito-sans-latin-700-normal.woff2", "assets/vendor/fonts/nunito-sans-latin-800-normal.woff2",
  "assets/icons/logo.svg", "assets/icons/icon-192.png",
  "assets/illustrations/analizando.svg", "assets/illustrations/aprender.svg", "assets/illustrations/billetera.svg", "assets/illustrations/candado.svg", "assets/illustrations/captura.svg", "assets/illustrations/caso_banco.svg", "assets/illustrations/caso_compra.svg", "assets/illustrations/caso_empleo.svg", "assets/illustrations/caso_familiar.svg", "assets/illustrations/caso_internacional.svg", "assets/illustrations/caso_premio.svg", "assets/illustrations/celular.svg", "assets/illustrations/compra.svg", "assets/illustrations/confianza.svg", "assets/illustrations/correo.svg", "assets/illustrations/emergencia.svg", "assets/illustrations/enlace.svg", "assets/illustrations/error.svg", "assets/illustrations/evidencias.svg", "assets/illustrations/hero.svg", "assets/illustrations/listo.svg", "assets/illustrations/mensaje.svg", "assets/illustrations/mi_reporte.svg", "assets/illustrations/pausa.svg", "assets/illustrations/reporte.svg", "assets/illustrations/vacio.svg",
  "assets/js/app.js", "assets/js/api.js", "assets/js/config.js", "assets/js/privacy.js", "assets/js/store.js", "assets/js/ui.js", "assets/js/incident.js", "assets/js/report-model.js", "assets/js/pdf.js",
  "assets/js/views/home.js", "assets/js/views/analyze.js", "assets/js/views/result.js", "assets/js/views/plan.js",
  "assets/js/views/learn.js", "assets/js/views/protection.js", "assets/js/views/settings.js", "assets/js/views/report.js",
  "data/guides.json", "data/cases.json", "data/directory.json", "data/examples.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.includes("/api/")) return;
  // Primero la red (para recibir cambios); si no hay conexión, la copia guardada.
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }).then((hit) => hit || (event.request.mode === "navigate" ? caches.match("index.html") : Response.error()))),
  );
});
