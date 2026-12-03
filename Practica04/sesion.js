/**
 * MecaGest - Protección de registrohorarios.html.
 *
 * Un archivo .html no puede revisar la sesión por sí solo, así que este script
 * le pregunta a sesion.php (PHP) si hay un usuario con sesión iniciada:
 *   - si NO hay sesión (o expiró por inactividad), regresa a login.html
 *   - si SÍ hay sesión, muestra la página, el nombre del usuario y prepara "Cerrar sesión"
 * Mientras se revisa, la página permanece oculta (clase "verificando-sesion" en <html>).
 */
(function () {
  function revisarSesion() {
    fetch('sesion.php', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (datos) {
        if (datos.estado !== 'ok') {
          // 'requerida' o 'inactividad'
          window.location.replace('login.html?motivo=' + encodeURIComponent(datos.estado));
          return;
        }
        // textContent: el nombre se muestra como texto, nunca como HTML (evita XSS).
        document.getElementById('sesionNombre').textContent = datos.nombre;
        document.getElementById('sesionUsuario').textContent = datos.usuario;
        document.getElementById('logoutToken').value = datos.csrf;
        document.documentElement.classList.remove('verificando-sesion');
      })
      .catch(function () {
        window.location.replace('login.html?error=servidor');
      });
  }

  document.addEventListener('DOMContentLoaded', revisarSesion);

  // Al volver con el botón "atrás" (después de cerrar sesión), se vuelve a revisar.
  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted) {
      document.documentElement.classList.add('verificando-sesion');
      revisarSesion();
    }
  });
})();
