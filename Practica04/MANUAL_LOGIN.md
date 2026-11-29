# Manual del Login de MecaGest (Práctica 04)

**Alumno:** Felix Alain Tesillos Torres
**Tecnología:** PHP (sin base de datos)

Este manual explica cómo funciona el inicio de sesión que protege la página principal
`registrohorarios.php`.

---

## 1. ¿Qué se hizo?

- Se creó una pantalla de **login en PHP** (`login.php`).
- La página principal `registrohorarios.html` se cambió a **`registrohorarios.php`** para que
  solo se pueda ver si el usuario inició sesión.
- Se agregó un botón **Cerrar sesión** (`logout.php`).
- Los usuarios se guardan en un **archivo PHP** (`includes/usuarios.php`), no en una base de datos.

**Flujo**

```
index.php ──► login.php ──(usuario y contraseña correctos)──► registrohorarios.php
                  ▲                                                  │
                  └──────── logout.php ◄── botón "Cerrar sesión" ────┘
```

---

## 2. Archivos

| Archivo | Para qué sirve |
|---------|----------------|
| `index.php` | Redirige al login cuando se abre la carpeta. |
| `login.php` | Muestra el formulario y revisa el usuario y la contraseña. |
| `logout.php` | Cierra la sesión. |
| `registrohorarios.php` | Página principal; solo se ve con sesión iniciada. |
| `includes/usuarios.php` | Lista de usuarios permitidos con su contraseña cifrada. |
| `includes/seguridad.php` | Funciones de seguridad que usan las demás páginas. |
| `login.js` | Botón "Mostrar contraseña" y aviso de Bloq Mayús. |
| `styless/login.css` | Diseño de la pantalla de login. |
| `styless/sesion.css` | Diseño de la barra superior con el usuario y "Cerrar sesión". |

---

## 3. Cómo ejecutarlo

**Con XAMPP:** copia la carpeta `Practica04` en `C:\xampp\htdocs\`, inicia Apache y abre
`http://localhost/Practica04/`.

**Con PHP instalado:** desde la carpeta `Practica04`:

```powershell
php -S localhost:8000
```

y abre `http://localhost:8000/`.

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
Aquí están las funciones que se reutilizan en todas las páginas.

| Función / constante | Qué hace |
|---------------------|----------|
| `TIEMPO_INACTIVIDAD` | 15 minutos sin actividad y la sesión se cierra sola. |
| `MAX_INTENTOS` y `TIEMPO_BLOQUEO` | Después de 5 intentos fallidos, el formulario se bloquea 5 minutos. |
| `iniciar_sesion()` | Inicia la sesión (`session_start()`) con la cookie protegida: **HttpOnly** (JavaScript no la puede leer) y **SameSite=Strict** (otros sitios no la pueden usar). |
| `e()` | Usa `htmlspecialchars()` para mostrar texto de forma segura y evitar que alguien inyecte código HTML o JavaScript (**XSS**). |
| `token_csrf()` | Crea un código aleatorio secreto y lo guarda en la sesión. |
| `verificar_csrf()` | Comprueba que el formulario traiga ese mismo código. Así se sabe que el formulario se envió desde nuestra página y no desde otra (**CSRF**). |
| `requerir_login()` | Se pone al inicio de las páginas privadas. Si no hay sesión, o pasaron 15 min sin actividad, manda al login. |
| `cerrar_sesion()` | Borra los datos de la sesión, la cookie y la sesión. |
| `sin_cache()` | Evita que el navegador guarde la página: después de cerrar sesión, el botón "atrás" no la muestra. También impide meter la página en un `iframe`. |

### 5.3 `login.php`
**Parte PHP (arriba del archivo):**

1. Carga `seguridad.php` e inicia la sesión.
2. Si el usuario **ya inició sesión**, lo manda directo a `registrohorarios.php`.
3. Carga la lista de usuarios de `includes/usuarios.php`.
4. Si en la URL viene `?motivo=`, muestra un aviso. Solo se aceptan 3 valores conocidos
   (`requerida`, `inactividad`, `salida`); nunca se imprime lo que venga en la URL.
