/* Dibujos de la pestaña Medidas: una caja para los bultos y un boceto sobre la camioneta para lonas y tapas.
   Son SVG armados con los mismos números de la planilla: no descargan nada ni consultan nada más */

// "158,5x157,5" → [158.5, 157.5]. Devuelve null si no son exactamente `cuantos` números mayores que 0
function numerosMedida(valor, cuantos){
  const partes = String(valor).trim().replace(/,/g, '.').split(/\s*x\s*/i);
  if(partes.length !== cuantos || !partes.every(v=>/^\d+(\.\d+)?$/.test(v) && Number(v) > 0)) return null;
  return partes.map(Number);
}

// Nombre del lado y, debajo, su número
function rotuloDibujo(x, y, nombre, cm, ancla){
  const numero = cm ? String(cm).replace('.', ',') + ' cm' : 'Sin medir';
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${ancla}">${nombre}<tspan class="numero" x="${x.toFixed(1)}" dy="17">${numero}</tspan></text>`;
}

function svgDibujo(alto, titulo, cuerpo){
  return `<svg class="dibujo" viewBox="0 0 360 ${Math.ceil(alto)}" role="img" aria-label="${escapeHtml(titulo)}">${cuerpo}</svg>`;
}

// Caja en perspectiva, con las proporciones reales. Los rótulos van al lado de la arista que miden
function dibujarCaja([largo, ancho, alto], titulo, carton){
  const COS = 0.866, SEN = 0.5;
  const escala = Math.min(225 / ((largo + ancho) * COS), 190 / ((largo + ancho) * SEN + alto));
  // Un lado muy delgado se dibuja de al menos 4 puntos para que se alcance a ver
  const [l, a, h] = [largo, ancho, alto].map(v=>Math.max(4, v * escala));
  const x0 = 172 - (l - a) * COS / 2, y0 = 12 + (l + a) * SEN + h; // esquina de adelante, abajo
  const punto = (dl, da, dh)=> [x0 + (dl - da) * COS, y0 - (dl + da) * SEN - dh];
  const cara = (clase, ...puntos)=> `<polygon class="${clase}" points="${puntos.map(p=>p.map(n=>n.toFixed(1)).join()).join(' ')}"/>`;
  const [lx, ly] = punto(l / 2, 0, 0), [ax, ay] = punto(0, a / 2, 0), [hx, hy] = punto(l, 0, h / 2);
  const yAlto = hy - 3, yLargo = Math.max(ly + 22, yAlto + 38), yAncho = ay + 22;
  return svgDibujo(Math.max(yLargo, yAncho) + 26, titulo,
    `<g class="${carton ? 'carton' : 'espacio'}">`
    + cara('c-lado', punto(0,0,0), punto(0,a,0), punto(0,a,h), punto(0,0,h))
    + cara('c-frente', punto(0,0,0), punto(l,0,0), punto(l,0,h), punto(0,0,h))
    + cara('c-tapa', punto(0,0,h), punto(l,0,h), punto(l,a,h), punto(0,a,h)) + '</g>'
    + rotuloDibujo(lx + 10, yLargo, 'Largo', largo, 'start')
    + rotuloDibujo(Math.max(ax - 10, 68), yAncho, 'Ancho', ancho, 'end')
    + rotuloDibujo(hx + 10, yAlto, 'Alto', alto, 'start'));
}

