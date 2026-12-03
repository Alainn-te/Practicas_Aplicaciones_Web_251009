<?php
/**
 * MecaGest - Funciones de seguridad que usan login.php, logout.php y sesion.php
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
 * Revisa la sesión actual y devuelve su estado:
 *   'ok'          -> hay usuario y sigue activo (se renueva el tiempo de inactividad)
 *   'requerida'   -> nadie ha iniciado sesión
 *   'inactividad' -> pasó demasiado tiempo sin actividad (la sesión se cierra)
 */
function estado_sesion(): string
{
    iniciar_sesion();

    if (empty($_SESSION['usuario'])) {
        return 'requerida';
    }

    if (time() - $_SESSION['ultimo_movimiento'] > TIEMPO_INACTIVIDAD) {
        cerrar_sesion();
        return 'inactividad';
    }

    $_SESSION['ultimo_movimiento'] = time();
    return 'ok';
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
 * Evita que el navegador guarde en caché las respuestas de PHP
 * (así nunca se lee un estado de sesión viejo).
 */
function sin_cache(): void
{
    header('Cache-Control: no-store, no-cache, must-revalidate');
    header('X-Frame-Options: DENY'); // la página no se puede meter dentro de un iframe
}
