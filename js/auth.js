/* Login, registro, sesión y cierre de sesión */
/* ---------- GATE NAV ---------- */
document.getElementById('goLogin').addEventListener('click', ()=> switchGate('gateLogin'));
document.getElementById('goRegistro').addEventListener('click', ()=> switchGate('gateRegistro'));
document.getElementById('backFromLogin').addEventListener('click', ()=> switchGate('gateHome'));
document.getElementById('backFromRegistro').addEventListener('click', ()=> switchGate('gateHome'));
// Apretar Enter en un campo equivale a apretar el botón del formulario
[['loginUsuario','btnLogin'],['loginPass','btnLogin'],['regNombre','btnRegistro'],['regUsuario','btnRegistro'],['regPass','btnRegistro']]
  .forEach(([inputId, btnId])=>{
    document.getElementById(inputId).addEventListener('keydown', e=>{
      if(e.key === 'Enter'){ e.preventDefault(); document.getElementById(btnId).click(); }
    });
  });

// true mientras se crea una cuenta nueva: Firebase deja la sesión abierta un momento
// y no queremos que el escuchador de sesión la cierre antes de guardar el perfil
let registrando = false;

function switchGate(which){
  ['gateHome','gateLogin','gateRegistro'].forEach(id=>{
    document.getElementById(id).style.display = id===which ? (id==='gateHome' ? 'flex':'block') : 'none';
  });
}

// Cierra la sesión y deja el motivo escrito en el formulario de ingreso
function salirConAviso(motivo){
  session = null;
  localStorage.removeItem('session_expiration');
  switchGate('gateLogin');
  document.getElementById('loginMsg').textContent = motivo;
  mostrarIngreso();
  auth.signOut();
}

function mostrarIngreso(){
  ocultarCarga();
  document.getElementById('shell').style.display = 'none';
  document.getElementById('gate').style.display = 'block';
}

/* ---------- REGISTRO ---------- */
document.getElementById('btnRegistro').addEventListener('click', async ()=>{
  const nombre = limpiarNombre(document.getElementById('regNombre').value);
  const usuario = limpiarUsuario(document.getElementById('regUsuario').value);
  const pass = document.getElementById('regPass').value;
  const msg = document.getElementById('regMsg');
  const error = validarRegistro(nombre, usuario, pass);
  if(error){ msg.style.color = '#E08A8A'; msg.textContent = error; return; }
  msg.style.color = 'var(--canvas-dim)';
  msg.textContent = '';
  const btn = document.getElementById('btnRegistro');
  btn.disabled = true;
  registrando = true;
  let cred = null;
  try{
    cred = await auth.createUserWithEmailAndPassword(usuarioToEmail(usuario), pass);
    await db.collection('usuarios').doc(cred.user.uid).set({
      nombre, usuario, estado: 'pendiente', rol: null, fecha: new Date().toISOString()
    });
    await auth.signOut();
    msg.textContent = 'Tu solicitud fue enviada. Espera a que el admin apruebe tu acceso y te asigne un rol.';
    document.getElementById('regNombre').value='';
    document.getElementById('regUsuario').value='';
    document.getElementById('regPass').value='';
  }catch(e){
    msg.style.color = '#E08A8A';
    if(e.code === 'auth/email-already-in-use') msg.textContent = 'Ese nombre de usuario ya está en uso.';
    else if(e.code === 'auth/weak-password') msg.textContent = 'La contraseña es muy débil (mínimo 6 caracteres).';
    else msg.textContent = 'No se pudo enviar la solicitud. Intenta de nuevo.';
    console.error(e);
    // Si la cuenta se creó pero falló guardar el perfil, borrarla para que el
    // nombre de usuario no quede tomado por una cuenta sin perfil
    if(cred && cred.user) await cred.user.delete().catch(()=>{});
    if(auth.currentUser) await auth.signOut().catch(()=>{});
  }finally{
    registrando = false;
    btn.disabled = false;
  }
});

/* ---------- LOGIN ---------- */
document.getElementById('btnLogin').addEventListener('click', async ()=>{
  const usuario = document.getElementById('loginUsuario').value.trim();
  const pass = document.getElementById('loginPass').value;
  const remember = document.getElementById('rememberMe').checked;
  const msg = document.getElementById('loginMsg');
  msg.textContent = '';
  if(!usuario || !pass){ msg.textContent = 'Ingresa usuario y contraseña.'; return; }
  document.getElementById('gate').style.display = 'none';
  mostrarCarga('Entrando...');
  try{
    if(remember){
      // Si selecciona recordar por 15 días: persistencia LOCAL y guardamos la fecha límite
      await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
      const expireTime = Date.now() + (15 * 24 * 60 * 60 * 1000); // 15 días en ms
      localStorage.setItem('session_expiration', expireTime.toString());
    } else {
      // Si no lo marca: la sesión se cierra al cerrar la pestaña
      await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
      localStorage.removeItem('session_expiration');
    }

    await auth.signInWithEmailAndPassword(usuarioToEmail(usuario), pass);
    document.getElementById('loginUsuario').value='';
    document.getElementById('loginPass').value='';
  }catch(e){
    localStorage.removeItem('session_expiration');
    // Por seguridad no se dice cuál dato falló, ni si la cuenta existe o está bloqueada por intentos.
    // La falta de internet sí se avisa, porque no revela nada de la cuenta
    msg.textContent = e.code === 'auth/network-request-failed'
      ? 'No hay conexión a internet. Intenta de nuevo.'
      : 'Usuario y/o contraseña incorrectos.';
    mostrarIngreso();
    console.error(e);
  }
});

