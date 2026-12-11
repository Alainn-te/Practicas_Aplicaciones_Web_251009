# Manual del Login de MecaGest (Práctica 04)

**Alumno:** Felix Alain Tesillos Torres
**Tecnología:** PHP + base de datos MySQL/MariaDB (XAMPP)

Este manual explica cómo funciona el inicio de sesión que protege la página principal
`registrohorarios.html`.

---

## 1. ¿Qué se hizo?

- **Todas las páginas siguen en HTML** (`login.html`, `registrohorarios.html`, `index.html`).
- **PHP solo se usa para la funcionalidad del login**: revisar usuario/contraseña, crear y
  cerrar la sesión. Los archivos PHP no tienen diseño (no imprimen HTML).
- Se agregó un botón **Cerrar sesión** en `registrohorarios.html`.
- Los usuarios, las solicitudes de registro, las herramientas pedidas y los datos de
  "Mi Cuenta" se guardan en la **base de datos `mecagest`** (MySQL de XAMPP).
- Hay **3 perfiles**: administrador, gerente y cliente. Cada uno ve **solo sus apartados**.

**Usuarios de prueba**

| Usuario | Contraseña | Perfil |
|---------|------------|--------|
| `admin` | `alain_2007` | Administrador |
| `cliente` | `alain_5007` | Cliente |
| `gerente` | `alain_3007` | Gerente |

**Apartados por perfil** (se definen en `includes/permisos.php`)

| Apartado | Administrador | Gerente | Cliente |
|----------|:---:|:---:|:---:|
| 📝 Registro de nuevos usuarios | ✅ | ❌ | ❌ |
| 📅 Mis Citas / 🕒 Agendar Cita | ✅ | ✅ | ✅ |
| 🔧 Herramientas (pedir herramienta) | ✅ | ✅ | ❌ |
| 👤 Mi Cuenta / ⚙️ Ajustes | ✅ | ✅ | ✅ |

**Crear cuenta desde el login:** el enlace *"¿No tienes cuenta? Crear cuenta / Registrar nuevo
usuario"* abre `registrohorarios.html?modo=registro`, que muestra **solo** el formulario de Registro
sin iniciar sesión. Al terminar se crea la cuenta con el perfil **cliente** y se regresa al login
con el usuario ya escrito. El administrador también puede registrar usuarios desde su apartado
Registro (se crean igual, como clientes).

**Reglas del registro** (se revisan en la página y otra vez en `registro.php`):
- Número telefónico: **exactamente 10 dígitos**, solo números.
- Edad: **18 años o más**. Si es menor de edad no deja pasar del primer paso y el servidor
  también rechaza el registro.

> El cliente **no puede pedir herramientas**: no ve el apartado y, aunque intentara
> mandar la petición desde la consola del navegador, `herramientas.php` la rechaza (403).

**Flujo**

```
index.html ──► login.html ──(formulario POST)──► login.php
                   ▲                                 │
                   │  ?error=...  (datos incorrectos)│
                   ├─────────────────────────────────┤
                   │                                 ▼ (datos correctos)
                   │                       registrohorarios.html
                   │                          │  sesion.js pregunta a sesion.php
                   │  ?motivo=requerida       │  "¿hay sesión?"; si no, regresa al login
                   └──────────────────────────┤
                   ▲                          │
                   └─ logout.php ◄── botón "Cerrar sesión"
```

---

## 2. Archivos

