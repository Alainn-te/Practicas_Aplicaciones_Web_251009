<?php
/**
 * MecaGest - Revisión de las solicitudes de cuenta (solo PHP, responde JSON).
 * Permiso: "solicitudes.revisar" (admin).
 *
 *   GET  solicitudes.php -> { ok, solicitudes: [...pendientes], roles: [{clave, nombre}] }
 *   POST solicitudes.php (JSON, header X-CSRF-Token)
 *        { "id": 4, "accion": "aprobar", "rol": "cliente" }  -> crea el usuario con ese perfil
 *        { "id": 4, "accion": "rechazar", "motivo": "..." }
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('solicitudes.revisar');
$pdo = bd();

function solicitudes_pendientes(PDO $pdo): array
{
    $filas = $pdo->query(
        "SELECT s.id, s.titulo, s.nombre, s.apellido_paterno, s.apellido_materno, s.usuario, s.email,
                s.telefono, s.edad, s.ciudad, s.estado, s.creado, u.usuario AS registrado_por
           FROM solicitudes_registro s
      LEFT JOIN usuarios u ON u.id = s.registrado_por_id
          WHERE s.estatus = 'pendiente'
          ORDER BY s.creado"
    )->fetchAll();

    return array_map(fn(array $s): array => [
        'id'             => (int) $s['id'],
        'nombre'         => trim("{$s['nombre']} {$s['apellido_paterno']} " . ($s['apellido_materno'] ?? '')),
        'usuario'        => $s['usuario'],
        'email'          => $s['email'],
        'telefono'       => $s['telefono'],
        'edad'           => (int) $s['edad'],
        'lugar'          => "{$s['ciudad']}, {$s['estado']}",
        'creado'         => $s['creado'],
        'registrado_por' => $s['registrado_por'] ?? 'La misma persona (Crear cuenta)',
    ], $filas);
}

function roles(PDO $pdo): array
{
    return $pdo->query('SELECT clave, nombre FROM roles ORDER BY orden')->fetchAll();
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    responder(200, ['ok' => true, 'solicitudes' => solicitudes_pendientes($pdo), 'roles' => roles($pdo)]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

$datos  = leer_json();
$id     = entero($datos, 'id');
$accion = (string) ($datos['accion'] ?? '');

if (!$id || !in_array($accion, ['aprobar', 'rechazar'], true)) {
    responder(422, ['ok' => false, 'mensaje' => 'Solicitud no válida.']);
}

try {
    $pdo->beginTransaction();

    // FOR UPDATE: si dos administradores la revisan a la vez, solo uno gana.
    $consulta = $pdo->prepare("SELECT * FROM solicitudes_registro WHERE id = ? AND estatus = 'pendiente' FOR UPDATE");
    $consulta->execute([$id]);
    $s = $consulta->fetch();
    if (!$s) {
        $pdo->rollBack();
        responder(409, ['ok' => false, 'mensaje' => 'La solicitud ya fue revisada por alguien más. Se actualizará la lista.']);
    }

    if ($accion === 'aprobar') {
        $rol = (string) ($datos['rol'] ?? '');
        $existeRol = $pdo->prepare('SELECT nombre FROM roles WHERE clave = ?');
        $existeRol->execute([$rol]);
        $perfil = $existeRol->fetchColumn();
        if (!$perfil) {
            $pdo->rollBack();
            responder(422, ['ok' => false, 'mensaje' => 'Elige un perfil válido para el nuevo usuario.']);
        }

        $ocupado = $pdo->prepare('SELECT 1 FROM usuarios WHERE usuario = ?');
        $ocupado->execute([$s['usuario']]);
        if ($ocupado->fetchColumn()) {
            $pdo->rollBack();
            responder(409, ['ok' => false, 'mensaje' => "El usuario \"{$s['usuario']}\" ya existe. Rechaza esta solicitud."]);
        }

        $nombre = trim("{$s['nombre']} {$s['apellido_paterno']} " . ($s['apellido_materno'] ?? ''));
        $pdo->prepare('INSERT INTO usuarios (usuario, nombre, email, rol, password) VALUES (?, ?, ?, ?, ?)')
            ->execute([$s['usuario'], $nombre, $s['email'], $rol, $s['password']]);
        $nuevoId = (int) $pdo->lastInsertId();

        $pdo->prepare(
            "UPDATE solicitudes_registro
                SET estatus = 'aprobada', revisado_por_id = ?, revisado_en = NOW(), usuario_creado_id = ?
              WHERE id = ?"
        )->execute([$sesion['id'], $nuevoId, $id]);
        // Los datos de facturación capturados en el registro pasan al usuario nuevo.
        $pdo->prepare('UPDATE facturacion SET usuario_id = ? WHERE solicitud_id = ?')->execute([$nuevoId, $id]);
        $pdo->commit();

        registrar_bitacora('solicitud_aprobada', "Solicitud #$id: usuario {$s['usuario']} creado como $perfil");
        responder(200, [
            'ok'          => true,
            'mensaje'     => "Solicitud aprobada: \"{$s['usuario']}\" ya puede iniciar sesión como $perfil.",
            'solicitudes' => solicitudes_pendientes($pdo),
        ]);
    }

    // Rechazar.
    $motivo = mb_substr(trim((string) ($datos['motivo'] ?? '')), 0, 255);
    $pdo->prepare(
        "UPDATE solicitudes_registro
            SET estatus = 'rechazada', motivo_rechazo = ?, revisado_por_id = ?, revisado_en = NOW()
          WHERE id = ?"
    )->execute([$motivo !== '' ? $motivo : null, $sesion['id'], $id]);
    $pdo->commit();

    borrar_archivo($s['whatsapp_qr'], 'qr'); // la imagen del QR ya no se necesita
    registrar_bitacora('solicitud_rechazada', "Solicitud #$id ({$s['usuario']})" . ($motivo !== '' ? ": $motivo" : ''));
    responder(200, [
        'ok'          => true,
        'mensaje'     => "Solicitud de \"{$s['usuario']}\" rechazada.",
        'solicitudes' => solicitudes_pendientes($pdo),
    ]);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar la revisión. Inténtalo de nuevo.']);
}
