# Manual del Login de MecaGest (Práctica 04)

**Alumno:** Felix Alain Tesillos Torres
**Tecnología:** PHP + base de datos MySQL/MariaDB (XAMPP)

Este manual explica cómo funciona el inicio de sesión que protege la página principal
`registrohorarios.html` y qué puede ver y hacer cada perfil.

---

## 1. ¿Qué se hizo?

- **Todas las páginas siguen en HTML** (`login.html`, `registrohorarios.html`, `index.html`)
  con su diseño original. PHP solo hace la lógica y responde en JSON (no imprime HTML).
- Todo se guarda en la **base de datos `mecagest`**: usuarios, perfiles y permisos, citas,
  vehículos, solicitudes de cuenta, herramientas, inventario, "Mi Cuenta", ajustes y bitácora.
- Hay **3 perfiles**: administrador, gerente y cliente. Cada uno ve **solo sus apartados**
  y **solo puede hacer sus acciones** (el PHP lo revisa siempre, no solo la página).

**Usuarios de prueba**

| Usuario | Contraseña | Perfil |
|---------|------------|--------|
| `admin` | `alain_2007` | Administrador |
| `cliente` | `alain_5007` | Cliente |
| `gerente` | `alain_3007` | Gerente |

**Qué puede hacer cada perfil** (tablas `roles`, `permisos` y `rol_permisos`)

| Apartado / acción | Administrador | Gerente | Cliente |
|-------------------|:---:|:---:|:---:|
| 📝 Registro: capturar solicitudes de cuenta | ✅ | ❌ | ❌ |
| 👥 Usuarios: aprobar/rechazar solicitudes, cambiar perfil, activar/desactivar, restablecer contraseña, bitácora | ✅ | ❌ | ❌ |
| 📅 Mis Citas: ver **todas** las citas | ✅ | ✅ | ❌ (solo **las suyas**) |
| Confirmar, reprogramar, marcar atendida o cancelar cualquier cita | ✅ | ✅ | ❌ |
| Cancelar sus propias citas (con 2 h de anticipación) | — | — | ✅ |
| 🕒 Agendar cita a nombre de un cliente | ✅ | ✅ | ❌ |
| 🕒 Agendar cita para sus vehículos | — | — | ✅ |
| Ver (solo lectura) los datos fiscales de un cliente | ✅ | ✅ | ❌ |
| 🔧 Herramientas: solicitar | ✅ | ✅ | ❌ |
| Aprobar / rechazar solicitudes de herramientas | ✅ | ❌ | ❌ |
| Marcar herramientas como entregadas | ✅ | ✅ | ❌ |
| Agregar existencias al inventario | ✅ | ❌ | ❌ |
| 👤 Mi Cuenta: foto, RFC, constancia y cambiar contraseña | ✅ | ✅ | ✅ |
| 👤 Mis vehículos | — | — | ✅ |
| ⚙️ Ajustes (se guardan por usuario en la base de datos) | ✅ | ✅ | ✅ |

> Para cambiar lo que puede hacer un perfil basta con agregar o quitar filas en
> `rol_permisos`: el PHP y la página leen los permisos de ahí (es la única fuente).

**Flujos principales**

```
Cuentas:     Admin captura en "Registro" ──► solicitud pendiente ──► Admin aprueba en "Usuarios"
             (eligiendo el perfil) ──► se crea el usuario y ya puede iniciar sesión

Citas:       Cliente (o gerente/admin a su nombre) agenda ──► programada
             ──► confirmada / reprogramada ──► atendida       (o cancelada antes)

Herramientas: Gerente/admin solicita ──► solicitada ──► Admin aprueba (se descuenta del
             inventario) ──► aprobada ──► Gerente/admin entrega ──► entregada
             ──► (solo herramientas) Gerente/admin marca devuelta ──► devuelta (regresa al inventario)
             Si no hay suficientes libres: ──► en espera ──(se desocupan)──► solicitada + aviso
             (en espera o solicitada se puede rechazar o cancelar)
```

**Reglas del taller para las citas:** lunes a sábado de 08:00 a 18:00; las citas duran 1 hora
e inician en punto o a la media hora (la última a las 17:00); no se pueden empalmar dos citas
en la misma sucursal; máximo 3 citas pendientes por cliente; hasta 6 meses de anticipación.