| Archivo | Tipo | Para qué sirve |
|---------|------|----------------|
| `index.html` | Diseño | Redirige al login cuando se abre la carpeta. |
| `login.html` | Diseño | Pantalla de inicio de sesión (formulario). |
| `registrohorarios.html` | Diseño | Página principal; solo se muestra con sesión iniciada. |
| `login.php` | Lógica | Recibe el formulario y revisa el usuario y la contraseña en la base de datos. |
| `sesion.php` | Lógica | Responde en JSON si hay sesión, el nombre, el perfil, sus apartados y el token CSRF. |
| `logout.php` | Lógica | Cierra la sesión. |
| `registro.php` | Lógica | Guarda las solicitudes del formulario "Registro" (solo administrador). |
| `herramientas.php` | Lógica | Guarda y lista las herramientas pedidas (solo administrador y gerente). |
| `cuenta.php` | Lógica | Guarda la foto, el RFC y la constancia fiscal de cada usuario. |
| `usuarios.php` | Lógica | Panel del administrador: lista de usuarios y activar / desactivar cuentas. |
| `recuperar.php` | Lógica | Cambia la contraseña si usuario, correo y fecha de nacimiento coinciden. |
| `recuperar.html` / `recuperar.js` | Diseño / Script | Pantalla "Olvidé mi contraseña". |
| `includes/validaciones.php` | Lógica | Reglas compartidas: contraseña segura, correo, CP por estado, RFC, horario. |
| `includes/limites.php` | Lógica | Intentos y bloqueos guardados en la base de datos (login, registro, recuperar). |
| `styless/alertas.css` | Estilo | Alertas dentro de la página y errores debajo de cada campo. |
| `styless/mejoras.css` | Estilo | Medidor de contraseña, facturación, inventario, panel de usuarios y aviso de sesión. |
| `includes/conexion.php` | Lógica | Datos de conexión a MySQL (servidor, usuario `root`, base `mecagest`). |
| `includes/permisos.php` | Lógica | Perfiles y los apartados que puede usar cada uno. |
| `includes/api.php` | Lógica | Funciones comunes: revisar sesión, permiso y token CSRF; guardar archivos. |
| `includes/seguridad.php` | Lógica | Funciones de seguridad que usan los archivos PHP. |
| `database/mecagest.sql` | Base de datos | Crea la base `mecagest`, sus tablas y los 3 usuarios de prueba. |
| `uploads/` | Archivos | Fotos, códigos QR y constancias subidas (protegida con `.htaccess`). |
| `login.js` | Script | Muestra los mensajes, pide el token CSRF, "Mostrar contraseña" y Bloq Mayús. |
| `sesion.js` | Script | Protege `registrohorarios.html` y deja solo los apartados del perfil. |
| `registroscript.js` | Script | Funcionalidad de los apartados; guarda los datos llamando a los archivos PHP. |
| `styless/login.css` | Estilo | Diseño de la pantalla de login. |
| `styless/sesion.css` | Estilo | Barra superior con el usuario y "Cerrar sesión". |

---

## 3. Cómo ejecutarlo

**Con XAMPP:**

1. Copia la carpeta `Practica04` en `C:\xampp\htdocs\`.
2. En el panel de XAMPP inicia **Apache** y **MySQL**.
3. Abre `http://localhost/phpmyadmin`, pestaña **Importar**, elige `database/mecagest.sql`
   y pulsa **Importar** (crea la base `mecagest` con sus tablas y usuarios).
4. Abre `http://localhost/Practica04/` (Apache usa el puerto 80, por eso no lleva `:8000`).

> Si le pusiste contraseña al usuario `root` de MySQL, escríbela en `includes/conexion.php`
> (`DB_CONTRASENA`). Si MySQL está apagado, el login muestra
> "No se pudo conectar con la base de datos".

En lugar de copiarla, se puede crear un **enlace** para que Apache use la carpeta del
repositorio y los cambios se vean al instante:

```powershell
New-Item -ItemType Junction -Path C:\xampp\htdocs\Practica04 -Target "<ruta del repositorio>\Practica04"
```

**Con PHP instalado** (MySQL debe estar iniciado y la base importada): desde la carpeta `Practica04`:

```powershell
php -S localhost:8000
```

y abre `http://localhost:8000/`.

> Importante: aunque las páginas son `.html`, hay que abrirlas **desde el servidor**
> (`http://localhost/...`), no con doble clic. Si se abren como archivo, el navegador no
> puede hablar con los archivos PHP y el login muestra "No se pudo conectar con el servidor".

---

## 3.1 Mejoras de validación y seguridad

> **Importante:** estas mejoras agregaron tablas y columnas. Si ya tenías la base importada,
> **vuelve a importar `database/mecagest.sql`** en phpMyAdmin (se borran los datos de prueba
> y se vuelven a crear los 3 usuarios).

