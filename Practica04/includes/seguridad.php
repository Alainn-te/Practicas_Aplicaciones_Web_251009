<?php
/**
 * MecaGest - Funciones de seguridad que usan login.php, logout.php y registrohorarios.php
 */

// Tiempo máximo sin actividad antes de cerrar la sesión (15 minutos).
const TIEMPO_INACTIVIDAD = 15 * 60;

// Intentos fallidos permitidos antes de bloquear el formulario, y tiempo de bloqueo.
const MAX_INTENTOS = 5;
const TIEMPO_BLOQUEO = 5 * 60;

/**
 * Inicia la sesión con una cookie protegida.
 */
function iniciar_sesion(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    session_set_cookie_params([
        'lifetime' => 0,         // la cookie se borra al cerrar el navegador
        'path'     => '/',
        'httponly' => true,      // JavaScript no puede leer la cookie
        'samesite' => 'Strict',  // la cookie no se envía desde otros sitios
    ]);
    session_start();
}

/**
 * Escapa el texto antes de mostrarlo en el HTML (evita XSS).
 */
function e(?string $texto): string
{
    return htmlspecialchars($texto ?? '', ENT_QUOTES, 'UTF-8');
}

/**
 * Devuelve el token CSRF de la sesión (lo crea si no existe).
 * Sirve para comprobar que el formulario se envió desde nuestra propia página.
 */
function token_csrf(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function verificar_csrf($token): bool
{
    return is_string($token)
        && !empty($_SESSION['csrf_token'])
        && hash_equals($_SESSION['csrf_token'], $token);
}

/**
 * Se llama al inicio de cada página privada.
 * Si no hay sesión, o pasó demasiado tiempo sin actividad, regresa al login.
 */
function requerir_login(): void
{
    iniciar_sesion();

    if (empty($_SESSION['usuario'])) {
        header('Location: login.php?motivo=requerida');
        exit;
    }

    if (time() - $_SESSION['ultimo_movimiento'] > TIEMPO_INACTIVIDAD) {
        cerrar_sesion();
        header('Location: login.php?motivo=inactividad');
        exit;
    }

    $_SESSION['ultimo_movimiento'] = time();
}

/**
 * Borra los datos de la sesión, su cookie y la sesión misma.
 */
function cerrar_sesion(): void
{
    $_SESSION = [];
    setcookie(session_name(), '', time() - 3600, '/');
    session_destroy();
}

/**
 * Evita que el navegador guarde las páginas privadas en caché
 * (así el botón "atrás" no muestra la página después de cerrar sesión).
 */
function sin_cache(): void
{
    header('Cache-Control: no-store, no-cache, must-revalidate');
    header('X-Frame-Options: DENY'); // la página no se puede meter dentro de un iframe
}
