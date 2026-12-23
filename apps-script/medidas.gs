/**
 * MatsuPega · Fotos y medidas desde bodega
 *
 * La página NO usa este archivo directamente: se copia en script.google.com y se
 * publica como "Aplicación web". Los pasos están en apps-script/LEEME-medidas.md.
 *
 * Qué hace:
 *  - catalogo:     entrega los códigos de la planilla de la empresa (solo lectura)
 *  - ficha:        medidas que ya tiene un producto en la empresa y en tu registro
 *  - consultar:    las medidas de un producto, para cualquier perfil (solo lectura)
 *  - consulta:     las medidas de todos los productos, para que la página las tenga a mano
 *  - subirFoto:    guarda la foto en Drive: Fotos productos/<Familia>/<Subfamilia>/<Código>/
 *  - guardar:      anota las medidas en TU hoja de registro. Si es lona (SRU) o tapa (HTTC),
 *                  además llena su fila en tu planilla "Medidas Lonas,Plegables"
 *  - vistaPrevia:  compara tu registro con la planilla de destino (no escribe nada)
 *  - enviar:       escribe en la planilla de destino solo lo que el admin marcó
 *  - descartar:    saca de la lista de envío las medidas pendientes de un producto
 */

/* ---------- CONFIGURACIÓN ---------- */
const VERSION_SCRIPT = 6; // la página la revisa antes de mandar los campos nuevos

// Planilla de la empresa "Informacion de productos". De aquí salen los códigos.
const PLANILLA_EMPRESA_ID = '1pjrS2Tulnw9mUhNcFKSyX0yrU6XEVwx0X3JEEshx3QQ';

// A dónde escribe el botón "Enviar". Hoy es la COPIA DE PRUEBA.
// Cuando ya lo hayas probado, cambia la línea por:  const PLANILLA_DESTINO_ID = PLANILLA_EMPRESA_ID;
const PLANILLA_DESTINO_ID = '1G2s9VEz8-XuDhBy9pu4GphwrLR5dOm6epvEdRzqtgAA';

// Tu hoja "MatsuPega - Registro de medidas"
const REGISTRO_ID = '1hqGowcEn_FlkRa0oR2AoEnKCSo7VWhAe_5texrAm1lg';

// Tu planilla "Medidas Lonas,Plegables"
const LONAS_ID = '1oTGXjIYXB-QYskQIj3Lq5bn0pIHILEad_92GTwEsMW8';
// Pestaña de cada tipo y los títulos de sus columnas
const LONAS = {
  SRU:  { pestana: 'Medidas', interna: 'Medidas (Ancho x Largo)', caja: 'Medidas de caja', peso: 'Peso de caja (kg)' },
  HTTC: { pestana: 'HTTC', interna: 'medidas desplegadas(AnchoxLargo)', caja: 'caja', peso: 'peso en kg', accesorio: 'Accesorio' }
};
const DATOS_LONAS = { interna: 'Medida interna', caja: 'Caja', peso: 'Peso de caja', accesorio: 'Accesorio' }; // las lonas no tienen accesorio

const CARPETA_RAIZ_ID = '1wncZGyHVe8Ylkme8ftLGG3zAYyzGbBiN'; // la misma de "Fotos Drive"
const NOMBRE_CARPETA_FOTOS = 'Fotos productos';

const FIREBASE_API_KEY = 'AIzaSyDH40dDTcP1eAzfGin_MrU4gC9TD7A0Two';
const FIREBASE_PROJECT_ID = 'lolaso-87abc';
const ROLES_BODEGA = ['admin', 'encargado']; // pueden subir fotos y ver el stock
const ROLES_MEDIR = ['admin', 'encargado', 'encargado_area']; // pueden anotar medidas
const ROLES_CONSULTA = ['admin', 'encargado', 'vendedora', 'encargado_area', 'dueno']; // pueden ver medidas
const ROLES_ENVIO = ['admin'];               // pueden enviar a la planilla de la empresa
const TAMANO_MAXIMO = 8 * 1024 * 1024;       // 8 MB por foto
const ZONA = 'America/Santiago';

// Pestañas donde la empresa guarda medidas
const PESTANAS_MEDIDAS = ['Pastillas', 'Impacto', 'Cubre Pickup', 'Kit neblineros', 'Ampolletas', 'Set pisos', 'Bisel decorativo'];

// Cada dato y los títulos de columna que puede tener. Se busca por título, no por
// posición, para que siga funcionando si alguien agrega o mueve una columna.
const CAMPOS = {
  medidaProducto: { nombre: 'Medida producto',    columnas: ['medida unidad', 'medida set'] },
  pesoProducto:   { nombre: 'Peso producto',      columnas: ['peso unidad', 'peso set'] },
  medidaBulto:    { nombre: 'Medida bulto',       columnas: ['medida bulto'] },
  pesoBulto:      { nombre: 'Peso bulto',         columnas: ['peso bulto'] },
  unidadesBulto:  { nombre: 'Unidades por bulto', columnas: ['unidades x bulto'] },
  unidadesPaquete: { nombre: 'Unidades por paquete', columnas: ['unidad x paquete'] },
  paquetesBulto:  { nombre: 'Paquetes por bulto', columnas: ['paquetes x bulto'] },
  piezas:         { nombre: 'Piezas del set',     columnas: ['piezas'] },
  // La empresa no tiene dónde guardarlo: queda en el registro como "sin lugar en la planilla"
  medidaDisco:    { nombre: 'Diámetro x alto',    columnas: [] }
};
// Textos que la empresa usa cuando todavía no tiene el dato: cuentan como vacío
const VALORES_VACIOS = ['', '-', 'pendiente', 'desconocido'];

