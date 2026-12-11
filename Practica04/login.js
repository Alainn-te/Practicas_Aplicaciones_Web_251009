/**
 * MecaGest - Interacciones del formulario de login (login.html).
 * La seguridad real se valida SIEMPRE en el servidor (login.php).
 */
document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('.login-form');
  const usuario = document.getElementById('usuario');
  const pass = document.getElementById('contrasena');
  const toggle = document.getElementById('togglePass');
  const caps = document.getElementById('capsWarning');
  const btn = document.getElementById('btnLogin');
  const csrf = document.getElementById('csrfToken');
  const aviso = document.getElementById('avisoLogin');
  const error = document.getElementById('errorLogin');

  // ---------- Mensajes que manda login.php / logout.php / sesion.js por la URL ----------
  // Solo se muestran textos fijos de esta lista; nunca se imprime lo que venga en la URL.
  const AVISOS = {
    requerida: 'Inicia sesión para acceder al sistema.',
    inactividad: 'Tu sesión se cerró por inactividad. Vuelve a iniciar sesión.',
    salida: 'Cerraste sesión correctamente.',
    desactivada: 'Tu cuenta fue desactivada. Comunícate con el administrador del taller.',
    registrado: 'Tu cuenta se creó correctamente. Ya puedes iniciar sesión.',
    recuperada: 'Tu contraseña se cambió correctamente. Ya puedes iniciar sesión con la nueva.',
  };
  const ERRORES = {
    credenciales: 'Usuario o contraseña incorrectos.',
    vacios: 'Escribe tu usuario y tu contraseña.',
    csrf: 'El formulario caducó. Recarga la página e inténtalo de nuevo.',
    bloqueado: 'Demasiados intentos fallidos. Intenta de nuevo en {min} minuto(s).',
    servidor: 'No se pudo conectar con el servidor. Abre la página desde XAMPP (http://localhost/...).',
    bd: 'No se pudo conectar con la base de datos. Inicia MySQL en XAMPP e importa database/mecagest.sql.',
  };

  const mostrar = (caja, texto) => {
    caja.textContent = texto;
    caja.hidden = false;
  };

  const params = new URLSearchParams(window.location.search);
  const codigoError = params.get('error');
  const codigoAviso = params.get('motivo');

  if (Object.prototype.hasOwnProperty.call(ERRORES, codigoError)) {
    const minutos = parseInt(params.get('min'), 10);
    mostrar(error, ERRORES[codigoError].replace('{min}', minutos > 0 ? minutos : 5));
  } else if (Object.prototype.hasOwnProperty.call(AVISOS, codigoAviso)) {
    mostrar(aviso, AVISOS[codigoAviso]);
  }

  // Si hubo error, se vuelve a escribir el usuario que se intentó (se guardó al enviar).
  try {
    const anterior = sessionStorage.getItem('mecagest_usuario');
    if ((codigoError || codigoAviso === 'registrado' || codigoAviso === 'recuperada') && anterior) {
      usuario.value = anterior;
      pass.focus();
    }
  } catch (e) { /* sessionStorage no disponible */ }

  // ---------- Token CSRF y sesión activa (los da sesion.php) ----------
  btn.disabled = true;
  fetch('sesion.php', { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then((datos) => {
      if (datos.estado === 'ok') {
        // Ya hay sesión iniciada: directo a la página principal.
        window.location.replace('registrohorarios.html');
        return;
      }
      csrf.value = datos.csrf;
      btn.disabled = false;
    })
    .catch(() => {
      aviso.hidden = true;
      mostrar(error, ERRORES.servidor);
    });

  // ---------- Mostrar / ocultar contraseña ----------
  toggle.addEventListener('click', () => {
    const visible = pass.type === 'text';
    pass.type = visible ? 'password' : 'text';
    toggle.textContent = visible ? 'Mostrar' : 'Ocultar';
    toggle.setAttribute('aria-pressed', String(!visible));
    toggle.setAttribute('aria-label', visible ? 'Mostrar contraseña' : 'Ocultar contraseña');
    pass.focus();
  });

  // ---------- Aviso de Bloq Mayús activado ----------
  const revisarMayus = (ev) => {
    if (typeof ev.getModifierState === 'function') {
      caps.hidden = !ev.getModifierState('CapsLock');
    }
  };
  pass.addEventListener('keydown', revisarMayus);
  pass.addEventListener('keyup', revisarMayus);
  pass.addEventListener('blur', () => { caps.hidden = true; });

  // ---------- Validación básica y bloqueo de doble envío ----------
  form.addEventListener('submit', (ev) => {
    usuario.value = usuario.value.trim();
    if (!usuario.value || !pass.value) {
      ev.preventDefault();
      aviso.hidden = true;
      mostrar(error, ERRORES.vacios);
      (usuario.value ? pass : usuario).focus();
      return;
    }
    try { sessionStorage.setItem('mecagest_usuario', usuario.value); } catch (e) { /* sin storage */ }
    btn.disabled = true;
    btn.querySelector('span').textContent = 'Verificando…';
    pass.type = 'password';
  });

  // Si el navegador regresa a esta página desde el historial, se reactiva el botón.
  window.addEventListener('pageshow', (ev) => {
    if (ev.persisted) window.location.reload();
  });
});