5. Cuando se envía el formulario (`POST`) revisa en este orden:
   1. **Token CSRF** correcto → si no, “El formulario caducó”.
   2. **¿Está bloqueado?** → si hubo 5 fallos, pide esperar.
   3. **Campos vacíos** → pide llenarlos.
   4. **¿El usuario existe y la contraseña coincide?** Se usa `password_verify()`, que compara
      la contraseña escrita con el hash guardado.
      - Si es correcto: `session_regenerate_id(true)` cambia el ID de la sesión (evita el robo
        de sesión), guarda el usuario y su nombre en `$_SESSION` y redirige a `registrohorarios.php`.
   5. **Si es incorrecto**: suma un intento fallido y muestra siempre el mismo mensaje,
      “Usuario o contraseña incorrectos”, para no revelar si el usuario existe.

**Parte HTML (abajo del archivo):**
- Panel izquierdo con el logo y la descripción de MecaGest.
- Panel derecho con el formulario: usuario, contraseña, botón “Entrar”.
- Un campo oculto `csrf_token` con el código de seguridad.
- Los mensajes de error y aviso se imprimen con `e()`.

### 5.4 `login.js`
- **Mostrar / Ocultar** la contraseña.
- Aviso cuando **Bloq Mayús** está activado.
- Desactiva el botón al enviar para no mandar el formulario dos veces.

> Esto solo mejora la experiencia; la seguridad se revisa en PHP.

### 5.5 `registrohorarios.php`
Es el mismo contenido que tenía `registrohorarios.html`, con dos cambios:
1. Al inicio llama a `requerir_login()`: si no hay sesión, no se muestra nada y se va al login.
2. Arriba de la página se agregó una barra con el nombre del usuario y el botón
   **Cerrar sesión**.

Se cambió de `.html` a `.php` porque un archivo HTML no puede revisar la sesión; si se
quedara como `.html`, cualquiera podría abrirlo sin iniciar sesión.

### 5.6 `logout.php`
1. Solo acepta el formulario del botón “Cerrar sesión” con su token CSRF.
2. Llama a `cerrar_sesion()`.
3. Regresa al login con el mensaje “Cerraste sesión correctamente”.

---

## 6. Medidas de seguridad (resumen)

| Medida | Protege contra |
|--------|----------------|
| Contraseñas con hash (`password_hash` / `password_verify`) | Que se lean las contraseñas si alguien ve el código. |
| Token CSRF en login y logout | Formularios enviados desde otras páginas. |
| `htmlspecialchars()` en todo lo que se imprime | Inyección de código (XSS). |
| `session_regenerate_id()` al entrar | Robo / fijación de sesión. |
| Cookie HttpOnly y SameSite=Strict | Robo de la cookie con JavaScript y uso desde otros sitios. |
| Bloqueo tras 5 intentos fallidos | Adivinar contraseñas probando muchas veces. |
| Mensaje de error genérico | Averiguar qué usuarios existen. |
| Cierre por inactividad (15 min) | Sesiones olvidadas abiertas. |
| Páginas sin caché | Ver la página con “atrás” después de cerrar sesión. |

---

## 7. Pruebas realizadas

| Prueba | Resultado |
|--------|-----------|
| Abrir `registrohorarios.php` sin iniciar sesión | Redirige al login ✅ |
| Contraseña incorrecta | “Usuario o contraseña incorrectos” ✅ |
| 5 intentos fallidos | Bloqueo de 5 minutos ✅ |
| Usuario y contraseña correctos | Entra a la página principal ✅ |
| Enviar el formulario sin token CSRF | “El formulario caducó” ✅ |
| Poner `<script>` en la URL | No se ejecuta ✅ |
| Cerrar sesión | Regresa al login ✅ |