const COLS_REGISTRO = ['Fecha', 'Codigo', 'Referencia', 'Descripcion', 'Familia', 'Subfamilia',
  'Prod largo', 'Prod ancho', 'Prod alto', 'Prod peso',
  'Bulto largo', 'Bulto ancho', 'Bulto alto', 'Bulto peso', 'Unidades x bulto',
  'Registrado por', 'Estado', 'Destino', 'Fecha envio', 'Enviado por',
  'Interna ancho', 'Interna largo', 'Accesorio', 'Diametro', 'Disco alto', 'Piezas', 'Unidades x paquete', 'Paquetes x bulto']; // las columnas nuevas van al final
const COLS_FOTOS = ['Fecha', 'Codigo', 'Archivo', 'Link', 'Subida por'];
const COLS_HISTORIAL = ['Fecha', 'Enviado por', 'Destino', 'Codigo', 'Pestaña', 'Celda', 'Dato', 'Antes', 'Despues'];

const ESTADO = { PENDIENTE: 'por enviar', SIN_LUGAR: 'sin lugar en la planilla', ENVIADO: 'enviado', DESCARTADO: 'descartado',
  // Solo se anotó la medida interna de una lona o tapa: no hay nada que enviar a la empresa
  LONAS: 'en planilla de lonas', LONAS_SIN_FILA: 'sin fila en planilla de lonas' };

/* ---------- ENTRADA ---------- */
function doGet() {
  return ContentService.createTextOutput('MatsuPega · medidas funcionando');
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const usuario = verificarUsuario(body.idToken);
    const acciones = {
      catalogo:    { roles: ROLES_CONSULTA, fn: catalogo },
      consultar:   { roles: ROLES_CONSULTA, fn: consultar },
      consulta:    { roles: ROLES_CONSULTA, fn: consulta },
      ficha:       { roles: ROLES_MEDIR, fn: ficha },
      subirFoto:   { roles: ROLES_BODEGA, fn: subirFoto },
      guardar:     { roles: ROLES_MEDIR, fn: guardar },
      vistaPrevia: { roles: ROLES_ENVIO,  fn: vistaPrevia },
      enviar:      { roles: ROLES_ENVIO,  fn: enviar },
      descartar:   { roles: ROLES_ENVIO,  fn: descartar }
    };
    const accion = Object.prototype.hasOwnProperty.call(acciones, body.accion) ? acciones[body.accion] : null;
    if (!accion) throw new Error('acción desconocida');
    if (accion.roles.indexOf(usuario.rol) === -1) throw new Error('tu perfil no tiene permiso para esto');
    return responder(Object.assign({ ok: true }, accion.fn(body, usuario)));
  } catch (err) {
    return responder({ ok: false, error: String(err && err.message || err) });
  }
}

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* Revisa la sesión de Firebase y que el usuario esté aprobado */
function verificarUsuario(idToken) {
  if (!idToken) throw new Error('falta la sesión');
  const lookup = UrlFetchApp.fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FIREBASE_API_KEY,
    { method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: idToken }), muteHttpExceptions: true }
  );
  if (lookup.getResponseCode() !== 200) throw new Error('sesión no válida, vuelve a iniciar sesión');
  const uid = JSON.parse(lookup.getContentText()).users[0].localId;

  const doc = UrlFetchApp.fetch(
    'https://firestore.googleapis.com/v1/projects/' + FIREBASE_PROJECT_ID + '/databases/(default)/documents/usuarios/' + uid,
    { headers: { Authorization: 'Bearer ' + idToken }, muteHttpExceptions: true }
  );
  if (doc.getResponseCode() !== 200) throw new Error('usuario no encontrado');
  const f = JSON.parse(doc.getContentText()).fields || {};
  const texto = c => (f[c] && f[c].stringValue) || '';
  if (texto('estado') !== 'aprobado') throw new Error('tu cuenta no está aprobada');
  return { uid: uid, rol: texto('rol'), nombre: texto('nombre') };
}

/* ---------- CATÁLOGO (planilla de la empresa, solo lectura) ---------- */
function norm(s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' '); }

