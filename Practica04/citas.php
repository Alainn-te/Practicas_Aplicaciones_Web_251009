<?php
/**
 * MecaGest - Citas (solo PHP, responde JSON).
 *
 * Qué ve y qué hace cada perfil (permisos de la tabla rol_permisos):
 *   - Cliente (citas.agendar_propias, citas.cancelar_propias):
 *       ve SOLO sus citas, agenda para sus vehículos y cancela las suyas
 *       con al menos 2 horas de anticipación.
 *   - Gerente y Admin (citas.ver_todas, citas.gestionar, citas.agendar_para_cliente):
 *       ven todas, agendan a nombre de un cliente y confirman, reprograman,
 *       marcan como atendidas o cancelan cualquier cita.
 *
 * Reglas del taller: lunes a sábado de 08:00 a 18:00, citas de 1 hora que inician
 * en punto o a la media hora (la última a las 17:00), sin empalmes en la misma
 * sucursal y máximo 3 citas activas por cliente.
 *
 *   GET  citas.php?opciones=1             -> { sucursales, vehiculos | clientes, horario }
 *   GET  citas.php[?desde=Y-m-d&hasta=Y-m-d] -> { citas: [...] }
 *   POST citas.php (JSON, header X-CSRF-Token)
 *        { "accion": "crear", "fecha_hora": "2026-12-10T10:00", "sucursal": "Xicotepec, Centro",
 *          "descripcion": "...", "vehiculo_id": 1, "cliente_id": 2 (solo gerente/admin) }
 *        { "accion": "confirmar" | "atender" | "cancelar", "id": 7 }
 *        { "accion": "reprogramar", "id": 7, "fecha_hora": "2026-12-11T12:30" }
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('apartado.citas');
$pdo = bd();

const HORA_APERTURA     = 8;   // 08:00
const HORA_ULTIMA_CITA  = 17;  // 17:00 (la cita termina a las 18:00)
const DURACION_MIN      = 60;  // minutos que dura una cita
const ANTICIPACION_MIN  = 120; // el cliente cancela con al menos 2 horas de anticipación
const MAX_CITAS_ACTIVAS = 3;   // citas futuras no canceladas/atendidas por cliente
const ESTATUS_ACTIVOS   = ['programada', 'confirmada', 'reprogramada'];
const TEXTO_HORARIO     = 'Lunes a sábado de 08:00 a 18:00; citas en punto o a la media hora (la última a las 17:00).';

$gestiona = puede('citas.gestionar');
$verTodas = puede('citas.ver_todas');

/** Convierte "2026-12-10T10:00" en fecha, o null si no es válida. */
function leer_fecha_hora(string $texto): ?DateTimeImmutable
{
    $texto = str_replace(' ', 'T', trim($texto));
    $f = DateTimeImmutable::createFromFormat('!Y-m-d\TH:i', $texto);
    return $f && $f->format('Y-m-d\TH:i') === $texto ? $f : null;
}

/** Revisa horario del taller y que sea a futuro. Devuelve el error o null. */
function error_horario(DateTimeImmutable $f): ?string
{
    if ($f <= new DateTimeImmutable()) {
        return 'La fecha de la cita debe ser a futuro.';
    }
    if ((int) $f->format('N') === 7) {
        return 'El taller no abre los domingos. ' . TEXTO_HORARIO;
    }
    $hora = (int) $f->format('G');
    $min  = (int) $f->format('i');
    if ($hora < HORA_APERTURA || $hora > HORA_ULTIMA_CITA || ($hora === HORA_ULTIMA_CITA && $min > 0) || !in_array($min, [0, 30], true)) {
        return 'Horario no disponible. ' . TEXTO_HORARIO;
    }
    if ($f > new DateTimeImmutable('+6 months')) {
        return 'Solo se pueden agendar citas con un máximo de 6 meses de anticipación.';
    }
    return null;
}

/** ¿Hay otra cita activa que se empalme en la misma sucursal? */
function hay_empalme(PDO $pdo, int $sucursalId, DateTimeImmutable $f, int $excepto = 0): bool
{
    $c = $pdo->prepare(
        "SELECT 1 FROM citas
          WHERE sucursal_id = ? AND id <> ? AND estatus IN ('programada', 'confirmada', 'reprogramada')
            AND fecha_hora > ? AND fecha_hora < ?
          LIMIT 1"
    );
    $c->execute([
        $sucursalId, $excepto,
        $f->modify('-' . DURACION_MIN . ' minutes')->format('Y-m-d H:i:s'),
        $f->modify('+' . DURACION_MIN . ' minutes')->format('Y-m-d H:i:s'),
    ]);
    return (bool) $c->fetchColumn();
}

