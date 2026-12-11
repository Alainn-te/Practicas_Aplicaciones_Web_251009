<?php
/**
 * MecaGest - Herramientas, refacciones e inventario (solo PHP, responde JSON).
 * Pestaña: "apartado.herramientas" (admin y gerente; el cliente recibe 403).
 *
 * Flujo de una solicitud:
 *   solicitada --(admin aprueba: se descuenta del inventario)--> aprobada --(entrega)--> entregada
 *   solicitada --(admin rechaza)--> rechazada
 *
 * Permisos:
 *   herramientas.solicitar (admin, gerente)  herramientas.aprobar (admin)
 *   herramientas.entregar  (admin, gerente)  inventario.ajustar   (admin)
 *
 *   GET  herramientas.php -> { ok, orden: [...], inventario: [...], citas: [...] }
 *   POST herramientas.php (JSON, header X-CSRF-Token)
 *        { "accion": "solicitar", "pieza": "llave_torx", "cantidad": 2, "cita_id": 7 (opcional) }
 *        { "accion": "aprobar" | "rechazar" | "entregar", "id": 5 }
 *        { "accion": "cancelar", "id": 5 }   (pedido equivocado que sigue "solicitada":
 *                                             quien lo pidió o quien puede aprobar)
 *        { "accion": "inventario", "pieza": "llave_torx", "cantidad": 10 }   (agrega existencias)
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('apartado.herramientas');
$pdo = bd();

const CANTIDAD_MAX   = 10;  // por solicitud
const ENTRADA_MAX    = 100; // por ajuste de inventario

/** Botones que puede usar la sesión sobre una solicitud. */
function acciones_herramienta(string $estatus, int $solicitoId = 0): array
{
    $acciones = [];
    if ($estatus === 'solicitada' && puede('herramientas.aprobar')) {
        $acciones = ['aprobar', 'rechazar'];
    }
    // Un pedido equivocado se puede cancelar mientras nadie lo ha revisado.
    if ($estatus === 'solicitada'
        && (puede('herramientas.aprobar') || $solicitoId === (int) ($_SESSION['usuario_id'] ?? 0))) {
        $acciones[] = 'cancelar';
    }
    if ($estatus === 'aprobada' && puede('herramientas.entregar')) {
        $acciones[] = 'entregar';
    }
    return $acciones;
}

/** Solicitudes de la orden de servicio (las más recientes al final). */
function orden_de_servicio(PDO $pdo): array
{
    $filas = $pdo->query(
        'SELECT h.id, h.cantidad, h.estatus, h.cita_id, h.solicitado_por_id, i.pieza, i.categoria, i.unidad, u.usuario AS solicito
           FROM herramientas_solicitadas h
           JOIN inventario i ON i.pieza_clave = h.pieza_clave
           JOIN usuarios u   ON u.id = h.solicitado_por_id
          ORDER BY h.id'
    )->fetchAll();

    return array_map(fn(array $f): array => [
        'id'        => (int) $f['id'],
        'pieza'     => $f['pieza'],
        'categoria' => $f['categoria'],
        'cantidad'  => (int) $f['cantidad'],
        'unidad'    => $f['unidad'],
        'estatus'   => $f['estatus'],
        'solicito'  => $f['solicito'],
        'citaId'    => $f['cita_id'] !== null ? (int) $f['cita_id'] : null,
        'acciones'  => acciones_herramienta($f['estatus'], (int) $f['solicitado_por_id']),
    ], $filas);
}

function inventario(PDO $pdo): array
{
    return array_map(fn(array $i): array => [
        'clave'       => $i['pieza_clave'],
        'pieza'       => $i['pieza'],
        'categoria'   => $i['categoria'],
        'unidad'      => $i['unidad'],
        'existencias' => (int) $i['existencias'],
    ], $pdo->query('SELECT * FROM inventario ORDER BY categoria, pieza')->fetchAll());
}