function leerCatalogo() {
  const hoja = SpreadsheetApp.openById(PLANILLA_EMPRESA_ID).getSheetByName('BD P');
  if (!hoja) throw new Error('no encuentro la pestaña "BD P" en la planilla de la empresa');
  const filas = hoja.getDataRange().getDisplayValues();
  const titulos = filas[0].map(norm);
  const col = nombre => titulos.indexOf(norm(nombre));
  const c = {
    ref: col('Referencia interna'), desc: col('Descripcion'), fam: col('Familia'), sub: col('Sub Familia'),
    cod: col('Cod. Interno'), b11: col('Total B11'), b3: col('T. B3')
  };
  if (c.ref < 0 || c.desc < 0 || c.cod < 0) throw new Error('la pestaña "BD P" no se pudo leer o cambió sus columnas');
  const valor = (f, i) => i < 0 ? '' : String(f[i] || '').trim();
  const productos = [];
  const vistos = {};
  filas.slice(1).forEach(f => {
    const ref = valor(f, c.ref);
    let codigo = valor(f, c.cod);
    if (!codigo || codigo.charAt(0) === '#') codigo = ref; // sin código interno se usa la referencia
    if (!codigo || codigo.charAt(0) === '#' || vistos[norm(codigo)]) return;
    vistos[norm(codigo)] = true;
    productos.push({
      codigo: codigo, ref: ref, desc: valor(f, c.desc), familia: valor(f, c.fam), subfamilia: valor(f, c.sub),
      b11: valor(f, c.b11), b3: valor(f, c.b3)
    });
  });
  // La empresa deja la fecha del stock escrita en la fila de títulos
  const fechaStock = (filas[0].join(' | ').match(/\d{1,2}\/\d{1,2}\/\d{4}/) || [''])[0];
  return { productos: productos, fechaStock: fechaStock };
}

function catalogoGuardado() {
  let cat = leerCache('catalogo');
  if (!cat) { cat = leerCatalogo(); guardarCache('catalogo', cat); }
  return cat;
}

function catalogo(body, usuario) {
  const cat = catalogoGuardado();
  const verStock = ROLES_BODEGA.indexOf(usuario.rol) !== -1; // el stock no se muestra a quienes piden
  return {
    version: VERSION_SCRIPT,
    fechaStock: verStock ? cat.fechaStock : '',
    productos: cat.productos.map(p => [p.codigo, p.ref, p.desc, p.familia, p.subfamilia].concat(verStock ? [p.b11, p.b3] : ['', '']))
  };
}

// El código siempre se comprueba contra la empresa: así no entra uno mal escrito
function buscarProducto(codigo) {
  const clave = norm(codigo);
  if (!clave) throw new Error('falta el código');
  const cache = CacheService.getScriptCache();
  const llave = 'p_' + Utilities.base64EncodeWebSafe(clave).slice(0, 200);
  const guardado = cache.get(llave);
  if (guardado) return JSON.parse(guardado);
  const p = catalogoGuardado().productos.filter(x => norm(x.codigo) === clave)[0];
  if (!p) throw new Error('el código no existe en la planilla de la empresa');
  cache.put(llave, JSON.stringify(p), 3600);
  return p;
}

/* ---------- FOTOS ---------- */
function subirFoto(body, usuario) {
  const p = buscarProducto(body.codigo);
  const m = String(body.imagen || '').match(/^data:(image\/(?:jpeg|png));base64,(.+)$/);
  if (!m) throw new Error('la imagen no es válida');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > TAMANO_MAXIMO) throw new Error('la imagen es muy grande');

  return conCandado(() => {
    const nombre = limpiarNombre(p.codigo);
    let carpeta = DriveApp.getFolderById(CARPETA_RAIZ_ID);
    [NOMBRE_CARPETA_FOTOS, p.familia || 'Sin familia', p.subfamilia || 'Sin subfamilia', nombre]
      .forEach(n => { carpeta = carpetaHija(carpeta, limpiarNombre(n)); });

    const ext = m[1] === 'image/png' ? '.png' : '.jpg';
    const archivo = carpeta.createFile(Utilities.newBlob(bytes, m[1], nombre + '_' + siguienteNumero(carpeta, nombre) + ext));
    try {
      archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (err) {
      // Si la carpeta raíz ya es pública, la foto hereda el permiso igual
    }
    const link = 'https://drive.google.com/file/d/' + archivo.getId() + '/view';
    agregarFilas('Fotos', COLS_FOTOS, [[ahora(), p.codigo, archivo.getName(), link, usuario.nombre]]);
    return { id: archivo.getId(), nombre: archivo.getName() };
  });
}

function siguienteNumero(carpeta, nombre) {
  let max = 0;
  const it = carpeta.getFiles();
  while (it.hasNext()) {
    const n = it.next().getName();
    if (n.indexOf(nombre + '_') !== 0) continue;
    const num = parseInt(n.slice(nombre.length + 1), 10);
    if (num > max) max = num;
  }
  return max + 1;
}

function carpetaHija(padre, nombre) {
  const it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}

