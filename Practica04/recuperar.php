<?php
/**
 * MecaGest - Recuperar contraseña (solo PHP, responde JSON).
 *
 * XAMPP no envía correos, así que la identidad se confirma con los datos que la persona
 * capturó al registrarse: usuario + correo + fecha de nacimiento. Si coinciden, se guarda
 * la contraseña nueva. Las cuentas creadas directamente en la base de datos (admin,
 * gerente y cliente de prueba) no tienen esos datos: su contraseña se cambia en phpMyAdmin.
 *
 *   POST recuperar.php (FormData, header X-CSRF-Token):
 *        recUsuario, recCorreo, recFecha, recPassword, recConfirmar
 *        -> 200 { ok: true, usuario }
 *        -> 422 { ok: false, mensaje, errores: { <id del campo>: mensaje } }
 *        -> 429 { ok: false, mensaje }   (demasiados intentos)
 */
require_once __DIR__ . '/includes/seguridad.php';
require_once __DIR__ . '/includes/conexion.php';
require_once __DIR__ . '/includes/validaciones.php';
require_once __DIR__ . '/includes/limites.php';

const INTENTOS_RECUPERAR    = 5;   // por usuario
const INTENTOS_RECUPERAR_IP = 15;  // desde una misma IP
const VENTANA_RECUPERAR     = 15 * 60;

iniciar_sesion();
sin_cache();
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

function responder(int $codigo, array $datos): void
{
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}
if (!verificar_csrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
    responder(403, ['ok' => false, 'mensaje' => 'La página caducó. Recárgala e inténtalo de nuevo.']);
}

$usuario   = trim((string) ($_POST['recUsuario'] ?? ''));
$correo    = mb_strtolower(trim((string) ($_POST['recCorreo'] ?? '')));
$fecha     = trim((string) ($_POST['recFecha'] ?? ''));
$nueva     = (string) ($_POST['recPassword'] ?? '');
$confirmar = (string) ($_POST['recConfirmar'] ?? '');

// ---------- Datos completos y contraseña segura ----------
$errores = [];
if ($usuario === '') {
    $errores['recUsuario'] = 'Escribe tu nombre de usuario.';
}
if (!correo_valido($correo)) {
    $errores['recCorreo'] = 'Escribe el correo con el que te registraste.';
}
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $fecha)) {
    $errores['recFecha'] = 'Elige tu fecha de nacimiento.';
}
if (($motivo = error_password($nueva, $usuario)) !== null) {
    $errores['recPassword'] = $motivo;
}
if ($confirmar !== $nueva) {
    $errores['recConfirmar'] = 'Las contraseñas no coinciden.';
}
if ($errores) {
    responder(422, ['ok' => false, 'mensaje' => 'Revisa los datos marcados.', 'errores' => $errores]);
}

try {
    $pdo = conexion();
} catch (PDOException $e) {
    responder(503, ['ok' => false, 'mensaje' => 'No se pudo conectar con la base de datos. Revisa que MySQL esté iniciado en XAMPP.']);
}

// ---------- Límite de intentos (en la base de datos) ----------
$claveUsuario = 'recuperar:u:' . mb_strtolower($usuario);
$claveIp      = 'recuperar:ip:' . ip_cliente();
$espera = max(limite_restante($pdo, $claveUsuario), limite_restante($pdo, $claveIp));
if ($espera > 0) {
    responder(429, ['ok' => false, 'mensaje' => 'Demasiados intentos. Espera ' . (int) ceil($espera / 60) . ' minuto(s) e inténtalo de nuevo.']);
}

// ---------- ¿Los datos coinciden con una cuenta activa? ----------
// (La solicitud de registro aprobada guarda el id del usuario que se creó con ella.)
$consulta = $pdo->prepare(
    'SELECT u.id, u.usuario, u.password
       FROM usuarios u
       JOIN solicitudes_registro s ON s.usuario_creado_id = u.id
      WHERE u.usuario = ? AND s.email = ? AND s.fecha_nacimiento = ? AND u.activo = 1
      LIMIT 1'
);
$consulta->execute([$usuario, $correo, $fecha]);
$cuenta = $consulta->fetch();

if (!$cuenta) {
    // Mismo mensaje siempre: no se revela si el usuario existe.
    $bloqueo = max(
        limite_sumar($pdo, $claveUsuario, INTENTOS_RECUPERAR, VENTANA_RECUPERAR, TIEMPO_BLOQUEO),
        limite_sumar($pdo, $claveIp, INTENTOS_RECUPERAR_IP, VENTANA_RECUPERAR, TIEMPO_BLOQUEO)
    );
    responder(422, ['ok' => false, 'mensaje' => $bloqueo
        ? 'Demasiados intentos. Espera ' . (int) ceil($bloqueo / 60) . ' minuto(s) e inténtalo de nuevo.'
        : 'Los datos no coinciden con ninguna cuenta. Revisa tu usuario, correo y fecha de nacimiento.']);
}

if (password_verify($nueva, $cuenta['password'])) {
    responder(422, ['ok' => false, 'mensaje' => 'Revisa los datos marcados.',
        'errores' => ['recPassword' => 'La contraseña nueva debe ser diferente a la anterior.']]);
}

// ---------- Se guarda la contraseña nueva ----------
$pdo->prepare('UPDATE usuarios SET password = ? WHERE id = ?')
    ->execute([password_hash($nueva, PASSWORD_DEFAULT), $cuenta['id']]);

// Se quitan los bloqueos del login (tabla intentos_login) y de la recuperación para esa cuenta.
limite_limpiar($pdo, $claveUsuario);
$pdo->prepare('DELETE FROM intentos_login WHERE usuario = ?')->execute([$cuenta['usuario']]);
registrar_bitacora('password_recuperado', 'Contraseña cambiada desde «¿Olvidaste tu contraseña?»', (int) $cuenta['id']);

responder(200, ['ok' => true, 'usuario' => $cuenta['usuario']]);