/** Qué botones puede usar la sesión sobre una cita (la página solo los dibuja). */
function acciones_de(array $c, bool $gestiona, int $yo): array
{
    if (!in_array($c['estatus'], ESTATUS_ACTIVOS, true)) {
        return [];
    }
    if ($gestiona) {
        $acciones = [];
        if ($c['estatus'] !== 'confirmada') {
            $acciones[] = 'confirmar';
        }
        $acciones[] = 'reprogramar';
        if (substr($c['fecha_hora'], 0, 10) <= date('Y-m-d')) {
            $acciones[] = 'atender';
        }
        $acciones[] = 'cancelar';
        return $acciones;
    }
    $limite = (new DateTimeImmutable())->modify('+' . ANTICIPACION_MIN . ' minutes')->format('Y-m-d H:i:s');
    return (int) $c['cliente_id'] === $yo && puede('citas.cancelar_propias') && $c['fecha_hora'] > $limite
        ? ['cancelar'] : [];
}

/** Vehículos activos de un cliente. */
function vehiculos_de(PDO $pdo, int $clienteId): array
{
    $c = $pdo->prepare('SELECT id, marca, modelo, anio, placas FROM vehiculos WHERE usuario_id = ? AND activo = 1 ORDER BY marca, modelo');
    $c->execute([$clienteId]);
    return array_map(fn(array $v): array => [
        'id'    => (int) $v['id'],
        'texto' => "{$v['marca']} {$v['modelo']} {$v['anio']}" . ($v['placas'] ? " ({$v['placas']})" : ''),
    ], $c->fetchAll());
}

/** Lista de citas visibles para la sesión. */
function lista_citas(PDO $pdo, array $sesion, bool $verTodas, bool $gestiona, ?string $desde, ?string $hasta): array
{
    $where = [];
    $params = [];
    if (!$verTodas) {
        $where[] = 'c.cliente_id = ?';
        $params[] = $sesion['id'];
    }
    if ($desde) {
        $where[] = 'c.fecha_hora >= ?';
        $params[] = "$desde 00:00:00";
    }
    if ($hasta) {
        $where[] = 'c.fecha_hora <= ?';
        $params[] = "$hasta 23:59:59";
    }
    $sql = "SELECT c.id, c.cliente_id, c.fecha_hora, c.descripcion, c.estatus,
                   s.nombre AS sucursal, u.nombre AS cliente,
                   CONCAT(v.marca, ' ', v.modelo, ' ', v.anio) AS vehiculo
              FROM citas c
              JOIN sucursales s ON s.id = c.sucursal_id
              JOIN usuarios u   ON u.id = c.cliente_id
              LEFT JOIN vehiculos v ON v.id = c.vehiculo_id"
         . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
         . ' ORDER BY c.fecha_hora';
    $consulta = $pdo->prepare($sql);
    $consulta->execute($params);

    return array_map(fn(array $c): array => [
        'id'          => (int) $c['id'],
        'clienteId'   => (int) $c['cliente_id'],
        'cliente'     => $c['cliente'],
        'vehiculo'    => $c['vehiculo'],
        'sucursal'    => $c['sucursal'],
        'fechaHora'   => $c['fecha_hora'],
        'descripcion' => $c['descripcion'],
        'estatus'     => $c['estatus'],
        'acciones'    => acciones_de($c, $gestiona, $sesion['id']),
    ], $consulta->fetchAll());
}

