<?php
/**
 * MecaGest - Funciones de seguridad y de sesión que usan todos los archivos PHP.
 */
require_once __DIR__ . '/conexion.php';

// XAMPP trae la zona horaria de Europa: las fechas de las citas son hora de México.
date_default_timezone_set('America/Mexico_City');

// Tiempo máximo sin actividad antes de cerrar la sesión (15 minutos).
const TIEMPO_INACTIVIDAD = 15 * 60;

// Bloqueo del login (se guarda en la base de datos, no en la cookie):
//   - 5 intentos fallidos desde la misma IP, o
//   - 10 intentos fallidos contra el mismo usuario
// dentro de la ventana de TIEMPO_BLOQUEO.
const MAX_INTENTOS_IP      = 5;
const MAX_INTENTOS_USUARIO = 10;
const TIEMPO_BLOQUEO       = 5 * 60;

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

/** IP de quien hace la petición (para el bloqueo y la bitácora). */
function ip_cliente(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
}

/** Permisos de un perfil, leídos de la tabla rol_permisos. */
function permisos_de_rol(PDO $pdo, string $rol): array
{
    $consulta = $pdo->prepare('SELECT permiso FROM rol_permisos WHERE rol = ? ORDER BY permiso');
    $consulta->execute([$rol]);
    return $consulta->fetchAll(PDO::FETCH_COLUMN);
}

/**
 * Guarda en la sesión los datos del usuario y los permisos de su perfil.
 * $u = fila de la tabla usuarios unida con roles (id, usuario, nombre, rol, perfil).
 */
function cargar_usuario_en_sesion(PDO $pdo, array $u): void
{
    $_SESSION['usuario_id'] = (int) $u['id'];
    $_SESSION['usuario']    = $u['usuario'];
    $_SESSION['nombre']     = $u['nombre'];
    $_SESSION['rol']        = $u['rol'];
    $_SESSION['perfil']     = $u['perfil'];
    $_SESSION['permisos']   = permisos_de_rol($pdo, $u['rol']);
}

/**
 * Vuelve a leer al usuario de la base de datos en cada petición: si un
 * administrador lo desactivó o le cambió el perfil, se aplica de inmediato.
 * Devuelve false si el usuario ya no existe o está desactivado.
 * Si MySQL no responde se conservan los datos que ya tenía la sesión.
 */
function refrescar_usuario(): bool
{
    try {
        $pdo = conexion();
        $consulta = $pdo->prepare(
            'SELECT u.id, u.usuario, u.nombre, u.rol, u.activo, r.nombre AS perfil
               FROM usuarios u JOIN roles r ON r.clave = u.rol
              WHERE u.id = ?'
        );
        $consulta->execute([$_SESSION['usuario_id']]);
        $u = $consulta->fetch();
        if (!$u || !(int) $u['activo']) {
            return false;
        }
        cargar_usuario_en_sesion($pdo, $u);
    } catch (PDOException $e) {
        // Sin base de datos: la sesión sigue con lo que ya tenía.
    }
    return true;
}

/**
 * Revisa la sesión actual y devuelve su estado:
 *   'ok'          -> hay usuario activo (se renueva el tiempo de inactividad)
 *   'requerida'   -> nadie ha iniciado sesión
 *   'inactividad' -> pasó demasiado tiempo sin actividad (la sesión se cierra)
 *   'desactivada' -> un administrador desactivó la cuenta (la sesión se cierra)
 */
function estado_sesion(): string
{
    iniciar_sesion();

    if (empty($_SESSION['usuario_id'])) {
        return 'requerida';
    }

    if (time() - ($_SESSION['ultimo_movimiento'] ?? 0) > TIEMPO_INACTIVIDAD) {
        cerrar_sesion();
        return 'inactividad';
    }

    if (!refrescar_usuario()) {
        cerrar_sesion();
        return 'desactivada';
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

/**
 * Anota una acción en la bitácora. Nunca detiene la página si falla.
 * Si no se indica usuario se usa el de la sesión.
 */
function registrar_bitacora(string $accion, string $detalle = '', ?int $usuarioId = null): void
{
    try {
        conexion()->prepare('INSERT INTO bitacora (usuario_id, accion, detalle, ip) VALUES (?, ?, ?, ?)')
            ->execute([
                $usuarioId ?? ($_SESSION['usuario_id'] ?? null),
                mb_substr($accion, 0, 50),
                mb_substr($detalle, 0, 255),
                ip_cliente(),
            ]);
    } catch (PDOException $e) {
        // La bitácora es informativa: si falla, la acción principal sigue.
    }
}
