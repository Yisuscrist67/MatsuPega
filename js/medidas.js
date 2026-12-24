/* Pestaña Medidas: se busca un código, se ven sus medidas y, si faltan, se pide que lo midan.
   La ven todos los perfiles. El admin no pide; él y los encargados pueden anotarlas ahí mismo */
let consultaActual = null;    // producto elegido
let consultaMedidas = null;   // { codigo: [[dato, valor, unidad, orden]] } de todos los productos
let consultaFecha = 0;        // cuándo se bajaron
let consultaBajando = null;
const CONSULTA_COPIA = 'consulta_medidas';   // copia en el teléfono, para mostrarlas al instante
const CONSULTA_VIGENCIA_MS = 5 * 60 * 1000;

function textoTipo(r){ return r.tipo === 'medida' ? 'Medida' : 'Foto'; }

/* ---------- Tener todas las medidas a mano ---------- */
function usarConsulta({ version, productos, medidas }){ medirVersion = version || 0; if(!medirConStock) medirCatalogo = armarCatalogo(productos); consultaMedidas = medidas; }

// Usa la copia del teléfono si la hay y baja la última en segundo plano
function prepararConsulta(){
  if(!consultaMedidas){
    try{ const copia = JSON.parse(localStorage.getItem(CONSULTA_COPIA)); if(copia) usarConsulta(copia); }catch(e){ console.warn(e); }
  }
  if(!consultaBajando && Date.now() - consultaFecha > CONSULTA_VIGENCIA_MS){
    const quien = session.uid;
    consultaBajando = medirAccion('consulta').then(({ version, productos, medidas })=>{
      if(!session || session.uid !== quien) return; // cerró la sesión mientras bajaba
      usarConsulta({ version, productos, medidas });
      consultaFecha = Date.now();
      try{ localStorage.setItem(CONSULTA_COPIA, JSON.stringify({ version, productos, medidas })); }catch(e){ console.warn('Sin espacio para la copia:', e); }
    }).finally(()=>{ consultaBajando = null; });
  }
  return consultaBajando || Promise.resolve();
}

// Al salir de la cuenta no queda nada guardado en el teléfono
function olvidarMedidas(){
  medirCatalogo = null; medirConStock = false; consultaMedidas = null; consultaFecha = 0; consultaActual = null; consultaBajando = null;
  try{ localStorage.removeItem(CONSULTA_COPIA); }catch(e){}
  document.getElementById('consultaBuscar').value = '';
  document.getElementById('consultaResultados').innerHTML = '';
  volverAConsultar();
  cerrarFormMedir();
}

async function initMedidas(){
  const msg = document.getElementById('consultaMsg');
  const listo = ()=>{ msg.textContent = medirCatalogo.length + ' productos. Busca por código o por nombre.'; renderConsultaResultados(); };
  const bajada = prepararConsulta();
  if(consultaMedidas) listo(); else msg.textContent = 'Cargando las medidas...';
  try{ await (consultaMedidas ? bajada.catch(e=> console.warn(e)) : bajada); }
  catch(e){
    console.error(e);
    msg.innerHTML = 'No se pudieron cargar las medidas: ' + escapeHtml(e.message) + ' <button class="btn secondary small" data-reintentar>Reintentar</button>';
    msg.querySelector('[data-reintentar]').addEventListener('click', initMedidas);
    return;
  }
  if(consultaMedidas) listo();
}

function renderConsultaResultados(){
  pintarResultados(document.getElementById('consultaResultados'), document.getElementById('consultaBuscar').value, verMedidas);
}

// "17.3 x 63 x 14" y "171x63x14" se muestran igual: 171 x 63 x 14 cm
function textoMedida(valor, unidad){
  const v = String(valor).trim();
  if(!/^[\d.,\sx]+$/i.test(v)) return v; // "no", o algo escrito a mano en la planilla
  return v.replace(/\./g, ',').split(/\s*x\s*/i).join(' x ') + (unidad ? ' ' + unidad : '');
}

