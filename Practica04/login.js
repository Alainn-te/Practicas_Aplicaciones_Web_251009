/**
 * MecaGest - Interacciones del formulario de login.
 * Archivo externo (no en línea) para respetar la política CSP "script-src 'self'".
 * La seguridad real se valida SIEMPRE en el servidor (login.php).
 */
document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('.login-form');
  const usuario = document.getElementById('usuario');
  const pass = document.getElementById('contrasena');
  const toggle = document.getElementById('togglePass');
  const caps = document.getElementById('capsWarning');
  const btn = document.getElementById('btnLogin');

  // Mostrar / ocultar contraseña
  toggle.addEventListener('click', () => {
    const visible = pass.type === 'text';
    pass.type = visible ? 'password' : 'text';
    toggle.textContent = visible ? 'Mostrar' : 'Ocultar';
    toggle.setAttribute('aria-pressed', String(!visible));
    toggle.setAttribute('aria-label', visible ? 'Mostrar contraseña' : 'Ocultar contraseña');
    pass.focus();
  });

  // Aviso de Bloq Mayús activado
  const revisarMayus = (ev) => {
    if (typeof ev.getModifierState === 'function') {
      caps.hidden = !ev.getModifierState('CapsLock');
    }
  };
  pass.addEventListener('keydown', revisarMayus);
  pass.addEventListener('keyup', revisarMayus);
  pass.addEventListener('blur', () => { caps.hidden = true; });

  // Validación básica y bloqueo de doble envío
  form.addEventListener('submit', (ev) => {
    usuario.value = usuario.value.trim();
    if (!usuario.value || !pass.value) {
      ev.preventDefault();
      (usuario.value ? pass : usuario).focus();
      return;
    }
    btn.disabled = true;
    btn.querySelector('span').textContent = 'Verificando…';
    pass.type = 'password';
  });
});