| # | Mejora | Cómo funciona |
|---|--------|---------------|
| 1 | Correo único | No se puede registrar un correo que ya existe (se revisa al escribirlo y en el servidor). |
| 2 | Bloqueo del login en el servidor | Los intentos fallidos se guardan en la tabla `intentos_acceso`: 5 por usuario y 20 por computadora en 15 min. Borrar las cookies ya no lo quita. |
| 3 | Límite para crear cuentas | Máximo 5 cuentas por hora desde la misma computadora (el administrador no tiene límite). |
| 4 | Contraseña segura | Mínimo 8 caracteres con mayúscula, minúscula y número; no puede contener el usuario. Medidor de seguridad debajo del campo. |
| 5 | Nombre y apellidos | De 2 a 40 letras. |
| 6 | Dirección | Mínimo 10 caracteres y debe llevar número. |
| 7 | Correo | Debe tener dominio completo (`ana@gmail.com`) y no deja escribir espacios. |
| 8 | Horario de contacto | Entre 08:00 y 20:00 y con al menos 1 hora de rango. |
| 9 | Título y género | "Sr." solo con Masculino; "Sra." y "Stra." solo con Femenino ("Prefiero no decirlo" acepta cualquiera). |
| 10 | Código postal | En México debe corresponder al estado (por los 2 primeros dígitos, según SEPOMEX). |
| 11 | RFC en Mi Cuenta | No se puede repetir entre usuarios y, si es de persona física, su fecha debe ser la de nacimiento. |
| 12 | Herramientas | Botón **Eliminar** en cada fila y tope por inventario ("Disponibles en inventario: N"). |
| 13 | Mensajes | Todos los avisos salen dentro de la página y los errores debajo de cada campo. |
| 14 | Aviso de sesión | Un minuto antes de cerrarse por inactividad aparece "¿Sigues ahí?" con cuenta regresiva y el botón **Seguir conectado**. |
| 15 | Panel de usuarios | Apartado **👥 Usuarios** (solo administrador): buscar, filtrar por perfil y activar o desactivar cuentas. |
| 16 | Recuperar contraseña | Enlace **¿Olvidaste tu contraseña?** en el login. Se confirma usuario + correo + fecha de nacimiento. Solo funciona con cuentas creadas con el formulario de registro. |
| + | Facturación (opcional) | Al final del registro, la casilla **"Deseo agregar mis datos de facturación"** pide RFC, razón social, régimen fiscal, uso del CFDI, código postal y correo. Si no se marca, no se piden. |

---

## 4. Cómo agregar o cambiar un usuario

Los usuarios están en la tabla **`usuarios`** de la base `mecagest`. Las contraseñas no se
guardan tal cual; se guarda su **hash** (un cifrado que no se puede revertir).

1. Genera el hash de la contraseña en la terminal (en XAMPP: `C:\xampp\php\php.exe`):

   ```powershell
   php -r "echo password_hash('MiContraseña123', PASSWORD_DEFAULT);"
   ```

2. En phpMyAdmin, pestaña **SQL** de la base `mecagest`, ejecuta (el rol puede ser
   `admin`, `gerente` o `cliente`):

   ```sql
   INSERT INTO usuarios (usuario, nombre, rol, password)
   VALUES ('jperez', 'Juan Pérez', 'cliente', '$2y$10$....');
   ```

   Para cambiar una contraseña:

   ```sql
   UPDATE usuarios SET password = '$2y$10$....' WHERE usuario = 'admin';
   ```

> Para quitarle el acceso a alguien sin borrarlo: `UPDATE usuarios SET activo = 0 WHERE usuario = 'jperez';`

### Tablas de la base de datos

| Tabla | Qué guarda |
|-------|------------|
| `usuarios` | Usuario, nombre, perfil (`rol`) y hash de la contraseña. |
| `solicitudes_registro` | Lo capturado en "Registro" (contraseña con hash, estatus `pendiente`). |
| `herramientas_solicitadas` | Cada herramienta o refacción pedida, la cantidad y quién la pidió. |
| `cuentas` | RFC (único), foto de perfil y constancia fiscal de cada usuario. |
| `facturacion` | Datos de facturación opcionales capturados en el registro. |
| `intentos_acceso` | Intentos y bloqueos del login, del registro y de recuperar contraseña. |

---

## 5. Explicación de cada parte

### 5.1 `includes/conexion.php` y `includes/permisos.php`
- `conexion.php` abre la conexión con **PDO** a MySQL (`localhost`, usuario `root`, sin
  contraseña, base `mecagest`). Todas las consultas son **preparadas** (con `?`), así no
  hay inyección SQL.
- `permisos.php` tiene la lista `PERFILES`: para cada rol, su nombre y sus apartados.
  Es la única lista de permisos: la usan `sesion.php` (para la vista) y los archivos PHP
  que guardan datos (para impedir lo que el perfil no tiene permitido).

### 5.2 `includes/seguridad.php`
Aquí están las funciones que se reutilizan en `login.php`, `sesion.php` y `logout.php`.

