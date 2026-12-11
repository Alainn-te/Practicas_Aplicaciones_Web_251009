<?php
/**
 * MecaGest - Panel de usuarios del administrador (solo PHP, responde JSON).
 * Solo el perfil "admin" tiene el apartado "usuarios".
 *
 *   GET  usuarios.php  -> { "ok": true, "usuarios": [ {usuario, nombre, rol, perfil, email, telefono, creado, activo, esYo}, ... ] }
 *   POST usuarios.php  (JSON { "usuario": "analopez", "activo": false }, header X-CSRF-Token)
 *        -> activa o desactiva la cuenta. Una cuenta desactivada ya no puede iniciar sesión.
 *           El administrador no puede desactivar su propia cuenta.
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('usuarios');
$pdo = bd();

function lista_usuarios(PDO $pdo, string $yo): array
{
    $filas = $pdo->query(
        'SELECT u.usuario, u.nombre, u.rol, u.activo, u.creado, s.email, s.telefono
           FROM usuarios u
           LEFT JOIN solicitudes_registro s ON s.usuario = u.usuario
          ORDER BY u.creado DESC, u.id DESC'
    )->fetchAll();

    return array_map(fn(array $f): array => [
        'usuario'  => $f['usuario'],
        'nombre'   => $f['nombre'],
        'rol'      => $f['rol'],
        'perfil'   => nombre_perfil($f['rol']),
        'email'    => $f['email'],
        'telefono' => $f['telefono'],
        'creado'   => date('d/m/Y', strtotime($f['creado'])),
        'activo'   => (bool) $f['activo'],
        'esYo'     => $f['usuario'] === $yo,
    ], $filas);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    responder(200, ['ok' => true, 'usuarios' => lista_usuarios($pdo, $sesion['usuario'])]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

$datos = json_decode(file_get_contents('php://input'), true);
$usuario = is_array($datos) ? (string) ($datos['usuario'] ?? '') : '';
$activo = is_array($datos) && !empty($datos['activo']);

if ($usuario === $sesion['usuario']) {
    responder(422, ['ok' => false, 'mensaje' => 'No puedes desactivar tu propia cuenta.']);
}

$cambio = $pdo->prepare('UPDATE usuarios SET activo = ? WHERE usuario = ?');
$cambio->execute([$activo ? 1 : 0, $usuario]);

$existe = $pdo->prepare('SELECT nombre FROM usuarios WHERE usuario = ?');
$existe->execute([$usuario]);
$nombre = $existe->fetchColumn();
if ($nombre === false) {
    responder(422, ['ok' => false, 'mensaje' => 'Ese usuario no existe.']);
}

responder(200, [
    'ok'       => true,
    'mensaje'  => $activo
        ? "La cuenta de {$nombre} se activó: ya puede iniciar sesión."
        : "La cuenta de {$nombre} se desactivó: ya no podrá iniciar sesión.",
    'usuarios' => lista_usuarios($pdo, $sesion['usuario']),
]);