// Vista desde arriba. La camioneta es genérica: muestra hacia dónde va cada medida, no si calza en un modelo
function dibujarSobreCamioneta(medida, tipo, titulo){
  const [ancho, largo] = medida || [158, 158]; // sin medir: boceto con los lados sin número
  const escala = Math.min(170 / ancho, 170 / largo), w = ancho * escala, h = largo * escala;
  const x = 160 - w / 2, y = 84, fin = y + h, xCota = x + w + 26, yCota = fin + 28;
  const linea = (clase, x1, y1, x2, y2)=> `<line class="${clase}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  const detalle = tipo === 'HTTC'
    ? linea('doblez', x, y + h / 3, x + w, y + h / 3) + linea('doblez', x, y + h * 2 / 3, x + w, y + h * 2 / 3) // 3 paneles
    : `<rect class="costura" x="${(x + 6).toFixed(1)}" y="${(y + 6).toFixed(1)}" width="${(w - 12).toFixed(1)}" height="${(h - 12).toFixed(1)}"/>`;
  return svgDibujo(yCota + 42, titulo,
    `<rect class="camioneta" x="${(x - 12).toFixed(1)}" y="6" width="${(w + 24).toFixed(1)}" height="${(h + 90).toFixed(1)}" rx="14"/>`
    + `<path class="vidrio" d="M${x + 4} 28H${x + w - 4}L${x + w - 14} 48H${x + 14}Z"/>`
    + `<text class="cabina" x="160" y="70" text-anchor="middle">Cabina</text>`
    + `<rect class="cubierta${medida ? '' : ' sin-medir'}" x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3"/>` + detalle
    + linea('cota', x, yCota, x + w, yCota) + linea('cota', x, yCota - 5, x, yCota + 5) + linea('cota', x + w, yCota - 5, x + w, yCota + 5)
    + linea('cota', xCota, y, xCota, fin) + linea('cota', xCota - 5, y, xCota + 5, y) + linea('cota', xCota - 5, fin, xCota + 5, fin)
    + rotuloDibujo(160, yCota + 18, 'Ancho', medida && ancho, 'middle')
    + rotuloDibujo(xCota + 10, y + h / 2 - 4, 'Largo', medida && largo, 'start'));
}

// Los pisos tienen formas que una caja no muestra: si hay fotos en la app, van esas
const MAX_FOTOS_PISO = 4;
function fotosDePiso(p){
  if(formularioDe(p) !== 'pisos') return [];
  return ((data.productos[normProd(p.codigo)] || {}).fotos || []).map(safeImgUrl).filter(Boolean).slice(-MAX_FOTOS_PISO);
}

// Todos los dibujos de un producto. Lo que no se puede dibujar (un texto, "no") queda solo en la lista
function dibujosDe(p, datos){
  const tipo = tipoLona(p);
  const valorDe = nombre => (datos.find(d=>d[0] === nombre) || [])[1] || '';
  const figuras = [];
  const agregar = (titulo, svg)=> figuras.push(`<figure><figcaption>${escapeHtml(titulo)}</figcaption>${svg}</figure>`);
  if(tipo){
    const titulo = tipo === 'HTTC' ? 'Tapa desplegada' : 'Lona extendida', valor = valorDe(titulo);
    const medida = numerosMedida(valor, 2);
    if(medida || !valor) agregar(titulo, dibujarSobreCamioneta(medida, tipo, `${titulo}: ${medida ? textoMedida(valor, 'cm') + ', ancho por largo' : 'sin medir'}`));
  }
  const fotos = fotosDePiso(p);
  fotos.forEach((url, i)=> agregar(fotos.length > 1 ? `Foto ${i + 1} de ${fotos.length}` : 'Foto',
    `<a class="foto-producto" href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="${escapeHtml(p.desc || p.codigo)}"></a>`));
  for(const nombre of ['Caja', 'Producto', 'Bulto']){
    if(nombre === 'Producto' && fotos.length) continue; // la foto reemplaza la caja del set; la medida sigue en la lista
    const medida = numerosMedida(valorDe(nombre), 3);
    // En pastillas, "Producto" es la caja del juego; en el resto es el espacio que ocupa la pieza
    const carton = nombre !== 'Producto' || formularioDe(p) === 'pastillas';
    if(medida) agregar(nombre, dibujarCaja(medida, `${nombre}: ${textoMedida(valorDe(nombre), 'cm')}, largo por ancho por alto`, carton));
  }
  return figuras.length ? `<div class="dibujos">${figuras.join('')}</div>` : '';
}
