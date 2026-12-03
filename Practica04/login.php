<?php
/**
 * MecaGest - Lógica del inicio de sesión (solo PHP, sin HTML).
 *
 * El diseño del login está en login.html; su formulario se envía aquí (POST).
 * Este archivo busca el usuario en la tabla "usuarios" de la base de datos (MySQL de XAMPP) y:
 *   - si son correctos, crea la sesión y envía a registrohorarios.html
 *   - si no, regresa a login.html?error=<código> para que la página muestre el mensaje
 */
require_once __DIR__ . '/includes/seguridad.php';
require_once __DIR__ . '/includes/permisos.php';
require_once __DIR__ . '/includes/conexion.php';

iniciar_sesion();
sin_cache();

/** Redirige a otra página y termina el script. */
function ir_a(string $pagina): void
{
    header('Location: ' . $pagina, true, 303);
    exit;
}

// Si ya inició sesión, lo mandamos directo a la página principal.
if (estado_sesion() === 'ok') {
    ir_a('registrohorarios.html');
}
iniciar_sesion(); // por si estado_sesion() cerró una sesión vieja por inactividad

// Este archivo solo recibe el formulario; si alguien lo abre directo, va al diseño del login.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    ir_a('login.html');
}

$usuario    = trim($_POST['usuario'] ?? '');
$contrasena = $_POST['contrasena'] ?? '';

// Contador de intentos fallidos guardado en la sesión.
$_SESSION['intentos']        = $_SESSION['intentos'] ?? 0;
$_SESSION['bloqueado_hasta'] = $_SESSION['bloqueado_hasta'] ?? 0;

// 1. El formulario no salió de nuestra página (token CSRF incorrecto).
if (!verificar_csrf($_POST['csrf_token'] ?? null)) {
    ir_a('login.html?error=csrf');
}

// 2. Demasiados intentos fallidos: esperar.
if (time() < $_SESSION['bloqueado_hasta']) {
    $minutos = (int) ceil(($_SESSION['bloqueado_hasta'] - time()) / 60);
    ir_a('login.html?error=bloqueado&min=' . $minutos);
}

// 3. Campos vacíos.
if ($usuario === '' || $contrasena === '') {
    ir_a('login.html?error=vacios');
}

// 4. Se busca el usuario en la base de datos (consulta preparada: evita inyección SQL).
try {
    $consulta = conexion()->prepare(
        'SELECT usuario, nombre, rol, password FROM usuarios WHERE usuario = ? AND activo = 1 LIMIT 1'
    );
    $consulta->execute([$usuario]);
    $registro = $consulta->fetch();
} catch (PDOException $e) {
    ir_a('login.html?error=bd');
}

// Si el usuario no existe se compara contra un hash falso, para que la respuesta
// tarde lo mismo y no se pueda adivinar qué usuarios existen.
$hash = $registro['password'] ?? '$2y$10$jvy1gEDgaqj7SGBh48FwGuLdBwMGfQWW4rh98i5TG1PLhfMundoEG';
$valida = password_verify($contrasena, $hash) && $registro && apartados_de($registro['rol']);

// 5. Datos correctos: se crea la sesión con el perfil (rol) del usuario.
if ($valida) {
    session_regenerate_id(true); // nuevo ID de sesión para evitar robo de sesión
    $_SESSION['usuario']           = $registro['usuario'];
    $_SESSION['nombre']            = $registro['nombre'];
    $_SESSION['rol']               = $registro['rol'];
    $_SESSION['ultimo_movimiento'] = time();
    $_SESSION['intentos']          = 0;
    $_SESSION['bloqueado_hasta']   = 0;

    ir_a('registrohorarios.html');
}

// 6. Datos incorrectos: mismo mensaje siempre, para no revelar qué usuarios existen.
$_SESSION['intentos']++;
if ($_SESSION['intentos'] >= MAX_INTENTOS) {
    $_SESSION['bloqueado_hasta'] = time() + TIEMPO_BLOQUEO;
    $_SESSION['intentos'] = 0;
}
ir_a('login.html?error=credenciales');
