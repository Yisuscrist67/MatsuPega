# Pestaña Medir · cómo activarla

Se hace una sola vez y toma unos 10 minutos.

## 1. Compartir la carpeta de fotos
La carpeta **MatsuPega 2.0** es de tu cuenta `jd83166@gmail.com`, y la planilla de la empresa está compartida con
`jesusdbricenob@gmail.com`. El script usa una sola cuenta, así que esa cuenta tiene que poder entrar a las dos cosas.

1. Entra a Drive con `jd83166@gmail.com`.
2. Clic derecho en **MatsuPega 2.0** → **Compartir** → agrega `jesusdbricenob@gmail.com` como **Editor**.

## 2. Crear el script
1. Entra a https://script.google.com con **`jesusdbricenob@gmail.com`** (revisa la foto de arriba a la derecha).
2. **Nuevo proyecto** y ponle `MatsuPega medidas`.
3. Borra lo que trae el editor, pega todo `medidas.gs` y guarda con `Ctrl+S`.
4. Arriba elige la función `probarPermisos` y presiona **Ejecutar**. Google pide permisos: *Revisar permisos* → tu cuenta →
   *Configuración avanzada* → *Ir a MatsuPega medidas (no seguro)* → *Permitir*. El aviso sale porque el script es tuyo y
   Google no lo ha revisado.
5. En el registro tienen que salir 5 líneas que empiezan con `OK`. Si falta la de las fotos, revisa el paso 1.

## 3. Publicarlo
1. **Implementar** → **Nueva implementación** → engranaje → **Aplicación web**.
2. *Ejecutar como*: **Yo**. *Quién tiene acceso*: **Cualquier usuario**. El script revisa la sesión de MatsuPega y solo acepta
   admin y encargado aprobados.
3. **Implementar** y copia la URL que termina en `/exec`.

## 4. Conectarlo a la página
En `js/firebase.js` pega la URL:
```js
const MEDIDAS_WEBAPP_URL = 'https://script.google.com/macros/s/.../exec';
```

### Si ya lo tenías publicado: pasar a una versión nueva
1. Copia `medidas.gs` completo y pégalo en el script, reemplazando todo. Guarda con `Ctrl+S`.
2. **Implementar** → **Gestionar implementaciones** → lápiz → *Versión*: **Nueva versión** → **Implementar**. La URL no cambia.

Hazlo **antes** de publicar la página nueva. La página anterior sigue funcionando con este script. Si la página nueva encuentra el
script antiguo, no deja guardar los campos nuevos (piezas, paquetes, diámetro y accesorio) y lo avisa. La versión 4 agrega la
consulta de medidas para quienes piden y la 5 la hace rápida: sin la 5, la pestaña **Medidas** no carga.

El script guarda los códigos y las medidas por 10 minutos para responder rápido. Si editas una planilla a mano, la lista puede
tardar eso en actualizarse, pero al abrir un producto siempre se revisa la planilla en el momento.

## 5. Probar
Mide unos 10 productos, aprieta **Enviar a la planilla de la empresa** y revisa la planilla
**COPIA DE PRUEBA - Informacion de productos (MatsuPega)**. En esa copia el stock y la subfamilia salen con error
(`#N/A`): es normal, porque la copia no tiene permiso para leer la planilla de origen. Las columnas de medidas sí funcionan.

## 6. Pasar a la planilla real
Avísale antes a quien la administra (scarbodega).

1. Antes de cambiar, descarta las medidas inventadas: en tu registro escribe `descartado` en la columna **Estado**. Las demás
   vuelven a quedar por enviar, ahora hacia la planilla real.
2. En el script cambia la línea por `const PLANILLA_DESTINO_ID = PLANILLA_EMPRESA_ID;`
3. **Implementar** → **Gestionar implementaciones** → lápiz → *Versión*: **Nueva versión** → **Implementar**. La URL no cambia.

## Tu hoja "MatsuPega - Registro de medidas"
- **Registro**: todo lo medido y su estado (`por enviar`, `enviado`, `sin lugar en la planilla`, `descartado`).
  Las que dicen `en planilla de lonas` solo tenían medida interna: no se envían a la empresa.
- **Fotos**: cada foto con su link.
- **Historial**: cada celda escrita, con el valor de **antes** y el de **después**. Sirve para volver atrás.

## Lonas y tapas
La medida interna, la caja y el peso van directo a **Medidas Lonas,Plegables** (pestañas `Medidas` y `HTTC`), con el formato
`158,5x157,5`. El código tiene que existir en esa planilla; si no está, queda solo en el registro. Las filas `REVISAR` no se tocan.

No cambies los títulos de las columnas de ninguna de las dos planillas.
