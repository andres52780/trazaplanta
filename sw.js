/* =====================================================================
   TrazaPlanta · TRABAJADOR SIN CONEXIÓN (service worker)
   Guarda la aplicación en el equipo para que abra sin internet.
   tools/build.py actualiza VERSION en cada publicación; al cambiar,
   los usuarios ven el aviso «Hay una versión nueva».
   Los datos NO pasan por aquí: van directo al servidor de Google.
   ===================================================================== */
const VERSION = 'tp-3.2.1-b3b0c5d16a';
const FUENTES = 'tp-fuentes';
const BASE = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/config.js',
  'js/core.js', 'js/core-sanitario.js', 'js/core-calidad.js', 'js/core-costos.js', 'js/xlsx.js', 'js/demo-server.js', 'js/ui.js', 'js/api.js',
  'js/v-maestros.js', 'js/v-operacion.js', 'js/v-control.js', 'js/v-importar.js', 'js/v-sanitario.js', 'js/v-calidad.js', 'js/v-costos.js', 'js/v-admin.js', 'js/v-cuenta.js', 'js/app.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(BASE)));
});
self.addEventListener('message', (e) => { if (e.data === 'saltar') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== FUENTES).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // config.js y la página: primero la red (para ver cambios), luego la copia guardada
    if (req.mode === 'navigate' || url.pathname.endsWith('/js/config.js')) {
      e.respondWith(fetch(req).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(VERSION).then((c) => c.put(req.mode === 'navigate' ? 'index.html' : req, cp)); } return r; })
        .catch(() => caches.match(req.mode === 'navigate' ? 'index.html' : req).then((m) => m || caches.match('index.html'))));
      return;
    }
    // resto de la app: copia guardada primero
    e.respondWith(caches.match(req).then((m) => m || fetch(req).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(VERSION).then((c) => c.put(req, cp)); } return r; })));
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FUENTES).then((c) => c.match(req).then((m) => {
      const red = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => m);
      return m || red;
    })));
  }
});
