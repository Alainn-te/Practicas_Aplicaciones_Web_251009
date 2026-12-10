/* =====================================================================
   MecaGest – registroscript.js
   Toda la lógica de la página vive aquí (sin JS en línea en el HTML).
   Los datos se guardan en la base de datos (MySQL de XAMPP) a través de
   los archivos PHP: registro.php, herramientas.php y cuenta.php.
   Antes de arrancar espera a sesion.js, que deja en la página solo los
   apartados del perfil que inició sesión (admin, gerente o cliente).

   Índice
     0. Configuración, utilidades, sonido y comunicación con PHP
     1. Menú de navegación (pestañas)
     2. Registro de nuevos usuarios (por pasos, con QR de WhatsApp)
     3. Mis Citas (filtro por mes / semana)
     4. Agendar Cita
     5. Herramientas (solicitud y tabla de la orden de servicio)
     6. Mi Cuenta (foto de perfil y datos fiscales)
     7. Ajustes (colores y volumen)
     8. Formulario contenedor (evita recargas accidentales)
     9. Arranque
   ===================================================================== */

(function () {
  'use strict';

  /* ===================================================================
     0. CONFIGURACIÓN, UTILIDADES Y SONIDO
     =================================================================== */

  // Valores que puedes ajustar sin tocar el resto del código.
  const CONFIG = {
    sonidosActivos: true,   // false = la página nunca emite sonidos
    usuarioMin: 4,          // longitud mínima del nombre de usuario
    usuarioMax: 20,         // longitud máxima del nombre de usuario
    passwordMin: 8,         // longitud mínima de la contraseña
    edadMinima: 18,         // edad mínima para poder registrarse
    telefonoDigitos: 10,    // el número telefónico debe tener exactamente 10 dígitos
    fotoMaxMB: 2,           // tamaño máximo de la foto de perfil
    constanciaMaxMB: 5,     // tamaño máximo de la constancia fiscal (PDF)
    qrMaxMB: 1,             // tamaño máximo de la imagen del QR de WhatsApp
    redesMinimas: 0         // redes sociales que se deben elegir (0 = opcionales)
  };

  // Claves usadas en localStorage (solo preferencias del navegador y citas).
  // A "ajustes" se le agrega el usuario al arrancar, para que cada perfil tenga los suyos.
  const CLAVES = {
    ajustes: 'mecagest_ajustes',
    citasAgendadas: 'mecagest_citas_agendadas'
  };

  // Atajos para seleccionar elementos.
  const $ = (selector, contexto = document) => contexto.querySelector(selector);
  const $$ = (selector, contexto = document) => Array.from(contexto.querySelectorAll(selector));

  // Quita acentos y pasa a minúsculas: "Dinamométrica" -> "dinamometrica".
  const normalizar = (texto) =>
    String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const pad2 = (n) => String(n).padStart(2, '0');
  const aFechaISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const aFechaHoraISO = (d) => `${aFechaISO(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

  // true cuando la página se abrió desde "Crear cuenta" del login (sin sesión).
  let modoPublico = false;

  // Lectura / escritura segura en localStorage (no truena si está bloqueado).
  const Almacen = {
    leer(clave, porDefecto) {
      try {
        const valor = localStorage.getItem(clave);
        return valor === null ? porDefecto : JSON.parse(valor);
      } catch (e) {
        return porDefecto;
      }
    },
    guardar(clave, valor) {
      try {
        localStorage.setItem(clave, JSON.stringify(valor));
        return true;
      } catch (e) {
        return false;
      }
    }
  };

  // Sonidos de interfaz generados con Web Audio (no necesita archivos).
  // Respetan el volumen y el botón "Silenciar" de la sección Ajustes.
  const Sonido = {
    volumen: 50, // 0 - 100
    contexto: null,
    tocar(tipo) {
      if (!CONFIG.sonidosActivos || this.volumen <= 0) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.contexto = this.contexto || new AC();
        if (this.contexto.state === 'suspended') this.contexto.resume();
        const melodias = { click: [660], ok: [660, 880], error: [220, 180] };
        const notas = melodias[tipo] || melodias.click;
        const t0 = this.contexto.currentTime;
        const nivel = Math.max((this.volumen / 100) * 0.25, 0.0002);
        notas.forEach((frecuencia, i) => {
          const osc = this.contexto.createOscillator();
          const ganancia = this.contexto.createGain();
          const inicio = t0 + i * 0.09;
          osc.type = 'sine';
          osc.frequency.value = frecuencia;
          ganancia.gain.setValueAtTime(0.0001, inicio);
          ganancia.gain.exponentialRampToValueAtTime(nivel, inicio + 0.01);
          ganancia.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.09);
          osc.connect(ganancia);
          ganancia.connect(this.contexto.destination);
          osc.start(inicio);
          osc.stop(inicio + 0.1);
        });
      } catch (e) {
        /* Si el navegador no permite audio, simplemente no suena. */
      }
    },
    // Aplica el volumen también a cualquier <audio> o <video> que agregues después.
    aplicarAMedios() {
      $$('audio, video').forEach((medio) => {
        medio.volume = this.volumen / 100;
      });
    }
  };

  // Mensaje al usuario con sonido (ok | error | click).
  function avisar(mensaje, tipo) {
    Sonido.tocar(tipo || 'click');
    window.alert(mensaje);
  }

  /* ---------- Comunicación con los archivos PHP (base de datos) ----------
     Todas las peticiones llevan la cookie de sesión y el token CSRF.
     Si la sesión terminó (401) se regresa al login. */
  class ErrorApi extends Error {
    constructor(mensaje, estado, datos) {
      super(mensaje);
      this.estado = estado;
      this.datos = datos || {};
    }
  }

  const Api = {
    csrf: '',
    async pedir(url, opciones = {}) {
      const cabeceras = Object.assign({ 'X-CSRF-Token': this.csrf }, opciones.headers);
      let respuesta;
      try {
        respuesta = await fetch(url, Object.assign({ credentials: 'same-origin', cache: 'no-store' }, opciones, { headers: cabeceras }));
      } catch (e) {
        throw new ErrorApi('No se pudo conectar con el servidor. Revisa que Apache esté iniciado en XAMPP.', 0);
      }
      let datos = {};
      try { datos = await respuesta.json(); } catch (e) { /* respuesta sin JSON */ }

      if (respuesta.status === 401) {
        window.location.replace('login.html?motivo=' + (datos.estado === 'inactividad' ? 'inactividad' : 'requerida'));
        throw new ErrorApi(datos.mensaje || 'Tu sesión terminó.', 401, datos);
      }
      if (!respuesta.ok || datos.ok === false) {
        throw new ErrorApi(datos.mensaje || 'Ocurrió un error en el servidor. Inténtalo de nuevo.', respuesta.status, datos);
      }
      return datos;
    },
    obtener(url) {
      return this.pedir(url);
    },
    enviarJSON(url, cuerpo) {
      return this.pedir(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    },
    enviarArchivos(url, formData) {
      return this.pedir(url, { method: 'POST', body: formData });
    }
  };

  // Muestra el error de una petición (si la sesión terminó no hace falta: ya se fue al login).
  function avisarError(error) {
    if (error && error.estado === 401) return;
    avisar(error && error.message ? error.message : 'Ocurrió un error inesperado.', 'error');
  }

  // Al cargar la página, si varios apartados fallan (p. ej. MySQL apagado) solo se avisa una vez.
  let avisoDeCargaMostrado = false;
  function avisarErrorDeCarga(error) {
    console.error('[MecaGest]', error);
    if (avisoDeCargaMostrado || (error && error.estado === 401)) return;
    avisoDeCargaMostrado = true;
    avisarError(error);
  }

  /* ===================================================================
     1. MENÚ DE NAVEGACIÓN
     El cambio de sección lo hace tu CSS (radio + label). Aquí solo se
     mejora la experiencia: centra el botón activo en pantallas pequeñas,
     sube al inicio de la sección y emite un sonido suave.
     =================================================================== */
  function iniciarMenu() {
    const radios = $$('input.tab-radio');
    const contenedor = $('.menu-inner');
    const menu = $('.menu');
    const principal = $('main');

    radios.forEach((radio) => {
      radio.addEventListener('change', () => {
        if (!radio.checked) return;

        // Centrar el botón activo dentro de la barra horizontal del menú.
        const boton = $(`.menu label[for="${radio.id}"]`);
        if (boton && contenedor && typeof contenedor.scrollTo === 'function') {
          const izquierda =
            boton.getBoundingClientRect().left -
            contenedor.getBoundingClientRect().left +
            contenedor.scrollLeft -
            (contenedor.clientWidth - boton.offsetWidth) / 2;
          contenedor.scrollTo({ left: Math.max(0, izquierda), behavior: 'smooth' });
        }

        // Si la página está más abajo del inicio de la sección, subir.
        if (principal && menu) {
          const destino = principal.getBoundingClientRect().top + window.scrollY - menu.offsetHeight;
          if (window.scrollY > destino) {
            window.scrollTo({ top: Math.max(0, destino), behavior: 'smooth' });
          }
        }

        Sonido.tocar('click');
      });
    });
  }

  /* ===================================================================
     2. REGISTRO DE NUEVOS USUARIOS  (#registro)
     =================================================================== */
  function iniciarRegistro() {
    const form = $('#registro');
    if (!form) return;

    const campo = (id) => document.getElementById(id);
    const nombre = campo('nombre');
    const apPaterno = campo('apPaterno');
    const apMaterno = campo('apMaterno');
    const titulo = campo('tituloCortesia');
    const genero = campo('genero');
    const fechaNac = campo('fechaNacimiento');
    const edad = campo('edad');
    const email = campo('email');
    const tel = campo('numeroTelefonico');
    const horaIni = campo('horarioContactoInicio');
    const horaFin = campo('horarioContactoFin');
    const usuario = campo('usuario');
    const pass = campo('contraseña');
    const pass2 = campo('confirmarContraseña');
    const direccion = campo('direccion');
    const pais = campo('pais');
    const estado = campo('estado');
    const ciudad = campo('ciudad');
    const cp = campo('codigoPostal');
    const terminos = $('input[type="checkbox"][value="validado"]', form);
    const botonEnviar = $('input[type="submit"]', form);

    // setCustomValidity: mensaje vacío = campo válido. El navegador muestra
    // el mensaje con su burbuja nativa.
    const marcar = (el, mensaje) => el.setCustomValidity(mensaje || '');

    /* ---------- Pasos del formulario ----------
       Cada <fieldset> es un paso con su botón "Siguiente" (.btn-siguiente). */
    const fieldsets = $$('fieldset', form);
    const botonesSiguiente = fieldsets.map((fs) => $('.btn-siguiente', fs));
    let paso = 0;          // índice del paso activo
    let terminado = false; // true cuando el último paso se validó

    /* ---------- Redes sociales con URL (Facebook y LinkedIn) ----------
       La URL solo se habilita si se marca la casilla; al desmarcar se borra. */
    const redesUrl = [
      { nombre: 'Facebook', casilla: campo('chkFacebook'), url: campo('urlFacebook'), dominio: /(^|\.)(facebook|fb)\.com$/i, texto: 'facebook.com' },
      { nombre: 'LinkedIn', casilla: campo('chkLinkedin'), url: campo('urlLinkedin'), dominio: /(^|\.)linkedin\.com$/i, texto: 'linkedin.com' }
    ].filter((r) => r.casilla && r.url);

    function validarRed(red) {
      const valor = red.url.value.trim();
      let mensaje = '';
      if (red.casilla.checked && !valor) {
        mensaje = `Escribe la URL de tu ${red.nombre} o desmarca la casilla.`;
      } else if (valor) {
        try {
          const u = new URL(valor);
          if (!/^https?:$/.test(u.protocol) || !red.dominio.test(u.hostname)) {
            mensaje = `La URL debe pertenecer a ${red.texto}.`;
          }
        } catch (e) {
          mensaje = 'Escribe la URL completa, por ejemplo https://' + red.texto + '/usuario';
        }
      }
      marcar(red.url, mensaje);
    }

    redesUrl.forEach((red) => {
      red.url.disabled = !red.casilla.checked;
      red.casilla.addEventListener('change', () => {
        if (red.casilla.checked) {
          red.url.disabled = false;
          red.url.focus();
        } else {
          red.url.value = '';
          red.url.disabled = true;
        }
        validarRed(red);
        validarRedesMinimas();
      });
      red.url.addEventListener('input', () => validarRed(red));
    });

    /* ---------- WhatsApp: se sube la imagen del código QR ----------
       Solo acepta imágenes reales; si el archivo no lo es, se rechaza, se
       vacía el campo y no deja avanzar. */
    const chkWa = campo('chkWhatsapp');
    const qrInput = campo('qrWhatsapp');
    const qrVista = campo('previewQrWhatsapp');
    const qrAyuda = campo('ayudaQrWhatsapp');
    const hayWhatsapp = !!(chkWa && qrInput && qrVista && qrAyuda);
    const TEXTO_AYUDA_QR = qrAyuda ? qrAyuda.textContent : '';
    let qrDatos = null;  // imagen válida (data URL)
    let qrError = '';    // último motivo de rechazo
    let qrToken = 0;     // evita que una lectura vieja pise a una nueva

    function mostrarAyudaQr(mensaje, esError) {
      qrAyuda.textContent = mensaje || TEXTO_AYUDA_QR;
      qrAyuda.classList.toggle('error', !!esError);
    }
    function limpiarQr() {
      qrToken++;
      qrDatos = null;
      qrError = '';
      qrInput.value = '';
      qrVista.hidden = true;
      qrVista.removeAttribute('src');
      mostrarAyudaQr('', false);
    }
    function validarWhatsapp() {
      if (!hayWhatsapp) return;
      let mensaje = '';
      if (chkWa.checked) {
        if (qrError) mensaje = qrError;
        else if (!qrDatos) mensaje = 'Sube la imagen del código QR de tu WhatsApp (solo imágenes).';
      }
      marcar(qrInput, mensaje);
    }
    function rechazarQr(mensaje) {
      limpiarQr();
      qrError = mensaje;
      mostrarAyudaQr(mensaje, true);
      validarWhatsapp();
      avisar(mensaje, 'error');
    }

    if (hayWhatsapp) {
      qrInput.disabled = !chkWa.checked;

      chkWa.addEventListener('change', () => {
        if (chkWa.checked) {
          qrInput.disabled = false;
          qrInput.focus();
        } else {
          limpiarQr();
          qrInput.disabled = true;
        }
        validarWhatsapp();
        validarRedesMinimas();
      });

      qrInput.addEventListener('change', () => {
        const archivo = qrInput.files[0];
        const token = ++qrToken;
        qrDatos = null;
        qrError = '';
        qrVista.hidden = true;
        mostrarAyudaQr('', false);

        if (!archivo) {
          validarWhatsapp();
          return;
        }
        if (!/^image\//.test(archivo.type)) {
          return rechazarQr('Solo se permiten imágenes (JPG, PNG, WEBP…). El archivo elegido no es una imagen.');
        }
        if (archivo.size > CONFIG.qrMaxMB * 1048576) {
          return rechazarQr(`La imagen no debe pesar más de ${CONFIG.qrMaxMB} MB. Solo se permiten imágenes.`);
        }

        const lector = new FileReader();
        lector.onerror = () => {
          if (token === qrToken) rechazarQr('No se pudo leer el archivo. Solo se permiten imágenes.');
        };
        lector.onload = () => {
          if (token !== qrToken) return;
          // Comprueba que el navegador realmente pueda abrirla como imagen.
          const prueba = new Image();
          prueba.onload = () => {
            if (token !== qrToken) return;
            qrDatos = lector.result;
            qrVista.src = qrDatos;
            qrVista.hidden = false;
            validarWhatsapp();
          };
          prueba.onerror = () => {
            if (token !== qrToken) return;
            rechazarQr('El archivo no es una imagen válida. Solo se permiten imágenes.');
          };
          prueba.src = lector.result;
        };
        lector.readAsDataURL(archivo);
      });
    }

    // Mínimo de redes sociales exigido (CONFIG.redesMinimas, 0 = opcionales).
    function validarRedesMinimas() {
      const ancla = redesUrl[0] ? redesUrl[0].casilla : null;
      if (!ancla) return;
      const marcadas = redesUrl.filter((r) => r.casilla.checked).length + (hayWhatsapp && chkWa.checked ? 1 : 0);
      marcar(ancla, CONFIG.redesMinimas && marcadas < CONFIG.redesMinimas
        ? `Selecciona al menos ${CONFIG.redesMinimas} red(es) social(es).` : '');
    }

    // Deja las redes coherentes con sus casillas (se usa tras "Limpiar").
    function sincronizarRedes() {
      redesUrl.forEach((r) => { r.url.disabled = !r.casilla.checked; });
      if (hayWhatsapp) {
        if (!chkWa.checked) limpiarQr();
        qrInput.disabled = !chkWa.checked;
      }
    }

    /* ---------- Nombre, apellidos, país, estado y ciudad ---------- */
    const REGEX_TEXTO = /^\p{L}+(?:[ '’.-]\p{L}+)*$/u;
    function validarTexto(el, etiqueta) {
      const valor = el.value.trim();
      marcar(el, valor && !REGEX_TEXTO.test(valor) ? `${etiqueta} solo puede contener letras y espacios.` : '');
    }
    const camposTexto = [
      [nombre, 'El nombre'],
      [apPaterno, 'El apellido paterno'],
      [apMaterno, 'El apellido materno'],
      [pais, 'El país'],
      [estado, 'El estado'],
      [ciudad, 'La ciudad']
    ].filter(([el]) => el);
    camposTexto.forEach(([el, etiqueta]) => {
      el.addEventListener('input', () => validarTexto(el, etiqueta));
      el.addEventListener('blur', () => {
        el.value = el.value.trim().replace(/\s+/g, ' ');
        validarTexto(el, etiqueta);
      });
    });

    /* ---------- Fecha de nacimiento y edad automática ---------- */
    function calcularEdad(fechaISO) {
      const [a, m, d] = fechaISO.split('-').map(Number);
      const hoy = new Date();
      let anios = hoy.getFullYear() - a;
      const dm = hoy.getMonth() + 1 - m;
      if (dm < 0 || (dm === 0 && hoy.getDate() < d)) anios--;
      return anios;
    }
    let edadCalculada = null; // edad numérica válida (null si no hay o es inválida)

    // Muestra el texto en el campo "Edad"; los errores salen en rojo y en mayúsculas.
    function mostrarEdad(texto, esError) {
      edad.value = texto;
      edad.title = texto;
      edad.style.color = esError ? '#c0392b' : '';
      edad.style.fontWeight = esError ? '700' : '';
      edad.style.fontSize = esError ? '0.8rem' : '';
    }

    function actualizarEdad() {
      let mensaje = '';
      edadCalculada = null;

      if (!fechaNac.value) {
        mostrarEdad('', false);
      } else {
        const anios = calcularEdad(fechaNac.value);
        if (anios < 0) {
          // Se permite escribir una fecha futura, pero se marca como inválida.
          mensaje = 'EDAD INVÁLIDA POR SER FUTURA';
          mostrarEdad(mensaje, true);
        } else if (anios > 120) {
          mensaje = 'EDAD INVÁLIDA: REVISA LA FECHA DE NACIMIENTO';
          mostrarEdad('EDAD INVÁLIDA: REVISA LA FECHA', true);
        } else {
          edadCalculada = anios;
          const unidad = anios === 1 ? 'año' : 'años';
          if (anios >= CONFIG.edadMinima) {
            mostrarEdad(`${anios} ${unidad} · Mayor de edad`, false);
          } else {
            // Menor de edad: se avisa en rojo y el paso queda bloqueado (campo inválido).
            mensaje = `Debes ser mayor de edad (${CONFIG.edadMinima} años o más) para registrarte.`;
            mostrarEdad(`${anios} ${unidad} · MENOR DE EDAD`, true);
          }
        }
      }
      marcar(fechaNac, mensaje);
    }
    const esMenorDeEdad = () => edadCalculada !== null && edadCalculada < CONFIG.edadMinima;
    // Sin atributo "max": el calendario deja elegir fechas futuras y se avisa en rojo.
    fechaNac.addEventListener('input', actualizarEdad);
    fechaNac.addEventListener('change', actualizarEdad);

    /* ---------- Correo ---------- */
    email.addEventListener('blur', () => {
      email.value = email.value.trim().toLowerCase();
    });

    /* ---------- Teléfono: exactamente 10 dígitos (solo números) ---------- */
    tel.maxLength = CONFIG.telefonoDigitos;
    function validarTelefono() {
      marcar(tel, tel.value && !new RegExp(`^\\d{${CONFIG.telefonoDigitos}}$`).test(tel.value)
        ? `El número telefónico debe tener exactamente ${CONFIG.telefonoDigitos} dígitos.` : '');
    }
    tel.addEventListener('input', () => {
      tel.value = tel.value.replace(/\D/g, '').slice(0, CONFIG.telefonoDigitos);
      validarTelefono();
    });

    /* ---------- Horario de contacto ---------- */
    function validarHorario() {
      let mensaje = '';
      if ((horaIni.value && !horaFin.value) || (!horaIni.value && horaFin.value)) {
        mensaje = 'Indica la hora de inicio y la hora de fin.';
      } else if (horaIni.value && horaFin.value && horaFin.value <= horaIni.value) {
        mensaje = 'La hora final debe ser posterior a la inicial.';
      }
      marcar(horaFin, mensaje);
    }
    horaIni.addEventListener('input', validarHorario);
    horaFin.addEventListener('input', validarHorario);

    /* ---------- Usuario (único: se consulta en la base de datos) ---------- */
    // Última respuesta del servidor: { valor (en minúsculas), ocupado }.
    let usuarioRevisado = { valor: '', ocupado: false };
    let esperaUsuario = null;

    const formatoUsuarioValido = (valor) =>
      valor.length >= CONFIG.usuarioMin && valor.length <= CONFIG.usuarioMax && /^[A-Za-z0-9._-]+$/.test(valor);

    function validarUsuario() {
      const valor = usuario.value.trim();
      let mensaje = '';
      if (valor) {
        if (valor.length < CONFIG.usuarioMin || valor.length > CONFIG.usuarioMax) {
          mensaje = `El usuario debe tener entre ${CONFIG.usuarioMin} y ${CONFIG.usuarioMax} caracteres.`;
        } else if (!/^[A-Za-z0-9._-]+$/.test(valor)) {
          mensaje = 'El usuario solo puede llevar letras, números, punto, guion y guion bajo.';
        } else if (usuarioRevisado.ocupado && usuarioRevisado.valor === valor.toLowerCase()) {
          mensaje = 'Ese nombre de usuario ya está en uso. Elige otro.';
        }
      }
      marcar(usuario, mensaje);
    }

    // Pregunta a registro.php si el usuario está libre (no truena si no hay conexión:
    // en ese caso el servidor lo vuelve a revisar al enviar la solicitud).
    async function comprobarUsuario() {
      clearTimeout(esperaUsuario);
      const valor = usuario.value.trim();
      if (!formatoUsuarioValido(valor) || usuarioRevisado.valor === valor.toLowerCase()) return;
      try {
        const r = await Api.obtener('registro.php?usuario=' + encodeURIComponent(valor));
        usuarioRevisado = { valor: valor.toLowerCase(), ocupado: !r.disponible };
      } catch (e) {
        return;
      }
      validarUsuario();
      actualizarProgreso();
    }

    usuario.addEventListener('input', () => {
      validarUsuario();
      clearTimeout(esperaUsuario);
      esperaUsuario = setTimeout(comprobarUsuario, 400);
    });
    usuario.addEventListener('blur', () => {
      usuario.value = usuario.value.trim();
      validarUsuario();
      comprobarUsuario();
    });

    /* ---------- Contraseña y confirmación ---------- */
    function validarConfirmacion() {
      marcar(pass2, pass2.value && pass2.value !== pass.value ? 'Las contraseñas no coinciden.' : '');
    }
    function validarPassword() {
      const valor = pass.value;
      let mensaje = '';
      if (valor) {
        if (valor.length < CONFIG.passwordMin) {
          mensaje = `La contraseña debe tener al menos ${CONFIG.passwordMin} caracteres.`;
        } else if (!/[A-Za-z]/.test(valor) || !/\d/.test(valor)) {
          mensaje = 'La contraseña debe combinar letras y números.';
        }
      }
      marcar(pass, mensaje);
      validarConfirmacion();
    }
    pass.addEventListener('input', validarPassword);
    pass2.addEventListener('input', validarConfirmacion);

    /* ---------- Botón "ojito": mostrar / ocultar contraseña ---------- */
    const botonesOjo = $$('.btn-ojo', form);
    function ponerVisible(boton, visible) {
      const input = campo(boton.dataset.ojo);
      if (!input) return;
      input.type = visible ? 'text' : 'password';
      const texto = visible ? 'Ocultar contraseña' : 'Mostrar contraseña';
      boton.setAttribute('aria-pressed', String(visible));
      boton.setAttribute('aria-label', texto);
      boton.title = texto;
    }
    botonesOjo.forEach((boton) => {
      boton.addEventListener('click', (e) => {
        e.preventDefault();
        const input = campo(boton.dataset.ojo);
        if (!input) return;
        ponerVisible(boton, input.type === 'password');
        input.focus({ preventScroll: true });
        Sonido.tocar('click');
      });
    });
    // Vuelve a ocultar todas las contraseñas (al enviar o limpiar).
    const ocultarContrasenas = () => botonesOjo.forEach((b) => ponerVisible(b, false));

    /* ---------- Código postal: 5 dígitos ---------- */
    function validarCP() {
      marcar(cp, cp.value && !/^\d{5}$/.test(cp.value) ? 'El código postal debe tener 5 dígitos.' : '');
    }
    cp.addEventListener('input', () => {
      cp.value = cp.value.replace(/\D/g, '').slice(0, 5);
      validarCP();
    });

    /* ---------- Domicilio con catálogo (domicilios.js) ----------
       Sugiere países, estados y ciudades del catálogo y completa país,
       estado y ciudad al escribir un código postal conocido. Siempre se
       puede capturar a mano: el catálogo es solo ilustrativo. */
    const catalogo = window.MECAGEST_DOMICILIOS;
    if (catalogo && pais && estado && ciudad && cp) {
      const esMexico = (valor) => normalizar(valor) === 'mexico';
      const sinPais = () => !pais.value.trim();
      const ejemplos = catalogo.ejemplosMexico || [];
      const unicos = (lista) => Array.from(new Set(lista));

      // Crea una <datalist> invisible junto al campo y la enlaza (sin tocar el HTML).
      function crearLista(id, input) {
        const lista = document.createElement('datalist');
        lista.id = id;
        input.setAttribute('list', id);
        input.setAttribute('autocomplete', 'off');
        input.insertAdjacentElement('afterend', lista);
        return lista;
      }
      function llenarLista(lista, valores) {
        lista.innerHTML = '';
        valores.forEach((valor) => {
          const opcion = document.createElement('option');
          opcion.value = valor;
          lista.appendChild(opcion);
        });
      }
      const listaPaises = crearLista('listaPaises', pais);
      const listaEstados = crearLista('listaEstados', estado);
      const listaCiudades = crearLista('listaCiudades', ciudad);

      // Estados y ciudades solo se sugieren si el país es México (o está vacío).
      function actualizarSugerencias() {
        const sugerirMexico = sinPais() || esMexico(pais.value);
        llenarLista(listaPaises, catalogo.paises);
        llenarLista(listaEstados, sugerirMexico ? catalogo.estadosMexico : []);

        const estadoNorm = normalizar(estado.value);
        const estadoConocido = catalogo.estadosMexico.some((e) => normalizar(e) === estadoNorm);
        const ciudades = ejemplos
          .filter((e) => !estadoConocido || normalizar(e.estado) === estadoNorm)
          .map((e) => e.ciudad);
        llenarLista(listaCiudades, sugerirMexico ? unicos(ciudades) : []);
      }

      // Si lo escrito coincide con el catálogo (sin importar acentos o mayúsculas),
      // se corrige a la forma oficial: "mexico" -> "México".
      function aFormaOficial(input, valores) {
        const oficial = valores.find((v) => normalizar(v) === normalizar(input.value));
        if (oficial) input.value = oficial;
      }

      // Recuerda qué campos llenó el código postal, para poder actualizarlos
      // si el usuario cambia el CP, sin pisar lo que escribió a mano.
      let autoEstado = false;
      let autoCiudad = false;

      pais.addEventListener('input', actualizarSugerencias);
      pais.addEventListener('blur', () => {
        aFormaOficial(pais, catalogo.paises);
        actualizarSugerencias();
      });
      estado.addEventListener('input', () => {
        autoEstado = false;
        actualizarSugerencias();
      });
      estado.addEventListener('blur', () => {
        if (sinPais() || esMexico(pais.value)) aFormaOficial(estado, catalogo.estadosMexico);
        actualizarSugerencias();
      });
      ciudad.addEventListener('input', () => { autoCiudad = false; });

      // Al completar un CP conocido (5 dígitos) se llenan país, estado y ciudad.
      cp.addEventListener('input', () => {
        if (cp.value.length !== 5) return;
        if (!sinPais() && !esMexico(pais.value)) return; // los CP del catálogo son de México
        const hallado = ejemplos.find((e) => e.cp === cp.value);
        if (!hallado) return; // CP desconocido: captura manual

        if (sinPais()) {
          pais.value = 'México';
          validarTexto(pais, 'El país');
        }
        if (!estado.value.trim() || autoEstado) {
          estado.value = hallado.estado;
          autoEstado = true;
          validarTexto(estado, 'El estado');
        }
        if (!ciudad.value.trim() || autoCiudad) {
          ciudad.value = hallado.ciudad;
          autoCiudad = true;
          validarTexto(ciudad, 'La ciudad');
        }
        actualizarSugerencias();
      });

      // "Limpiar Formularios" también reinicia las sugerencias.
      form.addEventListener('reset', () => {
        setTimeout(() => {
          autoEstado = false;
          autoCiudad = false;
          actualizarSugerencias();
        }, 0);
      });

      actualizarSugerencias();
    }

    /* ---------- Términos y condiciones ---------- */
    function validarTerminos() {
      if (terminos) {
        marcar(terminos, terminos.checked ? '' : 'Debes aceptar los términos y condiciones para continuar.');
      }
    }
    if (terminos) terminos.addEventListener('change', validarTerminos);

    /* ---------- Campos obligatorios ----------
       Se exigen en JS (sin atributo required) para no alterar el diseño.
       El apellido materno es opcional porque hay personas que no lo tienen. */
    const obligatorios = [
      [nombre, 'Nombre'],
      [apPaterno, 'Apellido paterno'],
      [fechaNac, 'Fecha de nacimiento'],
      [email, 'Correo electrónico'],
      [tel, 'Número telefónico'],
      [horaIni, 'Horario de contacto (inicio)'],
      [horaFin, 'Horario de contacto (fin)'],
      [usuario, 'Usuario'],
      [pass, 'Contraseña'],
      [pass2, 'Confirmar contraseña'],
      [direccion, 'Dirección'],
      [pais, 'País'],
      [estado, 'Estado'],
      [ciudad, 'Ciudad'],
      [cp, 'Código postal']
    ].filter(([el]) => el);

    function validarObligatorios() {
      obligatorios.forEach(([el, etiqueta]) => {
        if (!el.value.trim()) marcar(el, `Completa el campo «${etiqueta}».`);
      });
    }

    /* ---------- Ejecuta todas las validaciones ---------- */
    function ejecutarValidaciones() {
      // Limpia mensajes viejos de "campo obligatorio" antes de reevaluar.
      obligatorios.forEach(([el]) => marcar(el, ''));
      camposTexto.forEach(([el, etiqueta]) => validarTexto(el, etiqueta));
      actualizarEdad();
      validarTelefono();
      validarHorario();
      validarUsuario();
      validarPassword();
      validarCP();
      validarTerminos();
      redesUrl.forEach(validarRed);
      validarWhatsapp();
      validarRedesMinimas();
      validarObligatorios(); // al final: pisa el mensaje de los campos vacíos
    }

    /* ---------- Barra de progreso ----------
       Se llena según los campos obligatorios que ya están llenos y son válidos
       (más la casilla de términos). Debajo marca qué pasos ya se completaron. */
    const progresoBarra = campo('progresoBarra');
    const progresoRelleno = campo('progresoRelleno');
    const progresoTexto = campo('progresoTexto');
    const progresoPaso = campo('progresoPaso');
    const progresoPasos = $$('#progresoPasos li');

    function actualizarProgreso() {
      if (!progresoBarra) return;

      // Un campo ya lleno no debe conservar el aviso viejo de «Completa el campo».
      obligatorios.forEach(([el]) => {
        if (el.value.trim() && el.validationMessage.startsWith('Completa el campo')) marcar(el, '');
      });

      const listos = obligatorios.filter(([el]) => el.value.trim() && el.validity.valid).length
        + (terminos && terminos.checked ? 1 : 0);
      const total = obligatorios.length + (terminos ? 1 : 0);
      const porcentaje = Math.round((listos / total) * 100);

      progresoRelleno.style.width = `${porcentaje}%`;
      progresoBarra.setAttribute('aria-valuenow', String(porcentaje));
      progresoBarra.classList.toggle('completo', porcentaje === 100);
      progresoTexto.textContent = `${porcentaje}%`;

      if (terminado) {
        progresoPaso.textContent = porcentaje === 100
          ? '¡Listo! Ya puedes enviar tu solicitud'
          : 'Último paso · Acepta los términos y envía';
      } else {
        const leyenda = $('legend', fieldsets[paso]);
        progresoPaso.textContent = `Paso ${paso + 1} de ${fieldsets.length} · ${leyenda ? leyenda.textContent : ''}`;
      }

      progresoPasos.forEach((li, i) => {
        li.classList.toggle('hecho', terminado || i < paso);
        li.classList.toggle('actual', !terminado && i === paso);
      });
    }

    // Se recalcula cada vez que se escribe o cambia algo (después de las validaciones de cada campo).
    form.addEventListener('input', actualizarProgreso);
    form.addEventListener('change', actualizarProgreso);
    form.addEventListener('focusout', actualizarProgreso);

    /* ---------- Errores que devuelve registro.php ----------
       Se marcan en su campo; en cuanto el usuario lo corrige, el aviso se quita. */
    const erroresServidor = new Set();
    // En fase de captura: se limpia ANTES de que corran las validaciones propias del campo.
    form.addEventListener('input', (e) => {
      if (erroresServidor.has(e.target)) {
        marcar(e.target, '');
        erroresServidor.delete(e.target);
      }
    }, true);
    form.addEventListener('change', (e) => {
      if (erroresServidor.has(e.target)) {
        marcar(e.target, '');
        erroresServidor.delete(e.target);
      }
    }, true);

    function mostrarErroresServidor(errores) {
      let primero = null;
      Object.keys(errores).forEach((id) => {
        const el = id === 'terminos' ? terminos : campo(id);
        if (!el) return;
        marcar(el, errores[id]);
        erroresServidor.add(el);
        if (id === 'usuario') usuarioRevisado = { valor: usuario.value.trim().toLowerCase(), ocupado: true };
        if (!primero) primero = el;
      });
      Sonido.tocar('error');
      if (!primero) return;

      // Regresa al paso donde está el primer error para poder corregirlo.
      const indice = fieldsets.findIndex((fs) => fs.contains(primero));
      if (indice !== -1) {
        paso = indice;
        terminado = false;
      }
      aplicarPaso();
      primero.reportValidity();
    }

    /* ---------- Asistente por pasos ---------- */
    function aplicarPaso() {
      // Los pasos posteriores al activo quedan deshabilitados.
      fieldsets.forEach((fs, i) => { fs.disabled = i > paso; });
      botonesSiguiente.forEach((boton, i) => {
        if (boton) boton.disabled = terminado || i !== paso;
      });
      // Términos y envío solo se habilitan al completar el último paso.
      if (terminos) terminos.disabled = !terminado;
      if (botonEnviar) botonEnviar.disabled = !terminado;
      actualizarProgreso();
    }

    const primerInvalido = (contenedor) =>
      Array.from(contenedor.elements).find((el) => el.willValidate && !el.validity.valid);

    const indiceAcceso = fieldsets.findIndex((fs) => fs.contains(usuario));
    let avanzando = false; // evita dobles clics mientras se consulta al servidor

    async function irAlSiguiente(i) {
      if (avanzando) return;
      // Al salir del paso "Datos de Acceso" se confirma con el servidor que el usuario esté libre.
      if (indiceAcceso !== -1 && i >= indiceAcceso) {
        avanzando = true;
        try {
          await comprobarUsuario();
        } finally {
          avanzando = false;
        }
      }

      ejecutarValidaciones();
      actualizarProgreso();

      // Menor de edad: no se puede avanzar a ningún otro paso.
      if (esMenorDeEdad()) {
        Sonido.tocar('error');
        window.alert(`No puedes continuar con el registro: debes ser mayor de edad (${CONFIG.edadMinima} años o más).`);
        fechaNac.focus();
        if (typeof fechaNac.scrollIntoView === 'function') {
          fechaNac.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }

      // Revisa este paso y los anteriores (por si se modificó un paso ya completado).
      let invalido = null;
      for (let j = 0; j <= i && !invalido; j++) invalido = primerInvalido(fieldsets[j]);
      if (invalido) {
        Sonido.tocar('error');
        invalido.reportValidity();
        return;
      }

      Sonido.tocar('ok');
      let destino;
      if (i < fieldsets.length - 1) {
        paso = i + 1;
        destino = fieldsets[paso];
      } else {
        terminado = true;
        destino = terminos;
      }
      aplicarPaso();

      if (destino) {
        if (typeof destino.scrollIntoView === 'function') {
          destino.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        const primero = destino === terminos
          ? terminos
          : $('input:not([type="hidden"]):not(:disabled), select:not(:disabled)', destino);
        if (primero) primero.focus({ preventScroll: true });
      }
    }

    botonesSiguiente.forEach((boton, i) => {
      if (!boton) return;
      boton.addEventListener('click', (e) => {
        e.preventDefault();
        irAlSiguiente(i);
      });
    });

    // Enter dentro de un paso equivale a pulsar "Siguiente".
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || terminado) return;
      const objetivo = e.target;
      if (!['INPUT', 'SELECT'].includes(objetivo.tagName)) return;
      if (['button', 'submit', 'reset', 'file'].includes(objetivo.type)) return;
      e.preventDefault();
      if (botonesSiguiente[paso]) botonesSiguiente[paso].click();
    });

    /* ---------- Enviar solicitud (se guarda en la base de datos) ---------- */
    let reinicioInterno = false; // distingue el reset del botón del reset tras enviar
    let enviando = false;

    // Arma los datos con el id de cada campo como nombre (así los lee registro.php).
    function datosDelFormulario() {
      const datos = new FormData();
      [titulo, nombre, apPaterno, apMaterno, genero, fechaNac, email, tel, horaIni, horaFin,
        usuario, pass, pass2, direccion, pais, estado, ciudad, cp]
        .filter(Boolean)
        .forEach((el) => datos.append(el.id, el.tagName === 'SELECT' || el.type === 'password' ? el.value : el.value.trim()));
      redesUrl.forEach((r) => {
        datos.append(r.casilla.id, r.casilla.checked ? '1' : '0');
        datos.append(r.url.id, r.casilla.checked ? r.url.value.trim() : '');
      });
      if (hayWhatsapp) {
        datos.append(chkWa.id, chkWa.checked ? '1' : '0');
        if (chkWa.checked && qrInput.files[0]) datos.append(qrInput.id, qrInput.files[0]);
      }
      datos.append('terminos', terminos && terminos.checked ? '1' : '0');
      return datos;
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault(); // se envía con fetch, sin recargar la página
      if (!terminado || enviando) return;
      ejecutarValidaciones();
      if (!form.checkValidity()) {
        Sonido.tocar('error');
        form.reportValidity();
        return;
      }

      enviando = true;
      const textoBoton = botonEnviar ? botonEnviar.value : '';
      if (botonEnviar) {
        botonEnviar.disabled = true;
        botonEnviar.value = 'Enviando…';
      }

      try {
        await Api.enviarArchivos('registro.php', datosDelFormulario());
        const nuevoUsuario = usuario.value.trim();

        if (modoPublico) {
          // Cuenta creada desde el login: se regresa al login con el usuario ya escrito.
          avisar(`¡Cuenta creada! Bienvenido, ${nombre.value.trim()}. Ya puedes iniciar sesión con tu usuario «${nuevoUsuario}».`, 'ok');
          try { sessionStorage.setItem('mecagest_usuario', nuevoUsuario); } catch (err) { /* sin storage */ }
          window.location.replace('login.html?motivo=registrado');
          return;
        }

        avisar(`¡Usuario registrado! ${nombre.value.trim()} ya puede iniciar sesión con el usuario «${nuevoUsuario}».`, 'ok');
        reinicioInterno = true;
        form.reset();
        reinicioInterno = false;
      } catch (error) {
        if (error.estado === 422 && error.datos.errores) {
          mostrarErroresServidor(error.datos.errores);
        } else {
          avisarError(error);
        }
      } finally {
        enviando = false;
        if (botonEnviar) botonEnviar.value = textoBoton;
        aplicarPaso();
      }
    });

    /* ---------- Limpiar formulario (con confirmación) ---------- */
    form.addEventListener('reset', (e) => {
      if (!reinicioInterno && !window.confirm('¿Deseas limpiar todos los campos del formulario?')) {
        e.preventDefault();
        return;
      }
      // Espera a que el navegador vacíe los campos y regresa al primer paso.
      setTimeout(() => {
        paso = 0;
        terminado = false;
        usuarioRevisado = { valor: '', ocupado: false };
        erroresServidor.clear();
        ocultarContrasenas();
        sincronizarRedes();
        ejecutarValidaciones();
        aplicarPaso();
      }, 0);
    });

    sincronizarRedes();
    ejecutarValidaciones();
    aplicarPaso();
  }

  /* ===================================================================
     3. MIS CITAS  (#citas)
     Filtra las filas de la tabla por el mes o la semana elegidos.
     =================================================================== */
  function iniciarCitas() {
    const mes = $('#mesCitas');
    const semana = $('#semanaCitas');
    const boton = $('#verCitas');
    const tabla = $('#citas table');
    if (!mes || !semana || !boton || !tabla) return;

    const MESES = {
      enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5,
      julio: 6, agosto: 7, septiembre: 8, setiembre: 8, octubre: 9, noviembre: 10, diciembre: 11
    };
    const DIA_MS = 86400000;

    const filasDeDatos = () => $$('tr', tabla).filter((tr) => tr.querySelector('td'));

    // "10 de Octubre de 2026" -> milisegundos UTC de esa fecha.
    function leerFecha(texto) {
      const m = /(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})/.exec(normalizar(texto));
      if (!m || MESES[m[2]] === undefined) return null;
      return Date.UTC(Number(m[3]), MESES[m[2]], Number(m[1]));
    }

    // "2026-W43" -> lunes y domingo de esa semana ISO.
    function rangoSemana(valor) {
      const m = /^(\d{4})-W(\d{2})$/.exec(valor);
      if (!m) return null;
      const anio = Number(m[1]);
      const sem = Number(m[2]);
      const diaDelCuatro = (new Date(Date.UTC(anio, 0, 4)).getUTCDay() + 6) % 7;
      const lunes = Date.UTC(anio, 0, 4 - diaDelCuatro + (sem - 1) * 7);
      return { inicio: lunes, fin: lunes + 6 * DIA_MS };
    }

    function mostrarTodas() {
      filasDeDatos().forEach((tr) => { tr.style.display = ''; });
    }

    function filtrarCitas() {
      let inicio;
      let fin;
      let descripcion;

      if (mes.value) {
        const [a, m] = mes.value.split('-').map(Number);
        inicio = Date.UTC(a, m - 1, 1);
        fin = Date.UTC(a, m, 0); // último día del mes
        descripcion = new Date(a, m - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
      } else if (semana.value) {
        const rango = rangoSemana(semana.value);
        if (!rango) return avisar('La semana elegida no es válida.', 'error');
        inicio = rango.inicio;
        fin = rango.fin;
        const f = (ms) => new Date(ms).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' });
        descripcion = `la semana del ${f(inicio)} al ${f(fin)}`;
      } else {
        mostrarTodas();
        return avisar('Por favor elige un mes o una semana para ver las citas.', 'error');
      }

      let visibles = 0;
      filasDeDatos().forEach((tr) => {
        const fecha = leerFecha(tr.cells[3] ? tr.cells[3].textContent : '');
        const coincide = fecha !== null && fecha >= inicio && fecha <= fin;
        tr.style.display = coincide ? '' : 'none';
        if (coincide) visibles++;
      });

      if (visibles === 0) {
        avisar(`No hay citas programadas para ${descripcion}.`, 'error');
      } else {
        Sonido.tocar('click');
      }
    }

    // Mes y semana son excluyentes ("O por favor elige una semana").
    mes.addEventListener('change', () => { if (mes.value) semana.value = ''; });
    semana.addEventListener('change', () => { if (semana.value) mes.value = ''; });

    boton.addEventListener('click', (e) => {
      e.preventDefault(); // el botón está dentro de un <form>: evita recargar
      filtrarCitas();
    });

    // Enter en los selectores de mes/semana equivale a pulsar "Ver Citas".
    [mes, semana].forEach((el) => {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          filtrarCitas();
        }
      });
    });
  }

  /* ===================================================================
     4. AGENDAR CITA  (#agendar)
     El botón con id="btnAgendarCita" valida los datos y guarda la
     solicitud de cita.
     =================================================================== */
  function iniciarAgendar() {
    const fecha = $('#dateAppoiment');
    const sucursal = $('input[list="locationsList"]');
    const lista = $('#locationsList');
    const descripcion = $('#descriptionText');
    if (!fecha || !sucursal || !lista || !descripcion) return;

    // El <label for="locations"> no tenía un campo con ese id: se lo asignamos.
    sucursal.id = 'locations';

    // No se pueden elegir fechas pasadas.
    const actualizarMinimo = () => { fecha.min = aFechaHoraISO(new Date()); };
    actualizarMinimo();
    fecha.addEventListener('focus', actualizarMinimo);

    function agendarCita() {
      const errores = [];
      const sucursales = $$('option', lista).map((o) => normalizar(o.value));

      if (!fecha.value) {
        errores.push('Elige la fecha y la hora de la cita.');
      } else if (new Date(fecha.value) < new Date()) {
        errores.push('La fecha de la cita no puede estar en el pasado.');
      }
      if (!sucursal.value.trim()) {
        errores.push('Elige una sucursal.');
      } else if (!sucursales.includes(normalizar(sucursal.value))) {
        errores.push('Elige una sucursal de la lista.');
      }
      if (descripcion.value.trim().length < 10) {
        errores.push('Describe el motivo de la cita (mínimo 10 caracteres).');
      }

      if (errores.length) {
        avisar('Revisa los datos de la cita:\n\n• ' + errores.join('\n• '), 'error');
        return;
      }

      const citas = Almacen.leer(CLAVES.citasAgendadas, []);
      citas.push({
        fecha: fecha.value,
        sucursal: sucursal.value.trim(),
        descripcion: descripcion.value.trim(),
        estatus: 'Programada',
        creada: new Date().toISOString()
      });
      Almacen.guardar(CLAVES.citasAgendadas, citas);

      avisar('¡Cita solicitada correctamente!', 'ok');
      fecha.value = '';
      sucursal.value = '';
      descripcion.value = '';
    }

    const botonAgendar = $('#btnAgendarCita');
    if (botonAgendar) {
      botonAgendar.addEventListener('click', (e) => {
        e.preventDefault();
        agendarCita();
      });
    }
  }

  /* ===================================================================
     5. HERRAMIENTAS  (#herramientas)
     Solo existe para los perfiles admin y gerente (sesion.js quita este
     apartado al cliente y herramientas.php también se lo niega).
     - Las casillas "Herramienta" / "Refacción" filtran la lista de piezas.
     - "Solicitar Herramienta" guarda la pieza en la base de datos y la tabla
       de la orden de servicio se vuelve a dibujar con lo guardado.
     =================================================================== */
  function iniciarHerramientas() {
    const panel = $('#herramientas');
    if (!panel) return;

    const chkHerramienta = $('#chkHerramienta');
    const chkRefaccion = $('#chkRefaccion');
    const select = $('select', panel);
    const cantidad = $('#toolQuantity');
    const boton = $('#requestTool');
    const tbody = $('table tbody', panel);
    const celdaTotal = $('table tfoot td:nth-child(2)', panel);
    if (!chkHerramienta || !chkRefaccion || !select || !cantidad || !boton || !tbody || !celdaTotal) return;

    // El <label for="toolName"> no tenía un campo con ese id: se lo asignamos.
    select.id = 'toolName';

    const grupos = $$('optgroup', select);
    const esGrupoHerramienta = (grupo) => /herramienta/i.test(grupo.label);

    // Muestra solo los grupos que corresponden a las casillas marcadas.
    // Sin casillas marcadas (o con ambas) se muestran todas las piezas.
    function filtrarPiezas() {
      const verH = chkHerramienta.checked;
      const verR = chkRefaccion.checked;
      const todas = verH === verR;
      grupos.forEach((grupo) => {
        const mostrar = todas || (esGrupoHerramienta(grupo) ? verH : verR);
        grupo.hidden = !mostrar;
        grupo.disabled = !mostrar;
      });
      const actual = select.selectedOptions[0];
      if (!actual || actual.parentElement.disabled) {
        const primera = $$('optgroup:not([disabled]) option', select)[0];
        if (primera) primera.selected = true;
      }
    }
    chkHerramienta.addEventListener('change', () => { filtrarPiezas(); Sonido.tocar('click'); });
    chkRefaccion.addEventListener('change', () => { filtrarPiezas(); Sonido.tocar('click'); });

    function renumerarYTotalizar() {
      let total = 0;
      $$('tr', tbody).forEach((fila, i) => {
        fila.cells[0].textContent = i + 1;
        total += parseInt(fila.cells[3].textContent, 10) || 0;
      });
      celdaTotal.textContent = total;
    }

    // Dibuja la orden de servicio que devuelve herramientas.php
    // (mismo formato de la tabla: Pieza/Piezas, Juego/Juegos).
    function pintarOrden(orden) {
      tbody.replaceChildren();
      orden.forEach((item) => {
        const fila = tbody.insertRow();
        const unidad = item.cantidad === 1 ? item.unidad : item.unidad + 's';
        ['', item.pieza, item.categoria, item.cantidad, unidad].forEach((texto) => {
          fila.insertCell().textContent = texto; // textContent: nunca se interpreta como HTML
        });
      });
      renumerarYTotalizar();
    }

    let enviando = false;
    async function solicitarHerramienta() {
      if (enviando) return;
      const opcion = select.selectedOptions[0];
      const unidades = Number(cantidad.value);

      if (!opcion) return avisar('Elige una pieza de la lista.', 'error');
      if (!cantidad.value || !Number.isInteger(unidades) || unidades < 1 || unidades > 10) {
        cantidad.focus();
        return avisar('Escribe una cantidad entera entre 1 y 10.', 'error');
      }

      enviando = true;
      boton.disabled = true;
      try {
        const r = await Api.enviarJSON('herramientas.php', { pieza: opcion.value, cantidad: unidades });
        pintarOrden(r.orden);
        cantidad.value = '';
        avisar(r.mensaje, 'ok');
      } catch (error) {
        avisarError(error);
      } finally {
        enviando = false;
        boton.disabled = false;
      }
    }

    boton.addEventListener('click', (e) => {
      e.preventDefault(); // el botón está dentro de un <form>: evita recargar
      solicitarHerramienta();
    });
    cantidad.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        solicitarHerramienta();
      }
    });

    // Estado inicial: la orden de servicio guardada en la base de datos.
    renumerarYTotalizar();
    filtrarPiezas();
    Api.obtener('herramientas.php')
      .then((r) => pintarOrden(r.orden))
      .catch(avisarErrorDeCarga);
  }

  /* ===================================================================
     6. MI CUENTA  (#cuenta)
     Cada perfil tiene su propia cuenta en la base de datos (cuenta.php).
     No hay botón "Guardar" en el HTML, por eso los cambios se guardan
     automáticamente al elegir un archivo o al terminar de escribir el RFC.
     =================================================================== */
  function iniciarCuenta() {
    const panel = $('#cuenta');
    if (!panel) return;

    const fotoInput = $('input[type="file"]:not(#fiscalSituacion)', panel);
    const fotoImagen = $('input[type="image"]', panel);
    const rfc = $('#rfc');
    const constancia = $('#fiscalSituacion');
    if (!fotoInput || !fotoImagen || !rfc || !constancia) return;

    fotoImagen.id = 'userPhotoPreview'; // id único (invisible)
    fotoInput.accept = 'image/*';

    const TEXTO_CONSTANCIA = constancia.title;
    let rfcGuardado = '';

    // Muestra en la página lo que devuelve cuenta.php.
    function mostrarCuenta(datos) {
      if (datos.foto) fotoImagen.src = datos.foto;
      rfcGuardado = datos.rfc || '';
      if (document.activeElement !== rfc) {
        rfc.value = rfcGuardado;
        validarRfc();
      }
      constancia.title = datos.constancia
        ? `Constancia guardada: ${datos.constancia.nombre} (${datos.constancia.kb} KB)`
        : TEXTO_CONSTANCIA;
    }

    // Sube un dato (RFC, foto o constancia) y actualiza la vista con la respuesta.
    function enviar(campo, valor) {
      const datos = new FormData();
      datos.append(campo, valor);
      return Api.enviarArchivos('cuenta.php', datos).then((r) => {
        mostrarCuenta(r);
        return r;
      });
    }

    /* ---------- Foto de perfil ---------- */
    // Hacer clic en la imagen abre el selector de archivos (en vez de enviar el formulario).
    fotoImagen.addEventListener('click', (e) => {
      e.preventDefault();
      fotoInput.click();
    });

    fotoInput.addEventListener('change', () => {
      const archivo = fotoInput.files[0];
      if (!archivo) return;

      if (!archivo.type.startsWith('image/')) {
        fotoInput.value = '';
        return avisar('La foto de perfil debe ser una imagen (JPG, PNG, GIF, WEBP…).', 'error');
      }
      if (archivo.size > CONFIG.fotoMaxMB * 1048576) {
        fotoInput.value = '';
        return avisar(`La foto no debe pesar más de ${CONFIG.fotoMaxMB} MB.`, 'error');
      }

      fotoInput.disabled = true;
      enviar('foto', archivo)
        .then(() => avisar('Foto de perfil actualizada.', 'ok'))
        .catch(avisarError)
        .finally(() => {
          fotoInput.value = '';
          fotoInput.disabled = false;
        });
    });

    /* ---------- RFC ---------- */
    // 3 letras (persona moral) o 4 (persona física) + fecha AAMMDD + homoclave de 3.
    const REGEX_RFC = /^[A-ZÑ&]{3,4}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[A-Z0-9]{3}$/;
    function validarRfc() {
      const valor = rfc.value;
      rfc.setCustomValidity(valor && !REGEX_RFC.test(valor)
        ? 'RFC no válido: debe tener 12 caracteres (persona moral) o 13 (persona física), por ejemplo XAXX010101000.'
        : '');
      return rfc.validity.valid;
    }
    rfc.addEventListener('input', () => {
      const pos = rfc.selectionStart;
      rfc.value = rfc.value.toUpperCase().replace(/[^A-ZÑ&0-9]/g, '');
      try { rfc.setSelectionRange(pos, pos); } catch (e) { /* ignorar */ }
      validarRfc();
    });
    rfc.addEventListener('change', () => {
      if (!validarRfc()) {
        Sonido.tocar('error');
        rfc.reportValidity();
        return;
      }
      if (rfc.value === rfcGuardado) return;
      enviar('rfc', rfc.value)
        .then(() => Sonido.tocar('ok'))
        .catch(avisarError);
    });

    /* ---------- Constancia de situación fiscal (PDF) ---------- */
    constancia.addEventListener('change', () => {
      const archivo = constancia.files[0];
      if (!archivo) return;

      const esPdf = archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name);
      if (!esPdf) {
        constancia.value = '';
        return avisar('La constancia de situación fiscal debe ser un archivo PDF.', 'error');
      }
      if (archivo.size > CONFIG.constanciaMaxMB * 1048576) {
        constancia.value = '';
        return avisar(`El PDF no debe pesar más de ${CONFIG.constanciaMaxMB} MB.`, 'error');
      }

      constancia.disabled = true;
      enviar('constancia', archivo)
        .then(() => avisar(`Constancia guardada: ${archivo.name}`, 'ok'))
        .catch((error) => {
          constancia.value = '';
          avisarError(error);
        })
        .finally(() => { constancia.disabled = false; });
    });

    // Estado inicial: los datos guardados de este usuario.
    Api.obtener('cuenta.php').then(mostrarCuenta).catch(avisarErrorDeCarga);
  }

  /* ===================================================================
     7. AJUSTES  (#ajustes)
     - Color de fuente  -> cambia la variable CSS --text
     - Color de fondo   -> cambia la variable CSS --bg
     - Volumen / Silenciar -> controla el volumen de los sonidos de la página
     Las preferencias se recuerdan entre visitas.
     =================================================================== */
  function iniciarAjustes() {
    const fuente = $('#fontColor');
    const fondo = $('#backgroundColor');
    const volumen = $('#volumenControl');
    const botonSilencio = $('#btnSilenciar');
    if (!fuente || !fondo || !volumen || !botonSilencio) return;

    const raiz = document.documentElement;
    const REGEX_HEX = /^#[0-9a-f]{6}$/i;

    // Colores reales de la página (para que los selectores muestren lo que se ve).
    const leerVariable = (nombre) => getComputedStyle(raiz).getPropertyValue(nombre).trim();
    const colorTextoOriginal = leerVariable('--text');
    const colorFondoOriginal = leerVariable('--bg');
    if (REGEX_HEX.test(colorTextoOriginal)) fuente.value = colorTextoOriginal;
    if (REGEX_HEX.test(colorFondoOriginal)) fondo.value = colorFondoOriginal;

    const estado = Object.assign(
      { fontColor: null, bgColor: null, volumen: Number(volumen.value), previo: Number(volumen.value) || 50, silenciado: false },
      Almacen.leer(CLAVES.ajustes, {})
    );
    const guardar = () => Almacen.guardar(CLAVES.ajustes, estado);

    /* ---------- Colores ---------- */
    // Contraste contra el blanco de las tarjetas, para no dejar el texto ilegible.
    function contrasteConBlanco(hex) {
      const [r, g, b] = [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
      const luminancia = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      return 1.05 / (luminancia + 0.05);
    }
    const FUENTE_LEGIBLE = 3;

    function aplicarFuente(hex) {
      raiz.style.setProperty('--text', hex);
      fuente.value = hex;
    }
    function aplicarFondo(hex) {
      raiz.style.setProperty('--bg', hex);
      fondo.value = hex;
    }

    fuente.addEventListener('input', () => {
      if (contrasteConBlanco(fuente.value) >= FUENTE_LEGIBLE) aplicarFuente(fuente.value);
    });
    fuente.addEventListener('change', () => {
      if (contrasteConBlanco(fuente.value) < FUENTE_LEGIBLE) {
        avisar('Ese color de fuente casi no se distingue sobre las tarjetas blancas. Elige uno más oscuro.', 'error');
        fuente.value = estado.fontColor || (REGEX_HEX.test(colorTextoOriginal) ? colorTextoOriginal : '#000000');
        return;
      }
      estado.fontColor = fuente.value;
      guardar();
      Sonido.tocar('click');
    });

    fondo.addEventListener('input', () => aplicarFondo(fondo.value));
    fondo.addEventListener('change', () => {
      estado.bgColor = fondo.value;
      guardar();
      Sonido.tocar('click');
    });

    if (estado.fontColor && REGEX_HEX.test(estado.fontColor)) aplicarFuente(estado.fontColor);
    if (estado.bgColor && REGEX_HEX.test(estado.bgColor)) aplicarFondo(estado.bgColor);

    /* ---------- Volumen y silencio ---------- */
    function refrescarSonido() {
      volumen.value = estado.volumen;
      Sonido.volumen = estado.volumen;
      Sonido.aplicarAMedios();
      botonSilencio.textContent = estado.silenciado ? 'Activar sonido' : 'Silenciar';
      botonSilencio.setAttribute('aria-pressed', String(estado.silenciado));
    }

    volumen.addEventListener('input', () => {
      const valor = Number(volumen.value);
      estado.volumen = valor;
      estado.silenciado = valor === 0;
      if (valor > 0) estado.previo = valor;
      refrescarSonido();
      guardar();
    });
    // Al soltar el control se escucha una muestra con el nuevo volumen.
    volumen.addEventListener('change', () => Sonido.tocar('click'));

    botonSilencio.addEventListener('click', (e) => {
      e.preventDefault();
      if (estado.silenciado) {
        estado.silenciado = false;
        estado.volumen = estado.previo > 0 ? estado.previo : 50;
      } else {
        if (estado.volumen > 0) estado.previo = estado.volumen;
        estado.silenciado = true;
        estado.volumen = 0;
      }
      refrescarSonido();
      guardar();
      Sonido.tocar('click');
    });

    estado.silenciado = estado.volumen === 0;
    refrescarSonido();
  }

  /* ===================================================================
     8. FORMULARIO CONTENEDOR
     Mis Citas, Cuenta, Agendar, Herramientas y Ajustes (los que permita el
     perfil) están dentro de un
     mismo <form> sin acción. Se bloquea el envío para que ni Enter ni un
     botón recarguen la página.
     =================================================================== */
  function iniciarFormularioContenedor() {
    const form = $('main form:not(#registro)');
    if (!form) return;

    form.addEventListener('submit', (e) => e.preventDefault());

    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const objetivo = e.target;
      if (objetivo.tagName !== 'INPUT') return;
      // Se permite Enter en botones e imagen (los maneja su propio evento click).
      if (['button', 'image', 'submit', 'reset'].includes(objetivo.type)) return;
      e.preventDefault(); // evita el "envío implícito" del formulario
    });
  }

  /* ===================================================================
     9. ARRANQUE
     Espera a que sesion.js confirme la sesión y deje solo los apartados
     del perfil. Cada módulo se inicia por separado: si uno fallara, los
     demás seguirían funcionando (y los apartados quitados se omiten).
     =================================================================== */
  function iniciarModulos(sesion) {
    Api.csrf = sesion.csrf || '';
    modoPublico = sesion.estado === 'publico';
    // Las preferencias de "Ajustes" se guardan por usuario.
    CLAVES.ajustes = `${CLAVES.ajustes}_${sesion.usuario}`;

    const modulos = [
      ['Ajustes', iniciarAjustes],
      ['Formulario contenedor', iniciarFormularioContenedor],
      ['Menú', iniciarMenu],
      ['Registro', iniciarRegistro],
      ['Mis Citas', iniciarCitas],
      ['Agendar Cita', iniciarAgendar],
      ['Herramientas', iniciarHerramientas],
      ['Mi Cuenta', iniciarCuenta]
    ];
    modulos.forEach(([nombre, funcion]) => {
      try {
        funcion();
      } catch (error) {
        console.error(`[MecaGest] Error al iniciar "${nombre}":`, error);
      }
    });
  }

  function iniciar() {
    if (!window.MECAGEST_SESION || typeof window.MECAGEST_SESION.then !== 'function') {
      console.error('[MecaGest] Falta sesion.js: la página no puede iniciar sin sesión.');
      return;
    }
    window.MECAGEST_SESION.then(iniciarModulos);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();