| Función / constante | Qué hace |
|---------------------|----------|
| `TIEMPO_INACTIVIDAD` | 15 minutos sin actividad y la sesión se cierra sola. |
| `MAX_INTENTOS` y `TIEMPO_BLOQUEO` | Después de 5 intentos fallidos, el formulario se bloquea 5 minutos. |
| `iniciar_sesion()` | Inicia la sesión (`session_start()`) con la cookie protegida: **HttpOnly** (JavaScript no la puede leer) y **SameSite=Strict** (otros sitios no la pueden usar). |
| `token_csrf()` | Crea un código aleatorio secreto y lo guarda en la sesión. |
| `verificar_csrf()` | Comprueba que el formulario traiga ese mismo código. Así se sabe que el formulario se envió desde nuestra página y no desde otra (**CSRF**). |
| `estado_sesion()` | Revisa la sesión y devuelve `ok`, `requerida` (nadie inició sesión) o `inactividad` (pasaron 15 min sin actividad; la sesión se cierra). |
| `cerrar_sesion()` | Borra los datos de la sesión, la cookie y la sesión. |
| `sin_cache()` | Evita que el navegador guarde las respuestas de PHP en caché. También impide meter la respuesta en un `iframe`. |

### 5.3 `login.html` (diseño)
- Panel izquierdo con el logo y la descripción de MecaGest.
- Panel derecho con el formulario: usuario, contraseña, botón “Entrar”.
- El formulario se envía con `method="post" action="login.php"`.
- Un campo oculto `csrf_token`; `login.js` lo llena con el código que da `sesion.php`.
- Dos cajas de mensaje ocultas (aviso y error) que `login.js` muestra según la URL.

### 5.4 `login.php` (lógica, no tiene HTML)
1. Carga `seguridad.php` e inicia la sesión.
2. Si el usuario **ya inició sesión**, lo manda directo a `registrohorarios.html`.
3. Si alguien abre `login.php` directo (sin enviar el formulario), lo manda a `login.html`.
4. Con el formulario (`POST`) revisa en este orden y, si algo falla, regresa a
   `login.html?error=<código>`:
   1. **Token CSRF** correcto → si no, `error=csrf` (“El formulario caducó”).
   2. **¿Está bloqueado?** → si hubo 5 fallos, `error=bloqueado&min=N`.
   3. **Campos vacíos** → `error=vacios`.
   4. **¿El usuario existe (y está activo) y la contraseña coincide?** Se busca en la tabla
      `usuarios` y se usa `password_verify()`, que compara la contraseña escrita con el hash.
      Si MySQL no responde, regresa con `error=bd`.
      - Si es correcto: `session_regenerate_id(true)` cambia el ID de la sesión (evita el robo
        de sesión), guarda el usuario, su nombre y su **rol** en `$_SESSION` y redirige a
        `registrohorarios.html`.
   5. **Si es incorrecto**: suma un intento fallido y regresa con `error=credenciales`
      (“Usuario o contraseña incorrectos”), siempre el mismo mensaje para no revelar si el usuario existe.

### 5.5 `sesion.php` (lógica, responde JSON)
Las páginas HTML no pueden leer `$_SESSION`, así que le preguntan a este archivo con `fetch()`.
Responde, por ejemplo:

```json
{ "estado": "ok", "usuario": "gerente", "nombre": "Gerente MecaGest", "rol": "gerente",
  "perfil": "Gerente", "apartados": ["citas", "agendar", "herramientas", "cuenta", "ajustes"],
  "csrf": "9f3c..." }
```

Si no hay sesión, `estado` es `requerida` o `inactividad` y no se envía el nombre.

### 5.6 `login.js`
- Pide a `sesion.php` el **token CSRF** y lo pone en el formulario. Si ya hay sesión, pasa
  directo a `registrohorarios.html`.
- Lee `?error=` o `?motivo=` de la URL y muestra el mensaje. Solo acepta códigos conocidos y
  muestra **textos fijos** (con `textContent`); nunca imprime lo que venga en la URL.
- Si hubo un error, vuelve a escribir el usuario que se intentó.
- **Mostrar / Ocultar** la contraseña, aviso de **Bloq Mayús** y evita el doble envío.

> Esto solo mejora la experiencia; la seguridad se revisa en PHP.

### 5.7 `registrohorarios.html` y `sesion.js`
`registrohorarios.html` es la página original en HTML con dos agregados:
1. Una barra arriba con el nombre del usuario y el botón **Cerrar sesión** (formulario a `logout.php`).
2. El script `sesion.js`, que al cargar pregunta a `sesion.php` si hay sesión:
   - **No hay sesión** o expiró → regresa a `login.html?motivo=requerida` (o `inactividad`).
   - **Sí hay sesión** → **quita de la página los apartados que su perfil no tiene**
     (botón del menú y sección), escribe el nombre y el perfil del usuario, pone el token
     CSRF en el botón “Cerrar sesión” y muestra la página.
