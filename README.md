# MatsuPega
Página web para llevar las solicitudes de fotos entre bodega y administración.

## Estructura
```
index.html          → estructura de la página (HTML)
css/styles.css      → estilos
js/carga.js         → pantalla de carga: revisa si hay una sesión guardada
js/firebase.js      → conexión a Firebase y Google Sheets
js/utils.js         → estado compartido y funciones de ayuda
js/datos.js         → escuchadores de Firestore en tiempo real
js/auth.js          → login, registro y sesión
js/drive.js         → pestaña Fotos Drive
js/galeria.js       → pestaña Galería
js/solicitudes.js   → nueva solicitud, mis solicitudes y tablero
js/productos.js     → catálogo de productos (admin)
js/usuarios.js      → usuarios y roles (admin)
js/reporte.js       → reporte mensual (admin y encargado)
js/avisos.js        → aviso de horario de bodega y notificaciones de solicitudes nuevas
js/medir-familias.js → qué campos pide Medir según la familia del producto
js/medir.js         → pestaña Medir: foto a Drive, medidas y envío a la planilla (admin y encargado)
js/dibujo.js        → dibujos de la pestaña Medidas: caja para los bultos, boceto para lonas y tapas, y fotos para los pisos
js/medidas.js       → pestaña Medidas: ver las medidas de un producto y pedir que lo midan (todos; el admin solo ve)
js/menu.js          → menú lateral: fijo en el computador, con botón de tres líneas en el celular
js/app.js           → arranque de la app (se carga al final) + registro de la PWA
manifest.webmanifest → datos para instalar como app (nombre, colores, íconos)
sw.js               → service worker: guarda los archivos de la página en caché
icons/              → íconos de la app (192, 512, maskable 512 y apple-touch 180)
icons/generar_iconos.py → script que dibuja los íconos (python icons/generar_iconos.py)
```
Los scripts se cargan en ese orden al final de `index.html`; `app.js` siempre va último y
`carga.js` va primero, justo debajo de la pantalla de carga.

## Perfiles y prioridad

| Perfil | Qué hace | Prioridad de sus solicitudes |
|---|---|---|
| Dueño | Pide fotos y medidas, y ve las medidas | Alta (sale arriba y en rojo en el Tablero) |
| Encargado de área | Pide fotos y medidas, ve las medidas y también las anota en **Medir** (sin fotos) | Media (sale arriba y en amarillo) |
| Vendedora | Pide fotos y medidas, y ve las medidas | Normal |
| Encargado de bodega | Atiende el Tablero, sube las fotos, mide, y ve y pide medidas | Normal |
| Admin | Todo, incluido aprobar y borrar usuarios y asignar perfiles (ve las medidas, pero no las pide) | — |

El admin asigna el perfil en la pestaña **Usuarios**. **Borrar** elimina el perfil y corta el acceso al instante; las solicitudes
de esa persona se conservan. Su cuenta de ingreso se elimina sola la próxima vez que intente entrar: hasta entonces su nombre de
usuario sigue ocupado. Para liberarlo antes, bórralo en la consola de Firebase → Authentication.

## Catálogo desde la Google Sheet

La página lee la hoja **Base de datos (mia)** (pestaña `Hoja 1`, columnas `Nombre`, `Categoria`, `tiene_foto`)
al entrar y cada 5 minutos, y la junta con los productos de Firestore. Así los productos de la hoja aparecen
al pedir fotos y, si dicen `si`, sale el aviso de que ya tienen foto.

- La hoja debe estar compartida como **Cualquier persona con el enlace → Lector**; si no, la página la ignora
  y sigue funcionando solo con Firestore.
- Si un producto está en la hoja y también en Firestore, manda lo de Firestore (fotos subidas, marcas del admin).
- El id de la hoja y el nombre de la pestaña están arriba de la sección de la hoja en `js/datos.js`.

## Medir (fotos y medidas desde bodega)