---

## 2. Archivos

| Archivo | Tipo | Para qué sirve |
|---------|------|----------------|
| `index.html` | Diseño | Redirige al login cuando se abre la carpeta. |
| `login.html` | Diseño | Pantalla de inicio de sesión (formulario). |
| `registrohorarios.html` | Diseño | Página principal; solo se muestra con sesión iniciada. |
| `login.php` | Lógica | Revisa usuario y contraseña, el bloqueo por intentos y crea la sesión con los permisos. |
| `sesion.php` | Lógica | Responde si hay sesión, el usuario, su perfil, apartados, permisos y el token CSRF. |
| `logout.php` | Lógica | Cierra la sesión. |
| `registro.php` | Lógica | Formulario "Registro": el admin captura solicitudes; "Crear cuenta" (sin sesión) crea la cuenta de cliente al momento. |
| `recuperar.html`, `recuperar.js`, `recuperar.php` | Diseño / Script / Lógica | "¿Olvidaste tu contraseña?": usuario + correo + fecha de nacimiento → contraseña nueva. |
| `solicitudes.php` | Lógica | Lista, aprueba (crea el usuario) o rechaza solicitudes de cuenta. |
| `usuarios.php` | Lógica | Lista usuarios; cambia perfil, activa/desactiva y restablece contraseñas. |
| `bitacora.php` | Lógica | Últimos 100 movimientos de la bitácora. |
| `citas.php` | Lógica | Lista citas según el perfil, agenda y cambia su estatus. |
| `vehiculos.php` | Lógica | Vehículos del cliente (agregar / eliminar). |
| `herramientas.php` | Lógica | Solicitudes de herramientas, aprobación, entrega e inventario. |
| `cuenta.php` | Lógica | Foto, RFC, constancia y cambio de contraseña; datos fiscales de clientes (solo lectura). |
| `ajustes.php` | Lógica | Guarda los colores y el volumen de cada usuario. |
| `includes/conexion.php` | Lógica | Datos de conexión a MySQL (la contraseña la lee de `conexion.local.php`). |
| `includes/conexion.local.php` | Lógica | **Solo en tu computadora** (no se sube): la contraseña de tu MySQL. |
| `includes/conexion.local.ejemplo.php` | Lógica | Ejemplo para crear `conexion.local.php`. |
| `includes/validaciones.php` | Lógica | Reglas compartidas: edad, teléfono de 10 dígitos, correo, contraseña segura, horario, RFC, CP por estado. |
| `includes/limites.php` | Lógica | Límites de "Crear cuenta" y "Recuperar contraseña" guardados en la base (`intentos_acceso`). |
| `includes/seguridad.php` | Lógica | Sesión, CSRF, permisos desde la base, cierre por inactividad o desactivación, bitácora. |
| `includes/permisos.php` | Lógica | `puede('permiso')` y las pestañas permitidas. |
| `includes/api.php` | Lógica | Funciones comunes: revisar sesión, permiso y CSRF; validar contraseñas; guardar archivos. |
| `database/mecagest.sql` | Base de datos | Crea la base `mecagest` desde cero con sus tablas y datos de prueba. |
| `database/actualizar_mecagest.sql` | Base de datos | Agrega lo nuevo a una base que ya existe **sin borrar datos** (correrlo una vez). |
| `database/actualizar_mecagest_2_herramientas.sql` | Base de datos | Agrega el préstamo y la devolución de herramientas (correrlo una vez, después del anterior). |
| `styless/alertas.css`, `styless/mejoras.css` | Estilo | Alertas dentro de la página, medidor de contraseña, facturación y aviso de sesión. |
| `uploads/` | Archivos | Fotos, códigos QR y constancias (protegida con `.htaccess`). |
| `login.js` | Script | Mensajes del login, token CSRF, "Mostrar contraseña" y Bloq Mayús. |
| `sesion.js` | Script | Protege la página y deja solo los apartados del perfil. |
| `registroscript.js` | Script | Funcionalidad de los apartados; muestra solo lo que el perfil puede hacer. |
| `styless/*.css` | Estilo | Diseño (las tablas y botones nuevos usan los mismos colores y formas). |

---

## 3. Cómo ejecutarlo