3. `registroscript.js` espera a `sesion.js` y solo inicia los apartados que quedaron.
   Registro, Herramientas y Mi Cuenta guardan en la base de datos con `fetch()` a
   `registro.php`, `herramientas.php` y `cuenta.php` (con el token CSRF en el encabezado
   `X-CSRF-Token`). Cada uno de esos archivos revisa de nuevo la sesión y el perfil.

Mientras se revisa, la página está oculta (clase `verificando-sesion` en `<html>`, definida en
`sesion.css`), así no se alcanza a ver antes de redirigir. Si se regresa con el botón “atrás”
después de cerrar sesión, `sesion.js` vuelve a revisar y manda al login.

### 5.8 `logout.php` (lógica, no tiene HTML)
1. Solo acepta el formulario del botón “Cerrar sesión” con su token CSRF.
2. Llama a `cerrar_sesion()`.
3. Regresa a `login.html?motivo=salida` (“Cerraste sesión correctamente”).

---

## 6. Medidas de seguridad (resumen)

| Medida | Protege contra |
|--------|----------------|
| Contraseñas con hash (`password_hash` / `password_verify`) | Que se lean las contraseñas si alguien ve la base de datos. |
| Consultas preparadas (PDO) | Inyección SQL. |
| Permisos por perfil revisados en PHP | Que un cliente pida herramientas o registre usuarios desde la consola. |
| Archivos subidos con nombre aleatorio, revisados y fuera del acceso directo | Subir archivos peligrosos o ver archivos de otros usuarios. |
| Token CSRF en login y logout | Formularios enviados desde otras páginas. |
| Mensajes fijos y `textContent` al mostrar datos en el HTML | Inyección de código (XSS). |
| `session_regenerate_id()` al entrar | Robo / fijación de sesión. |
| Cookie HttpOnly y SameSite=Strict | Robo de la cookie con JavaScript y uso desde otros sitios. |
| Bloqueo tras 5 intentos fallidos | Adivinar contraseñas probando muchas veces. |
| Mensaje de error genérico | Averiguar qué usuarios existen. |
| Cierre por inactividad (15 min) | Sesiones olvidadas abiertas. |
| Revisión de sesión al volver con “atrás” | Ver la página después de cerrar sesión. |

> Nota: como `registrohorarios.html` es un archivo HTML, quien la protege es `sesion.js`
> preguntando a `sesion.php`. Los datos sensibles (usuarios, contraseñas, sesión) siempre
> se quedan en el servidor, en PHP.

---

## 7. Pruebas a realizar

| Prueba | Resultado esperado |
|--------|-----------|
| Abrir `registrohorarios.html` sin iniciar sesión | Redirige al login ✅ |
| Contraseña incorrecta | “Usuario o contraseña incorrectos” ✅ |
| Entrar como `admin` / `alain_2007` | Ve los 6 apartados ✅ |
| Entrar como `gerente` / `alain_3007` | Ve todo menos Registro; puede pedir herramientas ✅ |
| Entrar como `cliente` / `alain_5007` | No ve Registro ni Herramientas ✅ |
| Cliente manda la petición a `herramientas.php` desde la consola | 403 “Tu perfil no tiene permiso” ✅ |
| Registrar un usuario que ya existe | “Ese nombre de usuario ya está en uso” ✅ |
| Crear cuenta desde el login y luego entrar con ella | Entra como Cliente ✅ |
| Teléfono con menos o más de 10 dígitos | “Debe tener exactamente 10 dígitos” ✅ |
| Fecha de nacimiento de un menor de edad | No deja avanzar del primer paso ✅ |
| MySQL apagado | “No se pudo conectar con la base de datos” ✅ |
| Registrar un correo que ya existe | “Ese correo ya está registrado” ✅ |
| 5 contraseñas incorrectas y luego borrar cookies | Sigue bloqueado 5 minutos ✅ |
| Contraseña `abcd1234` | Pide mayúscula, minúscula y número ✅ |
| CP `01000` con estado Puebla | “No corresponde al estado de Puebla” ✅ |
| Marcar facturación y enviar sin RFC | Marca los campos en rojo ✅ |
| Recuperar contraseña con datos correctos | Cambia la contraseña y regresa al login ✅ |
| Desactivar una cuenta desde Usuarios | Esa cuenta ya no puede entrar ✅ |
| Pedir más piezas de las que hay en inventario | “Solo quedan N en el inventario” ✅ |
| 5 intentos fallidos | Bloqueo de 5 minutos ✅ |
| Usuario y contraseña correctos | Entra a la página principal ✅ |
| Enviar el formulario sin token CSRF | “El formulario caducó” ✅ |
| Poner `<script>` en la URL | No se ejecuta ✅ |
| Cerrar sesión | Regresa al login ✅ |
