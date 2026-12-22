/* Pantalla de carga: se ve primero, mientras se revisa si hay una sesión guardada */
const CARGA_AVISO_MS = 10000; // si pasa este tiempo sin respuesta, ofrece reintentar
let timerCarga = null;

// true si marcó "Recordarme por 15 días" en este teléfono y todavía no se cumplen
function sesionGuardada(){
  try { return Date.now() < Number(localStorage.getItem('session_expiration')); } catch(_){ return false; }
}

function cargaVisible(){ return document.getElementById('cargando').style.display !== 'none'; }

function mostrarCarga(texto){
  document.getElementById('cargandoTexto').textContent = texto;
  document.getElementById('cargandoAyuda').hidden = true;
  document.getElementById('cargandoGiro').hidden = false;
  document.getElementById('cargando').style.display = 'flex';
  clearTimeout(timerCarga);
  timerCarga = setTimeout(()=> fallaCarga('Está tardando más de lo normal. Revisa tu conexión a internet.'), CARGA_AVISO_MS);
}

// Se queda en la pantalla de carga, con el motivo y un botón para reintentar.
// Si la respuesta llega después, la app entra igual.
function fallaCarga(texto){
  clearTimeout(timerCarga);
  document.getElementById('cargandoTexto').textContent = texto;
  document.getElementById('cargandoGiro').hidden = true;
  document.getElementById('cargandoAyuda').hidden = false;
}

function ocultarCarga(){
  clearTimeout(timerCarga);
  document.getElementById('cargando').style.display = 'none';
}

document.getElementById('cargandoReintentar').addEventListener('click', ()=> location.reload());
mostrarCarga(sesionGuardada() ? 'Verificando tu sesión...' : 'Cargando...');