**Con XAMPP:**

1. Copia la carpeta `Practica04` en `C:\xampp\htdocs\` (o crea un enlace, ver abajo).
2. En el panel de XAMPP inicia **Apache** y **MySQL** (si ya tienes MySQL 8 instalado como
   servicio de Windows en el puerto 3306, usa ese y no inicies el de XAMPP).
3. Base de datos:
   - **Instalación nueva:** importa `database/mecagest.sql` (borra y vuelve a crear las tablas).
   - **Ya tenías la base con datos:** importa, una sola vez y en este orden,
     `database/actualizar_mecagest.sql` y `database/actualizar_mecagest_2_herramientas.sql`;
     agregan las tablas y columnas nuevas sin borrar nada.
   - phpMyAdmin (`http://localhost/phpmyadmin`): pestaña **Importar** → el archivo → **Importar**.
   - MySQL Workbench: *File > Open SQL Script* → el archivo → botón del rayo.
4. **Contraseña de MySQL:** copia `includes/conexion.local.ejemplo.php` como
   `includes/conexion.local.php` y escribe ahí la contraseña de `root` de tu MySQL (vacía en XAMPP
   recién instalado). Ese archivo está en `.gitignore`: **tu contraseña nunca se sube a GitHub**.
5. Abre `http://localhost/Practica04/`.

Enlace en lugar de copia (los cambios se ven al instante):

```powershell
New-Item -ItemType Junction -Path C:\xampp\htdocs\Practica04 -Target "<ruta del repositorio>\Practica04"
```

> Importante: hay que abrir las páginas **desde el servidor** (`http://localhost/...`), no con
> doble clic ni con Live Server de VS Code, porque esos no ejecutan PHP.

---

## 4. Usuarios y perfiles

- **Crear un usuario:** en "Registro" (admin) se captura la solicitud; en **Usuarios** se aprueba
  eligiendo su perfil. Desde ese momento puede iniciar sesión con la contraseña que se capturó.
- **Crear cuenta (sin sesión):** el login tiene el enlace "Crear cuenta / Registrar nuevo usuario".
  Abre solo el formulario de Registro; al terminar la cuenta se crea **al momento con perfil
  Cliente**, regresa al login con el aviso "Tu cuenta se creó correctamente" y el usuario ya escrito.
  Máximo 5 cuentas por hora desde una misma computadora.
- **¿Olvidaste tu contraseña?:** se confirma con usuario + correo + fecha de nacimiento del registro
  (XAMPP no envía correos). Las cuentas de prueba (admin, gerente, cliente) no tienen esos datos:
  su contraseña la restablece el administrador en **Usuarios**.
- **Cambiar perfil, desactivar o restablecer contraseña:** pestaña **Usuarios** (admin). El cambio
  se aplica **de inmediato**, aunque la persona tenga la sesión abierta: en cada petición
  `seguridad.php` vuelve a leer al usuario de la base de datos. Si se desactiva, su sesión se
  cierra y el login le muestra "Tu cuenta fue desactivada".
- **Restablecer contraseña** genera una temporal que el admin comparte; la persona la cambia en
  **Mi Cuenta > Cambiar contraseña**.
- Protecciones: nadie puede cambiar su propio perfil ni desactivarse, y siempre queda al menos
  un administrador activo.

### Tablas de la base de datos

| Tabla | Qué guarda |
|-------|------------|
| `roles`, `permisos`, `rol_permisos` | Los perfiles y lo que puede hacer cada uno. |
| `usuarios` | Usuario, nombre, correo, perfil, hash de la contraseña y si está activo. |
| `intentos_login` | Intentos fallidos (para el bloqueo, por IP y por usuario). |
| `bitacora` | Quién hizo qué, cuándo y desde qué IP. |
| `solicitudes_registro` | Lo capturado en "Registro", su estatus y quién la revisó (vacío si la persona creó su cuenta). |
| `facturacion` | Datos de facturación opcionales del registro (RFC, razón social, régimen, uso CFDI). |
| `intentos_acceso` | Límites de "Crear cuenta" y "Recuperar contraseña". |
| `cuentas`, `ajustes` | Datos de "Mi Cuenta" y preferencias de cada usuario. |
| `vehiculos` | Vehículos de cada cliente. |
| `sucursales`, `citas` | Sucursales y citas (cliente, vehículo, fecha, estatus, quién la atendió). |
| `inventario`, `herramientas_solicitadas` | Existencias y solicitudes de herramientas con su estatus. |

