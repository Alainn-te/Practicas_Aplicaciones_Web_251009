/**
 * MecaGest - Recuperar contraseña (recuperar.html).
 * Revisa los datos en la página y los envía a recuperar.php, que es quien
 * confirma la identidad y guarda la contraseña nueva.
 */
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('formRecuperar');
  const caja = document.getElementById('errorRecuperar');
  const boton = document.getElementById('btnRecuperar');
  const campo = (id) => document.getElementById(id);
  let csrf = '';

  // ---------- Mensajes ----------
  const mostrarCaja = (texto) => {
    caja.textContent = texto; // textContent: nunca se interpreta como HTML
    caja.hidden = !texto;
  };

  // Error debajo de un campo (en rojo), sin ventanas del navegador.
  function errorCampo(id, texto) {
    const input = campo(id);
    const contenedor = input.closest('.field');
    let nota = contenedor.querySelector('.field-error');
    if (!texto) {
      if (nota) nota.remove();
      input.classList.remove('invalido');
      input.removeAttribute('aria-invalid');
      return;
    }
    if (!nota) {
      nota = document.createElement('p');
      nota.className = 'field-error';
      nota.id = 'error-' + id;
      contenedor.appendChild(nota);
      input.setAttribute('aria-describedby', nota.id);
    }
    nota.textContent = texto;
    input.classList.add('invalido');
    input.setAttribute('aria-invalid', 'true');
  }

  // ---------- Reglas (las mismas que revisa recuperar.php) ----------
  function revisar() {
    const usuario = campo('recUsuario').value.trim();
    const correo = campo('recCorreo').value.trim().toLowerCase();
    const pass = campo('recPassword').value;
    const errores = {
      recUsuario: usuario ? '' : 'Escribe tu nombre de usuario.',
      recCorreo: /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(correo) ? '' : 'Escribe el correo con el que te registraste.',
      recFecha: campo('recFecha').value ? '' : 'Elige tu fecha de nacimiento.',
      recPassword: '',
      recConfirmar: campo('recConfirmar').value === pass ? '' : 'Las contraseñas no coinciden.'
    };
    if (pass.length < 8) errores.recPassword = 'La contraseña debe tener al menos 8 caracteres.';
    else if (!/[a-z]/.test(pass) || !/[A-Z]/.test(pass) || !/\d/.test(pass)) {
      errores.recPassword = 'Debe tener al menos una minúscula, una mayúscula y un número.';
    } else if (usuario && pass.toLowerCase().includes(usuario.toLowerCase())) {
      errores.recPassword = 'La contraseña no puede contener tu nombre de usuario.';
    }
    return errores;
  }

  // Al corregir un campo marcado, su error se actualiza.
  form.addEventListener('input', (e) => {
    if (!e.target.classList.contains('invalido')) return;
    errorCampo(e.target.id, revisar()[e.target.id]);
  });

  // ---------- Mostrar / ocultar contraseña ----------
  document.querySelectorAll('.toggle-pass').forEach((b) => {
    b.addEventListener('click', () => {
      const input = campo(b.dataset.ojo);
      const visible = input.type === 'text';
      input.type = visible ? 'password' : 'text';
      b.textContent = visible ? 'Mostrar' : 'Ocultar';
      b.setAttribute('aria-pressed', String(!visible));
      b.setAttribute('aria-label', visible ? 'Mostrar contraseña' : 'Ocultar contraseña');
      input.focus();
    });
  });

  // ---------- Token CSRF (lo da sesion.php) ----------
  boton.disabled = true;
  fetch('sesion.php', { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => r.json())
    .then((datos) => {
      if (datos.estado === 'ok') {
        window.location.replace('registrohorarios.html'); // ya tiene sesión
        return;
      }
      csrf = datos.csrf;
      boton.disabled = false;
    })
    .catch(() => mostrarCaja('No se pudo conectar con el servidor. Abre la página desde XAMPP (http://localhost/...).'));

  // ---------- Envío ----------
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    mostrarCaja('');
    const errores = revisar();
    let primero = null;
    Object.keys(errores).forEach((id) => {
      errorCampo(id, errores[id]);
      if (errores[id] && !primero) primero = id;
    });
    if (primero) {
      campo(primero).focus();
      return;
    }

    boton.disabled = true;
    boton.querySelector('span').textContent = 'Verificando…';
    try {
      const respuesta = await fetch('recuperar.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-CSRF-Token': csrf },
        body: new FormData(form)
      });
      const datos = await respuesta.json().catch(() => ({}));

      if (respuesta.ok && datos.ok) {
        try { sessionStorage.setItem('mecagest_usuario', datos.usuario); } catch (err) { /* sin storage */ }
        window.location.replace('login.html?motivo=recuperada');
        return;
      }
      if (datos.errores) {
        Object.keys(datos.errores).forEach((id) => errorCampo(id, datos.errores[id]));
        const id = Object.keys(datos.errores)[0];
        if (id) campo(id).focus();
      }
      mostrarCaja(datos.mensaje || 'No se pudo cambiar la contraseña. Inténtalo de nuevo.');
    } catch (err) {
      mostrarCaja('No se pudo conectar con el servidor. Revisa que Apache esté iniciado en XAMPP.');
    } finally {
      boton.disabled = false;
      boton.querySelector('span').textContent = 'Cambiar contraseña';
    }
  });
});