function limpiarNombre(s) {
  return String(s).replace(/[\\/]/g, '-').replace(/[:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'sin nombre';
}

/* ---------- MEDIDAS: guardar en tu registro ---------- */
function numero(v, max, nombre, entero) {
  if (v === '' || v === null || v === undefined) return '';
  const n = Number(v);
  if (!isFinite(n) || n <= 0 || n > max || (entero && Math.floor(n) !== n)) throw new Error(nombre + ' no es un número válido');
  return n;
}

function guardar(body, usuario) {
  const p = buscarProducto(body.codigo);
  const m = body.medidas || {};
  const terna = (g, nombre) => {
    const v = ['largo', 'ancho', 'alto'].map(k => numero((m[g] || {})[k], 1000, nombre + ' (' + k + ')'));
    const llenos = v.filter(x => x !== '').length;
    if (llenos !== 0 && llenos !== 3) throw new Error(nombre + ': faltan largo, ancho o alto');
    return v;
  };
  const prod = terna('producto', 'Medida del producto');
  const pesoProd = numero((m.producto || {}).peso, 2000, 'Peso del producto');
  const bulto = terna('bulto', 'Medida del bulto');
  const pesoBulto = numero((m.bulto || {}).peso, 2000, 'Peso del bulto');
  const unidades = numero((m.bulto || {}).unidades, 100000, 'Unidades por bulto', true);
  const datos = prod.concat([pesoProd], bulto, [pesoBulto, unidades]);
  // Campos que solo pide el formulario de algunas familias
  const disco = ['diametro', 'alto'].map(k => numero((m.disco || {})[k], 1000, 'Disco (' + k + ')'));
  if ((disco[0] === '') !== (disco[1] === '')) throw new Error('faltan el diámetro o el alto');
  const extras = disco.concat([
    numero((m.producto || {}).piezas, 1000, 'Piezas del set', true),
    numero((m.bulto || {}).unidadesPaquete, 100000, 'Unidades por paquete', true),
    numero((m.bulto || {}).paquetes, 100000, 'Paquetes por bulto', true)
  ]);
  // Sin nada para la empresa: solo se anotó la medida interna o el accesorio de una lona o tapa
  const soloInterna = datos.concat(extras).every(x => x === '');

  // Medida interna: la lona o tapa extendida. Solo ancho y largo, y solo para SRU y HTTC
  const interna = ['ancho', 'largo'].map(k => numero((m.interna || {})[k], 1000, 'Medida interna (' + k + ')'));
  if ((interna[0] === '') !== (interna[1] === '')) throw new Error('Medida interna: falta el ancho o el largo');
  const tipo = tipoLona(p);
  if (interna[0] !== '' && !tipo) throw new Error('la medida interna es solo para lonas y tapas');
  const accesorio = String((m.interna || {}).accesorio || '').trim().toLowerCase();
  if (accesorio && !/^(no|\d{1,3}(,\d{1,2})?(x\d{1,3}(,\d{1,2})?)?)$/.test(accesorio)) throw new Error('el accesorio no es válido');
  if (accesorio && tipo !== 'HTTC') throw new Error('el accesorio es solo para tapas');
  if (soloInterna && interna[0] === '' && !accesorio) throw new Error('no hay medidas para guardar');

  return conCandado(() => {
    let lonas = null;
    if (tipo) {
      const nuevos = valoresLonas(interna, prod, pesoProd, bulto, pesoBulto, unidades);
      if (accesorio) nuevos.accesorio = accesorio;
      lonas = guardarEnLonas(p, tipo, nuevos, body.reemplazar || [], usuario);
      if (lonas.conflictos) return { conflictos: lonas.conflictos, puedeReemplazar: ROLES_ENVIO.indexOf(usuario.rol) !== -1 };
    }
    const estado = !soloInterna ? ESTADO.PENDIENTE : lonas.sinFila ? ESTADO.LONAS_SIN_FILA : ESTADO.LONAS;
    agregarFilas('Registro', COLS_REGISTRO, [
      [ahora(), p.codigo, p.ref, p.desc, p.familia, p.subfamilia].concat(datos, [usuario.nombre, estado, '', '', ''], interna, [accesorio], extras)
    ]);
    borrarCache('consulta');
    return { lonas: lonas };
  });
}

/* ---------- LONAS Y TAPAS: tu planilla "Medidas Lonas,Plegables" ---------- */
function tipoLona(p) {
  if (norm(p.subfamilia) === 'repuesto') return null;
  const m = [p.codigo, p.ref].map(c => String(c).match(/^(?:O-)?(SRU|HTTC)-/i)).filter(Boolean)[0];
  return m ? m[1].toUpperCase() : null;
}

// En esa planilla se escribe sin espacios y con coma: 158,5x157,5
function valoresLonas(interna, prod, pesoProd, bulto, pesoBulto, unidades) {
  const texto = v => v.map(n => String(n).replace('.', ',')).join('x');
  const v = {};
  if (interna[0] !== '') v.interna = texto(interna);
  // La caja es la del producto. Si solo se midió el bulto y trae una unidad, es la misma caja
  const bultoEsCaja = unidades === '' || unidades === 1;
  if (prod[0] !== '') v.caja = texto(prod); else if (bulto[0] !== '' && bultoEsCaja) v.caja = texto(bulto);
  if (pesoProd !== '') v.peso = pesoProd; else if (pesoBulto !== '' && bultoEsCaja) v.peso = pesoBulto;
  return v;
}

function leerHojaLonas(tipo) {
  const conf = LONAS[tipo];
  const hoja = SpreadsheetApp.openById(LONAS_ID).getSheetByName(conf.pestana);
  if (!hoja) throw new Error('no encuentro la pestaña "' + conf.pestana + '" en la planilla de lonas');
  const filas = hoja.getDataRange().getDisplayValues();
  const titulos = filas[0].map(norm);
  const col = {};
  Object.keys(DATOS_LONAS).filter(k => conf[k]).forEach(k => {
    col[k] = titulos.indexOf(norm(conf[k]));
    if (col[k] < 0) throw new Error('la planilla de lonas ya no tiene la columna "' + conf[k] + '"');
  });
  return { hoja: hoja, col: col, filas: filas };
}

function ubicarLona(p, tipo, leida) {
  const h = leida || leerHojaLonas(tipo);
  const filas = h.filas;
  // Las filas "REVISAR" son dudas anotadas al final: no se tocan
  const buscar = c => filas.map((f, n) => n).filter(n => n > 0 && norm(filas[n][0]) === norm(c) && norm(filas[n][1]).indexOf('revisar') !== 0);
  let n = buscar(p.codigo);
  if (!n.length) n = buscar(p.ref);
  if (!n.length) return null;
  if (n.length > 1) throw new Error('el código está repetido en la planilla de lonas');
  return { hoja: h.hoja, pestana: LONAS[tipo].pestana, fila: n[0], col: h.col, valores: filas[n[0]] };
}

// Llena lo vacío. Si ya hay otro dato no escribe nada y lo devuelve, para que el admin decida.
function guardarEnLonas(p, tipo, nuevos, reemplazar, usuario) {
  const l = ubicarLona(p, tipo);
  if (!l) return { sinFila: true, escritos: [] };
  const permitido = c => ROLES_ENVIO.indexOf(usuario.rol) !== -1 && reemplazar.some(r => r.campo === c.campo && r.antes === c.antes);
  const cambios = Object.keys(nuevos).map(campo => ({
    campo: campo, dato: DATOS_LONAS[campo], antes: String(l.valores[l.col[campo]]).trim(), despues: nuevos[campo]
  })).filter(c => claveValor(c.antes) !== claveValor(c.despues));
  const conflictos = cambios.filter(c => !esVacio(c.antes) && !permitido(c));
  if (conflictos.length) return { conflictos: conflictos };
  if (cambios.length) {
    agregarFilas('Historial', COLS_HISTORIAL, cambios.map(c => [ahora(), usuario.nombre, 'lonas', p.codigo, l.pestana,
      letraColumna(l.col[c.campo] + 1) + (l.fila + 1), c.dato, c.antes, String(c.despues)]));
    cambios.forEach(c => l.hoja.getRange(l.fila + 1, l.col[c.campo] + 1).setValue(c.despues));
    SpreadsheetApp.flush();
  }
  return { sinFila: false, escritos: cambios.map(c => c.dato) };
}

/* ---------- ENVÍO A LA PLANILLA DE LA EMPRESA ---------- */
function nombreDestino() { return PLANILLA_DESTINO_ID === PLANILLA_EMPRESA_ID ? 'empresa' : 'prueba'; }

// Lee el registro y junta lo pendiente por producto (si se midió dos veces, vale lo último).
// Lo enviado a la copia de prueba vuelve a quedar pendiente al cambiar a la planilla real.
// Con "todo" incluye también lo ya enviado; lo descartado nunca se cuenta.
function leerPendientes(todo) {
  const hoja = hojaRegistro('Registro', COLS_REGISTRO);
  const filas = hoja.getDataRange().getValues();
  const i = {};
  COLS_REGISTRO.forEach(c => { i[c] = filas[0].indexOf(c); if (i[c] < 0) throw new Error('falta la columna "' + c + '" en tu registro'); });
  const porCodigo = {};
  filas.slice(1).forEach((f, n) => {
    const codigo = String(f[i['Codigo']]).trim();
    const estado = norm(f[i['Estado']]);
    if (!codigo || estado === ESTADO.DESCARTADO) return;
    if (!todo && [ESTADO.LONAS, ESTADO.LONAS_SIN_FILA].indexOf(estado) !== -1) return;
    if (!todo && estado === ESTADO.ENVIADO && norm(f[i['Destino']]) === nombreDestino()) return;
    const p = porCodigo[norm(codigo)] = porCodigo[norm(codigo)] || { codigo: codigo, ref: String(f[i['Referencia']]), filas: [], valores: {} };
    p.filas.push(n + 2);
    const v = c => f[i[c]];
    const poner = (campo, valor) => { if (valor !== '') p.valores[campo] = valor; };
    const medida = g => v(g + ' largo') === '' ? '' : [v(g + ' largo'), v(g + ' ancho'), v(g + ' alto')].join(' x ');
    poner('medidaProducto', medida('Prod'));
    poner('pesoProducto', v('Prod peso'));
    poner('medidaBulto', medida('Bulto'));
    poner('pesoBulto', v('Bulto peso'));
    poner('unidadesBulto', v('Unidades x bulto'));
    poner('unidadesPaquete', v('Unidades x paquete'));
    poner('paquetesBulto', v('Paquetes x bulto'));
    poner('piezas', v('Piezas'));
    poner('medidaDisco', v('Diametro') === '' ? '' : v('Diametro') + ' x ' + v('Disco alto'));
    if (todo) poner('interna', v('Interna ancho') === '' ? '' : v('Interna ancho') + ' x ' + v('Interna largo'));
  });
  return { hoja: hoja, indice: i, productos: Object.keys(porCodigo).map(k => porCodigo[k]) };
}

function letraColumna(n) { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = (n - 1 - r) / 26; } return s; }

// Abre las pestañas de medidas y arma un índice código → dónde está
function abrirPlanilla(id) {
  const libro = SpreadsheetApp.openById(id);
  const indice = {};
  PESTANAS_MEDIDAS.forEach(nombre => {
    const hoja = libro.getSheetByName(nombre);
    if (!hoja) return;
    const rango = hoja.getDataRange();
    const valores = rango.getValues();
    const codigos = hoja.getRange(1, 1, valores.length, 1).getDisplayValues();
    const titulos = valores[0].map(norm);
    const columnas = {};
    Object.keys(CAMPOS).forEach(c => {
      const pos = CAMPOS[c].columnas.map(t => titulos.indexOf(t)).filter(x => x >= 0)[0];
      if (pos !== undefined) columnas[c] = pos;
    });
    const pestana = { nombre: nombre, hoja: hoja, valores: valores, columnas: columnas };
    codigos.forEach((f, n) => {
      const k = norm(f[0]);
      if (n === 0 || !k || k.charAt(0) === '#') return;
      (indice[k] = indice[k] || []).push({ pestana: pestana, fila: n });
    });
  });
  return indice;
}

function ubicar(indice, p) { return indice[norm(p.codigo)] || indice[norm(p.ref)] || []; }

function esVacio(v) { return VALORES_VACIOS.indexOf(norm(v)) !== -1; }

// "38,5X33.5 x18" y "38.5 x 33.5 x 18" son la misma medida
function claveValor(v) {
  const s = norm(v).replace(/(cm|kgs?)\b/g, '').replace(/,/g, '.');
  return s.split(/x/).map(t => { const n = Number(t.trim()); return t.trim() !== '' && isFinite(n) ? String(n) : t.trim(); }).join('x');
}

// Compara lo pendiente con la planilla de destino, dato por dato
function comparar(pendientes) {
  const indice = abrirPlanilla(PLANILLA_DESTINO_ID);
  const cambios = [], sinLugar = [], iguales = [];
  pendientes.productos.forEach(p => {
    const lugares = ubicar(indice, p);
    Object.keys(p.valores).forEach(campo => {
      const base = { codigo: p.codigo, campo: campo, dato: CAMPOS[campo].nombre, despues: p.valores[campo] };
      const lugar = lugares[0];
      if (!lugar) { sinLugar.push(Object.assign(base, { motivo: 'el producto no está en la planilla' })); return; }
      if (lugares.length > 1) { sinLugar.push(Object.assign(base, { motivo: 'el código está repetido en la planilla' })); return; }
      const col = lugar.pestana.columnas[campo];
      if (col === undefined) { sinLugar.push(Object.assign(base, { motivo: 'la pestaña ' + lugar.pestana.nombre + ' no tiene esa columna' })); return; }
      const antes = lugar.pestana.valores[lugar.fila][col];
      Object.assign(base, {
        antes: String(antes), pestana: lugar.pestana.nombre, celda: letraColumna(col + 1) + (lugar.fila + 1),
        conflicto: !esVacio(antes)
      });
      if (claveValor(antes) === claveValor(base.despues)) { iguales.push(base); return; }
      Object.defineProperty(base, 'rango', { value: () => lugar.pestana.hoja.getRange(lugar.fila + 1, col + 1) });
      cambios.push(base);
    });
  });
  return { cambios: cambios, sinLugar: sinLugar, iguales: iguales };
}

function vistaPrevia() {
  const r = comparar(leerPendientes());
  return {
    destino: nombreDestino(),
    nombrePlanilla: SpreadsheetApp.openById(PLANILLA_DESTINO_ID).getName(),
    cambios: r.cambios, sinLugar: r.sinLugar, iguales: r.iguales.length
  };
}

// body.cambios: lo que el admin marcó, tal como lo vio en la vista previa.
// Se vuelve a leer todo: si algo cambió entremedio, ese dato no se escribe.
function enviar(body, usuario) {
  const pedidos = body.cambios || [];
  return conCandado(() => {
    const pendientes = leerPendientes();
    const actual = {};
    comparar(pendientes).cambios.forEach(c => { actual[norm(c.codigo) + '|' + c.campo] = c; });

    const historial = [], omitidos = [];
    try {
      pedidos.forEach(q => {
        const c = actual[norm(q.codigo) + '|' + q.campo];
        const datos = { codigo: q.codigo, dato: (CAMPOS[q.campo] || {}).nombre || q.campo };
        if (!c || c.antes !== String(q.antes) || claveValor(c.despues) !== claveValor(q.despues)) {
          omitidos.push(Object.assign(datos, { motivo: 'cambió desde la vista previa' })); return;
        }
        const rango = c.rango();
        if (rango.getFormula()) { omitidos.push(Object.assign(datos, { motivo: 'la celda tiene una fórmula' })); return; }
        rango.setValue(c.despues);
        historial.push([ahora(), usuario.nombre, nombreDestino(), c.codigo, c.pestana, c.celda, c.dato, c.antes, String(c.despues)]);
      });
      SpreadsheetApp.flush();
    } finally {
      // Aunque algo falle a la mitad, queda anotado lo que sí se escribió
      if (historial.length) agregarFilas('Historial', COLS_HISTORIAL, historial);
    }
    actualizarEstados(pendientes, usuario);
    borrarCache('consulta');
    return { escritos: historial.length, omitidos: omitidos };
  });
}

// Revisa cómo quedó la planilla y marca cada fila del registro
function actualizarEstados(pendientes, usuario) {
  const r = comparar(pendientes);
  const marcar = lista => lista.reduce((o, c) => { o[norm(c.codigo)] = true; return o; }, {});
  const quedan = marcar(r.cambios), sinLugar = marcar(r.sinLugar);
  pendientes.productos.forEach(p => {
    const k = norm(p.codigo);
    const estado = quedan[k] ? ESTADO.PENDIENTE : sinLugar[k] ? ESTADO.SIN_LUGAR : ESTADO.ENVIADO;
    const listo = estado === ESTADO.ENVIADO;
    p.filas.forEach(f => pendientes.hoja.getRange(f, pendientes.indice['Estado'] + 1, 1, 4)
      .setValues([[estado, listo ? nombreDestino() : '', listo ? ahora() : '', listo ? usuario.nombre : '']]));
  });
}

function descartar(body) {
  return conCandado(() => {
    const pendientes = leerPendientes();
    const p = pendientes.productos.filter(x => norm(x.codigo) === norm(body.codigo))[0];
    if (!p) throw new Error('ese producto no tiene medidas pendientes');
    p.filas.forEach(f => pendientes.hoja.getRange(f, pendientes.indice['Estado'] + 1).setValue(ESTADO.DESCARTADO));
    borrarCache('consulta');
    return {};
  });
}

// Lo que ya se sabe de un producto, para no medir dos veces
function ficha(body) {
  const p = buscarProducto(body.codigo);
  const lugares = ubicar(abrirPlanilla(PLANILLA_EMPRESA_ID), p);
  const empresa = [];
  if (lugares.length === 1) {
    const l = lugares[0];
    Object.keys(l.pestana.columnas).forEach(c => {
      const v = l.pestana.valores[l.fila][l.pestana.columnas[c]];
      if (!esVacio(v)) empresa.push({ dato: CAMPOS[c].nombre, valor: String(v) });
    });
  }
  const tipo = tipoLona(p);
  const l = tipo && ubicarLona(p, tipo);
  const mio = leerPendientes().productos.filter(x => norm(x.codigo) === norm(p.codigo))[0];
  return {
    enPlanilla: lugares.length > 0,
    empresa: empresa,
    lonas: tipo ? {
      enPlanilla: !!l,
      datos: l ? Object.keys(l.col).filter(k => !esVacio(l.valores[l.col[k]])).map(k => ({ dato: DATOS_LONAS[k], valor: String(l.valores[l.col[k]]) })) : []
    } : null,
    pendiente: mio ? Object.keys(mio.valores).map(c => ({ dato: CAMPOS[c].nombre, valor: String(mio.valores[c]) })) : []
  };
}

// Lo que hay que leer para saber las medidas. Se lee una vez y sirve para uno o para todos los productos
function leerFuentes() {
  const medido = {};
  leerPendientes(true).productos.forEach(x => { medido[norm(x.codigo)] = x.valores; });
  return { indice: abrirPlanilla(PLANILLA_EMPRESA_ID), medido: medido, lonas: {} };
}

// Medidas de un producto para quien vende. Manda la planilla de lonas, después la de la empresa
// y, si no está en ninguna, lo último medido en bodega. Cada dato es [nombre, valor, unidad, orden]
function armarMedidas(p, f) {
  const tipo = tipoLona(p);
  if (tipo && !f.lonas[tipo]) f.lonas[tipo] = leerHojaLonas(tipo);
  const l = tipo && ubicarLona(p, tipo, f.lonas[tipo]);
  const deLonas = k => l && l.col[k] !== undefined && !esVacio(l.valores[l.col[k]]) ? l.valores[l.col[k]] : '';
  const lugares = ubicar(f.indice, p);
  const medido = f.medido[norm(p.codigo)] || {};
  const buscar = campo => {
    if (lugares.length === 1) {
      const col = lugares[0].pestana.columnas[campo];
      const v = col === undefined ? '' : lugares[0].pestana.valores[lugares[0].fila][col];
      if (!esVacio(v)) return v;
    }
    return medido[campo] === undefined ? '' : medido[campo];
  };
  const datos = [];
  const agregar = (dato, valor, unidad, orden) => { if (valor !== '') datos.push([dato, String(valor), unidad, orden || '']); };
  if (tipo) {
    agregar(tipo === 'HTTC' ? 'Tapa desplegada' : 'Lona extendida', deLonas('interna') || medido.interna || '', 'cm', 'Ancho x Largo');
    agregar('Accesorio', deLonas('accesorio'), 'cm');
  }
  agregar(tipo ? 'Caja' : 'Producto', deLonas('caja') || buscar('medidaProducto'), 'cm');
  agregar(tipo ? 'Peso de la caja' : 'Peso del producto', deLonas('peso') || buscar('pesoProducto'), 'kg');
  agregar('Diámetro x alto', buscar('medidaDisco'), 'cm');
  agregar('Piezas del set', buscar('piezas'), '');
  agregar('Bulto', buscar('medidaBulto'), 'cm');
  agregar('Peso del bulto', buscar('pesoBulto'), 'kg');
  ['unidadesBulto', 'unidadesPaquete', 'paquetesBulto'].forEach(c => agregar(CAMPOS[c].nombre, buscar(c), ''));
  return datos;
}

// Un producto, siempre leído de las planillas en el momento
function consultar(body) { return { datos: armarMedidas(buscarProducto(body.codigo), leerFuentes()) }; }

// Todos los productos de una vez: la página los guarda en el teléfono y los muestra al instante
function consulta() {
  const guardada = leerCache('consulta');
  if (guardada) return guardada;
  const f = leerFuentes();
  const medidas = {};
  const productos = catalogoGuardado().productos;
  productos.forEach(p => {
    try { const d = armarMedidas(p, f); if (d.length) medidas[p.codigo] = d; }
    catch (err) { /* código repetido en la planilla de lonas: al abrir el producto se muestra el error */ }
  });
  const r = { version: VERSION_SCRIPT, productos: productos.map(p => [p.codigo, p.ref, p.desc, p.familia, p.subfamilia]), medidas: medidas };
  guardarCache('consulta', r);
  return r;
}

/* ---------- CACHÉ: evita abrir las planillas en cada pedido ---------- */
const CACHE_SEGUNDOS = 600;
const CACHE_TROZO = 90000; // Google acepta hasta 100 KB por dato, así que se guarda comprimido y en trozos

function guardarCache(nombre, objeto) {
  try {
    const texto = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(objeto))).getBytes());
    const trozos = {};
    const n = Math.ceil(texto.length / CACHE_TROZO);
    const id = String(Date.now()); // para no mezclar trozos de dos copias distintas
    for (let t = 0; t < n; t++) trozos[nombre + '_' + id + '_' + t] = texto.slice(t * CACHE_TROZO, (t + 1) * CACHE_TROZO);
    const cache = CacheService.getScriptCache();
    cache.putAll(trozos, CACHE_SEGUNDOS);
    cache.put(nombre, id + '|' + n, CACHE_SEGUNDOS);
  } catch (err) { console.warn('No se pudo guardar la caché: ' + err); }
}

