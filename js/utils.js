/* Estado compartido y funciones de ayuda */
let data = { requests: [], productos: {}, usuarios: {} };
let session = null;
let expandedId = null;

// Desuscripciones de escuchadores Firestore
let unsubscribeRequests = null;
let unsubscribeProductos = null;
let unsubscribeUsuarios = null;
let unsubscribeUserDoc = null;

function usuarioToEmail(u){ return u.trim().toLowerCase().replace(/\s+/g,'') + EMAIL_DOMAIN; }
/* ---------- Reglas de registro (las mismas están en firestore.rules) ---------- */
// Usuario: solo letras a-z, sin números, espacios ni tildes; puede llevar . o _ entre letras
const USUARIO_REGEX = /^[a-z]+([._][a-z]+)*$/;
// Nombre: al menos nombre y apellido, solo letras (con tildes y ñ) separadas por un espacio
const NOMBRE_REGEX = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+( [A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)+$/;

function limpiarNombre(s){ return s.trim().replace(/\s+/g, ' '); }
function limpiarUsuario(s){ return s.trim().toLowerCase(); }

// Devuelve el mensaje de error, o '' si está bien
function validarRegistro(nombre, usuario, pass){
  if(!nombre || !usuario || !pass) return 'Completa todos los campos.';
  if(nombre.length > 60) return 'El nombre es muy largo (máximo 60 caracteres).';
  if(!NOMBRE_REGEX.test(nombre)) return 'Escribe tu nombre y apellido, solo con letras.';
  if(usuario.length < 3 || usuario.length > 20) return 'El usuario debe tener entre 3 y 20 caracteres.';
  if(/\d/.test(usuario)) return 'El usuario no puede tener números.';
  if(!USUARIO_REGEX.test(usuario)) return 'El usuario solo puede tener letras sin tildes (puedes usar . o _ entre medio).';
  if(pass.length < 6) return 'La contraseña debe tener al menos 6 caracteres.';
  return '';
}

// Clave del producto en Firestore. Los códigos con "/" llevan guion porque Firestore no acepta "/"
function normProd(s){ return s.trim().toLowerCase().replace(/\s+/g,' ').replace(/\//g,'-'); }
function padNum(n){ return '#' + String(n||0).padStart(4,'0'); }
function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
// Solo deja pasar fotos (data:image/...) o links https, ya escapados para ir dentro de href/src
function safeImgUrl(u){
  const s = String(u || '');
  return /^(data:image\/|https:\/\/)/i.test(s) ? escapeHtml(s) : '';
}
function fmtDate(iso){
  if(!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('es-CL', {day:'2-digit', month:'short'}) + ' · ' + d.toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit'});
}
function showToast(msg, isError){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast show' + (isError ? ' error' : '');
  setTimeout(()=>{ t.classList.remove('show'); }, 2500);
}
/* ---------- PERFILES ---------- */
// Orden en que aparecen en las listas del admin
const ROLES = [
  { id:'vendedora',      nombre:'Vendedora' },
  { id:'encargado_area', nombre:'Encargado de área' },
  { id:'dueno',          nombre:'Dueño' },
  { id:'encargado',      nombre:'Encargado de bodega' },
  { id:'admin',          nombre:'Admin' }
];
function roleLabel(r){ const x = ROLES.find(o=>o.id===r); return x ? x.nombre : '(sin rol)'; }
function opcionesRol(actual){
  return ROLES.map(o=>`<option value="${o.id}" ${o.id===actual?'selected':''}>${o.nombre}</option>`).join('');
}

// Perfiles que piden fotos (ven "Nueva solicitud" y "Mis solicitudes")
const ROLES_SOLICITANTES = ['vendedora', 'encargado_area', 'dueno'];
function esSolicitante(rol){ return ROLES_SOLICITANTES.includes(rol); }

/* ---------- PRIORIDAD (según quién pide) ---------- */
const PRIORIDAD_POR_ROL = { dueno:'alta', encargado_area:'media', vendedora:'normal' };
const PRIORIDAD_NIVEL = { alta:2, media:1, normal:0 };
function prioridadDe(r){ return r.prioridad || 'normal'; } // las solicitudes antiguas no la tienen
function etiquetaPrioridad(p){ return { alta:'Prioridad alta', media:'Prioridad media', normal:'' }[p] || ''; }

// Parte de la imagen que tiene algo, con un pequeño margen. Se busca en una copia chica para que sea rápido
function recorteSinFondo(img){
  const escala = Math.min(1, 400 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * escala)), h = Math.max(1, Math.round(img.height * escala));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  let x1 = w, y1 = h, x2 = -1, y2 = -1;
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
    if(px[(y * w + x) * 4 + 3] < 20) continue;
    x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y);
  }
  let sinFondo = false;
  for(let i = 3; i < px.length && !sinFondo; i += 4) sinFondo = px[i] < 20;
  if(x2 < 0 || !sinFondo) return { x: 0, y: 0, w: img.width, h: img.height };
  const margen = Math.round(Math.max(x2 - x1, y2 - y1) * 0.04) + 1;
  x1 = Math.max(0, x1 - margen); y1 = Math.max(0, y1 - margen);
  x2 = Math.min(w, x2 + 1 + margen); y2 = Math.min(h, y2 + 1 + margen);
  return { x: x1 / escala, y: y1 / escala, w: (x2 - x1) / escala, h: (y2 - y1) / escala, sinFondo };
}

// Una foto sin fondo se guarda sin fondo, para que se vea el color de la página. A Drive va en PNG; dentro de
// Firestore (liviana) va en WebP, porque ahí cada solicitud admite 1 MB. Safari no crea WebP: ahí queda sobre blanco
function resizeImage(file, maxW, liviana){
  return new Promise((resolve, reject)=>{
    const reader = new FileReader();
    reader.onload = (e)=>{
      const img = new Image();
      img.onload = ()=>{
        const r = /png|webp/.test(file.type) ? recorteSinFondo(img) : { x: 0, y: 0, w: img.width, h: img.height };
        let w = Math.round(r.w), h = Math.round(r.h);
        if(w > maxW){ h = Math.round(h * (maxW / w)); w = maxW; }
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, w, h);
        if(r.sinFondo){
          const url = liviana ? canvas.toDataURL('image/webp', 0.8) : canvas.toDataURL('image/png');
          if(!liviana || url.startsWith('data:image/webp')){ resolve(url); return; }
          ctx.globalCompositeOperation = 'destination-over'; // pinta detrás de la foto
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, w, h);
        }
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
