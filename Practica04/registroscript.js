/* =====================================================================
   MecaGest – registroscript.js
   Toda la lógica de la página vive aquí (sin JS en línea en el HTML).
   Los datos se guardan en la base de datos (MySQL) a través de los
   archivos PHP: registro, solicitudes, usuarios, bitacora, citas,
   vehiculos, herramientas, cuenta y ajustes.
   Antes de arrancar espera a sesion.js, que deja en la página solo los
   apartados del perfil que inició sesión (admin, gerente o cliente) y
   entrega sus permisos: cada módulo muestra solo lo que el perfil puede
   hacer (y el PHP lo vuelve a revisar).

   Índice
     0. Configuración, utilidades, sonido y comunicación con PHP
     1. Menú de navegación (pestañas)
     2. Registro de nuevos usuarios (por pasos, con QR de WhatsApp)
     3. Mis Citas (por perfil, con acciones y filtro por mes / semana)
     4. Agendar Cita (cliente y vehículo, horario del taller)
     5. Herramientas (solicitud, aprobación, entrega e inventario)
     6. Mi Cuenta (foto de perfil y datos fiscales)
        6b. Mis vehículos   6c. Cambiar contraseña   6d. Usuarios (admin)
     7. Ajustes (colores y volumen, guardados por usuario)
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
    nombreMin: 2,           // nombre y apellidos: mínimo de letras
    nombreMax: 40,          // nombre y apellidos: máximo de letras
    direccionMin: 10,       // la dirección debe ser completa y llevar número
    horaAbre: '08:00',      // horario del taller para contactar
    horaCierra: '20:00',
    horarioMinimo: 60,      // rango mínimo de contacto, en minutos
    avisoSesion: 60,        // segundos antes de cerrar la sesión en que se avisa
    fotoMaxMB: 2,           // tamaño máximo de la foto de perfil
    constanciaMaxMB: 5,     // tamaño máximo de la constancia fiscal (PDF)
    qrMaxMB: 1,             // tamaño máximo de la imagen del QR de WhatsApp
    redesMinimas: 0         // redes sociales que se deben elegir (0 = opcionales)
  };

  // Claves usadas en localStorage: solo una copia rápida de los Ajustes
  // (la versión buena está en la base de datos, ajustes.php).
  // A "ajustes" se le agrega el usuario al arrancar, para que cada perfil tenga los suyos.
  const CLAVES = {
    ajustes: 'mecagest_ajustes'
  };

  // Atajos para seleccionar elementos.
  const $ = (selector, contexto = document) => contexto.querySelector(selector);
  const $$ = (selector, contexto = document) => Array.from(contexto.querySelectorAll(selector));

  // Quita acentos y pasa a minúsculas: "Dinamométrica" -> "dinamometrica".
  const normalizar = (texto) =>
    String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  // Correo con dominio completo: ana@gmail.com (no ana@gmail).
  const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
  // RFC: 3 letras (persona moral) o 4 (persona física) + fecha AAMMDD + homoclave de 3.
  const REGEX_RFC_GENERAL = /^[A-ZÑ&]{3,4}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[A-Z0-9]{3}$/;
  // "09:30" -> 570 minutos.
  const minutos = (hora) => {
    const [h, m] = String(hora).split(':').map(Number);
    return h * 60 + m;
  };

  // Primeros 2 dígitos del código postal de cada estado de México (los mismos que usa el servidor).
  const CP_ESTADOS = [
    ['Ciudad de México', 1, 16], ['Aguascalientes', 20, 20], ['Baja California', 21, 22],
    ['Baja California Sur', 23, 23], ['Campeche', 24, 24], ['Coahuila', 25, 27], ['Colima', 28, 28],
    ['Chiapas', 29, 30], ['Chihuahua', 31, 33], ['Durango', 34, 35], ['Guanajuato', 36, 38],
    ['Guerrero', 39, 41], ['Hidalgo', 42, 43], ['Jalisco', 44, 49], ['Estado de México', 50, 57],
    ['Michoacán', 58, 61], ['Morelos', 62, 62], ['Nayarit', 63, 63], ['Nuevo León', 64, 67],
    ['Oaxaca', 68, 71], ['Puebla', 72, 75], ['Querétaro', 76, 76], ['Quintana Roo', 77, 77],
    ['San Luis Potosí', 78, 79], ['Sinaloa', 80, 82], ['Sonora', 83, 85], ['Tabasco', 86, 86],
    ['Tamaulipas', 87, 89], ['Tlaxcala', 90, 90], ['Veracruz', 91, 96], ['Yucatán', 97, 97],
    ['Zacatecas', 98, 99]
  ];
  // true / false si el CP corresponde al estado; null si el estado no está en la lista.
  function cpCorrespondeEstado(cp, estado) {
    let buscado = normalizar(estado);
    if (buscado === 'mexico') buscado = 'estado de mexico';
    const fila = CP_ESTADOS.find(([nombre]) => normalizar(nombre) === buscado);
    if (!fila) return null;
    const prefijo = Number(String(cp).slice(0, 2));
    return prefijo >= fila[1] && prefijo <= fila[2];
  }

  // Los correos no llevan espacios: no se dejan escribir y se quitan si se pegan.
  // (Se evita reescribir el valor al teclear, porque en los campos de correo el
  // cursor saltaría al inicio.)
  function sinEspacios(input) {
    input.addEventListener('beforeinput', (e) => {
      if (e.data && /\s/.test(e.data) && e.inputType !== 'insertFromPaste') e.preventDefault();
    });
    input.addEventListener('input', () => {
      if (/\s/.test(input.value)) input.value = input.value.replace(/\s/g, '');
    });
  }

  // Última vez que el servidor respondió (cada respuesta renueva la sesión).
  let ultimoContactoServidor = Date.now();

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

  /* ---------- Alertas dentro de la página ----------
     Sustituyen a alert() y confirm() del navegador: una ventana con el diseño
     de MecaGest, con ícono, color y título según el tipo de mensaje.
     Devuelven una promesa que se cumple al cerrarlas (true = Aceptar). */
  const TIPOS_ALERTA = {
    ok: { icono: '✔', titulo: '¡Listo!' },
    error: { icono: '!', titulo: 'Atención' },
    click: { icono: 'i', titulo: 'Aviso' },
    confirmar: { icono: '?', titulo: '¿Estás seguro?' }
  };

  const Alerta = {
    cola: Promise.resolve(), // si llegan varias, se muestran una después de otra
    contador: 0,

    abrir({ tipo = 'click', titulo, mensaje = '', aceptar = 'Aceptar', cancelar = null, campo = null }) {
      const turno = this.cola.then(() => new Promise((resolver) => {
        const info = TIPOS_ALERTA[tipo] || TIPOS_ALERTA.click;
        const id = ++this.contador;

        const fondo = document.createElement('div');
        fondo.className = `alerta-fondo alerta--${TIPOS_ALERTA[tipo] ? tipo : 'click'}`;
        fondo.innerHTML = `
          <div class="alerta" role="alertdialog" aria-modal="true"
               aria-labelledby="alertaTitulo${id}" aria-describedby="alertaMensaje${id}">
            <div class="alerta__marca"><span aria-hidden="true">⚙</span> MecaGest</div>
            <div class="alerta__icono" aria-hidden="true"></div>
            <h3 class="alerta__titulo" id="alertaTitulo${id}"></h3>
            <p class="alerta__mensaje" id="alertaMensaje${id}"></p>
            <div class="alerta__campo" hidden><input type="text" autocomplete="off"></div>
            <div class="alerta__botones"></div>
          </div>`;
        // textContent: los mensajes se muestran como texto, nunca como HTML.
        $('.alerta__icono', fondo).textContent = info.icono;
        $('.alerta__titulo', fondo).textContent = titulo || info.titulo;
        $('.alerta__mensaje', fondo).textContent = mensaje;

        const botones = $('.alerta__botones', fondo);
        const crearBoton = (texto, clase) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = clase;
          b.textContent = texto;
          botones.appendChild(b);
          return b;
        };
        const botonCancelar = cancelar ? crearBoton(cancelar, 'alerta__cancelar') : null;
        const botonAceptar = crearBoton(aceptar, 'alerta__aceptar');

        // Campo de texto opcional: la promesa devuelve lo escrito (o null si se cancela).
        const entrada = campo ? $('.alerta__campo input', fondo) : null;
        if (entrada) {
          $('.alerta__campo', fondo).hidden = false;
          entrada.value = campo.valor || '';
          entrada.placeholder = campo.placeholder || '';
          entrada.maxLength = campo.max || 255;
          entrada.setAttribute('aria-label', titulo || info.titulo);
          entrada.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); botonAceptar.click(); }
          });
        }
        const valorDe = (aceptado) => (entrada ? (aceptado ? entrada.value : null) : aceptado);

        let focoPrevio = null;
        const cerrar = (valor) => {
          document.removeEventListener('keydown', teclas, true);
          fondo.classList.add('saliendo');
          setTimeout(() => {
            fondo.remove();
            if (!document.querySelector('.alerta-fondo')) document.body.classList.remove('alerta-abierta');
            if (focoPrevio && document.contains(focoPrevio) && typeof focoPrevio.focus === 'function') {
              focoPrevio.focus({ preventScroll: true });
            }
            resolver(valor);
          }, 170);
        };

        // Teclado: Esc cierra (en una confirmación equivale a "Cancelar")
        // y Tab se queda dentro de la alerta.
        function teclas(e) {
          if (e.key === 'Escape') {
            e.preventDefault();
            cerrar(valorDe(!cancelar));
          } else if (e.key === 'Tab') {
            const lista = [entrada, botonCancelar, botonAceptar].filter(Boolean);
            const i = lista.indexOf(document.activeElement);
            e.preventDefault();
            lista[(i + (e.shiftKey ? lista.length - 1 : 1)) % lista.length].focus();
          }
        }

        botonAceptar.addEventListener('click', () => cerrar(valorDe(true)));
        if (botonCancelar) botonCancelar.addEventListener('click', () => cerrar(valorDe(false)));
        fondo.addEventListener('click', (e) => { if (e.target === fondo) cerrar(valorDe(!cancelar)); });
        document.addEventListener('keydown', teclas, true);

        document.body.appendChild(fondo);
        document.body.classList.add('alerta-abierta');
        // Se guarda dónde estaba el foco para regresarlo al cerrar.
        setTimeout(() => {
          focoPrevio = document.activeElement;
          (entrada || botonAceptar).focus({ preventScroll: true });
          if (entrada) entrada.select();
        }, 0);
      }));
      this.cola = turno.catch(() => {});
      return turno;
    }
  };

  // Mensaje al usuario con sonido. tipo: ok | error | click. Devuelve una promesa.
  function avisar(mensaje, tipo, titulo) {
    Sonido.tocar(tipo || 'click');
    return Alerta.abrir({ tipo: tipo || 'click', titulo, mensaje });
  }

  // Pide un texto dentro de la página. Devuelve una promesa con lo escrito o null si se cancela.
  function preguntar(mensaje, opciones = {}) {
    Sonido.tocar('click');
    return Alerta.abrir({
      tipo: 'confirmar', titulo: opciones.titulo || 'Escribe el dato', mensaje,
      aceptar: opciones.aceptar || 'Aceptar', cancelar: 'Cancelar',
      campo: { valor: opciones.valor, placeholder: opciones.placeholder, max: opciones.max }
    });
  }

  // Pregunta Sí / No dentro de la página. Devuelve una promesa con true o false.
  function confirmar(mensaje, opciones) {
    Sonido.tocar('click');
    return Alerta.abrir(Object.assign({ tipo: 'confirmar', mensaje, aceptar: 'Sí', cancelar: 'Cancelar' }, opciones));
  }

  /* ---------- Errores junto a cada campo ----------
     En lugar de la burbuja del navegador (reportValidity), el mensaje se
     escribe debajo del campo y el campo se marca en rojo. Se quita solo en
     cuanto el dato es correcto. */
  const ErrorCampo = {
    activos: new Set(),

    // Dónde va el mensaje: después del campo (o de su contenedor / texto).
    lugar(el) {
      if (el.type === 'checkbox') {
        let nodo = el.nextSibling;
        while (nodo && !(nodo.nodeType === 1 && nodo.tagName === 'BR')) nodo = nodo.nextSibling;
        return nodo ? { antesDe: nodo } : { despuesDe: el };
      }
      return { despuesDe: el.closest('.campo-pass') || el };
    },

    mostrar(el, mensaje) {
      const texto = mensaje || el.validationMessage;
      if (!texto) return this.quitar(el);
      let nota = el._notaError;
      if (!nota) {
        nota = document.createElement('span');
        nota.className = 'mensaje-error';
        nota.id = `error-${el.id || 'campo' + Math.random().toString(36).slice(2)}`;
        nota.setAttribute('role', 'alert');
        const donde = this.lugar(el);
        if (donde.antesDe) donde.antesDe.parentNode.insertBefore(nota, donde.antesDe);
        else donde.despuesDe.insertAdjacentElement('afterend', nota);
        el._notaError = nota;
        el.setAttribute('aria-describedby', nota.id);
      }
      nota.textContent = texto;
      el.classList.add('campo-invalido');
      el.setAttribute('aria-invalid', 'true');
      this.activos.add(el);
    },

    quitar(el) {
      if (el._notaError) {
        el._notaError.remove();
        el._notaError = null;
        el.removeAttribute('aria-describedby');
      }
      el.classList.remove('campo-invalido');
      el.removeAttribute('aria-invalid');
      this.activos.delete(el);
    },

    // Vuelve a revisar los campos marcados (se llama al escribir o cambiar algo).
    refrescar() {
      this.activos.forEach((el) => {
        if (!document.contains(el) || el.validity.valid) this.quitar(el);
        else this.mostrar(el);
      });
    },

    // Quita todos los mensajes dentro de un contenedor (por ejemplo, al limpiar el formulario).
    limpiar(contenedor) {
      this.activos.forEach((el) => { if (!contenedor || contenedor.contains(el)) this.quitar(el); });
    },

    // Marca todos los campos inválidos de los contenedores y devuelve el primero.
    marcarInvalidos(contenedores) {
      let primero = null;
      contenedores.forEach((c) => {
        Array.from(c.elements || []).forEach((el) => {
          if (el.willValidate && !el.validity.valid) {
            this.mostrar(el);
            if (!primero) primero = el;
          }
        });
      });
      return primero;
    },

    // Muestra el error del campo, lo lleva a la vista y le pone el foco.
    enfocar(el, mensaje) {
      this.mostrar(el, mensaje);
      if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus({ preventScroll: true });
    }
  };
  // Fase de burbujeo en document: corre después de las validaciones de cada campo.
  document.addEventListener('input', () => ErrorCampo.refrescar());
  document.addEventListener('change', () => ErrorCampo.refrescar());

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
        const motivo = ['inactividad', 'desactivada'].includes(datos.estado) ? datos.estado : 'requerida';
        window.location.replace('login.html?motivo=' + motivo);
        throw new ErrorApi(datos.mensaje || 'Tu sesión terminó.', 401, datos);
      }
      if (!respuesta.ok || datos.ok === false) {
        throw new ErrorApi(datos.mensaje || 'Ocurrió un error en el servidor. Inténtalo de nuevo.', respuesta.status, datos);
      }
      ultimoContactoServidor = Date.now();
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
    if (error && error.estado === 401) return Promise.resolve(true);
    const TITULOS = { 0: 'Sin conexión con el servidor', 403: 'Acción no permitida', 503: 'Base de datos no disponible' };
    const titulo = (error && TITULOS[error.estado]) || 'No se pudo completar la acción';
    return avisar(error && error.message ? error.message : 'Ocurrió un error inesperado.', 'error', titulo);
  }

  // Al cargar la página, si varios apartados fallan (p. ej. MySQL apagado) solo se avisa una vez.
  let avisoDeCargaMostrado = false;
  function avisarErrorDeCarga(error) {
    console.error('[MecaGest]', error);
    if (avisoDeCargaMostrado || (error && error.estado === 401)) return;
    avisoDeCargaMostrado = true;
    avisarError(error);
  }

  /* ---------- Sesión y permisos (los entrega sesion.php) ----------
     Solo sirven para mostrar u ocultar cosas: el PHP revisa todo otra vez. */
  const Sesion = {
    datos: {},
    puede(permiso) {
      return Array.isArray(this.datos.permisos) && this.datos.permisos.includes(permiso);
    }
  };

  // Quita del documento lo que el perfil no puede usar. Devuelve true si sí puede.
  function quitarSiNoPuede(permiso, ...elementos) {
    if (Sesion.puede(permiso)) return true;
    elementos.forEach((el) => { if (el) el.remove(); });
    return false;
  }

  // Avisos entre apartados (p. ej. se agendó una cita -> se recarga "Mis Citas").
  const Eventos = {
    emitir(nombre, detalle) {
      document.dispatchEvent(new CustomEvent('mecagest:' + nombre, { detail: detalle }));
    },
    escuchar(nombre, funcion) {
      document.addEventListener('mecagest:' + nombre, (e) => funcion(e.detail));
    }
  };

  /* ---------- Ayudas para dibujar tablas ----------
     Todo el texto se pone con textContent: nunca se interpreta como HTML (evita XSS). */
  function crear(etiqueta, texto, clase) {
    const el = document.createElement(etiqueta);
    if (texto !== undefined && texto !== null) el.textContent = String(texto);
    if (clase) el.className = clase;
    return el;
  }

  // Botón pequeño para las acciones de una fila.
  function botonMini(texto, alPulsar, clase) {
    const boton = crear('button', texto, 'btn-mini' + (clase ? ' ' + clase : ''));
    boton.type = 'button';
    boton.addEventListener('click', (e) => {
      e.preventDefault();
      alPulsar(boton);
    });
    return boton;
  }

  const NOMBRES_ESTATUS = {
    programada: 'Programada', confirmada: 'Confirmada', reprogramada: 'Reprogramada',
    atendida: 'Atendida', cancelada: 'Cancelada', solicitada: 'Solicitada', aprobada: 'Aprobada',
    entregada: 'Entregada', rechazada: 'Rechazada', pendiente: 'Pendiente', activo: 'Activo', inactivo: 'Inactivo',
    en_espera: 'En espera', devuelta: 'Devuelta'
  };
  const etiquetaEstatus = (estatus) => crear('span', NOMBRES_ESTATUS[estatus] || estatus, 'estatus estatus-' + estatus);

  // Agrega celdas a una fila: cada valor es texto, un elemento o una lista de elementos.
  function celdas(fila, valores) {
    valores.forEach((valor) => {
      const td = fila.insertCell();
      if (valor instanceof Node) td.append(valor);
      else if (Array.isArray(valor)) td.append(...valor.filter(Boolean));
      else td.textContent = valor === null || valor === undefined ? '' : String(valor);
    });
  }

  // Vuelve a llenar un <tbody>; si no hay elementos muestra una fila con el aviso.
  function llenarTabla(tbody, elementos, columnas, textoVacio, pintarFila) {
    tbody.replaceChildren();
    if (!elementos.length) {
      const fila = tbody.insertRow();
      fila.className = 'fila-vacia';
      const td = fila.insertCell();
      td.colSpan = columnas;
      td.textContent = textoVacio;
      return;
    }
    elementos.forEach((item, i) => pintarFila(tbody.insertRow(), item, i));
  }

  // Llena un <select> con [{valor, texto}] conservando lo elegido si sigue existiendo.
  function llenarSelect(select, opciones, textoVacio) {
    const anterior = select.value;
    select.replaceChildren();
    if (textoVacio !== undefined) select.append(new Option(textoVacio, ''));
    opciones.forEach((o) => select.append(new Option(o.texto, o.valor)));
    if (Array.from(select.options).some((o) => o.value === anterior)) select.value = anterior;
  }

  // "2026-10-10 10:00:00" -> "10 de octubre de 2026, 10:00"
  function textoFechaHora(texto) {
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(texto || '');
    if (!m) return texto || '';
    const fecha = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
    return fecha.toLocaleString('es-MX', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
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
    // Datos de facturación (opcionales)
    const chkFact = campo('chkFacturacion');
    const fsFact = campo('facturacion');
    const fact = {
      rfc: campo('factRfc'),
      razon: campo('factRazonSocial'),
      regimen: campo('factRegimen'),
      uso: campo('factUsoCfdi'),
      cp: campo('factCodigoPostal'),
      correo: campo('factCorreo')
    };
    const hayFactura = !!(chkFact && fsFact && Object.values(fact).every(Boolean));
    const botonEnviar = $('input[type="submit"]', form);

    // setCustomValidity: mensaje vacío = campo válido. El navegador muestra
    // el mensaje con su burbuja nativa.
    const marcar = (el, mensaje) => el.setCustomValidity(mensaje || '');
    form.noValidate = true; // los errores se muestran en la página, no en burbujas del navegador

    /* ---------- Pasos del formulario ----------
       Cada <fieldset> es un paso con su botón "Siguiente" (.btn-siguiente). */
    // La tarjeta de facturación es opcional: no cuenta como paso.
    const fieldsets = $$('fieldset', form).filter((fs) => !fs.classList.contains('facturacion'));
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
      avisar(mensaje, 'error', 'Imagen del QR no válida');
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
    const camposNombre = [nombre, apPaterno, apMaterno].filter(Boolean);
    camposNombre.forEach((el) => { el.maxLength = CONFIG.nombreMax; });
    function validarTexto(el, etiqueta) {
      const valor = el.value.trim();
      let mensaje = '';
      if (valor && !REGEX_TEXTO.test(valor)) {
        mensaje = `${etiqueta} solo puede contener letras y espacios.`;
      } else if (valor && camposNombre.includes(el)
        && (valor.length < CONFIG.nombreMin || valor.length > CONFIG.nombreMax)) {
        mensaje = `${etiqueta} debe tener entre ${CONFIG.nombreMin} y ${CONFIG.nombreMax} letras.`;
      }
      marcar(el, mensaje);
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

    /* ---------- Correo: dominio completo, sin espacios y único ---------- */
    email.maxLength = 150;
    let correoRevisado = { valor: '', ocupado: false };
    let esperaCorreo = null;

    function validarCorreo() {
      const valor = email.value.trim().toLowerCase();
      let mensaje = '';
      if (valor) {
        if (!REGEX_CORREO.test(valor)) {
          mensaje = 'Escribe un correo válido con dominio completo, por ejemplo ana@gmail.com.';
        } else if (correoRevisado.ocupado && correoRevisado.valor === valor) {
          mensaje = 'Ese correo ya está registrado. Usa otro o recupera tu contraseña.';
        }
      }
      marcar(email, mensaje);
    }

    // Pregunta a registro.php si el correo ya está registrado.
    async function comprobarCorreo() {
      clearTimeout(esperaCorreo);
      const valor = email.value.trim().toLowerCase();
      if (!REGEX_CORREO.test(valor) || correoRevisado.valor === valor) return;
      try {
        const r = await Api.obtener('registro.php?email=' + encodeURIComponent(valor));
        correoRevisado = { valor, ocupado: !r.disponible };
      } catch (e) {
        return;
      }
      validarCorreo();
      actualizarProgreso();
      ErrorCampo.refrescar();
    }

    sinEspacios(email);
    email.addEventListener('input', () => {
      validarCorreo();
      clearTimeout(esperaCorreo);
      esperaCorreo = setTimeout(comprobarCorreo, 500);
    });
    email.addEventListener('blur', () => {
      email.value = email.value.trim().toLowerCase();
      validarCorreo();
      comprobarCorreo();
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
    [horaIni, horaFin].forEach((h) => { h.min = CONFIG.horaAbre; h.max = CONFIG.horaCierra; });
    function validarHorario() {
      const fueraDeHorario = (h) => h && (h < CONFIG.horaAbre || h > CONFIG.horaCierra);
      const textoHorario = `Elige una hora entre ${CONFIG.horaAbre} y ${CONFIG.horaCierra} (horario del taller).`;
      let mensajeIni = fueraDeHorario(horaIni.value) ? textoHorario : '';
      let mensajeFin = '';
      if ((horaIni.value && !horaFin.value) || (!horaIni.value && horaFin.value)) {
        mensajeFin = 'Indica la hora de inicio y la hora de fin.';
      } else if (fueraDeHorario(horaFin.value)) {
        mensajeFin = textoHorario;
      } else if (horaIni.value && horaFin.value && !mensajeIni
        && minutos(horaFin.value) - minutos(horaIni.value) < CONFIG.horarioMinimo) {
        mensajeFin = 'La hora final debe ser al menos 1 hora después de la inicial.';
      }
      marcar(horaIni, mensajeIni);
      marcar(horaFin, mensajeFin);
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
      if (pass.value) validarPassword();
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
    // Medidor de seguridad debajo de la contraseña.
    const medidor = document.createElement('div');
    medidor.className = 'fuerza-pass';
    medidor.setAttribute('aria-live', 'polite');
    medidor.innerHTML = '<span class="fuerza-pass__barra"><span class="fuerza-pass__relleno"></span></span>'
      + '<span class="fuerza-pass__texto"></span>';
    (pass.closest('.campo-pass') || pass).insertAdjacentElement('afterend', medidor);

    const NIVELES = ['Muy débil', 'Muy débil', 'Débil', 'Regular', 'Buena', 'Fuerte'];
    function actualizarMedidor() {
      const v = pass.value;
      const puntos = [v.length >= CONFIG.passwordMin, v.length >= 12, /[a-z]/.test(v) && /[A-Z]/.test(v),
        /\d/.test(v), /[^A-Za-z0-9]/.test(v)].filter(Boolean).length;
      medidor.dataset.nivel = String(puntos);
      $('.fuerza-pass__relleno', medidor).style.width = `${v ? Math.max(puntos, 1) * 20 : 0}%`;
      const consejo = !v ? 'Usa mayúsculas, minúsculas, números y algún símbolo.'
        : v.length < 12 ? 'Más de 12 caracteres la hace más segura.'
          : !/[^A-Za-z0-9]/.test(v) ? 'Agrega un símbolo como ! # $ para hacerla más fuerte.' : '¡Excelente!';
      const texto = $('.fuerza-pass__texto', medidor);
      texto.textContent = '';
      if (v) {
        const nivel = document.createElement('strong');
        nivel.textContent = `Seguridad: ${NIVELES[puntos]}`;
        texto.append(nivel, ' · ');
      }
      texto.append(consejo);
    }

    function validarPassword() {
      const valor = pass.value;
      const nombreUsuario = usuario.value.trim().toLowerCase();
      let mensaje = '';
      if (valor) {
        if (valor.length < CONFIG.passwordMin) {
          mensaje = `La contraseña debe tener al menos ${CONFIG.passwordMin} caracteres.`;
        } else if (!/[a-z]/.test(valor) || !/[A-Z]/.test(valor) || !/\d/.test(valor)) {
          mensaje = 'La contraseña debe tener al menos una minúscula, una mayúscula y un número.';
        } else if (nombreUsuario && valor.toLowerCase().includes(nombreUsuario)) {
          mensaje = 'La contraseña no puede contener tu nombre de usuario.';
        }
      }
      marcar(pass, mensaje);
      actualizarMedidor();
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
      let mensaje = '';
      if (cp.value && !/^\d{5}$/.test(cp.value)) {
        mensaje = 'El código postal debe tener 5 dígitos.';
      } else if (cp.value && normalizar(pais.value) === 'mexico'
        && cpCorrespondeEstado(cp.value, estado.value) === false) {
        mensaje = `El código postal no corresponde al estado de ${estado.value.trim()}.`;
      }
      marcar(cp, mensaje);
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

    // El CP se vuelve a revisar al cambiar el estado o el país (y después del autollenado).
    [cp, estado, pais].forEach((el) => {
      el.addEventListener('input', validarCP);
      el.addEventListener('blur', validarCP);
    });

    /* ---------- Dirección: completa y con número ---------- */
    direccion.maxLength = 255;
    function validarDireccion() {
      const valor = direccion.value.trim();
      let mensaje = '';
      if (valor && valor.length < CONFIG.direccionMin) {
        mensaje = `Escribe la dirección completa (mínimo ${CONFIG.direccionMin} caracteres).`;
      } else if (valor && !/\d/.test(valor)) {
        mensaje = 'La dirección debe incluir el número de la casa o edificio.';
      }
      marcar(direccion, mensaje);
    }
    direccion.addEventListener('input', validarDireccion);

    /* ---------- Título de cortesía y género deben concordar ---------- */
    const TITULOS_MASCULINOS = ['Sr.'];
    const TITULOS_FEMENINOS = ['Sra.', 'Stra.'];
    function validarTituloGenero() {
      const t = titulo.value;
      const g = genero.value;
      const noConcuerda = (g === 'M' && TITULOS_FEMENINOS.includes(t)) || (g === 'F' && TITULOS_MASCULINOS.includes(t));
      marcar(titulo, noConcuerda
        ? `El título «${t}» no concuerda con el género ${genero.options[genero.selectedIndex].text}.` : '');
    }
    titulo.addEventListener('change', validarTituloGenero);
    genero.addEventListener('change', validarTituloGenero);

    /* ---------- Datos de facturación (opcionales) ----------
       Solo se piden si se marca la casilla; si no, no son necesarios. */
    function facturacionActiva() {
      return hayFactura && chkFact.checked;
    }
    function sincronizarFacturacion() {
      if (!hayFactura) return;
      const activa = facturacionActiva();
      fsFact.hidden = !activa;
      fsFact.disabled = !activa || !terminado;
      if (!activa) {
        Object.values(fact).forEach((el) => marcar(el, ''));
        ErrorCampo.limpiar(fsFact);
      }
    }
    function validarFacturacion() {
      if (!facturacionActiva()) return;
      const rfcValor = fact.rfc.value.trim();
      const razon = fact.razon.value.trim();
      const correoValor = fact.correo.value.trim().toLowerCase();
      marcar(fact.rfc, !rfcValor ? 'Escribe el RFC para la factura.'
        : !REGEX_RFC_GENERAL.test(rfcValor) ? 'RFC no válido: 12 caracteres (persona moral) o 13 (persona física).' : '');
      marcar(fact.razon, razon.length < 3 || razon.length > 120 || !/^[\p{L}\d][\p{L}\d .,&'-]*$/u.test(razon)
        ? 'Escribe el nombre o razón social (de 3 a 120 caracteres).' : '');
      marcar(fact.regimen, fact.regimen.value ? '' : 'Elige el régimen fiscal.');
      marcar(fact.uso, fact.uso.value ? '' : 'Elige el uso del CFDI.');
      marcar(fact.cp, /^\d{5}$/.test(fact.cp.value) ? '' : 'El código postal fiscal debe tener 5 dígitos.');
      marcar(fact.correo, REGEX_CORREO.test(correoValor) ? '' : 'Escribe un correo válido para recibir tus facturas.');
    }
    if (hayFactura) {
      chkFact.addEventListener('change', () => {
        if (chkFact.checked) {
          // Se proponen los datos ya capturados para no escribirlos dos veces.
          if (!fact.razon.value.trim()) {
            fact.razon.value = [nombre.value, apPaterno.value, apMaterno.value].map((t) => t.trim()).filter(Boolean).join(' ');
          }
          if (!fact.cp.value) fact.cp.value = cp.value;
          if (!fact.correo.value) fact.correo.value = email.value.trim().toLowerCase();
        }
        sincronizarFacturacion();
        validarFacturacion();
        if (chkFact.checked) {
          if (typeof fsFact.scrollIntoView === 'function') fsFact.scrollIntoView({ behavior: 'smooth', block: 'start' });
          fact.rfc.focus({ preventScroll: true });
        }
        Sonido.tocar('click');
      });
      fact.rfc.addEventListener('input', () => {
        fact.rfc.value = fact.rfc.value.toUpperCase().replace(/[^A-ZÑ&0-9]/g, '');
      });
      fact.cp.addEventListener('input', () => {
        fact.cp.value = fact.cp.value.replace(/\D/g, '').slice(0, 5);
      });
      sinEspacios(fact.correo);
      fsFact.addEventListener('input', validarFacturacion);
      fsFact.addEventListener('change', validarFacturacion);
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
      validarTituloGenero();
      validarCorreo();
      validarTelefono();
      validarHorario();
      validarUsuario();
      validarPassword();
      validarDireccion();
      validarCP();
      validarFacturacion();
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
        ErrorCampo.mostrar(el, errores[id]);
        erroresServidor.add(el);
        if (id === 'usuario') usuarioRevisado = { valor: usuario.value.trim().toLowerCase(), ocupado: true };
        if (id === 'email') correoRevisado = { valor: email.value.trim().toLowerCase(), ocupado: true };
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
      avisar('Algunos datos no son válidos. Revisa los campos marcados en rojo.', 'error', 'No se pudo registrar')
        .then(() => ErrorCampo.enfocar(primero, errores[primero.id] || errores.terminos));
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
      // La facturación (opcional) también se habilita al completar el último paso.
      if (hayFactura) chkFact.disabled = !terminado;
      sincronizarFacturacion();
      actualizarProgreso();
    }

    const indiceAcceso = fieldsets.findIndex((fs) => fs.contains(usuario));
    const indiceContacto = fieldsets.findIndex((fs) => fs.contains(email));
    let avanzando = false; // evita dobles clics mientras se consulta al servidor

    async function irAlSiguiente(i) {
      if (avanzando) return;
      // Al salir de "Datos de Contacto" y de "Datos de Acceso" se confirma con el
      // servidor que el correo y el usuario no estén registrados.
      avanzando = true;
      try {
        if (indiceContacto !== -1 && i >= indiceContacto) await comprobarCorreo();
        if (indiceAcceso !== -1 && i >= indiceAcceso) await comprobarUsuario();
      } finally {
        avanzando = false;
      }

      ejecutarValidaciones();
      actualizarProgreso();

      // Menor de edad: no se puede avanzar a ningún otro paso.
      if (esMenorDeEdad()) {
        ErrorCampo.mostrar(fechaNac);
        await avisar(`No puedes continuar con el registro: debes ser mayor de edad (${CONFIG.edadMinima} años o más).`,
          'error', 'Registro no permitido');
        ErrorCampo.enfocar(fechaNac);
        return;
      }

      // Revisa este paso y los anteriores (por si se modificó un paso ya completado).
      // Cada error se escribe debajo de su campo.
      const invalido = ErrorCampo.marcarInvalidos(fieldsets.slice(0, i + 1));
      if (invalido) {
        Sonido.tocar('error');
        ErrorCampo.enfocar(invalido);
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
      if (hayFactura) {
        datos.append(chkFact.id, chkFact.checked ? '1' : '0');
        if (chkFact.checked) Object.values(fact).forEach((el) => datos.append(el.id, el.value.trim()));
      }
      return datos;
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault(); // se envía con fetch, sin recargar la página
      if (!terminado || enviando) return;
      ejecutarValidaciones();
      const invalidoAlEnviar = ErrorCampo.marcarInvalidos([form]);
      if (invalidoAlEnviar) {
        Sonido.tocar('error');
        ErrorCampo.enfocar(invalidoAlEnviar);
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
          try { sessionStorage.setItem('mecagest_usuario', nuevoUsuario); } catch (err) { /* sin storage */ }
          await avisar(`Bienvenido, ${nombre.value.trim()}. Ya puedes iniciar sesión con tu usuario «${nuevoUsuario}».`,
            'ok', '¡Cuenta creada!');
          window.location.replace('login.html?motivo=registrado');
          return;
        }

        avisar(`¡Solicitud capturada para ${nombre.value.trim()}! Apruébala en la pestaña "Usuarios" (eligiendo su perfil) para crear la cuenta.`, 'ok', 'Solicitud capturada');
        Eventos.emitir('solicitudes');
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
      if (!reinicioInterno) {
        // Se detiene el borrado hasta que la persona confirme en la alerta.
        e.preventDefault();
        confirmar('Se borrarán todos los datos que escribiste y volverás al primer paso.', {
          titulo: '¿Limpiar el formulario?', aceptar: 'Sí, limpiar'
        }).then((ok) => {
          if (!ok) return;
          reinicioInterno = true;
          form.reset();
          reinicioInterno = false;
        });
        return;
      }
      // Espera a que el navegador vacíe los campos y regresa al primer paso.
      ErrorCampo.limpiar(form);
      setTimeout(() => {
        paso = 0;
        terminado = false;
        usuarioRevisado = { valor: '', ocupado: false };
        correoRevisado = { valor: '', ocupado: false };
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
     La tabla se llena con citas.php:
       - Cliente: solo SUS citas; puede cancelarlas (2 h de anticipación).
       - Gerente y admin: todas las citas, con botones para confirmar,
         reprogramar, marcar como atendida o cancelar, y para consultar
         (solo lectura) los datos fiscales del cliente.
     "Ver Citas" filtra por mes o semana en el servidor; "Ver todas" quita el filtro.
     =================================================================== */
  function iniciarCitas() {
    const mes = $('#mesCitas');
    const semana = $('#semanaCitas');
    const boton = $('#verCitas');
    const botonTodas = $('#verTodasCitas');
    const tabla = $('#tablaCitas');
    const titulo = $('#tituloCitas');
    if (!mes || !semana || !boton || !tabla || !tabla.tBodies[0]) return;

    const tbody = tabla.tBodies[0];
    const verTodas = Sesion.puede('citas.ver_todas');
    const fiscales = Sesion.puede('clientes.ver_fiscales');
    const DIA_MS = 86400000;
    const TEXTOS_ACCION = { confirmar: 'Confirmar', reprogramar: 'Reprogramar', atender: 'Atendida', cancelar: 'Cancelar' };
    const CLASE_ACCION = { confirmar: '', reprogramar: 'btn-secundario', atender: 'btn-secundario', cancelar: 'peligro' };

    // La columna "Nombre" dice qué contiene según el perfil.
    const thNombre = tabla.tHead && tabla.tHead.rows[0] ? tabla.tHead.rows[0].cells[1] : null;
    if (thNombre) thNombre.textContent = verTodas ? 'Cliente / Unidad' : 'Unidad / Sucursal';

    let filtro = { desde: '', hasta: '', descripcion: '' };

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
    const isoUTC = (ms) => new Date(ms).toISOString().slice(0, 10);

    function pintar(citas) {
      if (titulo) {
        titulo.textContent = filtro.descripcion
          ? `Las citas programadas para ${filtro.descripcion} son:`
          : (verTodas ? 'Todas las citas del taller:' : 'Tus citas:');
      }
      const vacio = filtro.descripcion ? `No hay citas para ${filtro.descripcion}.` : 'No hay citas registradas.';
      llenarTabla(tbody, citas, 6, vacio, (fila, c, i) => {
        const nombre = [crear('strong', verTodas ? c.cliente : (c.vehiculo || 'Sin vehículo'))];
        if (verTodas) nombre.push(crear('small', c.vehiculo || 'Sin vehículo'));
        nombre.push(crear('small', 'Sucursal: ' + c.sucursal));

        const acciones = c.acciones.map((a) => botonMini(TEXTOS_ACCION[a], () => ejecutar(a, c), CLASE_ACCION[a]));
        if (fiscales) acciones.push(botonMini('Datos fiscales', () => verFiscales(c), 'btn-secundario'));

        celdas(fila, [`${i + 1}.`, nombre, c.descripcion, textoFechaHora(c.fechaHora), etiquetaEstatus(c.estatus), acciones.length ? acciones : '—']);
      });
    }

    async function cargar() {
      const consulta = filtro.desde ? `?desde=${filtro.desde}&hasta=${filtro.hasta}` : '';
      try {
        const r = await Api.obtener('citas.php' + consulta);
        pintar(r.citas);
        return r.citas;
      } catch (error) {
        avisarErrorDeCarga(error);
        return null;
      }
    }

    async function ejecutar(accion, c) {
      const cuerpo = { accion, id: c.id };
      if (accion === 'reprogramar') {
        const nueva = await preguntar(
          'Escribe la nueva fecha y hora (AAAA-MM-DD HH:MM).\nLunes a sábado de 08:00 a 17:00, en punto o a la media hora.',
          { titulo: 'Reprogramar cita', aceptar: 'Reprogramar', valor: c.fechaHora.slice(0, 16), max: 16 }
        );
        if (nueva === null) return;
        cuerpo.fecha_hora = nueva.trim();
      } else if (accion === 'cancelar' && !(await confirmar(`La cita del ${textoFechaHora(c.fechaHora)} quedará cancelada`,
        { titulo: '¿Cancelar la cita?', aceptar: 'Sí, cancelar' }))) {
        return;
      } else if (accion === 'atender' && !(await confirmar('La cita se marcará como atendida.',
        { titulo: '¿Cita atendida?', aceptar: 'Sí, atendida' }))) {
        return;
      }
      try {
        const r = await Api.enviarJSON('citas.php', cuerpo);
        avisar(r.mensaje, 'ok');
      } catch (error) {
        avisarError(error);
      }
      Eventos.emitir('citas-cambiaron');
    }

    // Datos fiscales del cliente (solo lectura).
    async function verFiscales(c) {
      try {
        const r = await Api.obtener('cuenta.php?cliente=' + c.clienteId);
        const texto = `Datos fiscales de ${r.nombre}\n\n`
          + `RFC: ${r.rfc || 'No registrado'}\n`
          + `Constancia: ${r.constancia ? `${r.constancia.nombre} (${r.constancia.kb} KB)` : 'No registrada'}`;
        if (r.constancia) {
          if (await confirmar(texto + '\n\n¿Abrir la constancia en otra pestaña?',
            { titulo: 'Datos fiscales del cliente', aceptar: 'Abrir constancia', cancelar: 'Cerrar' })) {
            window.open(r.constancia.url, '_blank', 'noopener');
          }
        } else {
          avisar(texto, 'click');
        }
      } catch (error) {
        avisarError(error);
      }
    }

    function filtrarCitas() {
      if (mes.value) {
        const [a, m] = mes.value.split('-').map(Number);
        filtro = {
          desde: `${a}-${pad2(m)}-01`,
          hasta: `${a}-${pad2(m)}-${pad2(new Date(a, m, 0).getDate())}`,
          descripcion: new Date(a, m - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })
        };
      } else if (semana.value) {
        const rango = rangoSemana(semana.value);
        if (!rango) return avisar('La semana elegida no es válida.', 'error');
        const f = (ms) => new Date(ms).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' });
        filtro = { desde: isoUTC(rango.inicio), hasta: isoUTC(rango.fin), descripcion: `la semana del ${f(rango.inicio)} al ${f(rango.fin)}` };
      } else {
        return avisar('Por favor elige un mes o una semana para filtrar (o pulsa "Ver todas").', 'error');
      }
      cargar().then((citas) => {
        if (citas) Sonido.tocar(citas.length ? 'click' : 'error');
      });
    }

    // Mes y semana son excluyentes ("O por favor elige una semana").
    mes.addEventListener('change', () => { if (mes.value) semana.value = ''; });
    semana.addEventListener('change', () => { if (semana.value) mes.value = ''; });

    boton.addEventListener('click', (e) => {
      e.preventDefault(); // el botón está dentro de un <form>: evita recargar
      filtrarCitas();
    });
    if (botonTodas) {
      botonTodas.addEventListener('click', (e) => {
        e.preventDefault();
        mes.value = '';
        semana.value = '';
        filtro = { desde: '', hasta: '', descripcion: '' };
        cargar().then(() => Sonido.tocar('click'));
      });
    }

    // Enter en los selectores de mes/semana equivale a pulsar "Ver Citas".
    [mes, semana].forEach((el) => {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          filtrarCitas();
        }
      });
    });

    // Cuando se agenda o cambia una cita (en cualquier apartado) se recarga la tabla.
    Eventos.escuchar('citas-cambiaron', cargar);
    cargar();
  }

  /* ===================================================================
     4. AGENDAR CITA  (#agendar)
     - Cliente: agenda para uno de SUS vehículos (los registra en Mi Cuenta).
     - Gerente y admin: eligen primero el cliente y luego su vehículo.
     citas.php revisa el horario del taller, que no se empalme con otra
     cita de la misma sucursal y el máximo de citas pendientes.
     =================================================================== */
  function iniciarAgendar() {
    const fecha = $('#dateAppoiment');
    const sucursal = $('#locations');
    const lista = $('#locationsList');
    const descripcion = $('#descriptionText');
    const grupoCliente = $('#grupoClienteCita');
    const cliente = $('#clienteCita');
    const vehiculo = $('#vehiculoCita');
    const ayuda = $('#ayudaHorario');
    const botonAgendar = $('#btnAgendarCita');
    if (!fecha || !sucursal || !lista || !descripcion || !vehiculo || !botonAgendar) return;

    const paraCliente = quitarSiNoPuede('citas.agendar_para_cliente', grupoCliente) && !!cliente;
    let opciones = { clientes: [], vehiculos: [] };

    // No se pueden elegir fechas pasadas.
    const actualizarMinimo = () => { fecha.min = aFechaHoraISO(new Date()); };
    actualizarMinimo();
    fecha.addEventListener('focus', actualizarMinimo);

    function llenarVehiculos() {
      const elegido = paraCliente ? opciones.clientes.find((c) => String(c.id) === cliente.value) : null;
      const vehiculos = paraCliente ? (elegido ? elegido.vehiculos : []) : (opciones.vehiculos || []);
      let vacio;
      if (!vehiculos.length) {
        if (paraCliente) vacio = elegido ? 'El cliente no tiene vehículos registrados' : 'Primero elige un cliente';
        else vacio = 'Registra un vehículo en Mi Cuenta';
      }
      llenarSelect(vehiculo, vehiculos.map((v) => ({ valor: v.id, texto: v.texto })), vacio);
    }

    async function cargarOpciones() {
      try {
        const r = await Api.obtener('citas.php?opciones=1');
        opciones = { clientes: r.clientes || [], vehiculos: r.vehiculos || [] };
        if (ayuda && r.horario) ayuda.textContent = r.horario;
        lista.replaceChildren(...r.sucursales.map((s) => new Option(s.nombre)));
        if (paraCliente) {
          llenarSelect(cliente, opciones.clientes.map((c) => ({ valor: c.id, texto: c.texto })), 'Elige un cliente…');
        }
        llenarVehiculos();
      } catch (error) {
        avisarErrorDeCarga(error);
      }
    }
    if (paraCliente) cliente.addEventListener('change', llenarVehiculos);

    let enviando = false;
    async function agendarCita() {
      if (enviando) return;
      const errores = [];
      const sucursales = $$('option', lista).map((o) => normalizar(o.value));

      if (paraCliente && !cliente.value) errores.push('Elige el cliente de la cita.');
      if (!vehiculo.value) {
        errores.push(paraCliente ? 'Elige un vehículo del cliente.' : 'Elige uno de tus vehículos (regístralo en Mi Cuenta > Mis vehículos).');
      }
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

      // Se manda el nombre exacto de la sucursal (aunque se haya escrito sin acentos).
      const nombreSucursal = $$('option', lista).map((o) => o.value)
        .find((v) => normalizar(v) === normalizar(sucursal.value)) || sucursal.value.trim();

      enviando = true;
      botonAgendar.disabled = true;
      try {
        const r = await Api.enviarJSON('citas.php', {
          accion: 'crear',
          fecha_hora: fecha.value,
          sucursal: nombreSucursal,
          descripcion: descripcion.value.trim(),
          vehiculo_id: Number(vehiculo.value),
          cliente_id: paraCliente ? Number(cliente.value) : undefined
        });
        avisar(r.mensaje, 'ok');
        fecha.value = '';
        sucursal.value = '';
        descripcion.value = '';
        Eventos.emitir('citas-cambiaron');
      } catch (error) {
        avisarError(error);
      } finally {
        enviando = false;
        botonAgendar.disabled = false;
      }
    }

    botonAgendar.addEventListener('click', (e) => {
      e.preventDefault();
      agendarCita();
    });

    // Si el cliente agrega o quita un vehículo en Mi Cuenta, se actualiza la lista.
    Eventos.escuchar('vehiculos-cambiaron', cargarOpciones);
    cargarOpciones();
  }

  /* ===================================================================
     5. HERRAMIENTAS  (#herramientas)
     Solo existe para admin y gerente (sesion.js quita este apartado al
     cliente y herramientas.php también se lo niega).
     - Las casillas "Herramienta" / "Refacción" filtran la lista de piezas;
       cada pieza muestra cuántas hay libres.
     - Una solicitud queda "Solicitada" hasta que el admin la aprueba (se
       descuenta del inventario) o la rechaza; después se marca "Entregada".
     - Las HERRAMIENTAS se prestan: al regresarlas se marcan "Devuelta" y
       vuelven al inventario. Las REFACCIONES se gastan.
     - Si no hay suficientes libres, el pedido queda "En espera" y, cuando se
       desocupan, a quien lo pidió le aparece el aviso "Ya hay disponible".
     - El admin puede agregar existencias en la tarjeta "Inventario".
     =================================================================== */
  function iniciarHerramientas() {
    const panel = $('#herramientas');
    if (!panel) return;

    const chkHerramienta = $('#chkHerramienta');
    const chkRefaccion = $('#chkRefaccion');
    const select = $('#toolName');
    const cantidad = $('#toolQuantity');
    const boton = $('#requestTool');
    const citaSelect = $('#citaHerramienta');
    const tabla = $('#tablaHerramientas');
    const tablaInventario = $('#tablaInventario');
    if (!chkHerramienta || !chkRefaccion || !select || !cantidad || !boton || !tabla || !tabla.tBodies[0]) return;

    const tbody = tabla.tBodies[0];
    const celdaTotal = $('tfoot td:nth-child(2)', tabla);
    quitarSiNoPuede('herramientas.solicitar', $('fieldset', panel));
    const ajustaInventario = quitarSiNoPuede('inventario.ajustar', $('#inventarioPanel')) && !!tablaInventario;

    const TEXTOS = { aprobar: 'Aprobar', rechazar: 'Rechazar', entregar: 'Entregada', cancelar: 'Cancelar pedido', devolver: 'Marcar devuelta' };
    const CLASES = { aprobar: '', rechazar: 'peligro', entregar: 'btn-secundario', cancelar: 'peligro', devolver: 'btn-secundario' };
    const TITULOS_ACCION = {
      aprobar: 'Solicitud aprobada', rechazar: 'Solicitud rechazada', entregar: 'Herramienta entregada',
      cancelar: 'Pedido cancelado', devolver: 'Herramienta devuelta'
    };
    const plural = (n, unidad) => (n === 1 ? unidad : unidad + 's');

    const grupos = $$('optgroup', select);
    const esGrupoHerramienta = (grupo) => /herramienta/i.test(grupo.label);
    const textoOriginal = new Map($$('option', select).map((o) => [o.value, o.textContent]));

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

    // Existencias de cada pieza (para no pedir más de lo que hay).
    let inventarioActual = new Map();

    // Dibuja lo que devuelve herramientas.php (orden, existencias y citas pendientes).
    function pintar(r) {
      const porClave = new Map(r.inventario.map((i) => [i.clave, i]));
      inventarioActual = porClave;
      $$('option', select).forEach((o) => {
        const pieza = porClave.get(o.value);
        if (pieza) {
          o.textContent = pieza.prestable
            ? `${textoOriginal.get(o.value)} (${pieza.libres} libres de ${pieza.total})`
            : `${textoOriginal.get(o.value)} (${pieza.libres} disp.)`;
        }
      });

      if (citaSelect) llenarSelect(citaSelect, r.citas.map((c) => ({ valor: c.id, texto: c.texto })), 'Sin cita');

      let total = 0;
      llenarTabla(tbody, r.orden, 8, 'No hay herramientas solicitadas.', (fila, h, i) => {
        if (h.estatus !== 'rechazada') total += h.cantidad;
        const pieza = [crear('span', h.pieza)];
        if (h.citaId) pieza.push(crear('small', 'Cita #' + h.citaId));
        const acciones = h.acciones.map((a) => botonMini(TEXTOS[a], () => cambiarEstatus(a, h), CLASES[a]));
        celdas(fila, [i + 1, pieza, h.categoria, h.cantidad, plural(h.cantidad, h.unidad), etiquetaEstatus(h.estatus), h.solicito, acciones.length ? acciones : '—']);
      });
      if (celdaTotal) celdaTotal.textContent = total;

      if (ajustaInventario) {
        llenarTabla(tablaInventario.tBodies[0], r.inventario, 5, 'No hay piezas en el catálogo.', (fila, p, i) => {
          const entrada = document.createElement('input');
          entrada.type = 'number';
          entrada.min = '1';
          entrada.max = '100';
          entrada.placeholder = '0';
          entrada.setAttribute('aria-label', 'Cantidad a agregar de ' + p.pieza);
          const agregar = botonMini('Agregar', (b) => agregarInventario(p, entrada, b));
          entrada.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              agregar.click();
            }
          });
          const detalle = [crear('strong', `${p.libres} libre${p.libres === 1 ? '' : 's'}`)];
          if (p.prestable) detalle.push(crear('small', `De ${p.total} en total · ${p.prestadas} prestada${p.prestadas === 1 ? '' : 's'}`));
          else detalle.push(crear('small', `${p.existencias} ${plural(p.existencias, p.unidad)} en almacén`));
          if (p.apartadas) detalle.push(crear('small', `${p.apartadas} apartada${p.apartadas === 1 ? '' : 's'} por aprobar`));
          if (p.enEspera) detalle.push(crear('small', `${p.enEspera} pedido${p.enEspera === 1 ? '' : 's'} en espera`, 'texto-espera'));
          celdas(fila, [i + 1, p.pieza, `${p.categoria} · ${p.prestable ? 'se presta' : 'se gasta'}`, detalle, [entrada, agregar]]);
        });
      }
    }

    // Avisos de "Ya hay disponible" para los pedidos en espera de esta persona.
    const avisosMostrados = new Set();
    async function mostrarAvisos(avisos) {
      const nuevos = (avisos || []).filter((a) => !avisosMostrados.has(a.id));
      if (!nuevos.length) return;
      nuevos.forEach((a) => avisosMostrados.add(a.id));
      const lista = nuevos.map((a) => `• ${a.cantidad} × ${a.pieza} (pedido #${a.id})`).join('\n');
      await avisar(`Se desocupó lo que estabas esperando:\n${lista}\n\nTu pedido pasó a «Solicitada»; falta que el administrador lo apruebe.`,
        'ok', 'Ya hay disponible');
      try {
        await Api.enviarJSON('herramientas.php', { accion: 'avisos_vistos', ids: nuevos.map((a) => a.id) });
      } catch (e) {
        /* si falla, el aviso vuelve a salir la próxima vez */
      }
    }

    function pintarYAvisar(r) {
      pintar(r);
      mostrarAvisos(r.avisos);
    }

    const recargar = () => Api.obtener('herramientas.php').then(pintarYAvisar).catch(avisarErrorDeCarga);

    async function cambiarEstatus(accion, h) {
      if (accion === 'rechazar' || accion === 'cancelar') {
        const ok = await confirmar(accion === 'rechazar'
          ? `Se rechazará la solicitud de ${h.cantidad} × ${h.pieza}.`
          : `Se quitará de la orden el pedido de ${h.cantidad} × ${h.pieza}.`, {
          titulo: accion === 'rechazar' ? '¿Rechazar la solicitud?' : '¿Cancelar el pedido?',
          aceptar: accion === 'rechazar' ? 'Sí, rechazar' : 'Sí, cancelar'
        });
        if (!ok) return;
      }
      try {
        const r = await Api.enviarJSON('herramientas.php', { accion, id: h.id });
        pintar(r);
        await avisar(r.mensaje, 'ok', TITULOS_ACCION[accion] || 'Solicitud actualizada');
        mostrarAvisos(r.avisos);
      } catch (error) {
        avisarError(error);
        if (error.estado === 409) recargar();
      }
    }

    async function agregarInventario(p, entrada, botonAgregar) {
      const unidades = Number(entrada.value);
      if (!entrada.value || !Number.isInteger(unidades) || unidades < 1 || unidades > 100) {
        entrada.focus();
        return avisar('Escribe una cantidad entera entre 1 y 100.', 'error');
      }
      botonAgregar.disabled = true;
      try {
        const r = await Api.enviarJSON('herramientas.php', { accion: 'inventario', pieza: p.clave, cantidad: unidades });
        pintar(r);
        await avisar(r.mensaje, 'ok', 'Inventario actualizado');
        mostrarAvisos(r.avisos);
      } catch (error) {
        avisarError(error);
        botonAgregar.disabled = false;
      }
    }

    let enviando = false;
    async function solicitarHerramienta() {
      if (enviando) return;
      const opcion = select.selectedOptions[0];
      const unidades = Number(cantidad.value);
      const info = opcion ? inventarioActual.get(opcion.value) : null;

      if (!opcion) return avisar('Elige una pieza de la lista.', 'error', 'Falta la pieza');
      if (!cantidad.value || !Number.isInteger(unidades) || unidades < 1 || unidades > 10) {
        cantidad.focus();
        return avisar('Escribe una cantidad entera entre 1 y 10.', 'error', 'Cantidad no válida');
      }
      if (info && info.prestable && unidades > info.total) {
        cantidad.focus();
        return avisar(`El taller solo tiene ${info.total} de «${info.pieza}» en total.`, 'error', 'Cantidad mayor a la del taller');
      }
      if (info && unidades > info.libres) {
        const ok = await confirmar(
          `Ahora hay ${info.libres} libre${info.libres === 1 ? '' : 's'} de «${info.pieza}»`
            + (info.prestable ? ` (${info.prestadas} prestada${info.prestadas === 1 ? '' : 's'}).` : '.')
            + '\n\nTu pedido puede quedar EN ESPERA y te avisaremos en cuanto se desocupen.',
          { titulo: 'No hay suficientes libres', aceptar: 'Dejar en espera', cancelar: 'Cancelar' }
        );
        if (!ok) return;
      }

      enviando = true;
      boton.disabled = true;
      try {
        const r = await Api.enviarJSON('herramientas.php', {
          accion: 'solicitar',
          pieza: opcion.value,
          cantidad: unidades,
          cita_id: citaSelect && citaSelect.value ? Number(citaSelect.value) : null
        });
        pintar(r);
        cantidad.value = '';
        if (citaSelect) citaSelect.value = '';
        avisar(r.mensaje, r.enEspera ? 'click' : 'ok', r.enEspera ? 'Pedido en espera' : 'Herramienta solicitada');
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

    // Las citas pendientes cambian cuando se agenda o se atiende una.
    Eventos.escuchar('citas-cambiaron', recargar);
    // Al abrir la pestaña se revisa si algo se desocupó (aviso "Ya hay disponible").
    const radioHerramientas = $('#tab-herramientas');
    if (radioHerramientas) radioHerramientas.addEventListener('change', () => { if (radioHerramientas.checked) recargar(); });
    filtrarPiezas();
    recargar();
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
    let fechaNacimiento = null; // de su registro (si se registró con el formulario)

    // Muestra en la página lo que devuelve cuenta.php.
    function mostrarCuenta(datos) {
      if (datos.foto) fotoImagen.src = datos.foto;
      rfcGuardado = datos.rfc || '';
      fechaNacimiento = datos.fechaNacimiento || null;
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
        return avisar('La foto de perfil debe ser una imagen (JPG, PNG, GIF, WEBP…).', 'error', 'Archivo no válido');
      }
      if (archivo.size > CONFIG.fotoMaxMB * 1048576) {
        fotoInput.value = '';
        return avisar(`La foto no debe pesar más de ${CONFIG.fotoMaxMB} MB.`, 'error', 'Imagen muy pesada');
      }

      fotoInput.disabled = true;
      enviar('foto', archivo)
        .then(() => avisar('Tu foto de perfil se guardó correctamente.', 'ok', 'Foto actualizada'))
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
      let mensaje = '';
      if (valor && !REGEX_RFC.test(valor)) {
        mensaje = 'RFC no válido: debe tener 12 caracteres (persona moral) o 13 (persona física), por ejemplo XAXX010101000.';
      } else if (valor.length === 13 && fechaNacimiento) {
        // Persona física: la fecha del RFC (AAMMDD) debe ser la de nacimiento.
        const [a, m, d] = fechaNacimiento.split('-');
        if (valor.slice(4, 10) !== a.slice(2) + m + d) {
          mensaje = `La fecha del RFC no coincide con tu fecha de nacimiento (${d}/${m}/${a}).`;
        }
      }
      rfc.setCustomValidity(mensaje);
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
        ErrorCampo.enfocar(rfc);
        return;
      }
      if (rfc.value === rfcGuardado) return;
      enviar('rfc', rfc.value)
        .then(() => Sonido.tocar('ok'))
        .catch((error) => {
          // Los errores del RFC (repetido, fecha) se muestran debajo del campo.
          if (error.estado === 422) {
            Sonido.tocar('error');
            rfc.setCustomValidity(error.message);
            ErrorCampo.enfocar(rfc, error.message);
          } else {
            avisarError(error);
          }
        });
    });

    /* ---------- Constancia de situación fiscal (PDF) ---------- */
    constancia.addEventListener('change', () => {
      const archivo = constancia.files[0];
      if (!archivo) return;

      const esPdf = archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name);
      if (!esPdf) {
        constancia.value = '';
        return avisar('La constancia de situación fiscal debe ser un archivo PDF.', 'error', 'Archivo no válido');
      }
      if (archivo.size > CONFIG.constanciaMaxMB * 1048576) {
        constancia.value = '';
        return avisar(`El PDF no debe pesar más de ${CONFIG.constanciaMaxMB} MB.`, 'error', 'PDF muy pesado');
      }

      constancia.disabled = true;
      enviar('constancia', archivo)
        .then(() => avisar(`Se guardó el archivo «${archivo.name}».`, 'ok', 'Constancia guardada'))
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
     6b. MIS VEHÍCULOS  (#vehiculosPanel, dentro de Mi Cuenta)
     Solo para clientes (permiso vehiculos.propios). Son las unidades que
     aparecen al agendar una cita.
     =================================================================== */
  function iniciarVehiculos() {
    const panel = $('#vehiculosPanel');
    if (!quitarSiNoPuede('vehiculos.propios', panel) || !panel) return;

    const tabla = $('#tablaVehiculos');
    const marca = $('#vehMarca');
    const modelo = $('#vehModelo');
    const anio = $('#vehAnio');
    const placas = $('#vehPlacas');
    const boton = $('#btnAgregarVehiculo');
    if (!tabla || !tabla.tBodies[0] || !marca || !modelo || !anio || !placas || !boton) return;

    const maxAnio = new Date().getFullYear() + 1;
    anio.max = String(maxAnio);

    function pintar(vehiculos) {
      llenarTabla(tabla.tBodies[0], vehiculos, 6, 'Aún no registras vehículos. Agrega uno para poder agendar citas.', (fila, v, i) => {
        celdas(fila, [i + 1, v.marca, v.modelo, v.anio, v.placas || '—', botonMini('Eliminar', () => eliminar(v), 'peligro')]);
      });
    }

    async function eliminar(v) {
      if (!(await confirmar(`Se eliminará ${v.marca} ${v.modelo} ${v.anio}. Sus citas anteriores se conservan.`,
        { titulo: '¿Eliminar vehículo?', aceptar: 'Sí, eliminar' }))) return;
      try {
        const r = await Api.enviarJSON('vehiculos.php', { accion: 'eliminar', id: v.id });
        pintar(r.vehiculos);
        avisar(r.mensaje, 'ok');
        Eventos.emitir('vehiculos-cambiaron');
      } catch (error) {
        avisarError(error);
      }
    }

    placas.addEventListener('input', () => {
      placas.value = placas.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    });

    let enviando = false;
    async function agregar() {
      if (enviando) return;
      const errores = [];
      if (marca.value.trim().length < 2) errores.push('Escribe la marca.');
      if (modelo.value.trim().length < 2) errores.push('Escribe el modelo.');
      const a = Number(anio.value);
      if (!Number.isInteger(a) || a < 1950 || a > maxAnio) errores.push(`El año debe estar entre 1950 y ${maxAnio}.`);
      if (placas.value && !/^[A-Z0-9-]{5,10}$/.test(placas.value)) errores.push('Las placas deben tener de 5 a 10 letras, números o guiones.');
      if (errores.length) return avisar('Revisa los datos del vehículo:\n\n• ' + errores.join('\n• '), 'error');

      enviando = true;
      boton.disabled = true;
      try {
        const r = await Api.enviarJSON('vehiculos.php', {
          accion: 'agregar', marca: marca.value.trim(), modelo: modelo.value.trim(), anio: a, placas: placas.value
        });
        pintar(r.vehiculos);
        [marca, modelo, anio, placas].forEach((campo) => { campo.value = ''; });
        avisar(r.mensaje, 'ok');
        Eventos.emitir('vehiculos-cambiaron');
      } catch (error) {
        avisarError(error);
      } finally {
        enviando = false;
        boton.disabled = false;
      }
    }

    boton.addEventListener('click', (e) => {
      e.preventDefault();
      agregar();
    });

    Api.obtener('vehiculos.php').then((r) => pintar(r.vehiculos)).catch(avisarErrorDeCarga);
  }

  /* ===================================================================
     6c. CAMBIAR CONTRASEÑA  (#passwordPanel, dentro de Mi Cuenta)
     Todos los perfiles. Pide la contraseña actual; cuenta.php la verifica.
     =================================================================== */
  function iniciarCambioPassword() {
    const actual = $('#passActual');
    const nueva = $('#passNueva');
    const confirmar = $('#passConfirmar');
    const boton = $('#btnCambiarPassword');
    if (!actual || !nueva || !confirmar || !boton) return;

    async function cambiar() {
      let mensaje = '';
      if (!actual.value) mensaje = 'Escribe tu contraseña actual.';
      else if (nueva.value.length < CONFIG.passwordMin || !/[A-Za-z]/.test(nueva.value) || !/\d/.test(nueva.value)) {
        mensaje = `La nueva contraseña debe tener al menos ${CONFIG.passwordMin} caracteres y combinar letras y números.`;
      } else if (nueva.value !== confirmar.value) mensaje = 'La confirmación no coincide con la nueva contraseña.';
      if (mensaje) return avisar(mensaje, 'error');

      const datos = new FormData();
      datos.append('password_actual', actual.value);
      datos.append('password_nueva', nueva.value);
      datos.append('password_confirmar', confirmar.value);
      boton.disabled = true;
      try {
        const r = await Api.enviarArchivos('cuenta.php', datos);
        [actual, nueva, confirmar].forEach((campo) => { campo.value = ''; });
        avisar(r.mensaje, 'ok');
      } catch (error) {
        avisarError(error);
      } finally {
        boton.disabled = false;
      }
    }

    boton.addEventListener('click', (e) => {
      e.preventDefault();
      cambiar();
    });
  }

  /* ===================================================================
     6d. USUARIOS  (#usuarios) — solo administrador
     - Solicitudes pendientes: aprobar (con el perfil elegido, se crea el
       usuario y ya puede iniciar sesión) o rechazar.
     - Usuarios del sistema: cambiar perfil, activar/desactivar y
       restablecer la contraseña (se genera una temporal).
     - Bitácora: los últimos movimientos (quién hizo qué y cuándo).
     =================================================================== */
  function iniciarUsuarios() {
    const panel = $('#usuarios');
    if (!panel) return;

    const tablaSolicitudes = $('#tablaSolicitudes');
    const tablaUsuarios = $('#tablaUsuarios');
    const tablaBitacora = $('#tablaBitacora');
    const botonBitacora = $('#btnActualizarBitacora');
    const tarjeta = (tabla) => (tabla ? tabla.closest('fieldset') : null);

    const revisa = quitarSiNoPuede('solicitudes.revisar', tarjeta(tablaSolicitudes)) && !!tablaSolicitudes;
    const administra = quitarSiNoPuede('usuarios.administrar', tarjeta(tablaUsuarios)) && !!tablaUsuarios;
    const bitacora = quitarSiNoPuede('bitacora.ver', tarjeta(tablaBitacora)) && !!tablaBitacora;

    let roles = [];
    const opcionesRoles = () => roles.map((r) => ({ valor: r.clave, texto: r.nombre }));

    // Contraseña temporal: 10 caracteres con letras y números (sin 0/O ni 1/l para no confundirse).
    function passwordTemporal() {
      const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
      const numeros = '23456789';
      const todos = letras + numeros;
      const azar = crypto.getRandomValues(new Uint32Array(10));
      const mayus = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
      const minus = 'abcdefghijkmnpqrstuvwxyz';
      let p = mayus[azar[0] % mayus.length] + minus[azar[1] % minus.length] + numeros[azar[2] % numeros.length];
      for (let i = 3; i < 10; i++) p += todos[azar[i] % todos.length];
      return p;
    }

    /* ---------- Solicitudes ---------- */
    function pintarSolicitudes(solicitudes) {
      llenarTabla(tablaSolicitudes.tBodies[0], solicitudes, 7, 'No hay solicitudes pendientes.', (fila, s, i) => {
        const perfil = document.createElement('select');
        llenarSelect(perfil, opcionesRoles());
        perfil.value = 'cliente';
        perfil.setAttribute('aria-label', 'Perfil para ' + s.usuario);
        celdas(fila, [
          i + 1,
          [crear('strong', s.nombre), crear('small', `${s.edad} años · ${s.lugar}`)],
          s.usuario,
          [crear('span', s.email), crear('small', s.telefono)],
          [crear('span', textoFechaHora(s.creado)), crear('small', 'Capturó: ' + s.registrado_por)],
          perfil,
          [
            botonMini('Aprobar', () => revisar(s, 'aprobar', perfil.value)),
            botonMini('Rechazar', () => revisar(s, 'rechazar'), 'peligro')
          ]
        ]);
      });
    }

    async function revisar(s, accion, rol) {
      const cuerpo = { id: s.id, accion };
      if (accion === 'aprobar') {
        const nombreRol = (roles.find((r) => r.clave === rol) || {}).nombre || rol;
        if (!(await confirmar(`Se creará la cuenta "${s.usuario}" con el perfil ${nombreRol}.`,
          { titulo: '¿Aprobar la solicitud?', aceptar: 'Sí, aprobar' }))) return;
        cuerpo.rol = rol;
      } else {
        const motivo = await preguntar(`Escribe el motivo del rechazo de "${s.usuario}" (opcional).`,
          { titulo: 'Rechazar solicitud', aceptar: 'Rechazar', placeholder: 'Motivo (opcional)' });
        if (motivo === null) return;
        cuerpo.motivo = motivo.trim();
      }
      try {
        const r = await Api.enviarJSON('solicitudes.php', cuerpo);
        pintarSolicitudes(r.solicitudes);
        avisar(r.mensaje, 'ok');
        if (administra) cargarUsuarios();
        if (bitacora) cargarBitacora();
      } catch (error) {
        avisarError(error);
        if (error.estado === 409) cargarSolicitudes();
      }
    }

    function cargarSolicitudes() {
      return Api.obtener('solicitudes.php')
        .then((r) => {
          if (r.roles) roles = r.roles;
          pintarSolicitudes(r.solicitudes);
        })
        .catch(avisarErrorDeCarga);
    }

    /* ---------- Usuarios ---------- */
    function pintarUsuarios(usuarios) {
      llenarTabla(tablaUsuarios.tBodies[0], usuarios, 6, 'No hay usuarios.', (fila, u, i) => {
        const perfil = document.createElement('select');
        llenarSelect(perfil, opcionesRoles());
        perfil.value = u.rol;
        perfil.disabled = u.soyYo; // nadie cambia su propio perfil
        perfil.setAttribute('aria-label', 'Perfil de ' + u.usuario);
        perfil.addEventListener('change', () => cambiar(u, { accion: 'rol', rol: perfil.value }, () => { perfil.value = u.rol; }));

        const acciones = [];
        if (!u.soyYo) {
          acciones.push(u.activo
            ? botonMini('Desactivar', () => cambiar(u, { accion: 'activo', activo: false }), 'peligro')
            : botonMini('Activar', () => cambiar(u, { accion: 'activo', activo: true })));
        }
        acciones.push(botonMini('Nueva contraseña', () => restablecer(u), 'btn-secundario'));

        const usuario = [crear('strong', u.usuario)];
        if (u.soyYo) usuario.push(crear('small', '(tú)'));
        celdas(fila, [i + 1, usuario, [crear('span', u.nombre), crear('small', u.email || '')], perfil,
          etiquetaEstatus(u.activo ? 'activo' : 'inactivo'), acciones]);
      });
    }

    async function cambiar(u, cuerpo, alFallar) {
      if (cuerpo.accion === 'rol') {
        const nombreRol = (roles.find((r) => r.clave === cuerpo.rol) || {}).nombre || cuerpo.rol;
        if (!(await confirmar(`El perfil de "${u.usuario}" cambiará a ${nombreRol}. Se aplica de inmediato.`,
          { titulo: '¿Cambiar perfil?', aceptar: 'Sí, cambiar' }))) {
          if (alFallar) alFallar();
          return;
        }
      }
      if (cuerpo.accion === 'activo' && !cuerpo.activo
        && !(await confirmar(`La cuenta "${u.usuario}" ya no podrá iniciar sesión y su sesión abierta se cerrará.`,
          { titulo: '¿Desactivar la cuenta?', aceptar: 'Sí, desactivar' }))) {
        return;
      }
      try {
        const r = await Api.enviarJSON('usuarios.php', Object.assign({ id: u.id }, cuerpo));
        pintarUsuarios(r.usuarios);
        avisar(r.mensaje, 'ok');
        if (bitacora) cargarBitacora();
      } catch (error) {
        if (alFallar) alFallar();
        avisarError(error);
      }
    }

    async function restablecer(u) {
      if (!(await confirmar(`Se generará una contraseña temporal para "${u.usuario}".`,
        { titulo: '¿Restablecer contraseña?', aceptar: 'Sí, restablecer' }))) return;
      const password = passwordTemporal();
      try {
        await Api.enviarJSON('usuarios.php', { accion: 'password', id: u.id, password });
        avisar(`Nueva contraseña de "${u.usuario}": ${password}\n\nCompártela de forma segura; la persona puede cambiarla en Mi Cuenta.`, 'ok');
        if (bitacora) cargarBitacora();
      } catch (error) {
        avisarError(error);
      }
    }

    function cargarUsuarios() {
      return Api.obtener('usuarios.php')
        .then((r) => {
          roles = r.roles;
          pintarUsuarios(r.usuarios);
        })
        .catch(avisarErrorDeCarga);
    }

    /* ---------- Bitácora ---------- */
    // "solicitud_aprobada" -> "Solicitud aprobada"
    const textoAccion = (a) => {
      const t = String(a).replace(/_/g, ' ');
      return t.charAt(0).toUpperCase() + t.slice(1);
    };

    function cargarBitacora() {
      return Api.obtener('bitacora.php')
        .then((r) => {
          llenarTabla(tablaBitacora.tBodies[0], r.registros, 4, 'Sin movimientos.', (fila, b) => {
            celdas(fila, [textoFechaHora(b.fecha), b.usuario || '—', textoAccion(b.accion),
              [crear('span', b.detalle || '—'), crear('small', b.ip ? 'IP ' + b.ip : '')]]);
          });
        })
        .catch(avisarErrorDeCarga);
    }

    if (botonBitacora) {
      botonBitacora.addEventListener('click', (e) => {
        e.preventDefault();
        if (bitacora) cargarBitacora().then(() => Sonido.tocar('click'));
      });
    }

    // Al capturar una solicitud en "Registro" aparece aquí sin recargar.
    Eventos.escuchar('solicitudes', () => { if (revisa) cargarSolicitudes(); });

    // Primero los usuarios (traen la lista de perfiles), luego lo demás.
    (administra ? cargarUsuarios() : Promise.resolve()).then(() => {
      if (revisa) cargarSolicitudes();
      if (bitacora) cargarBitacora();
    });
  }

  /* ===================================================================
     7. AJUSTES  (#ajustes)
     - Color de fuente  -> cambia la variable CSS --text
     - Color de fondo   -> cambia la variable CSS --bg
     - Volumen / Silenciar -> controla el volumen de los sonidos de la página
     Las preferencias se guardan por usuario en la base de datos
     (ajustes.php), así se conservan en cualquier computadora. En el
     navegador queda una copia para aplicarlas al instante al cargar.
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
    // Copia local inmediata y, medio segundo después del último cambio, al servidor.
    let pendienteServidor = null;
    const guardar = () => {
      Almacen.guardar(CLAVES.ajustes, estado);
      clearTimeout(pendienteServidor);
      pendienteServidor = setTimeout(() => {
        Api.enviarJSON('ajustes.php', estado).catch((error) => console.error('[MecaGest] Ajustes:', error));
      }, 500);
    };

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
        avisar('Ese color de fuente casi no se distingue sobre las tarjetas blancas. Elige uno más oscuro.', 'error', 'Color poco legible');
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

    // Lo guardado en la base de datos manda (por si se cambió desde otra computadora).
    Api.obtener('ajustes.php')
      .then((r) => {
        if (!r.ajustes) return;
        Object.assign(estado, r.ajustes);
        if (estado.fontColor && REGEX_HEX.test(estado.fontColor)) aplicarFuente(estado.fontColor);
        if (estado.bgColor && REGEX_HEX.test(estado.bgColor)) aplicarFondo(estado.bgColor);
        estado.silenciado = estado.volumen === 0;
        refrescarSonido();
        Almacen.guardar(CLAVES.ajustes, estado);
      })
      .catch((error) => console.error('[MecaGest] Ajustes:', error));
  }

  /* ===================================================================
     7c. AVISO DE SESIÓN POR INACTIVIDAD
     Un minuto antes de que la sesión se cierre por inactividad aparece
     una alerta con cuenta regresiva y los botones "Seguir conectado" y
     "Cerrar sesión". Mientras la persona usa la página (clics, teclado),
     la sesión se renueva sola en el servidor.
     =================================================================== */
  function iniciarAvisoSesion(sesion) {
    if (modoPublico || !sesion.inactividad) return;
    const limiteMs = sesion.inactividad * 1000;
    const avisoMs = CONFIG.avisoSesion * 1000;
    let aviso = null;      // la alerta abierta (si hay)
    let renovando = false;

    // Pregunta a sesion.php: eso mismo renueva el tiempo de la sesión.
    async function renovar() {
      if (renovando) return;
      renovando = true;
      try {
        const r = await fetch('sesion.php', { credentials: 'same-origin', cache: 'no-store' });
        const datos = await r.json();
        if (datos.estado !== 'ok') {
          window.location.replace('login.html?motivo=' + encodeURIComponent(datos.estado));
          return;
        }
        ultimoContactoServidor = Date.now();
      } catch (e) {
        /* sin conexión: se vuelve a intentar con la siguiente actividad */
      } finally {
        renovando = false;
      }
    }

    // Actividad de la persona: renueva la sesión como máximo una vez por minuto.
    const alUsar = () => {
      if (!aviso && Date.now() - ultimoContactoServidor > 60000) renovar();
    };
    ['click', 'keydown', 'input', 'scroll', 'touchstart'].forEach((ev) =>
      document.addEventListener(ev, alUsar, { passive: true, capture: true }));

    function cerrarAviso() {
      if (!aviso) return;
      aviso.remove();
      aviso = null;
      if (!document.querySelector('.alerta-fondo')) document.body.classList.remove('alerta-abierta');
    }

    function mostrarAviso() {
      Sonido.tocar('error');
      aviso = document.createElement('div');
      aviso.className = 'alerta-fondo alerta--confirmar';
      aviso.innerHTML = `
        <div class="alerta" role="alertdialog" aria-modal="true" aria-labelledby="avisoSesionTitulo" aria-describedby="avisoSesionTexto">
          <div class="alerta__marca"><span aria-hidden="true">⚙</span> MecaGest</div>
          <div class="alerta__icono" aria-hidden="true">⏱</div>
          <h3 class="alerta__titulo" id="avisoSesionTitulo">¿Sigues ahí?</h3>
          <p class="alerta__mensaje" id="avisoSesionTexto">Por inactividad, tu sesión se cerrará en
            <span class="alerta__cuenta" aria-live="polite"></span></p>
          <div class="alerta__botones">
            <button type="button" class="alerta__cancelar">Cerrar sesión</button>
            <button type="button" class="alerta__aceptar">Seguir conectado</button>
          </div>
        </div>`;
      $('.alerta__aceptar', aviso).addEventListener('click', async () => {
        cerrarAviso();
        await renovar();
        Sonido.tocar('ok');
      });
      $('.alerta__cancelar', aviso).addEventListener('click', () => {
        const salir = $('.user-bar form');
        if (salir) salir.submit();
        else window.location.replace('login.html');
      });
      document.body.appendChild(aviso);
      document.body.classList.add('alerta-abierta');
      $('.alerta__aceptar', aviso).focus({ preventScroll: true });
    }

    setInterval(() => {
      const restante = limiteMs - (Date.now() - ultimoContactoServidor);
      if (restante <= 0) {
        window.location.replace('login.html?motivo=inactividad');
        return;
      }
      if (restante <= avisoMs) {
        if (!aviso) mostrarAviso();
        const segundos = Math.ceil(restante / 1000);
        $('.alerta__cuenta', aviso).textContent = `${segundos} segundo${segundos === 1 ? '' : 's'}`;
      } else if (aviso) {
        cerrarAviso(); // la sesión se renovó en otra parte (por ejemplo, otra pestaña no; una petición sí)
      }
    }, 1000);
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

    form.noValidate = true; // sin burbujas de validación del navegador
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
    Sesion.datos = sesion;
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
      ['Mi Cuenta', iniciarCuenta],
      ['Mis vehículos', iniciarVehiculos],
      ['Cambiar contraseña', iniciarCambioPassword],
      ['Usuarios', iniciarUsuarios],
      ['Aviso de sesión', () => iniciarAvisoSesion(sesion)]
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