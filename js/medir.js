/* Pestaña Medir: foto directa a Drive + medidas del producto y del bulto (admin y encargado) */
const ROLES_MEDIR = ['admin', 'encargado', 'encargado_area'];
const ROLES_FOTOS_MEDIR = ['admin', 'encargado']; // el encargado de área solo anota medidas
function puedeMedir(){ return !!session && ROLES_MEDIR.includes(session.role); }

let medirCatalogo = null;   // [{codigo, ref, desc, familia, subfamilia, b11, b3, texto}]
let medirConStock = false;  // el catálogo de Medidas viene sin stock; bodega y admin necesitan el de Medir
let medirFechaStock = '';
let medirCargando = false;
let medirVersion = 0;        // versión del script publicado; los campos nuevos necesitan la 3
let medirActual = null;     // producto elegido
let medirFotos = [];        // {dataUrl, estado:'subiendo'|'lista'|'error', id, producto}
let medirPrevia = null;     // última vista previa del envío
const MEDIR_MAX_RESULTADOS = 25;

async function medirAccion(accion, payload){
  if(!MEDIDAS_WEBAPP_URL) throw new Error('falta configurar MEDIDAS_WEBAPP_URL');
  const idToken = await auth.currentUser.getIdToken();
  // Sin "Content-Type": Apps Script no acepta la consulta previa que haría el navegador
  const res = await fetch(MEDIDAS_WEBAPP_URL, { method:'POST', body: JSON.stringify({ ...payload, accion, idToken }) });
  const json = await res.json();
  if(!json.ok) throw new Error(json.error || 'error desconocido');
  return json;
}

function medirEl(id){ return document.getElementById(id); }

/* ---------- Abrir la pestaña y cargar los códigos ---------- */
async function initMedir(){
  medirEl('medirFotosSeccion').style.display = ROLES_FOTOS_MEDIR.includes(session.role) ? 'block' : 'none';
  medirEl('medirEnvio').style.display = session.role === 'admin' && MEDIDAS_WEBAPP_URL ? 'block' : 'none';
  if(await cargarCatalogoMedir(medirEl('medirMsg'), initMedir)) renderMedirResultados();
}

// Los códigos de la empresa los usan Medir y Medidas. Devuelve true si están listos
async function cargarCatalogoMedir(msg, reintentar){
  if(medirCatalogo && (medirConStock || esSolicitante(session.role))){ msg.textContent = medirCatalogo.length + ' productos en la planilla de la empresa.'; return true; }
  if(medirCargando) return false;
  if(!MEDIDAS_WEBAPP_URL){
    msg.textContent = 'Falta activar esta pestaña: sigue los pasos de apps-script/LEEME-medidas.md.';
    return false;
  }
  medirCargando = true;
  msg.textContent = 'Cargando los códigos de la empresa...';
  try{
    const r = await medirAccion('catalogo');
    medirFechaStock = r.fechaStock || '';
    medirVersion = r.version || 0;
    medirCatalogo = armarCatalogo(r.productos);
    medirConStock = true;
    msg.textContent = medirCatalogo.length + ' productos en la planilla de la empresa.';
  }catch(e){
    console.error(e);
    msg.innerHTML = 'No se pudieron cargar los códigos: ' + escapeHtml(e.message) + ' <button class="btn secondary small" data-reintentar>Reintentar</button>';
    msg.querySelector('[data-reintentar]').addEventListener('click', reintentar);
  }
  medirCargando = false;
  return !!medirCatalogo;
}

function armarCatalogo(productos){
  return productos.map(([codigo, ref, desc, familia, subfamilia, b11, b3])=>({
    codigo, ref, desc, familia, subfamilia, b11, b3,
    texto: sinTildes([codigo, ref, desc, familia, subfamilia].join(' '))
  }));
}