async function verMedidas(codigo){
  const p = (medirCatalogo || []).find(x=>x.codigo === codigo);
  if(!p) return;
  consultaActual = p;
  consultaPintado = null;
  renderAvisoFotos();
  document.getElementById('consultaBusqueda').style.display = 'none';
  document.getElementById('consultaFicha').style.display = 'block';
  document.getElementById('consultaProducto').innerHTML = `<div class="producto">${escapeHtml(partesCodigo(p).titulo)}</div>${htmlOem(p)}
    <div class="meta">${escapeHtml(p.desc)}</div>
    <div class="meta">${escapeHtml([p.familia, p.subfamilia].filter(v=>v && v !== '-').join(' / '))}</div>`;
  const nota = document.getElementById('consultaNota');
  const agregar = document.getElementById('consultaAgregar');
  agregar.innerHTML = puedeMedir() ? '<button class="btn" id="btnAgregarMedida">Agregar medidas</button>' : '';
  if(puedeMedir()) document.getElementById('btnAgregarMedida').addEventListener('click', ()=> irAMedir(codigo));
  const guardadas = consultaMedidas ? consultaMedidas[codigo] || [] : null;
  if(guardadas){ pintarMedidas(guardadas); renderPedirMedida(guardadas.length > 0); }
  else {
    document.getElementById('consultaDatos').innerHTML = '<div class="hint">Buscando las medidas...</div>';
    document.getElementById('consultaPedir').innerHTML = '';
  }
  nota.textContent = guardadas ? 'Comprobando que sea lo último...' : '';
  // Lo guardado se muestra al instante; por si alguien lo cambió recién, se revisa en la planilla
  try{
    const { datos } = await medirAccion('consultar', { codigo });
    if(consultaMedidas) consultaMedidas[codigo] = datos;
    if(consultaActual !== p) return; // ya eligió otro
    const cambio = !guardadas || JSON.stringify(datos) !== JSON.stringify(guardadas);
    if(cambio) pintarMedidas(datos);
    if(!guardadas) renderPedirMedida(datos.length > 0);
    nota.textContent = !guardadas ? '' : cambio ? 'Se actualizó recién.' : 'Al día.';
  }catch(e){
    console.error(e);
    if(consultaActual !== p) return;
    if(guardadas){ nota.textContent = 'No se pudo comprobar si hubo cambios.'; return; }
    document.getElementById('consultaDatos').innerHTML = '<div class="hint">No se pudieron leer las medidas. <button class="btn secondary small" id="consultaReintentar">Reintentar</button></div>';
    document.getElementById('consultaReintentar').addEventListener('click', ()=> verMedidas(codigo));
  }
}

let consultaPintado = null; // { datos, fotos }: lo que se ve ahora
function pintarMedidas(datos){
  consultaPintado = { datos, fotos: fotosDePiso(consultaActual).join() };
  renderAvisoFotos();
  document.getElementById('consultaDatos').innerHTML = dibujosDe(consultaActual, datos) + (datos.length
    ? `<dl class="consulta-lista">${datos.map(([dato, valor, unidad, orden])=>`<dt>${escapeHtml(dato)}${orden ? `<span>${escapeHtml(orden)}</span>` : ''}</dt><dd>${escapeHtml(textoMedida(valor, unidad))}</dd>`).join('')}</dl>`
    : '<div class="empty">Este producto todavía no tiene medidas.</div>');
}

// Un piso sin fotos: lo dice y deja pedirlas con un botón
function renderAvisoFotos(){
  const el = document.getElementById('consultaFotos'), p = consultaActual;
  // Mientras no llegue el catálogo todavía no se sabe si hay fotos
  if(!p || formularioDe(p) !== 'pisos' || !Object.keys(data.productos).length || fotosDePiso(p).length){ el.innerHTML = ''; return; }
  const ya = data.requests.find(r=> r.tipo !== 'medida' && r.estado === 'pendiente' && normProd(r.producto || '') === normProd(p.codigo));
  const pide = session.role !== 'admin' && !ya, sube = ROLES_FOTOS_MEDIR.includes(session.role);
  el.innerHTML = `<div class="sin-fotos"><b>Fotos no encontradas</b>
    <p>${ya ? `Ya están pedidas: solicitud ${padNum(ya.numero)}, de ${escapeHtml(ya.vendedora || '')}.` : 'Este producto todavía no tiene fotos.'}</p>
    ${pide || sube ? `<div class="actions-row">${pide ? '<button class="btn" id="btnPedirFotos">Pedir fotos</button>' : ''}${sube ? '<button class="btn secondary" id="btnSubirFotos">Subir fotos</button>' : ''}</div>` : ''}</div>`;
  document.getElementById('btnPedirFotos')?.addEventListener('click', pedirFotos);
  document.getElementById('btnSubirFotos')?.addEventListener('click', ()=> irAMedir(p.codigo));
}

async function pedirFotos(e){
  const btn = e.currentTarget, codigo = consultaActual.codigo;
  btn.disabled = true;
  try{
    const numero = await enviarSolicitud({ tipo: 'foto', producto: codigo, origen: 'medidas',
      detalle: 'Pedida desde Medidas: el producto no tiene fotos. Desde arriba, con todas las piezas del set.' });
    if(numero) showToast(`Solicitud ${padNum(numero)} enviada.`);
  }catch(err){
    console.error(err);
    showToast('No se pudo enviar. Revisa tu conexión e intenta de nuevo.', true);
  }
  btn.disabled = false;
}

// Llegó un cambio de solicitudes o de fotos mientras se mira un producto
function refrescarConsulta(){
  if(!consultaActual) return;
  if(consultaPintado && consultaPintado.fotos !== fotosDePiso(consultaActual).join()) pintarMedidas(consultaPintado.datos);
  else renderAvisoFotos();
}