/* ---------- SESIÓN Y CONEXIÓN EN TIEMPO REAL ---------- */
// Se llama desde app.js cuando todos los archivos ya cargaron
function iniciarAuth(){
  auth.onAuthStateChanged((user) => {
    // Limpiar escuchadores previos si existen
    stopAllListeners();

    if (!user) {
      const estabaDentro = !!session;
      session = null;
      olvidarMedidas();
      cerrarMenuYa();
      hideConn();
      mostrarIngreso();
      // Solo volver al inicio si venía de la app; así no se borra el mensaje
      // de "solicitud enviada" ni el formulario de login con su aviso
      if (estabaDentro) switchGate('gateHome');
      return;
    }

    // Recién creada desde "Solicitar acceso": el formulario de registro se encarga
    if (registrando) return;

    // Verificar expiración de 15 días
    const expireTimeStr = localStorage.getItem('session_expiration');
    if (expireTimeStr) {
      const expireTime = parseInt(expireTimeStr, 10);
      if (Date.now() > expireTime) {
        salirConAviso('Se cumplieron los 15 días de tu sesión. Vuelve a ingresar.');
        return;
      }
    }

    if (!cargaVisible()) {
      document.getElementById('gate').style.display = 'none';
      mostrarCarga('Verificando tu sesión...');
    }

    // Escuchar el perfil del usuario actual en TIEMPO REAL
    unsubscribeUserDoc = db.collection('usuarios').doc(user.uid).onSnapshot((docSnap) => {
      if (!docSnap.exists) {
        // Sin internet Firestore responde "no existe" desde la memoria del teléfono:
        // eso no significa que la cuenta no esté, así que no se cierra la sesión
        if (docSnap.metadata.fromCache) {
          if (!session) fallaCarga('No hay conexión. Tu sesión sigue guardada: apenas vuelva internet, entras.');
          return;
        }
        // El admin borró a esta persona: se elimina también su cuenta de ingreso y el nombre de usuario queda libre.
        // Una recién creada no se toca: puede estar registrándose en otra pestaña
        if (Date.now() - Date.parse(user.metadata.creationTime) > 10 * 60 * 1000) {
          user.delete().catch(e => console.warn('La cuenta se borrará en el próximo ingreso:', e));
        }
        salirConAviso('Esta cuenta ya no existe. Si la necesitas, solicita acceso de nuevo.');
        return;
      }

      const u = docSnap.data();

      if (u.estado !== 'aprobado') {
        salirConAviso(u.estado === 'rechazado'
          ? 'Tu solicitud de acceso fue rechazada.'
          : 'Tu cuenta aún está pendiente de aprobación.');
        return;
      }

      const prevRole = session ? session.role : null;
      session = { role: u.rol, nombre: u.nombre, uid: user.uid, usuario: u.usuario };

      // Si cambió de rol o es la primera carga
      if (!prevRole || prevRole !== u.rol) {
        startApp();
      } else {
        document.getElementById('whoName').textContent = session.nombre + ' · ' + roleLabel(session.role);
      }
    }, (err) => {
      console.error("Error reconectando usuario:", err);
      setConn(false, err);
      if (!session) fallaCarga('No se pudo verificar tu sesión. Revisa tu conexión a internet.');
    });
  });
}

function stopAllListeners() {
  if (unsubscribeUserDoc) { unsubscribeUserDoc(); unsubscribeUserDoc = null; }
  if (unsubscribeRequests) { unsubscribeRequests(); unsubscribeRequests = null; }
  if (unsubscribeProductos) { unsubscribeProductos(); unsubscribeProductos = null; }
  if (unsubscribeUsuarios) { unsubscribeUsuarios(); unsubscribeUsuarios = null; }
  if (timerHoja) { clearInterval(timerHoja); timerHoja = null; }
}

document.getElementById('btnLogout').addEventListener('click', async ()=>{
  cerrarReporte();
  cerrarEnvio();
  stopAllListeners();
  localStorage.removeItem('session_expiration');
  await auth.signOut();
  session = null;
  document.getElementById('shell').style.display='none';
  document.getElementById('gate').style.display='block';
  switchGate('gateHome');
});
