/**
 * MecaGest - Protección de registrohorarios.html y permisos por perfil.
 *
 * Un archivo .html no puede revisar la sesión por sí solo, así que este script
 * le pregunta a sesion.php (PHP) si hay un usuario con sesión iniciada:
 *   - si NO hay sesión (o expiró por inactividad), regresa a login.html
 *   - si SÍ hay sesión, deja en la página SOLO los apartados de su perfil
 *     (admin, gerente o cliente), muestra su nombre y prepara "Cerrar sesión".
 * Mientras se revisa, la página permanece oculta (clase "verificando-sesion" en <html>).
 *
 * Modo "Crear cuenta": si la página se abre como registrohorarios.html?modo=registro
 * (enlace del login) y NO hay sesión, solo se deja el formulario de Registro para que
 * la persona cree su cuenta (se guarda como perfil "cliente").
 *
 * registroscript.js espera a window.MECAGEST_SESION (una promesa con los datos de
 * la sesión) para iniciar solo los apartados que quedaron en la página.
 *
 * Ocultar apartados aquí es solo para la vista: los archivos PHP vuelven a revisar
 * el perfil antes de guardar cualquier dato.
 */
(function () {
  // Apartado -> id del radio del menú y del panel (como están en el HTML).
  var APARTADOS = ['registro', 'usuarios', 'citas', 'agendar', 'herramientas', 'cuenta', 'ajustes'];

  // Encabezado de la página según el perfil (el diseño no cambia, solo el texto).
  var ENCABEZADOS = {
    gerente: ['Panel del Gerente', 'Gestiona las citas del taller, solicita herramientas y administra tu cuenta.'],
    cliente: ['Panel del Cliente', 'Consulta y agenda tus citas, registra tus vehículos y administra tu cuenta.']
  };

  var modoRegistro = new URLSearchParams(window.location.search).get('modo') === 'registro';

  var resolver;
  window.MECAGEST_SESION = new Promise(function (ok) { resolver = ok; });

  function quitar(el) {
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  // Quita del documento los apartados que el perfil no puede usar.
  function aplicarPermisos(datos) {
    var permitidos = Array.isArray(datos.apartados) ? datos.apartados : [];

    APARTADOS.forEach(function (apartado) {
      if (permitidos.indexOf(apartado) !== -1) return;
      quitar(document.getElementById('tab-' + apartado));
      quitar(document.querySelector('.menu label[for="tab-' + apartado + '"]'));
      quitar(document.getElementById(apartado));
    });

    // Si la pestaña marcada se quitó, se abre el primer apartado permitido.
    var radios = document.querySelectorAll('input.tab-radio');
    var hayMarcada = Array.prototype.some.call(radios, function (r) { return r.checked; });
    if (!hayMarcada && radios.length) radios[0].checked = true;

    var encabezado = ENCABEZADOS[datos.rol];
    if (encabezado) {
      var h2 = document.querySelector('header h2');
      var p = document.querySelector('header p');
      if (h2) h2.textContent = encabezado[0];
      if (p) p.textContent = encabezado[1];
    }
  }

  // Página pública para crear una cuenta: solo el formulario de Registro.
  function activarModoRegistro(datos) {
    aplicarPermisos({ rol: 'publico', apartados: ['registro'] });

    var p = document.querySelector('header p');
    if (p) p.textContent = 'Complete los campos para crear su cuenta en el sistema.';

    // La barra superior invita a volver al login en lugar de "Cerrar sesión".
    var barra = document.querySelector('.user-bar');
    if (barra) {
      var texto = document.createElement('span');
      texto.textContent = '📝 Crear cuenta nueva';
      var volver = document.createElement('a');
      volver.href = 'login.html';
      volver.className = 'btn-logout';
      volver.textContent = 'Ya tengo cuenta · Iniciar sesión';
      barra.replaceChildren(texto, volver);
    }

    document.documentElement.classList.remove('verificando-sesion');
    resolver({
      estado: 'publico', id: null, usuario: '', rol: 'publico',
      apartados: ['registro'], permisos: [], csrf: datos.csrf
    });
  }

  var primeraVez = true;

  function revisarSesion() {
    fetch('sesion.php', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (datos) {
        if (datos.estado !== 'ok') {
          if (modoRegistro && primeraVez) {
            primeraVez = false;
            activarModoRegistro(datos);
            return;
          }
          if (modoRegistro) {
            document.documentElement.classList.remove('verificando-sesion');
            return;
          }
          // 'requerida', 'inactividad' o 'desactivada'
          window.location.replace('login.html?motivo=' + encodeURIComponent(datos.estado));
          return;
        }
        if (primeraVez) {
          aplicarPermisos(datos);
          primeraVez = false;
        }
        // textContent: los datos se muestran como texto, nunca como HTML (evita XSS).
        document.getElementById('sesionNombre').textContent = datos.nombre;
        document.getElementById('sesionUsuario').textContent = datos.usuario + ' · ' + datos.perfil;
        document.getElementById('logoutToken').value = datos.csrf;
        document.documentElement.classList.remove('verificando-sesion');
        resolver(datos);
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