// Solo las que salieron del botón "Pedir fotos": las otras pueden pedir algo puntual y se cierran desde el Tablero
async function completarPedidosDeFoto(codigo, fotos){
  const links = fotos.filter(f=>f.estado === 'lista').map(f=>linkFotoDrive(f.id));
  const pedidos = data.requests.filter(r=> r.origen === 'medidas' && r.tipo === 'foto' && r.estado === 'pendiente' && normProd(r.producto || '') === normProd(codigo));
  if(!links.length || !pedidos.length) return;
  try{
    await Promise.all(pedidos.map(r=> db.collection('requests').doc(r.id).update({ fotos: links, estado: 'completada', fechaCompletada: new Date().toISOString(), atendidoPor: session.nombre })));
    showToast('Fotos subidas y solicitud lista: ' + codigo);
  }catch(e){ console.error(e); showToast('Las fotos se subieron, pero la solicitud no se pudo cerrar. Ciérrala desde el Tablero.', true); }
}

function pedidoPendiente(codigo){
  return data.requests.find(r=> r.tipo === 'medida' && r.estado === 'pendiente' && normProd(r.producto || '') === normProd(codigo));
}

function renderPedirMedida(tieneAlgo){
  const el = document.getElementById('consultaPedir');
  const ya = pedidoPendiente(consultaActual.codigo);
  if(ya){
    el.innerHTML = `<div class="hint">Ya hay una solicitud pendiente para medirlo: ${padNum(ya.numero)}, de ${escapeHtml(ya.vendedora || '')}.</div>`;
    return;
  }
  if(session.role === 'admin'){ el.innerHTML = ''; return; }
  el.innerHTML = `<h3 class="section">${tieneAlgo ? '¿Falta algún dato?' : 'Pedir que lo midan'}</h3>
    <div class="field"><label for="consultaDetalle">Qué medida necesitas (opcional)</label>
      <input type="text" id="consultaDetalle" maxlength="200" placeholder="Ej: medida interna, para una Hilux 2020"></div>
    <button class="btn" id="btnPedirMedida">Pedir medida a bodega</button>`;
  document.getElementById('btnPedirMedida').addEventListener('click', pedirMedida);
}

async function pedirMedida(){
  const codigo = consultaActual.codigo;
  const btn = document.getElementById('btnPedirMedida');
  btn.disabled = true;
  try{
    const numero = await enviarSolicitud({ tipo: 'medida', producto: codigo, detalle: document.getElementById('consultaDetalle').value.trim() });
    if(numero) document.getElementById('consultaPedir').innerHTML = `<div class="hint">Solicitud ${padNum(numero)} enviada. Cuando esté lista la verás en ${esSolicitante(session.role) ? 'Mis solicitudes' : 'el Tablero'}.</div>`;
  }catch(e){
    console.error(e);
    showToast('No se pudo enviar. Revisa tu conexión e intenta de nuevo.', true);
  }
  btn.disabled = false;
}

function volverAConsultar(){
  consultaActual = null; consultaPintado = null;
  document.getElementById('consultaFicha').style.display = 'none';
  document.getElementById('consultaBusqueda').style.display = 'block';
}

// Desde "Mis solicitudes" o el Tablero: abre la pestaña y va directo al producto
async function irAMedidas(codigo){ setTab('medidas'); await initMedidas(); verMedidas(codigo); }
async function irAMedir(codigo){
  setTab('medir');
  await initMedir();
  if(!medirCatalogo) return;
  if(medirActual && medirActual.codigo !== codigo && (hayMedidasEscritas() || medirFotos.some(f=>f.estado !== 'lista'))){
    showToast('Termina primero el producto que estás midiendo.', true); return;
  }
  if(!medirCatalogo.some(p=>p.codigo === codigo)){ showToast('Ese código ya no está en la planilla de la empresa.', true); return; }
  if(!medirActual || medirActual.codigo !== codigo) elegirProductoMedir(codigo);
}

// Al guardar medidas, las solicitudes de ese producto quedan listas
async function completarPedidosDeMedida(codigo){
  const cambios = { estado: 'completada', fechaCompletada: new Date().toISOString(), atendidoPor: session.nombre };
  const pedidos = data.requests.filter(r=> r.tipo === 'medida' && r.estado === 'pendiente' && normProd(r.producto || '') === normProd(codigo));
  await Promise.all(pedidos.map(r=> db.collection('requests').doc(r.id).update(cambios)));
  return pedidos.length;
}

// En Medir: qué pidió la vendedora de este producto
function renderPedidosEnMedir(codigo){
  const pedidos = data.requests.filter(r=> r.tipo === 'medida' && r.estado === 'pendiente' && normProd(r.producto || '') === normProd(codigo));
  document.getElementById('medirPedidos').innerHTML = pedidos.map(r=>
    `<div class="warning"><b>${escapeHtml(r.vendedora || 'Alguien')} pidió esta medida</b> (${padNum(r.numero)})${r.detalle ? `: ${escapeHtml(r.detalle)}` : ''}</div>`).join('');
}

document.getElementById('consultaBuscar').addEventListener('input', renderConsultaResultados);
document.getElementById('consultaVolver').addEventListener('click', volverAConsultar);
