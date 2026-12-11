<?php
/**
 * MecaGest - Administración de usuarios (solo PHP, responde JSON).
 * Permiso: "usuarios.administrar" (admin).
 *
 *   GET  usuarios.php -> { ok, usuarios: [...], roles: [{clave, nombre}] }
 *   POST usuarios.php (JSON, header X-CSRF-Token)
 *        { "accion": "rol",      "id": 5, "rol": "gerente" }
 *        { "accion": "activo",   "id": 5, "activo": false }
 *        { "accion": "password", "id": 5, "password": "NuevaClave123" }
 *
 * Reglas: nadie puede quitarse a sí mismo el perfil de administrador ni
 * desactivarse, y siempre debe quedar al menos un administrador activo.
 * Los cambios se aplican de inmediato (seguridad.php relee al usuario en cada petición).
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('usuarios.administrar');
$pdo = bd();

function lista_usuarios(PDO $pdo, int $yo): array
{
    $filas = $pdo->query(
        'SELECT u.id, u.usuario, u.nombre, u.email, u.rol, r.nombre AS perfil, u.activo, u.creado
           FROM usuarios u JOIN roles r ON r.clave = u.rol
          ORDER BY r.orden, u.usuario'
    )->fetchAll();

    return array_map(fn(array $u): array => [
        'id'      => (int) $u['id'],
        'usuario' => $u['usuario'],
        'nombre'  => $u['nombre'],
        'email'   => $u['email'],
        'rol'     => $u['rol'],
        'perfil'  => $u['perfil'],
        'activo'  => (bool) $u['activo'],
        'creado'  => $u['creado'],
        'soyYo'   => (int) $u['id'] === $yo,
    ], $filas);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    responder(200, [
        'ok'       => true,
        'usuarios' => lista_usuarios($pdo, $sesion['id']),
        'roles'    => $pdo->query('SELECT clave, nombre FROM roles ORDER BY orden')->fetchAll(),
    ]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

$datos  = leer_json();
$id     = entero($datos, 'id');
$accion = (string) ($datos['accion'] ?? '');

$consulta = $pdo->prepare('SELECT id, usuario, rol, activo FROM usuarios WHERE id = ?');
$consulta->execute([$id]);
$objetivo = $consulta->fetch();
if (!$objetivo) {
    responder(404, ['ok' => false, 'mensaje' => 'El usuario no existe.']);
}
$esYo = (int) $objetivo['id'] === $sesion['id'];

/** ¿Quedaría al menos un administrador activo sin contar a este usuario? */
$hayOtroAdmin = function () use ($pdo, $objetivo): bool {
    $c = $pdo->prepare("SELECT COUNT(*) FROM usuarios WHERE rol = 'admin' AND activo = 1 AND id <> ?");
    $c->execute([$objetivo['id']]);
    return (int) $c->fetchColumn() > 0;
};
$quitaAdmin = $objetivo['rol'] === 'admin' && (int) $objetivo['activo'];

try {
    switch ($accion) {
        case 'rol':
            $rol = (string) ($datos['rol'] ?? '');
            $existe = $pdo->prepare('SELECT nombre FROM roles WHERE clave = ?');
            $existe->execute([$rol]);
            $perfil = $existe->fetchColumn();
            if (!$perfil) {
                responder(422, ['ok' => false, 'mensaje' => 'Elige un perfil válido.']);
            }
            if ($esYo) {
                responder(422, ['ok' => false, 'mensaje' => 'No puedes cambiar tu propio perfil.']);
            }
            if ($rol !== 'admin' && $quitaAdmin && !$hayOtroAdmin()) {
                responder(422, ['ok' => false, 'mensaje' => 'Debe quedar al menos un administrador activo.']);
            }
            $pdo->prepare('UPDATE usuarios SET rol = ? WHERE id = ?')->execute([$rol, $id]);
            registrar_bitacora('usuario_perfil', "{$objetivo['usuario']}: {$objetivo['rol']} -> $rol");
            $mensaje = "Ahora \"{$objetivo['usuario']}\" tiene el perfil $perfil.";
            break;

        case 'activo':
            $activo = filter_var($datos['activo'] ?? null, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
            if ($activo === null) {
                responder(422, ['ok' => false, 'mensaje' => 'Valor no válido.']);
            }
            if ($esYo && !$activo) {
                responder(422, ['ok' => false, 'mensaje' => 'No puedes desactivar tu propia cuenta.']);
            }
            if (!$activo && $quitaAdmin && !$hayOtroAdmin()) {
                responder(422, ['ok' => false, 'mensaje' => 'Debe quedar al menos un administrador activo.']);
            }
            $pdo->prepare('UPDATE usuarios SET activo = ? WHERE id = ?')->execute([$activo ? 1 : 0, $id]);
            registrar_bitacora($activo ? 'usuario_activado' : 'usuario_desactivado', $objetivo['usuario']);
            $mensaje = $activo
                ? "La cuenta \"{$objetivo['usuario']}\" está activa."
                : "La cuenta \"{$objetivo['usuario']}\" se desactivó: su sesión se cerrará en su próxima acción.";
            break;

        case 'password':
            $password = (string) ($datos['password'] ?? '');
            if ($error = error_password($password, $objetivo['usuario'])) {
                responder(422, ['ok' => false, 'mensaje' => $error]);
            }
            $pdo->prepare('UPDATE usuarios SET password = ? WHERE id = ?')
                ->execute([password_hash($password, PASSWORD_DEFAULT), $id]);
            // Si estaba bloqueado por intentos fallidos, se le desbloquea.
            $pdo->prepare('DELETE FROM intentos_login WHERE usuario = ?')->execute([$objetivo['usuario']]);
            registrar_bitacora('usuario_password', "Contraseña restablecida para {$objetivo['usuario']}");
            $mensaje = "Se restableció la contraseña de \"{$objetivo['usuario']}\". Compártela con esa persona de forma segura.";
            break;

        default:
            responder(422, ['ok' => false, 'mensaje' => 'Acción no válida.']);
    }
} catch (PDOException $e) {
    responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar el cambio. Inténtalo de nuevo.']);
}

responder(200, ['ok' => true, 'mensaje' => $mensaje, 'usuarios' => lista_usuarios($pdo, $sesion['id'])]);
