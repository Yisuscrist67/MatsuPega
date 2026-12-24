/* Service worker de MatsuPega (PWA).
   Solo guarda en caché los archivos propios de la página ("app shell").
   Nunca toca Firebase, Google APIs ni Drive: esas peticiones van directo a internet.

   IMPORTANTE: cuando cambies archivos de la página, sube el número de VERSION
   para que los teléfonos descarguen la versión nueva. */
const VERSION = 'v16';
const CACHE = 'matsupega-shell-' + VERSION;

const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/styles.css',
  'js/carga.js',
  'js/firebase.js',
  'js/utils.js',
  'js/datos.js',
  'js/auth.js',
  'js/drive.js',
  'js/galeria.js',
  'js/solicitudes.js',
  'js/productos.js',
  'js/usuarios.js',
  'js/reporte.js',
  'js/avisos.js',
  'js/medir-familias.js',
  'js/medir.js',
  'js/dibujo.js',
  'js/medidas.js',
  'js/menu.js',
  'js/app.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  // Borra cachés de versiones anteriores
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('matsupega-shell-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Solo archivos de nuestro propio sitio. Firebase, googleapis, gstatic,
  // drive.google.com, fuentes, etc. pasan sin intervención.
  if (url.origin !== self.location.origin) return;

  // Siempre intenta bajar lo último de internet; la copia guardada es solo
  // para cuando no hay conexión. Así nadie se queda con una versión vieja.
  event.respondWith(redPrimero(req));
});

async function redPrimero(req) {
  const cache = await caches.open(CACHE);
  try {
    // no-cache: pregunta al servidor si hay versión nueva (si no la hay, responde rápido)
    const pedido = req.mode === 'navigate'
      ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      : new Request(req, { cache: 'no-cache' });
    const resp = await fetch(pedido);
    if (resp.ok) cache.put(req, resp.clone());
    return resp;
  } catch (err) {
    const guardada = await cache.match(req, { ignoreSearch: true });
    if (guardada) return guardada;
    if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
    return Response.error();
  }
}

// Al tocar una notificación: abre la app (o la trae al frente si ya está abierta)
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(lista => {
      const abierta = lista.find(c => c.url.startsWith(self.registration.scope));
      if (abierta) return abierta.focus();
      return self.clients.openWindow('./');
    })
  );
});