/* ===================================================================
   GET
   =================================================================== */
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (isset($_GET['opciones'])) {
        $opciones = [
            'ok'         => true,
            'horario'    => TEXTO_HORARIO,
            'sucursales' => $pdo->query('SELECT id, nombre FROM sucursales WHERE activa = 1 ORDER BY id')->fetchAll(),
        ];
        if (puede('citas.agendar_para_cliente')) {
            $clientes = $pdo->query("SELECT id, nombre, usuario FROM usuarios WHERE rol = 'cliente' AND activo = 1 ORDER BY nombre")->fetchAll();
            $opciones['clientes'] = array_map(fn(array $c): array => [
                'id'        => (int) $c['id'],
                'texto'     => "{$c['nombre']} ({$c['usuario']})",
                'vehiculos' => vehiculos_de($pdo, (int) $c['id']),
            ], $clientes);
        } elseif (puede('citas.agendar_propias')) {
            $opciones['vehiculos'] = vehiculos_de($pdo, $sesion['id']);
        }
        responder(200, $opciones);
    }

    $esFecha = fn($v): ?string => is_string($v) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) ? $v : null;
    responder(200, [
        'ok'    => true,
        'citas' => lista_citas($pdo, $sesion, $verTodas, $gestiona, $esFecha($_GET['desde'] ?? null), $esFecha($_GET['hasta'] ?? null)),
    ]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

/* ===================================================================
   POST
   =================================================================== */
$datos  = leer_json();
$accion = (string) ($datos['accion'] ?? '');

/* ---------- Agendar ---------- */
if ($accion === 'crear') {
    exigir('apartado.agendar');

    // ¿Para quién es la cita?
    $clienteId = entero($datos, 'cliente_id');
    if (puede('citas.agendar_para_cliente')) {
        $c = $pdo->prepare("SELECT 1 FROM usuarios WHERE id = ? AND rol = 'cliente' AND activo = 1");
        $c->execute([$clienteId]);
        if (!$clienteId || !$c->fetchColumn()) {
            responder(422, ['ok' => false, 'mensaje' => 'Elige el cliente de la cita.']);
        }
    } else {
        exigir('citas.agendar_propias');
        $clienteId = $sesion['id']; // el cliente nunca puede agendar a nombre de otro
    }

    $errores = [];
    $fecha = leer_fecha_hora((string) ($datos['fecha_hora'] ?? ''));
    if (!$fecha) {
        $errores[] = 'Elige la fecha y la hora de la cita.';
    } elseif ($e = error_horario($fecha)) {
        $errores[] = $e;
    }

    $s = $pdo->prepare('SELECT id FROM sucursales WHERE nombre = ? AND activa = 1');
    $s->execute([trim((string) ($datos['sucursal'] ?? ''))]);
    $sucursalId = (int) $s->fetchColumn();
    if (!$sucursalId) {
        $errores[] = 'Elige una sucursal de la lista.';
    }

    $vehiculoId = entero($datos, 'vehiculo_id');
    $v = $pdo->prepare('SELECT 1 FROM vehiculos WHERE id = ? AND usuario_id = ? AND activo = 1');
    $v->execute([$vehiculoId, $clienteId]);
    if (!$vehiculoId || !$v->fetchColumn()) {
        $errores[] = puede('citas.agendar_para_cliente')
            ? 'Elige un vehículo del cliente (el cliente lo registra en Mi Cuenta).'
            : 'Elige uno de tus vehículos. Si no tienes, regístralo en Mi Cuenta > Mis vehículos.';
    }

    $descripcion = trim(preg_replace('/\s+/u', ' ', (string) ($datos['descripcion'] ?? '')));
    if (mb_strlen($descripcion) < 10 || mb_strlen($descripcion) > 500) {
        $errores[] = 'Describe el motivo de la cita (de 10 a 500 caracteres).';
    }

    if ($errores) {
        responder(422, ['ok' => false, 'mensaje' => "Revisa los datos de la cita:\n\n• " . implode("\n• ", $errores)]);
    }

    try {
        $pdo->beginTransaction();
        // Bloquea la sucursal para que dos personas no ganen el mismo horario a la vez.
        $pdo->prepare('SELECT id FROM sucursales WHERE id = ? FOR UPDATE')->execute([$sucursalId]);

        if (hay_empalme($pdo, $sucursalId, $fecha)) {
            $pdo->rollBack();
            responder(409, ['ok' => false, 'mensaje' => 'Ese horario ya está ocupado en esa sucursal. Elige otra hora (las citas duran 1 hora).']);
        }

        $activas = $pdo->prepare(
            "SELECT COUNT(*) FROM citas WHERE cliente_id = ? AND fecha_hora > NOW()
               AND estatus IN ('programada', 'confirmada', 'reprogramada')"
        );
        $activas->execute([$clienteId]);
        if ((int) $activas->fetchColumn() >= MAX_CITAS_ACTIVAS) {
            $pdo->rollBack();
            responder(409, ['ok' => false, 'mensaje' => 'El cliente ya tiene ' . MAX_CITAS_ACTIVAS . ' citas pendientes. Espera a que se atiendan o cancela alguna.']);
        }

        $pdo->prepare(
            'INSERT INTO citas (cliente_id, vehiculo_id, sucursal_id, fecha_hora, descripcion, creado_por_id)
             VALUES (?, ?, ?, ?, ?, ?)'
        )->execute([$clienteId, $vehiculoId, $sucursalId, $fecha->format('Y-m-d H:i:s'), $descripcion, $sesion['id']]);
        $idCita = (int) $pdo->lastInsertId();
        $pdo->commit();
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar la cita. Inténtalo de nuevo.']);
    }

    registrar_bitacora('cita_creada', "Cita #$idCita para el " . $fecha->format('d/m/Y H:i'));
    responder(201, ['ok' => true, 'mensaje' => '¡Cita solicitada correctamente para el ' . $fecha->format('d/m/Y \a \l\a\s H:i') . '!']);
}

/* ---------- Cambios de estatus ---------- */
if (!in_array($accion, ['confirmar', 'atender', 'cancelar', 'reprogramar'], true)) {
    responder(422, ['ok' => false, 'mensaje' => 'Acción no válida.']);
}

$id = entero($datos, 'id');
$c = $pdo->prepare('SELECT id, cliente_id, sucursal_id, fecha_hora, estatus FROM citas WHERE id = ?');
$c->execute([$id]);
$cita = $c->fetch();

// Un cliente no puede ni saber si existe una cita que no es suya.
if (!$cita || (!$verTodas && (int) $cita['cliente_id'] !== $sesion['id'])) {
    responder(404, ['ok' => false, 'mensaje' => 'La cita no existe.']);
}
if (!in_array($accion, acciones_de($cita, $gestiona, $sesion['id']), true)) {
    $mensaje = !$gestiona && $accion === 'cancelar' && in_array($cita['estatus'], ESTATUS_ACTIVOS, true)
        ? 'Solo puedes cancelar con al menos 2 horas de anticipación. Llama a la sucursal.'
        : 'Esa acción no está disponible para esta cita.';
    responder(422, ['ok' => false, 'mensaje' => $mensaje]);
}

try {
    switch ($accion) {
        case 'confirmar':
            $pdo->prepare("UPDATE citas SET estatus = 'confirmada' WHERE id = ?")->execute([$id]);
            $mensaje = 'Cita confirmada.';
            break;
        case 'atender':
            $pdo->prepare("UPDATE citas SET estatus = 'atendida', atendida_por_id = ? WHERE id = ?")->execute([$sesion['id'], $id]);
            $mensaje = 'Cita marcada como atendida.';
            break;
        case 'cancelar':
            $pdo->prepare("UPDATE citas SET estatus = 'cancelada' WHERE id = ?")->execute([$id]);
            $mensaje = 'Cita cancelada.';
            break;
        case 'reprogramar':
            $fecha = leer_fecha_hora((string) ($datos['fecha_hora'] ?? ''));
            if (!$fecha) {
                responder(422, ['ok' => false, 'mensaje' => 'Escribe la nueva fecha con el formato AAAA-MM-DD HH:MM.']);
            }
            if ($e = error_horario($fecha)) {
                responder(422, ['ok' => false, 'mensaje' => $e]);
            }
            $pdo->beginTransaction();
            $pdo->prepare('SELECT id FROM sucursales WHERE id = ? FOR UPDATE')->execute([$cita['sucursal_id']]);
            if (hay_empalme($pdo, (int) $cita['sucursal_id'], $fecha, $id)) {
                $pdo->rollBack();
                responder(409, ['ok' => false, 'mensaje' => 'Ese horario ya está ocupado en esa sucursal. Elige otra hora.']);
            }
            $pdo->prepare("UPDATE citas SET estatus = 'reprogramada', fecha_hora = ? WHERE id = ?")
                ->execute([$fecha->format('Y-m-d H:i:s'), $id]);
            $pdo->commit();
            $mensaje = 'Cita reprogramada para el ' . $fecha->format('d/m/Y \a \l\a\s H:i') . '.';
            break;
    }
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    responder(500, ['ok' => false, 'mensaje' => 'No se pudo actualizar la cita. Inténtalo de nuevo.']);
}

registrar_bitacora('cita_' . $accion, "Cita #$id");
responder(200, ['ok' => true, 'mensaje' => $mensaje]);
