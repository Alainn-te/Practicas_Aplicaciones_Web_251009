# Manual del Login de MecaGest (Práctica 04)

**Alumno:** Felix Alain Tesillos Torres
**Tecnología:** PHP (sin base de datos)

Este manual explica cómo funciona el inicio de sesión que protege la página principal
`registrohorarios.html`.

---

## 1. ¿Qué se hizo?

- **Todas las páginas siguen en HTML** (`login.html`, `registrohorarios.html`, `index.html`).
- **PHP solo se usa para la funcionalidad del login**: revisar usuario/contraseña, crear y
  cerrar la sesión. Los archivos PHP no tienen diseño (no imprimen HTML).
- Se agregó un botón **Cerrar sesión** en `registrohorarios.html`.
- Los usuarios se guardan en un **archivo PHP** (`includes/usuarios.php`), no en una base de datos.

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
| `login.php` | Lógica | Recibe el formulario y revisa el usuario y la contraseña. |
| `sesion.php` | Lógica | Responde en JSON si hay sesión, el nombre del usuario y el token CSRF. |
| `logout.php` | Lógica | Cierra la sesión. |
| `includes/usuarios.php` | Lógica | Lista de usuarios permitidos con su contraseña cifrada. |
| `includes/seguridad.php` | Lógica | Funciones de seguridad que usan los archivos PHP. |
| `login.js` | Script | Muestra los mensajes, pide el token CSRF, "Mostrar contraseña" y Bloq Mayús. |
| `sesion.js` | Script | Protege `registrohorarios.html`: si no hay sesión, regresa al login. |
| `styless/login.css` | Estilo | Diseño de la pantalla de login. |
| `styless/sesion.css` | Estilo | Barra superior con el usuario y "Cerrar sesión". |

---

## 3. Cómo ejecutarlo

**Con XAMPP:** copia la carpeta `Practica04` en `C:\xampp\htdocs\`, inicia Apache y abre
`http://localhost/Practica04/` (Apache usa el puerto 80, por eso no lleva `:8000`).

En lugar de copiarla, se puede crear un **enlace** para que Apache use la carpeta del
repositorio y los cambios se vean al instante:

```powershell
New-Item -ItemType Junction -Path C:\xampp\htdocs\Practica04 -Target "<ruta del repositorio>\Practica04"
```

**Con PHP instalado:** desde la carpeta `Practica04`:

```powershell
php -S localhost:8000
```

y abre `http://localhost:8000/`.

> Importante: aunque las páginas son `.html`, hay que abrirlas **desde el servidor**
> (`http://localhost/...`), no con doble clic. Si se abren como archivo, el navegador no
> puede hablar con los archivos PHP y el login muestra "No se pudo conectar con el servidor".

---

## 4. Cómo agregar o cambiar un usuario

Las contraseñas no se escriben tal cual en el código; se guarda su **hash** (un cifrado que
no se puede revertir).

1. Genera el hash de la contraseña en la terminal:

   ```powershell
   php -r "echo password_hash('MiContraseña123', PASSWORD_DEFAULT);"
   ```

2. Copia el resultado (empieza con `$2y$`) y agrégalo en `includes/usuarios.php`:

   ```php
   return [
       'admin' => [
           'nombre'   => 'Administrador MecaGest',
           'password' => '$2y$12$....',
       ],
       'jperez' => [
           'nombre'   => 'Juan Pérez',
           'password' => '$2y$12$....',
       ],
   ];
   ```

> La llave (`'admin'`, `'jperez'`) es el nombre de usuario con el que se inicia sesión.

---

## 5. Explicación de cada parte

### 5.1 `includes/usuarios.php`
Devuelve un arreglo (`return [...]`) con los usuarios. Cada usuario tiene:
- `nombre`: el nombre que se muestra en la barra superior.
- `password`: el hash de su contraseña.

Como es un archivo `.php`, si alguien lo abre en el navegador no ve nada: PHP lo ejecuta y
no imprime el contenido.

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
   4. **¿El usuario existe y la contraseña coincide?** Se usa `password_verify()`, que compara
      la contraseña escrita con el hash guardado.
      - Si es correcto: `session_regenerate_id(true)` cambia el ID de la sesión (evita el robo
        de sesión), guarda el usuario y su nombre en `$_SESSION` y redirige a `registrohorarios.html`.
   5. **Si es incorrecto**: suma un intento fallido y regresa con `error=credenciales`
      (“Usuario o contraseña incorrectos”), siempre el mismo mensaje para no revelar si el usuario existe.

### 5.5 `sesion.php` (lógica, responde JSON)
Las páginas HTML no pueden leer `$_SESSION`, así que le preguntan a este archivo con `fetch()`.
Responde, por ejemplo:

```json
{ "estado": "ok", "usuario": "admin", "nombre": "Administrador MecaGest", "csrf": "9f3c..." }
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
   - **Sí hay sesión** → escribe el nombre del usuario, pone el token CSRF en el botón
     “Cerrar sesión” y muestra la página.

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
| Contraseñas con hash (`password_hash` / `password_verify`) | Que se lean las contraseñas si alguien ve el código. |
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
| 5 intentos fallidos | Bloqueo de 5 minutos ✅ |
| Usuario y contraseña correctos | Entra a la página principal ✅ |
| Enviar el formulario sin token CSRF | “El formulario caducó” ✅ |
| Poner `<script>` en la URL | No se ejecuta ✅ |
| Cerrar sesión | Regresa al login ✅ |