Todas las relaciones usan el **id** del usuario (llaves foráneas a `usuarios.id`).

---

## 5. Explicación de las partes de seguridad

### 5.1 `includes/seguridad.php`

| Función / constante | Qué hace |
|---------------------|----------|
| `TIEMPO_INACTIVIDAD` | 15 minutos sin actividad y la sesión se cierra sola. |
| `MAX_INTENTOS_IP`, `MAX_INTENTOS_USUARIO`, `TIEMPO_BLOQUEO` | 5 fallos desde la misma IP o 10 contra el mismo usuario en 5 minutos bloquean el login. Se guardan en la tabla `intentos_login`, así **borrar la cookie no reinicia el contador**. |
| `iniciar_sesion()` | Cookie **HttpOnly** y **SameSite=Strict**. |
| `token_csrf()` / `verificar_csrf()` | Código secreto que prueba que la petición salió de nuestra página (**CSRF**). |
| `cargar_usuario_en_sesion()` | Guarda en la sesión el id, nombre, perfil y **permisos** (leídos de `rol_permisos`). |
| `refrescar_usuario()` | En cada petición vuelve a leer al usuario: si lo desactivaron o le cambiaron el perfil, se aplica al momento. |
| `estado_sesion()` | Devuelve `ok`, `requerida`, `inactividad` o `desactivada`. |
| `registrar_bitacora()` | Anota la acción en la tabla `bitacora`. |

### 5.2 `includes/permisos.php` y `includes/api.php`
- `puede('citas.gestionar')` dice si el usuario de la sesión tiene ese permiso.
- `iniciar_api('apartado.citas')` exige sesión, el permiso del apartado y el token CSRF en
  los `POST`; `exigir('herramientas.aprobar')` revisa una acción concreta. Si falta, responde **403**.

### 5.3 `login.php`
1. Token CSRF correcto → si no, `error=csrf`.
2. Campos vacíos → `error=vacios`.
3. ¿Bloqueado por intentos fallidos (IP o usuario)? → `error=bloqueado&min=N`.
4. Busca al usuario **activo** y compara con `password_verify()` (si no existe, compara contra un
   hash falso para tardar lo mismo). Si MySQL no responde → `error=bd`.
5. Correcto: borra sus intentos fallidos, `session_regenerate_id(true)`, carga perfil y permisos,
   anota "inicio de sesión" en la bitácora y entra.
6. Incorrecto: guarda el intento y siempre el mismo mensaje (`error=credenciales`).

### 5.4 `sesion.php`, `sesion.js` y `registroscript.js`

```json
{ "estado": "ok", "id": 3, "usuario": "gerente", "nombre": "Gerente MecaGest", "rol": "gerente",
  "perfil": "Gerente", "apartados": ["citas", "agendar", "herramientas", "cuenta", "ajustes"],
  "permisos": ["apartado.citas", "citas.gestionar", "..."], "csrf": "9f3c..." }
```

`sesion.js` quita las pestañas que el perfil no tiene; `registroscript.js` quita los botones y
tarjetas de acciones que no puede hacer (por ejemplo, el inventario al gerente). Esto es solo
para la vista: **cada archivo PHP vuelve a revisar el permiso**.

### 5.5 Validaciones del formulario de Registro (en la página y otra vez en PHP)

| Campo | Regla |
|-------|-------|
| Nombre y apellidos | Solo letras, de 2 a 40. |
| Título y género | Deben concordar (por ejemplo, "Sra." no con género masculino). |
| Fecha de nacimiento | Mayor de edad (18 años o más): si no, **no deja pasar** al siguiente paso. |
| Correo | Dominio completo (`ana@gmail.com`), sin espacios y **no repetido**. |
| Teléfono | Exactamente **10 dígitos**, solo números. |
| Horario de contacto | Entre 08:00 y 20:00 y con al menos 1 hora de rango. |
| Contraseña | 8+ caracteres con minúscula, mayúscula y número; no puede contener el usuario; medidor de seguridad. |
| Dirección | Mínimo 10 caracteres y con número. |
| Código postal | 5 dígitos y que corresponda al estado (México). |
| Facturación (opcional) | RFC válido (su fecha debe coincidir con la de nacimiento), razón social, régimen, uso CFDI, CP y correo. |

