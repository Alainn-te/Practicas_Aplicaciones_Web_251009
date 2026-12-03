<?php
/**
 * MecaGest - Lógica del inicio de sesión (solo PHP, sin HTML).
 *
 * El diseño del login está en login.html; su formulario se envía aquí (POST).
 * Este archivo compara el usuario y la contraseña con includes/usuarios.php y:
 *   - si son correctos, crea la sesión y envía a registrohorarios.html
 *   - si no, regresa a login.html?error=<código> para que la página muestre el mensaje
 */
require_once __DIR__ . '/includes/seguridad.php';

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

$usuarios   = require __DIR__ . '/includes/usuarios.php';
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

// 4. Datos correctos: se crea la sesión.
if (isset($usuarios[$usuario]) && password_verify($contrasena, $usuarios[$usuario]['password'])) {
    session_regenerate_id(true); // nuevo ID de sesión para evitar robo de sesión
    $_SESSION['usuario']           = $usuario;
    $_SESSION['nombre']            = $usuarios[$usuario]['nombre'];
    $_SESSION['ultimo_movimiento'] = time();
    $_SESSION['intentos']          = 0;
    $_SESSION['bloqueado_hasta']   = 0;

    ir_a('registrohorarios.html');
}

// 5. Datos incorrectos: mismo mensaje siempre, para no revelar qué usuarios existen.
$_SESSION['intentos']++;
if ($_SESSION['intentos'] >= MAX_INTENTOS) {
    $_SESSION['bloqueado_hasta'] = time() + TIEMPO_BLOQUEO;
    $_SESSION['intentos'] = 0;
}
ir_a('login.html?error=credenciales');