function leerCache(nombre) {
  try {
    const cache = CacheService.getScriptCache();
    const indice = cache.get(nombre);
    if (!indice) return null;
    const [id, n] = indice.split('|');
    const llaves = Array.from({ length: Number(n) }, (_, t) => nombre + '_' + id + '_' + t);
    const trozos = cache.getAll(llaves);
    if (llaves.some(k => !trozos[k])) return null;
    const bytes = Utilities.base64Decode(llaves.map(k => trozos[k]).join(''));
    return JSON.parse(Utilities.ungzip(Utilities.newBlob(bytes, 'application/x-gzip')).getDataAsString());
  } catch (err) { console.warn('No se pudo leer la caché: ' + err); return null; }
}

function borrarCache(nombre) { CacheService.getScriptCache().remove(nombre); }

/* ---------- AYUDAS ---------- */
function ahora() { return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd HH:mm'); }

function conCandado(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// Devuelve la pestaña del registro y la crea con sus títulos si no existe
function hojaRegistro(nombre, titulos) {
  const libro = SpreadsheetApp.openById(REGISTRO_ID);
  let hoja = libro.getSheetByName(nombre);
  if (!hoja) {
    hoja = libro.insertSheet(nombre);
    hoja.getRange(1, 1, 1, titulos.length).setValues([titulos]).setFontWeight('bold');
    hoja.setFrozenRows(1);
  } else if (hoja.getLastColumn() < titulos.length) {
    // Se agregaron columnas al final desde que se creó la pestaña
    const faltan = titulos.length - hoja.getMaxColumns();
    if (faltan > 0) hoja.insertColumnsAfter(hoja.getMaxColumns(), faltan);
    hoja.getRange(1, 1, 1, titulos.length).setValues([titulos]).setFontWeight('bold');
  }
  return hoja;
}

function agregarFilas(nombre, titulos, filas) {
  const hoja = hojaRegistro(nombre, titulos);
  const rango = hoja.getRange(hoja.getLastRow() + 1, 1, filas.length, titulos.length);
  // Los textos van en formato texto: si no, Sheets convierte códigos como "12-5" en fechas
  rango.setNumberFormats(filas.map(f => f.map(v => typeof v === 'number' ? '0.###' : '@')));
  rango.setValues(filas);
}

/* Ejecuta esta función una vez desde el editor: pide los permisos y revisa que todo esté conectado */
function probarPermisos() {
  UrlFetchApp.fetch('https://www.google.com', { muteHttpExceptions: true });
  const cat = leerCatalogo();
  Logger.log('OK, catálogo de la empresa: ' + cat.productos.length + ' productos (stock del ' + cat.fechaStock + ')');
  Logger.log('OK, las medidas se envían a: ' + SpreadsheetApp.openById(PLANILLA_DESTINO_ID).getName());
  hojaRegistro('Registro', COLS_REGISTRO);
  Logger.log('OK, tu registro: ' + SpreadsheetApp.openById(REGISTRO_ID).getName());
  Object.keys(LONAS).forEach(t => {
    if (!SpreadsheetApp.openById(LONAS_ID).getSheetByName(LONAS[t].pestana)) throw new Error('falta la pestaña ' + LONAS[t].pestana);
  });
  Logger.log('OK, lonas y tapas: ' + SpreadsheetApp.openById(LONAS_ID).getName());
  const raiz = DriveApp.getFolderById(CARPETA_RAIZ_ID);
  carpetaHija(raiz, NOMBRE_CARPETA_FOTOS);
  Logger.log('OK, las fotos se guardan en: ' + raiz.getName() + '/' + NOMBRE_CARPETA_FOTOS);
}