En **Mi Cuenta**, el RFC tampoco puede repetirse con otro usuario y su fecha debe coincidir con la de nacimiento.

### 5.6 Alertas y aviso de sesión
- **Ninguna** alerta usa las ventanas del navegador (`alert`, `confirm`, `prompt`): todas salen
  **dentro de la página** con el diseño de MecaGest (ícono y color según el tipo: éxito, error,
  confirmación, o con un campo para escribir, como reprogramar una cita o el motivo de un rechazo).
- Los errores de los campos se muestran en rojo debajo de cada campo.
- Un minuto antes de que la sesión se cierre por inactividad aparece "¿Sigues ahí?" con cuenta
  regresiva y los botones **Seguir conectado** / **Cerrar sesión**.

### 5.7 Herramientas: préstamo, devolución y aviso

**Dos tipos de pieza** (columna `inventario.prestable`):
- **Herramientas** (manuales y especializadas): se **prestan** y se **devuelven**.
- **Refacciones** (motor, transmisión, suspensión): se **gastan** en el servicio; no regresan.

**Nunca se presta más de lo que hay:**

| Dato | Qué significa |
|------|---------------|
| Existencias | Piezas que están en el taller en este momento (las prestadas no cuentan). |
| Prestadas | Herramientas aprobadas o entregadas que no se han devuelto. |
| Apartadas | Solicitudes pendientes de aprobar (ya "reservan" piezas). |
| **Libres** | Existencias − apartadas. Es lo que se puede pedir ahora. |
| Total | Lo que tiene el taller (herramientas: existencias + prestadas). |

- Una herramienta **no se puede pedir en mayor cantidad que el total** del taller
  (por ejemplo, 2 escáneres si solo hay 1): se rechaza en la página y en PHP.
- Si se piden **más de las libres**, la página pregunta y el pedido queda **"En espera"**
  (no se rechaza).
- **Aprobar** vuelve a revisar las existencias dentro de una transacción (`FOR UPDATE`): aunque
  dos personas aprueben a la vez, el inventario nunca queda en negativo.

**Devolución:** cuando una herramienta **entregada** regresa, el gerente o el admin pulsa
**"Marcar devuelta"**: las piezas vuelven al inventario y queda anotado en la bitácora (con la
fecha de devolución). Las refacciones no tienen ese botón (y PHP lo rechaza).

**Aviso cuando se desocupa:** cada vez que se liberan piezas (devolución, cancelación o rechazo de
una solicitud pendiente, o entrada al inventario), `herramientas.php` revisa la **lista de espera**
en orden de llegada: los pedidos que ya alcanzan pasan a **"Solicitada"** y se marca un aviso para
quien los pidió. Esa persona ve la alerta **"Ya hay disponible"** al entrar o al abrir la pestaña
Herramientas (una sola vez). Quien desocupó la herramienta ve a quién se avisó.

- Un pedido equivocado se puede **cancelar** mientras esté "En espera" o "Solicitada"
  (quien lo pidió o el admin).
- La tabla de inventario (admin) muestra libres, total, prestadas, apartadas y pedidos en espera.

---

## 6. Medidas de seguridad (resumen)