function sinTildes(s){ return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

function buscarEnCatalogo(texto){
  const palabras = sinTildes(texto).trim().split(/\s+/).filter(Boolean);
  if(!palabras.length || !medirCatalogo) return [];
  const q = palabras.join(' ');
  const puntaje = p => sinTildes(p.codigo).startsWith(q) || sinTildes(p.ref).startsWith(q) ? 0 : sinTildes(p.codigo).includes(q) ? 1 : 2;
  return medirCatalogo.filter(p=> palabras.every(w=>p.texto.includes(w)))
    .map(p=>[puntaje(p), p]).sort((a,b)=> a[0]-b[0]).map(x=>x[1]);
}

function renderMedirResultados(){ pintarResultados(medirEl('medirResultados'), medirEl('medirBuscar').value, elegirProductoMedir); }

function pintarResultados(el, texto, alElegir){
  if(!texto.trim() || !medirCatalogo){ el.innerHTML = ''; return; }
  const items = buscarEnCatalogo(texto);
  if(!items.length){ el.innerHTML = '<div class="hint" style="margin-top:0;">Ningún producto coincide.</div>'; return; }
  el.innerHTML = items.slice(0, MEDIR_MAX_RESULTADOS).map(p=>`<button class="medir-item" data-codigo="${escapeHtml(p.codigo)}">
      <b>${escapeHtml(partesCodigo(p).titulo)}</b>${htmlOem(p)}<span>${escapeHtml(p.desc)}</span></button>`).join('')
    + (items.length > MEDIR_MAX_RESULTADOS ? `<div class="hint" style="margin:6px 0 0;">Hay ${items.length - MEDIR_MAX_RESULTADOS} más. Escribe algo más para acotar.</div>` : '');
  el.querySelectorAll('.medir-item').forEach(b=> b.addEventListener('click', ()=> alElegir(b.dataset.codigo)));
}

// Pastillas, discos y tambores se conocen por un código corto (M243, SM340, BK867, D633, T115) que se puede
// repetir: lo que cambia entre uno y otro es el OEM, que es la "Referencia interna" de Odoo.
// En la planilla vienen juntos y en cualquier orden: "0024204420 M243" o "M703 GDB1389"
const FAMILIAS_CON_OEM = ['pastillas', 'disco de freno', 'tambor de freno'];
function partesCodigo(p){
  const limpio = s => String(s || '').trim().replace(/\s+/g, ' ');
  const codigo = limpio(p.codigo), ref = limpio(p.ref), junto = ` ${codigo} `;
  const i = ref ? junto.indexOf(` ${ref} `) : -1;
  if(!FAMILIAS_CON_OEM.includes(limpio(p.familia).toLowerCase()) || codigo === ref || i === -1) return { titulo: codigo, oem: '' };
  const resto = limpio(junto.slice(0, i) + ' ' + junto.slice(i + ref.length + 1)).replace(/[ -]?Pastillas$/i, '');
  const corto = (resto.match(/^(?:\(?(?:SM|BK|CC|M|D|T)\d+[A-Z]*\)?(?:\/[A-Z]*\d+[A-Z]*)*(?: \/ | |$))+/i) || [''])[0];
  if(!corto) return { titulo: ref, oem: '' };
  // Lo que sobra es otro OEM: "CC1091 CCD6027E0B-60 o C-AL3Z-2001-A"
  return { titulo: corto.trim(), oem: limpio(ref + ' ' + resto.slice(corto.length)) };
}
function htmlOem(p){ const { oem } = partesCodigo(p); return oem ? `<div class="oem">OEM ${escapeHtml(oem)}</div>` : ''; }

// Las lonas (SRU) y tapas (HTTC) tienen dos medidas: la caja y el producto extendido.
// La misma regla está en tipoLona() de apps-script/medidas.gs
function tipoLona(p){
  if((p.subfamilia||'').trim().toLowerCase() === 'repuesto') return null;
  const m = [p.codigo, p.ref].map(c=>String(c).match(/^(?:O-)?(SRU|HTTC)-/i)).find(Boolean);
  return m ? m[1].toUpperCase() : null;
}

// Orden en que se escribe cada dato en la planilla de lonas
const ORDEN_LONAS = { 'Medida interna':'Ancho x Largo', 'Caja':'lado largo x lado corto x alto' };
function conOrden(dato){ return ORDEN_LONAS[dato] ? `${dato} (${ORDEN_LONAS[dato]})` : dato; }

// Muestra cómo va a quedar escrita la medida, para notar un ancho y largo cambiados antes de guardar
function mostrarComoQueda(){
  if(!medirActual || !tipoLona(medirActual)) return;
  const armar = (g, campos)=>{
    const v = campos.map(c=> leerNumero(medirEl(`m_${g}_${c}`).value, 2));
    return v.every(Boolean) ? v.map(n=>String(n).replace('.', ',')).join('x') : '';
  };
  const poner = (id, texto, orden)=>{ medirEl(id).innerHTML = texto ? `Se guarda así: <b>${texto}</b> (${orden})` : ''; };
  poner('medirQuedaInterna', armar('interna', ['ancho','largo']), ORDEN_LONAS['Medida interna']);
  const cambiados = leerNumero(medirEl('m_producto_ancho').value, 2) > leerNumero(medirEl('m_producto_largo').value, 2);
  poner('medirQuedaCaja', armar('producto', ['largo','ancho','alto']), ORDEN_LONAS['Caja'] + (cambiados ? '. Revisa: en Largo va el lado más largo' : ''));
}

/* ---------- Producto elegido ---------- */
function hayMedidasEscritas(){ return Array.from(document.querySelectorAll('#medirForm input[data-g]')).some(i=>i.value.trim()); }

async function elegirProductoMedir(codigo){
  medirActual = medirCatalogo.find(p=>p.codigo === codigo);
  if(!medirActual) return;
  medirFotos = [];
  medirEl('medirCampos').innerHTML = htmlFormulario(formularioDe(medirActual));
  limpiarMedidas();
  medirEl('medirBusqueda').style.display = 'none';
  medirEl('medirForm').style.display = 'block';
  const p = medirActual;
  const stock = [p.b11 && !p.b11.startsWith('#') ? 'B11: ' + p.b11 : '', p.b3 && !p.b3.startsWith('#') ? 'B3: ' + p.b3 : ''].filter(Boolean).join(' · ');
  medirEl('medirFicha').innerHTML = `<div class="producto">${escapeHtml(partesCodigo(p).titulo)}</div>${htmlOem(p)}
    <div class="meta">${escapeHtml(p.desc)}</div>
    <div class="meta">${escapeHtml([p.familia, p.subfamilia].filter(Boolean).join(' / '))}</div>
    ${stock ? `<div class="meta">Stock ${escapeHtml(stock)}${medirFechaStock ? ' (al ' + escapeHtml(medirFechaStock) + ')' : ''}</div>` : ''}`;
  renderMedirFotos();
  renderPedidosEnMedir(codigo);
  const previo = medirEl('medirPrevio');
  previo.textContent = 'Revisando si ya tiene medidas...';
  try{
    const f = await medirAccion('ficha', { codigo });
    if(medirActual !== p) return; // ya eligió otro
    const lista = (t, l)=> l.length ? `<div><b>${t}:</b> ${l.map(x=>escapeHtml(x.dato + ' ' + x.valor)).join(' · ')}</div>` : '';
    previo.innerHTML = (f.lonas ? lista('En la planilla de lonas', f.lonas.datos.map(x=>({ dato: conOrden(x.dato) + ':', valor: x.valor }))) : '') + lista('Ya en la empresa', f.empresa) + lista('Medido y por enviar', f.pendiente)
      + (f.enPlanilla ? '' : '<div>Este producto no tiene fila en la planilla de la empresa: sus medidas quedarán en tu registro.</div>')
      || 'Todavía no tiene medidas.';
  }catch(e){ if(medirActual === p) previo.textContent = 'No se pudo revisar si ya tiene medidas.'; console.error(e); }
}

function limpiarMedidas(){
  document.querySelectorAll('#medirForm input[data-g]').forEach(i=>{ i.value = ''; });
  medirEl('medirError').textContent = '';
  mostrarComoQueda();
}

function volverABuscar(){
  if(medirFotos.some(f=>f.estado === 'subiendo')){ showToast('Espera a que termine de subir la foto.', true); return; }
  const perdidas = medirFotos.some(f=>f.estado === 'error');
  if((hayMedidasEscritas() || perdidas) && !confirm(perdidas ? 'Hay fotos que no se subieron y se van a perder. ¿Salir igual?' : 'Hay medidas sin guardar. ¿Salir igual?')) return;
  cerrarFormMedir();
}
function cerrarFormMedir(){
  medirActual = null; medirFotos = []; limpiarMedidas();
  medirEl('medirForm').style.display = 'none';
  medirEl('medirBusqueda').style.display = 'block';
  medirEl('medirBuscar').value = '';
  renderMedirResultados();
}

/* ---------- Fotos: se suben solas apenas se toman ---------- */
async function alElegirFotos(e){
  const files = Array.from(e.target.files || []);
  e.target.value = ''; // permite volver a tomar otra con el mismo botón
  const producto = medirActual;
  if(!files.length || !producto) return;
  const nuevas = [];
  for(const file of files){
    let foto;
    try{ foto = { dataUrl: await resizeImage(file, 1600), estado:'subiendo', producto }; }
    catch(err){ showToast('Ese archivo no se pudo leer como foto.', true); continue; }
    if(medirActual === producto) medirFotos.push(foto);
    nuevas.push(foto);
    await subirFotoMedir(foto);
  }
  completarPedidosDeFoto(producto.codigo, nuevas);
}

function linkFotoDrive(id){ return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w1600'; }

async function subirFotoMedir(foto){
  foto.estado = 'subiendo'; renderMedirFotos();
  const p = foto.producto;
  try{
    // Si ya llegó a Drive y solo falló el catálogo, no la sube dos veces
    if(!foto.id) foto.id = (await medirAccion('subirFoto', { codigo: p.codigo, imagen: foto.dataUrl })).id;
    await db.collection('productos').doc(normProd(p.codigo)).set({
      nombreOriginal: p.codigo,
      categoria: p.familia || '',
      tieneFoto: true,
      fecha: new Date().toISOString(),
      origen: 'medir',
      fotos: firebase.firestore.FieldValue.arrayUnion(linkFotoDrive(foto.id))
    }, { merge: true });
    foto.estado = 'lista';
  }catch(err){
    console.error(err);
    foto.estado = 'error';
    showToast('La foto no se subió: ' + err.message, true);
  }
  renderMedirFotos();
}

function renderMedirFotos(){
  const texto = { subiendo:'Subiendo...', lista:'En Drive', error:'Reintentar' };
  const el = medirEl('medirFotos');
  el.innerHTML = medirFotos.map((f,i)=>`<div class="medir-foto ${f.estado}"><img src="${safeImgUrl(f.dataUrl)}" alt="Foto ${i+1}">
    ${f.estado === 'error' ? `<button data-i="${i}">${texto.error}</button>` : `<span>${texto[f.estado]}</span>`}</div>`).join('');
  el.querySelectorAll('button').forEach(b=> b.addEventListener('click', async ()=>{
    const foto = medirFotos[+b.dataset.i];
    await subirFotoMedir(foto);
    completarPedidosDeFoto(foto.producto.codigo, [foto]);
  }));
}

/* ---------- Medidas ---------- */
// Acepta coma o punto. Devuelve '' si está vacío y null si está mal escrito
function leerNumero(txt, decimales){
  const s = txt.trim();
  if(!s) return '';
  const ok = decimales ? new RegExp('^\\d{1,4}([.,]\\d{1,' + decimales + '})?$') : /^\d{1,6}$/;
  if(!ok.test(s)) return null;
  const n = Number(s.replace(',', '.'));
  return n > 0 ? n : null;
}

// Accesorio de una tapa: "161", "160 x 15" o "no". Se guarda con coma y sin espacios
function leerAccesorio(txt){
  const s = txt.trim().toLowerCase().replace(/\s+/g, '').replace(/\./g, ',');
  return !s || /^(no|\d{1,3}(,\d{1,2})?(x\d{1,3}(,\d{1,2})?)?)$/.test(s) ? s : null;
}

function leerFormMedidas(){
  const m = { interna:{}, producto:{}, bulto:{}, disco:{} };
  for(const i of document.querySelectorAll('#medirForm input[data-g]')){
    const { tipo, nuevo, label } = CAMPOS_MEDIR[i.dataset.g + '.' + i.dataset.c];
    const v = tipo === 'accesorio' ? leerAccesorio(i.value) : leerNumero(i.value, { entero:0, kg:3 }[tipo] ?? 2);
    if(v === null || (v && nuevo && medirVersion < 3)){
      const plegado = i.closest('details');
      if(plegado) plegado.open = true;
      i.focus();
      // Con el script anterior ese dato se perdería sin aviso
      if(v) throw new Error(`Todavía no se puede guardar "${label}": falta publicar la versión nueva del script.`);
      throw new Error(tipo === 'accesorio' ? `Revisa "${i.value}": el accesorio va como 161, 160x15 o no.`
        : `Revisa "${i.value}": escribe solo el número${tipo === 'entero' ? ', sin decimales' : ', por ejemplo 38,5'}.`);
    }
    m[i.dataset.g][i.dataset.c] = v;
  }
  for(const g of ['producto','bulto']){
    const llenos = ['largo','ancho','alto'].filter(k=>m[g][k]).length;
    if(llenos && llenos < 3) throw new Error(`Faltan datos en la medida del ${g}: van largo, ancho y alto.`);
  }
  if(!!m.interna.ancho !== !!m.interna.largo) throw new Error('Faltan datos en la medida interna: van ancho y largo.');
  if(!!m.disco.diametro !== !!m.disco.alto) throw new Error('Faltan datos: van diámetro y alto.');
  if(!hayMedidasEscritas()) throw new Error('Escribe al menos una medida, un peso o las unidades.');
  return m;
}

async function guardarMedidas(){
  const err = medirEl('medirError');
  err.textContent = '';
  let medidas;
  try{ medidas = leerFormMedidas(); }catch(e){ err.textContent = e.message; return; }
  if(medirFotos.some(f=>f.estado !== 'lista')){ err.textContent = 'Hay fotos que todavía no terminan de subir.'; return; }
  const btn = medirEl('btnGuardarMedidas');
  btn.disabled = true; btn.textContent = 'Guardando...';
  try{
    const codigo = medirActual.codigo;
    let r = await medirAccion('guardar', { codigo, medidas });
    if(r.conflictos){
      const detalle = r.conflictos.map(c=>`${conOrden(c.dato)}: hay ${c.antes}, mediste ${c.despues}`).join('\n');
      if(!r.puedeReemplazar) throw new Error('la planilla de lonas ya tiene otro dato (' + detalle.replace(/\n/g, '; ') + '). Avísale al admin.');
      if(!confirm(`La planilla de lonas ya tiene otro dato para ${codigo}:\n\n${detalle}\n\n¿Reemplazarlo?`)) throw new Error('dejaste el dato que ya estaba. Borra ese campo si quieres guardar el resto.');
      r = await medirAccion('guardar', { codigo, medidas, reemplazar: r.conflictos.map(({campo, antes})=>({campo, antes})) });
      if(r.conflictos) throw new Error('la planilla de lonas cambió recién. Vuelve a guardar.');
    }
    showToast(r.lonas && r.lonas.sinFila ? `Guardado, pero ${codigo} no está en la planilla de lonas.` : 'Medidas guardadas: ' + codigo, !!(r.lonas && r.lonas.sinFila));
    cerrarFormMedir();
    consultaFecha = 0; // la próxima vez que se abra Medidas, se bajan de nuevo
    // Va aparte: si falla, las medidas igual quedaron guardadas
    completarPedidosDeMedida(codigo)
      .then(n=>{ if(n) showToast(`Medidas guardadas y ${n === 1 ? 'solicitud lista' : n + ' solicitudes listas'}: ${codigo}`); })
      .catch(e=>{ console.error(e); showToast('Las medidas se guardaron, pero la solicitud no se pudo cerrar. Avísale a bodega.', true); });
  }catch(e){ console.error(e); err.textContent = 'No se guardó: ' + e.message; }
  btn.disabled = false; btn.textContent = 'Guardar medidas';
}

/* ---------- Envío a la planilla de la empresa (solo admin) ---------- */
async function abrirEnvio(){
  medirEl('envioModal').style.display = 'flex';
  medirEl('envioConfirmar').style.display = 'none';
  const el = medirEl('envioContenido');
  el.innerHTML = '<p class="modal-texto">Comparando con la planilla...</p>';
  try{ medirPrevia = await medirAccion('vistaPrevia'); renderEnvio(); }
  catch(e){ console.error(e); el.innerHTML = `<p class="modal-texto">No se pudo comparar: ${escapeHtml(e.message)}</p>`; }
}
function cerrarEnvio(){ medirEl('envioModal').style.display = 'none'; }

function renderEnvio(){
  const p = medirPrevia;
  const nConf = p.cambios.filter(c=>c.conflicto).length;
  let html = p.destino === 'prueba'
    ? `<div class="warning"><b>Modo prueba.</b> Se escribirá en «${escapeHtml(p.nombrePlanilla)}», no en la planilla de la empresa.</div>`
    : `<p class="modal-texto">Se escribirá en <b>«${escapeHtml(p.nombrePlanilla)}»</b>, la planilla que usa la empresa.</p>`;
  if(nConf) html += `<div class="warning"><b>${nConf} dato${nConf===1?'':'s'} ya tiene${nConf===1?'':'n'} otro valor.</b> No se cambia${nConf===1?'':'n'} a menos que lo${nConf===1?'':'s'} marques.</div>`;
  if(p.cambios.length){
    html += `<div class="rep-table-wrap"><table class="rep-table envio-tabla"><thead><tr><th></th><th>Producto</th><th>Hay ahora</th><th>Se enviará</th></tr></thead><tbody>`
      + p.cambios.map((c,i)=>`<tr class="${c.conflicto?'conflicto':''}">
        <td><input type="checkbox" data-i="${i}" ${c.conflicto?'':'checked'} aria-label="Enviar ${escapeHtml(c.dato)} de ${escapeHtml(c.codigo)}"></td>
        <td><b>${escapeHtml(c.codigo)}</b><br><span class="sub">${escapeHtml(c.dato)} · ${escapeHtml(c.pestana)} ${escapeHtml(c.celda)}</span>
          ${primeraDe(p.cambios, i) ? `<br><button class="envio-descartar" data-codigo="${escapeHtml(c.codigo)}">Descartar</button>` : ''}</td>
        <td>${c.antes.trim() ? escapeHtml(c.antes) : '<span class="sub">vacío</span>'}</td><td>${escapeHtml(c.despues)}</td></tr>`).join('')
      + '</tbody></table></div>';
  } else html += `<p class="modal-texto">No hay medidas nuevas para enviar.</p>`;
  if(p.iguales) html += `<p class="modal-texto">${p.iguales} dato${p.iguales===1?' ya está igual':'s ya están iguales'} en la planilla.</p>`;
  if(p.sinLugar.length) html += `<details class="envio-sin"><summary>${p.sinLugar.length} dato${p.sinLugar.length===1?'':'s'} sin lugar en la planilla (queda${p.sinLugar.length===1?'':'n'} en tu registro)</summary>
    ${p.sinLugar.map(c=>`<div><b>${escapeHtml(c.codigo)}</b> · ${escapeHtml(c.dato)}: ${escapeHtml(c.despues)} <span class="sub">(${escapeHtml(c.motivo)})</span></div>`).join('')}</details>`;
  const el = medirEl('envioContenido');
  el.innerHTML = html;
  el.querySelectorAll('input[data-i]').forEach(x=> x.addEventListener('change', textoBotonEnvio));
  el.querySelectorAll('.envio-descartar').forEach(b=> b.addEventListener('click', ()=> descartarMedidas(b)));
  textoBotonEnvio();
}
function primeraDe(lista, i){ return lista.findIndex(c=>c.codigo === lista[i].codigo) === i; }

function marcadosEnvio(){ return Array.from(document.querySelectorAll('#envioContenido input[data-i]:checked')).map(x=>medirPrevia.cambios[+x.dataset.i]); }

function textoBotonEnvio(){
  const btn = medirEl('envioConfirmar');
  const n = marcadosEnvio().length;
  // Sin cambios pero con datos iguales: el botón solo los da por enviados en el registro
  const soloIguales = !medirPrevia.cambios.length && medirPrevia.iguales > 0;
  btn.style.display = medirPrevia.cambios.length || soloIguales ? 'inline-block' : 'none';
  btn.disabled = !n && !soloIguales;
  btn.textContent = soloIguales ? 'Marcar como enviados' : `Enviar ${n} dato${n===1?'':'s'}`;
}

async function confirmarEnvio(){
  const btn = medirEl('envioConfirmar');
  const lista = marcadosEnvio();
  const pisa = lista.filter(c=>c.conflicto).length;
  if(pisa && !confirm(`Vas a reemplazar ${pisa} dato${pisa===1?'':'s'} que ya estaba${pisa===1?'':'n'} en la planilla. ¿Continuar?`)) return;
  btn.disabled = true; btn.textContent = 'Enviando...';
  try{
    const r = await medirAccion('enviar', { cambios: lista.map(({codigo, campo, antes, despues})=>({codigo, campo, antes, despues})) });
    showToast(r.omitidos.length ? `Se escribieron ${r.escritos}; ${r.omitidos.length} no, revísalos.` : r.escritos ? `Listo: ${r.escritos} dato${r.escritos===1?'':'s'} en la planilla.` : 'Listo, registro al día.', r.omitidos.length > 0);
    await abrirEnvio();
    if(r.omitidos.length) medirEl('envioContenido').insertAdjacentHTML('afterbegin',
      `<div class="warning"><b>No se escribieron:</b> ${r.omitidos.map(o=>escapeHtml(`${o.codigo}, ${o.dato} (${o.motivo})`)).join('; ')}</div>`);
  }catch(e){
    console.error(e);
    showToast('No se pudo enviar: ' + e.message, true);
    textoBotonEnvio();
  }
}

async function descartarMedidas(b){
  if(!confirm(`¿Descartar las medidas pendientes de ${b.dataset.codigo}? No se enviarán.`)) return;
  b.disabled = true;
  try{ await medirAccion('descartar', { codigo: b.dataset.codigo }); await abrirEnvio(); }
  catch(e){ showToast('No se pudo descartar: ' + e.message, true); b.disabled = false; }
}

medirEl('medirBuscar').addEventListener('input', renderMedirResultados);
medirEl('medirCampos').addEventListener('input', mostrarComoQueda);
medirEl('medirCamara').addEventListener('change', alElegirFotos);
medirEl('medirArchivo').addEventListener('change', alElegirFotos);
medirEl('btnTomarFoto').addEventListener('click', ()=> medirEl('medirCamara').click());
medirEl('btnElegirFoto').addEventListener('click', ()=> medirEl('medirArchivo').click());
medirEl('btnGuardarMedidas').addEventListener('click', guardarMedidas);
medirEl('medirVolver').addEventListener('click', volverABuscar);
medirEl('btnEnviarEmpresa').addEventListener('click', abrirEnvio);
medirEl('envioCerrar').addEventListener('click', cerrarEnvio);
medirEl('envioConfirmar').addEventListener('click', confirmarEnvio);
