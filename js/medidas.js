/* Pestaña Medidas: quien pide fotos busca un código, ve sus medidas y, si faltan, pide que lo midan */
let consultaActual = null; // producto elegido

function textoTipo(r){ return r.tipo === 'medida' ? 'Medida' : 'Foto'; }

async function initMedidas(){
  const msg = document.getElementById('consultaMsg');
  if(await cargarCatalogoMedir(msg, initMedidas)) renderConsultaResultados();
}

function renderConsultaResultados(){
  pintarResultados(document.getElementById('consultaResultados'), document.getElementById('consultaBuscar').value, verMedidas);
}

// "17.3 x 63 x 14" y "171x63x14" se muestran igual: 171 x 63 x 14 cm
function textoMedida(d){
  const v = String(d.valor).trim();
  if(!/^[\d.,\sx]+$/i.test(v)) return v; // "no", o algo escrito a mano en la planilla
  return v.replace(/\./g, ',').split(/\s*x\s*/i).join(' x ') + (d.unidad ? ' ' + d.unidad : '');
}

async function verMedidas(codigo){
  const p = (medirCatalogo || []).find(x=>x.codigo === codigo);
  if(!p) return;
  consultaActual = p;
  document.getElementById('consultaBusqueda').style.display = 'none';
  document.getElementById('consultaFicha').style.display = 'block';
  document.getElementById('consultaProducto').innerHTML = `<div class="producto">${escapeHtml(p.codigo)}</div>
    <div class="meta">${escapeHtml(p.desc)}</div>
    <div class="meta">${escapeHtml([p.familia, p.subfamilia].filter(v=>v && v !== '-').join(' / '))}</div>`;
  const el = document.getElementById('consultaDatos');
  document.getElementById('consultaPedir').innerHTML = '';
  el.innerHTML = '<div class="hint">Buscando las medidas...</div>';
  try{
    const { datos } = await medirAccion('consultar', { codigo });
    if(consultaActual !== p) return; // ya eligió otro
    el.innerHTML = datos.length
      ? `<dl class="consulta-lista">${datos.map(d=>`<dt>${escapeHtml(d.dato)}${d.orden ? `<span>${escapeHtml(d.orden)}</span>` : ''}</dt><dd>${escapeHtml(textoMedida(d))}</dd>`).join('')}</dl>`
      : '<div class="empty">Este producto todavía no tiene medidas.</div>';
    renderPedirMedida(datos.length > 0);
  }catch(e){
    console.error(e);
    if(consultaActual !== p) return;
    el.innerHTML = '<div class="hint">No se pudieron leer las medidas. <button class="btn secondary small" id="consultaReintentar">Reintentar</button></div>';
    document.getElementById('consultaReintentar').addEventListener('click', ()=> verMedidas(codigo));
  }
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
    if(numero) document.getElementById('consultaPedir').innerHTML = `<div class="hint">Solicitud ${padNum(numero)} enviada. Cuando esté lista la verás en Mis solicitudes.</div>`;
  }catch(e){
    console.error(e);
    showToast('No se pudo enviar. Revisa tu conexión e intenta de nuevo.', true);
  }
  btn.disabled = false;
}

function volverAConsultar(){
  consultaActual = null;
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

document.getElementById('consultaBuscar').addEventListener('input', renderConsultaResultados);
document.getElementById('consultaVolver').addEventListener('click', volverAConsultar);