El admin y el encargado de bodega buscan un código de la planilla de la empresa, toman la foto (se sube sola a
`Fotos productos/<Familia>/<Subfamilia>/<Código>/` en Drive) y anotan medidas y pesos en la hoja
**MatsuPega - Registro de medidas**. El admin tiene además el botón **Enviar a la planilla de la empresa**, que
muestra qué va a escribir antes de hacerlo. Hoy ese botón apunta a una **copia de prueba**.

En pastillas, discos y tambores, **Medir** y **Medidas** muestran arriba el código corto (`M243`, `D633`, `T115`) y debajo el
OEM, que es la «Referencia interna» de Odoo. Los separa `partesCodigo()` en `js/medir.js`; el código guardado no cambia.

Al elegir una lona (`SRU`) o una tapa (`HTTC`) aparece además la **medida interna** (ancho y largo del producto
extendido), que es opcional. Esa medida, la caja y el peso se guardan también en la planilla **Medidas Lonas,Plegables**.
Si ahí ya hay otro dato, no se cambia sin que el admin lo confirme.

Cómo activarlo y cómo pasarlo a la planilla real: `apps-script/LEEME-medidas.md`.

## Avisos

- **Horario de bodega:** a partir de las 13:00 (y antes de las 08:00, y todo el fin de semana) a quien
  pide una foto le sale un aviso de que puede tardar. Se cambia arriba de `js/avisos.js`
  (`BODEGA_ABRE`, `BODEGA_CIERRA`, `AVISO_FIN_DE_SEMANA`).
- **Versión nueva:** si la app quedó abierta y se publicó un cambio, arriba aparece un botón para actualizar.
- **Solicitud lista:** a quien pidió le sale un aviso y un número en **Mis solicitudes** (con la app abierta).
- **Notificaciones:** todos los perfiles ven el botón **Activar avisos** arriba a la derecha.
  Al admin y al encargado de bodega, cada solicitud nueva les genera una notificación con el nombre de quien pidió y su prioridad.
  Solo llegan mientras la app está abierta (aunque esté minimizada); con la app cerrada no llegan.

La página se puede instalar en el teléfono o el PC y se abre como una app, sin barra del navegador.
Necesita estar publicada con **https** (Vercel y GitHub Pages ya lo tienen).

## Dónde está publicada

- https://matsupega.vercel.app y https://yisuscrist67.github.io/MatsuPega/ publican lo mismo: lo que hay en `main`.
- La clave de **Fotos Drive** (`DRIVE_API_KEY` en `js/drive.js`) solo funciona en las direcciones autorizadas en
  Google Cloud → APIs y servicios → Credenciales → la clave → Referentes HTTP. Si la página cambia de dirección,
  hay que agregarla ahí, por ejemplo `https://matsupega.vercel.app/*`.
- La sesión de 15 días se guarda por separado en cada dirección y en cada teléfono.

- **Android (Chrome):** abrir la página → aparece abajo a la izquierda el botón **Instalar app**
  (o menú ⋮ → *Instalar aplicación* / *Agregar a pantalla principal*).
- **iPhone / iPad (Safari):** abrir la página en Safari → botón **Compartir** (cuadrado con flecha)
  → **Agregar a inicio**. La página muestra un aviso con estas instrucciones.
- **PC (Chrome o Edge):** botón **Instalar app**, o el ícono de instalar en la barra de direcciones.

La app sigue necesitando internet: Firebase y Drive funcionan igual que en la página web.
El service worker solo guarda `index.html`, `css/`, `js/` e `icons/`; nunca guarda datos de Firebase ni de Drive.

### Al publicar cambios
La app siempre pide primero la versión de internet, así que los cambios llegan solos al abrirla
(la copia guardada solo se usa sin conexión). Igual conviene subir el número en `sw.js`
(`const VERSION = 'v4';` → `'v5'`, etc.): así la app se recarga sola una vez y renueva su copia sin conexión.
Si agregas un archivo nuevo en `js/`, agrégalo también a la lista `SHELL` de `sw.js`.

### Probar en el PC
```
python -m http.server 8000
```
y abrir http://localhost:8000 en Chrome o Edge.