/** Citas pendientes a las que se puede ligar una solicitud. */
function citas_activas(PDO $pdo): array
{
    $filas = $pdo->query(
        "SELECT c.id, c.fecha_hora, u.nombre, CONCAT(v.marca, ' ', v.modelo) AS vehiculo
           FROM citas c
           JOIN usuarios u ON u.id = c.cliente_id
           LEFT JOIN vehiculos v ON v.id = c.vehiculo_id
          WHERE c.estatus IN ('programada', 'confirmada', 'reprogramada')
          ORDER BY c.fecha_hora"
    )->fetchAll();
    return array_map(fn(array $c): array => [
        'id'    => (int) $c['id'],
        'texto' => "#{$c['id']} · " . date('d/m/Y H:i', strtotime($c['fecha_hora'])) . " · {$c['nombre']}" . ($c['vehiculo'] ? " · {$c['vehiculo']}" : ''),
    ], $filas);
}

function respuesta_completa(PDO $pdo, array $extra = []): array
{
    return array_merge([
        'ok'         => true,
        'orden'      => orden_de_servicio($pdo),
        'inventario' => inventario($pdo),
        'citas'      => citas_activas($pdo),
    ], $extra);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    responder(200, respuesta_completa($pdo));
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

$datos  = leer_json();
$accion = (string) ($datos['accion'] ?? 'solicitar');

/** Pieza del inventario por su clave (o 422). */
function pieza(PDO $pdo, string $clave, bool $bloquear = false): array
{
    $c = $pdo->prepare('SELECT * FROM inventario WHERE pieza_clave = ?' . ($bloquear ? ' FOR UPDATE' : ''));
    $c->execute([$clave]);
    $p = $c->fetch();
    if (!$p) {
        responder(422, ['ok' => false, 'mensaje' => 'Elige una pieza de la lista.']);
    }
    return $p;
}

try {
    switch ($accion) {
        case 'solicitar':
            exigir('herramientas.solicitar');
            $p = pieza($pdo, (string) ($datos['pieza'] ?? ''));
            $cantidad = filter_var($datos['cantidad'] ?? null, FILTER_VALIDATE_INT);
            if ($cantidad === false || $cantidad < 1 || $cantidad > CANTIDAD_MAX) {
                responder(422, ['ok' => false, 'mensaje' => 'Escribe una cantidad entera entre 1 y ' . CANTIDAD_MAX . '.']);
            }
            // Tope: no se puede pedir más de lo que hay en el inventario.
            if ($cantidad > (int) $p['existencias']) {
                responder(422, ['ok' => false, 'mensaje' => (int) $p['existencias'] > 0
                    ? "Solo hay {$p['existencias']} de «{$p['pieza']}» en el inventario."
                    : "Ya no hay existencias de «{$p['pieza']}» en el inventario."]);
            }
            $citaId = entero($datos, 'cita_id') ?: null;
            if ($citaId) {
                $c = $pdo->prepare("SELECT 1 FROM citas WHERE id = ? AND estatus IN ('programada', 'confirmada', 'reprogramada')");
                $c->execute([$citaId]);
                if (!$c->fetchColumn()) {
                    responder(422, ['ok' => false, 'mensaje' => 'La cita elegida ya no está pendiente.']);
                }
            }
            $pdo->prepare('INSERT INTO herramientas_solicitadas (pieza_clave, cantidad, cita_id, solicitado_por_id) VALUES (?, ?, ?, ?)')
                ->execute([$p['pieza_clave'], $cantidad, $citaId, $sesion['id']]);
            registrar_bitacora('herramienta_solicitada', "$cantidad × {$p['pieza']}" . ($citaId ? " (cita #$citaId)" : ''));
            responder(201, respuesta_completa($pdo, [
                'mensaje' => "Solicitud registrada: {$cantidad} × {$p['pieza']}. Queda pendiente de aprobación.",
            ]));

        case 'cancelar':
            // Pedido equivocado: se puede quitar mientras siga "solicitada".
            $id = entero($datos, 'id');
            $c = $pdo->prepare(
                'SELECT h.*, i.pieza FROM herramientas_solicitadas h
                   JOIN inventario i ON i.pieza_clave = h.pieza_clave
                  WHERE h.id = ?'
            );
            $c->execute([$id]);
            $h = $c->fetch();
            if (!$h || $h['estatus'] !== 'solicitada') {
                responder(409, ['ok' => false, 'mensaje' => 'Solo se puede cancelar un pedido que sigue pendiente. Se actualizará la tabla.']);
            }
            if (!puede('herramientas.aprobar') && (int) $h['solicitado_por_id'] !== $sesion['id']) {
                responder(403, ['ok' => false, 'mensaje' => 'Solo puedes cancelar los pedidos que hiciste tú.']);
            }
            $pdo->prepare("DELETE FROM herramientas_solicitadas WHERE id = ? AND estatus = 'solicitada'")->execute([$id]);
            registrar_bitacora('herramienta_cancelada', "Solicitud #$id: {$h['cantidad']} × {$h['pieza']}");
            responder(200, respuesta_completa($pdo, ['mensaje' => "Se canceló el pedido #$id ({$h['cantidad']} × {$h['pieza']})."]));

        case 'aprobar':
        case 'rechazar':
        case 'entregar':
            exigir($accion === 'entregar' ? 'herramientas.entregar' : 'herramientas.aprobar');
            $id = entero($datos, 'id');

            $pdo->beginTransaction();
            $c = $pdo->prepare('SELECT * FROM herramientas_solicitadas WHERE id = ? FOR UPDATE');
            $c->execute([$id]);
            $h = $c->fetch();
            $requiere = $accion === 'entregar' ? 'aprobada' : 'solicitada';
            if (!$h || $h['estatus'] !== $requiere) {
                $pdo->rollBack();
                responder(409, ['ok' => false, 'mensaje' => 'La solicitud cambió mientras tanto. Se actualizará la tabla.']);
            }
            $p = pieza($pdo, $h['pieza_clave'], true);

            if ($accion === 'aprobar') {
                if ((int) $p['existencias'] < (int) $h['cantidad']) {
                    $pdo->rollBack();
                    responder(409, ['ok' => false, 'mensaje' => "No hay suficientes existencias de {$p['pieza']} (hay {$p['existencias']}). Agrega inventario o rechaza la solicitud."]);
                }
                $pdo->prepare('UPDATE inventario SET existencias = existencias - ? WHERE pieza_clave = ?')
                    ->execute([$h['cantidad'], $p['pieza_clave']]);
            }
            $nuevo = ['aprobar' => 'aprobada', 'rechazar' => 'rechazada', 'entregar' => 'entregada'][$accion];
            $pdo->prepare('UPDATE herramientas_solicitadas SET estatus = ?, revisado_por_id = ? WHERE id = ?')
                ->execute([$nuevo, $sesion['id'], $id]);
            $pdo->commit();

            registrar_bitacora('herramienta_' . $nuevo, "Solicitud #$id: {$h['cantidad']} × {$p['pieza']}");
            responder(200, respuesta_completa($pdo, ['mensaje' => "Solicitud #$id $nuevo."]));

        case 'inventario':
            exigir('inventario.ajustar');
            $cantidad = filter_var($datos['cantidad'] ?? null, FILTER_VALIDATE_INT);
            if ($cantidad === false || $cantidad < 1 || $cantidad > ENTRADA_MAX) {
                responder(422, ['ok' => false, 'mensaje' => 'Escribe una cantidad entera entre 1 y ' . ENTRADA_MAX . '.']);
            }
            $p = pieza($pdo, (string) ($datos['pieza'] ?? ''));
            $pdo->prepare('UPDATE inventario SET existencias = existencias + ? WHERE pieza_clave = ?')
                ->execute([$cantidad, $p['pieza_clave']]);
            registrar_bitacora('inventario_entrada', "+$cantidad × {$p['pieza']}");
            responder(200, respuesta_completa($pdo, ['mensaje' => "Se agregaron $cantidad a {$p['pieza']}."]));
    }
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar el cambio. Inténtalo de nuevo.']);
}

responder(422, ['ok' => false, 'mensaje' => 'Acción no válida.']);
