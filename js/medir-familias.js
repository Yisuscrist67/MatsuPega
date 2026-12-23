/* Qué se pide en la pestaña Medir según la familia del producto.
   Para cambiar un formulario basta con editar FORMULARIOS_MEDIR: cada grupo es un título y su lista de campos.
   Si se inventa un campo nuevo, también hay que guardarlo en apps-script/medidas.gs */

// tipo: 'cm' y 'kg' aceptan decimales, 'entero' no, 'accesorio' acepta 161, 160x15 o no
const CAMPOS_MEDIR = {
  'interna.ancho':     { label: 'Ancho (cm)', tipo: 'cm' },
  'interna.largo':     { label: 'Largo (cm)', tipo: 'cm' },
  'interna.accesorio': { label: 'Accesorio (cm)', tipo: 'accesorio', nuevo: true },
  'producto.largo':    { label: 'Largo (cm)', tipo: 'cm' },
  'producto.ancho':    { label: 'Ancho (cm)', tipo: 'cm' },
  'producto.alto':     { label: 'Alto (cm)', tipo: 'cm' },
  'producto.peso':     { label: 'Peso (kg)', tipo: 'kg' },
  'producto.piezas':   { label: 'Piezas del set', tipo: 'entero', nuevo: true },
  'disco.diametro':    { label: 'Diámetro (cm)', tipo: 'cm', nuevo: true },
  'disco.alto':        { label: 'Alto (cm)', tipo: 'cm', nuevo: true },
  'bulto.largo':       { label: 'Largo (cm)', tipo: 'cm' },
  'bulto.ancho':       { label: 'Ancho (cm)', tipo: 'cm' },
  'bulto.alto':        { label: 'Alto (cm)', tipo: 'cm' },
  'bulto.peso':        { label: 'Peso (kg)', tipo: 'kg' },
  'bulto.unidades':        { label: 'Unidades por bulto', tipo: 'entero' },
  'bulto.unidadesPaquete': { label: 'Unidades por paquete', tipo: 'entero', nuevo: true },
  'bulto.paquetes':        { label: 'Paquetes por bulto', tipo: 'entero', nuevo: true }
};

const MEDIDA_PRODUCTO = ['producto.largo', 'producto.ancho', 'producto.alto', 'producto.peso'];
const MEDIDA_BULTO = ['bulto.largo', 'bulto.ancho', 'bulto.alto', 'bulto.peso'];
const BULTO_CON_UNIDADES = { titulo: 'Caja o bulto', campos: [...MEDIDA_BULTO, 'bulto.unidades'] };
const AYUDA_INTERNA = 'Anótala como <b>Ancho x Largo</b>, en cm. Es opcional y sirve para ver si calza con el vehículo. Si tiene dos anchos, anota el mayor.';

const FORMULARIOS_MEDIR = {
  lona: [
    { titulo: 'Medida interna de la lona extendida (Ancho x Largo)', campos: ['interna.ancho', 'interna.largo'], ayuda: AYUDA_INTERNA, queda: 'medirQuedaInterna' },
    { titulo: 'Caja del producto', campos: MEDIDA_PRODUCTO, queda: 'medirQuedaCaja' },
    { ...BULTO_CON_UNIDADES, titulo: 'Agregar bulto', plegado: true }
  ],
  tapa: [
    { titulo: 'Medida interna de la tapa desplegada (Ancho x Largo)', campos: ['interna.ancho', 'interna.largo', 'interna.accesorio'],
      ayuda: AYUDA_INTERNA + ' El accesorio puede ser <b>161</b>, <b>160x15</b> o <b>no</b>.', queda: 'medirQuedaInterna' },
    { titulo: 'Caja del producto', campos: MEDIDA_PRODUCTO, queda: 'medirQuedaCaja' },
    { ...BULTO_CON_UNIDADES, titulo: 'Agregar bulto', plegado: true }
  ],
  pastillas: [{ titulo: 'Caja del juego', campos: MEDIDA_PRODUCTO }, BULTO_CON_UNIDADES],
  ampolletas: [
    { titulo: 'Producto', campos: MEDIDA_PRODUCTO },
    { titulo: 'Caja o bulto', campos: [...MEDIDA_BULTO, 'bulto.unidadesPaquete', 'bulto.paquetes'] }
  ],
  pisos: [
    { titulo: 'Set completo', campos: [...MEDIDA_PRODUCTO, 'producto.piezas'] },
    { titulo: 'Caja o bulto', campos: MEDIDA_BULTO }
  ],
  decorativos: [{ titulo: 'Set completo', campos: MEDIDA_PRODUCTO }],
  discos: [{ titulo: 'Producto', campos: ['disco.diametro', 'disco.alto', 'producto.peso'] }],
  // Impacto, neblineros y todo lo que no tenga uno propio
  general: [{ titulo: 'Producto', campos: MEDIDA_PRODUCTO }, BULTO_CON_UNIDADES]
};

// Familias completas
const FORMULARIO_POR_FAMILIA = {
  'pastillas': 'pastillas', 'ampolletas': 'ampolletas', 'disco de freno': 'discos', 'tambor de freno': 'discos'
};
// "Equipamiento" mezcla de todo: se separa por subfamilia, igual que las pestañas de la empresa
const FORMULARIO_POR_SUBFAMILIA = {
  'set de pisos': 'pisos', 'bandeja baul': 'pisos',
  'biseles': 'decorativos', 'kit decorativo': 'decorativos', 'cubre manillas': 'decorativos', 'cubre retrovisor': 'decorativos',
  'bota de agua': 'decorativos', 'cromo mascara': 'decorativos', 'moldura': 'decorativos', 'pegatina led': 'decorativos', 'tapa bencinera': 'decorativos'
};

function formularioDe(p){
  const tipo = tipoLona(p);
  if(tipo) return tipo === 'HTTC' ? 'tapa' : 'lona';
  const limpio = s => sinTildes(s || '').trim().replace(/\s+/g, ' ');
  const familia = limpio(p.familia);
  return FORMULARIO_POR_FAMILIA[familia] || (familia === 'equipamiento' && FORMULARIO_POR_SUBFAMILIA[limpio(p.subfamilia)]) || 'general';
}

function htmlFormulario(nombre){
  const campo = clave => {
    const [g, c] = clave.split('.'), { label, tipo } = CAMPOS_MEDIR[clave], id = `m_${g}_${c}`;
    const teclado = { entero: 'numeric', accesorio: 'text' }[tipo] || 'decimal';
    return `<div class="field"><label for="${id}">${label}</label><input type="text" inputmode="${teclado}" autocomplete="off" id="${id}" data-g="${g}" data-c="${c}"></div>`;
  };
  return FORMULARIOS_MEDIR[nombre].map(g=>{
    const cuerpo = (g.ayuda ? `<div class="medir-ayuda">${g.ayuda}</div>` : '')
      + `<div class="medir-grid${g.campos.length === 2 ? ' dos' : ''}">${g.campos.map(campo).join('')}</div>`
      + (g.queda ? `<div class="medir-queda" id="${g.queda}" aria-live="polite"></div>` : '');
    return g.plegado ? `<details class="medir-plegado"><summary>${g.titulo}</summary>${cuerpo}</details>` : `<h3 class="section">${g.titulo}</h3>${cuerpo}`;
  }).join('');
}