| Medida | Protege contra |
|--------|----------------|
| Contraseñas con hash (`password_hash` / `password_verify`) | Que se lean las contraseñas si alguien ve la base de datos. |
| Consultas preparadas (PDO) | Inyección SQL. |
| Permisos por acción revisados en PHP (desde `rol_permisos`) | Que un perfil haga algo que no le toca desde la consola del navegador. |
| El cliente solo recibe SUS citas y vehículos | Ver datos de otros clientes. |
| Perfil y estado releídos en cada petición | Que alguien desactivado o degradado siga usando su sesión. |
| Bloqueo por intentos guardado en la base de datos | Adivinar contraseñas borrando la cookie. |
| Bitácora de acciones | Saber quién hizo qué (auditoría). |
| Transacciones con `FOR UPDATE` | Dos personas aprobando lo mismo o ganando el mismo horario a la vez. |
| Archivos subidos con nombre aleatorio y fuera del acceso directo | Archivos peligrosos o ver archivos de otros. |
| Token CSRF en todos los `POST` | Formularios enviados desde otras páginas. |
| `textContent` al mostrar datos | Inyección de código (XSS). |
| `session_regenerate_id()` al entrar y al cambiar contraseña | Robo / fijación de sesión. |
| Cookie HttpOnly y SameSite=Strict | Robo de la cookie con JavaScript y uso desde otros sitios. |
| Cierre por inactividad (15 min) | Sesiones olvidadas abiertas. |
| Límite de cuentas por hora y de intentos de recuperación (en la base) | Que un programa cree cientos de cuentas o adivine datos. |
| Contraseña de MySQL en `conexion.local.php` (no se sube) | Que la contraseña quede pública en GitHub. |

> Nota: como `registrohorarios.html` es un archivo HTML, quien oculta la página sin sesión es
> `sesion.js`. Los **datos** nunca se envían sin sesión y permiso: siempre pasan por PHP.

---

## 7. Pruebas realizadas

| Prueba | Resultado esperado |
|--------|-----------|
| Abrir `registrohorarios.html` sin iniciar sesión | Redirige al login ✅ |
| Entrar como `admin` | Ve las 7 pestañas, incluida **Usuarios** ✅ |
| Entrar como `gerente` | Ve Citas, Agendar, Herramientas, Mi Cuenta y Ajustes; sin inventario ni botón "Aprobar" ✅ |
| Entrar como `cliente` | Solo ve sus citas; no ve Registro, Usuarios ni Herramientas ✅ |
| Cliente pide `herramientas.php` o `usuarios.php` desde la consola | 403 ✅ |
| Cliente intenta confirmar una cita | "Esa acción no está disponible" ✅ |
| Agendar en domingo, a las 10:15 o en un horario ocupado | Mensaje del horario / "Ese horario ya está ocupado" ✅ |
| Cliente con 3 citas pendientes agenda otra | "Ya tiene 3 citas pendientes" ✅ |
| Aprobar herramienta sin existencias | "No hay suficientes existencias" ✅ |
| Aprobar una solicitud de cuenta | Se crea el usuario y puede iniciar sesión ✅ |
| Desactivar a un usuario con sesión abierta | En su siguiente acción vuelve al login: "Tu cuenta fue desactivada" ✅ |
| Cambiar el perfil de un usuario con sesión abierta | Sus pestañas cambian sin volver a entrar ✅ |
| 5 intentos fallidos, borrando la cookie cada vez | El 6.º queda bloqueado 5 minutos ✅ |
| Poner `<script>` en la URL | No se ejecuta ✅ |
| "Crear cuenta" desde el login | Solo aparece Registro; crea la cuenta de cliente y regresa al login ✅ |
| Fecha de nacimiento de menor de edad | Mensaje rojo en el campo y alerta; no deja pasar ✅ |
| Teléfono "77-61a2345678999" | Queda "7761234567" ✅ |
| Enviar datos inválidos directo a `registro.php` | 422 con el error de cada campo ✅ |
| Correo repetido | "Ese correo ya está registrado" ✅ |
| Recuperar contraseña con usuario + correo + fecha | Cambia la contraseña y entra con la nueva ✅ |
| RFC cuya fecha no coincide con la de nacimiento | "La fecha del RFC no coincide…" ✅ |
| Pedir 2 escáneres cuando el taller tiene 1 | "El taller solo tiene 1… en total" (página y PHP) ✅ |
| Prestar el único escáner y otra persona lo pide | Su pedido queda "En espera" ✅ |
| Marcar devuelto el escáner | Regresa al inventario; el pedido en espera pasa a "Solicitada" y se avisa a quien lo pidió ✅ |
| Esa persona entra al sistema | Alerta "Ya hay disponible" (solo una vez) ✅ |
| Intentar devolver una refacción | "Es una refacción: no se devuelve" ✅ |
| Agregar inventario a una refacción con pedidos en espera | El pedido sale de espera y se avisa ✅ |
| Gerente intenta aprobar desde la consola | 403 ✅ |
| Cerrar sesión | Regresa al login ✅ |
