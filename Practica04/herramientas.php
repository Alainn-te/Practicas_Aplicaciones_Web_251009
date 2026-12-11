<?php
/**
 * MecaGest - Herramientas, refacciones e inventario (solo PHP, responde JSON).
 * Pestaña: "apartado.herramientas" (admin y gerente; el cliente recibe 403).
 *
 * Dos tipos de pieza (columna inventario.prestable):
 *   - HERRAMIENTA (prestable = 1): se presta y se DEVUELVE; al devolverla regresa al inventario.
 *   - REFACCIÓN   (prestable = 0): se gasta; no regresa.
 *
 * Flujo de una solicitud:
 *   en_espera  --(se desocupan / llegan piezas: se avisa a quien la pidió)--> solicitada
 *   solicitada --(admin aprueba: se descuenta del inventario)--> aprobada --(entrega)--> entregada
 *   entregada  --(solo herramientas: se devuelve, regresa al inventario)--> devuelta
 *   en_espera | solicitada --(admin rechaza)--> rechazada
 *   en_espera | solicitada --(quien la pidió o el admin la cancela)--> se borra
 *
 * Nunca se presta más de lo que hay:
 *   - "libres" = existencias - lo apartado por solicitudes pendientes de aprobar.
 *   - Si se piden más de las libres, el pedido queda "en_espera" (no se rechaza) y se
 *     avisa en cuanto se desocupen (devolución, cancelación, rechazo o entrada al inventario).
 *   - Una herramienta no se puede pedir en mayor cantidad de la que tiene el taller en total.
 *   - Aprobar vuelve a revisar las existencias dentro de una transacción.
 *
 * Permisos:
 *   herramientas.solicitar (admin, gerente)  herramientas.aprobar (admin)
 *   herramientas.entregar  (admin, gerente: entrega y devolución)  inventario.ajustar (admin)
 *
 *   GET  herramientas.php -> { ok, orden: [...], inventario: [...], citas: [...], avisos: [...] }
 *   POST herramientas.php (JSON, header X-CSRF-Token)
 *        { "accion": "solicitar", "pieza": "llave_torx", "cantidad": 2, "cita_id": 7 (opcional) }
 *        { "accion": "aprobar" | "rechazar" | "entregar" | "devolver", "id": 5 }
 *        { "accion": "cancelar", "id": 5 }          (pedido "en_espera" o "solicitada")
 *        { "accion": "inventario", "pieza": "llave_torx", "cantidad": 10 }   (agrega existencias)
 *        { "accion": "avisos_vistos", "ids": [5, 6] }  (la persona ya vio el aviso de "ya hay disponible")
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('apartado.herramientas');
$pdo = bd();

const CANTIDAD_MAX = 10;  // por solicitud
const ENTRADA_MAX  = 100; // por ajuste de inventario

/** Botones que puede usar la sesión sobre una solicitud. */
function acciones_herramienta(array $f): array
{
    $estatus   = $f['estatus'];
    $esMio     = (int) $f['solicitado_por_id'] === (int) ($_SESSION['usuario_id'] ?? 0);
    $aprueba   = puede('herramientas.aprobar');
    $acciones  = [];

    if ($estatus === 'solicitada' && $aprueba) {
        $acciones = ['aprobar', 'rechazar'];
    }
    if ($estatus === 'en_espera' && $aprueba) {
        $acciones[] = 'rechazar';
    }
    // Un pedido equivocado se puede cancelar mientras nadie lo ha aprobado.
    if (in_array($estatus, ['en_espera', 'solicitada'], true) && ($aprueba || $esMio)) {
        $acciones[] = 'cancelar';
    }
    if ($estatus === 'aprobada' && puede('herramientas.entregar')) {
        $acciones[] = 'entregar';
    }
    if ($estatus === 'entregada' && (int) $f['prestable'] && puede('herramientas.entregar')) {
        $acciones[] = 'devolver';
    }
    return $acciones;
}

/** Solicitudes de la orden de servicio (las más recientes al final). */
function orden_de_servicio(PDO $pdo): array
{
    $filas = $pdo->query(
        'SELECT h.id, h.cantidad, h.estatus, h.cita_id, h.solicitado_por_id, h.devuelto_en,
                i.pieza, i.categoria, i.unidad, i.prestable, u.usuario AS solicito
           FROM herramientas_solicitadas h
           JOIN inventario i ON i.pieza_clave = h.pieza_clave
           JOIN usuarios u   ON u.id = h.solicitado_por_id
          ORDER BY h.id'
    )->fetchAll();

    return array_map(fn(array $f): array => [
        'id'         => (int) $f['id'],
        'pieza'      => $f['pieza'],
        'categoria'  => $f['categoria'],
        'cantidad'   => (int) $f['cantidad'],
        'unidad'     => $f['unidad'],
        'prestable'  => (bool) $f['prestable'],
        'estatus'    => $f['estatus'],
        'solicito'   => $f['solicito'],
        'citaId'     => $f['cita_id'] !== null ? (int) $f['cita_id'] : null,
        'devueltoEn' => $f['devuelto_en'],
        'acciones'   => acciones_herramienta($f),
    ], $filas);
}

/**
 * Inventario con lo que está libre, prestado, apartado y en espera de cada pieza.
 *   existencias: en el taller ahora   prestadas: aprobadas/entregadas sin devolver (herramientas)
 *   apartadas:   solicitudes pendientes de aprobar   libres: existencias - apartadas
 *   total:       lo que tiene el taller (herramientas: existencias + prestadas)
 */
function inventario(PDO $pdo): array
{
    $filas = $pdo->query(
        "SELECT i.*,
                COALESCE(SUM(CASE WHEN h.estatus IN ('aprobada', 'entregada') AND i.prestable = 1 THEN h.cantidad END), 0) AS prestadas,
                COALESCE(SUM(CASE WHEN h.estatus = 'solicitada' THEN h.cantidad END), 0) AS apartadas,
                COALESCE(SUM(CASE WHEN h.estatus = 'en_espera'  THEN 1 END), 0)          AS en_espera
           FROM inventario i
           LEFT JOIN herramientas_solicitadas h ON h.pieza_clave = i.pieza_clave
          GROUP BY i.pieza_clave
          ORDER BY i.categoria, i.pieza"
    )->fetchAll();

    return array_map(fn(array $i): array => [
        'clave'       => $i['pieza_clave'],
        'pieza'       => $i['pieza'],
        'categoria'   => $i['categoria'],
        'unidad'      => $i['unidad'],
        'prestable'   => (bool) $i['prestable'],
        'existencias' => (int) $i['existencias'],
        'prestadas'   => (int) $i['prestadas'],
        'apartadas'   => (int) $i['apartadas'],
        'libres'      => max(0, (int) $i['existencias'] - (int) $i['apartadas']),
        'total'       => (int) $i['existencias'] + (int) $i['prestadas'],
        'enEspera'    => (int) $i['en_espera'],
    ], $filas);
}

/** Avisos de "ya hay disponible" que la persona de la sesión no ha visto. */
function mis_avisos(PDO $pdo, int $yo): array
{
    $c = $pdo->prepare(
        'SELECT h.id, h.cantidad, i.pieza, i.unidad
           FROM herramientas_solicitadas h JOIN inventario i ON i.pieza_clave = h.pieza_clave
          WHERE h.solicitado_por_id = ? AND h.aviso_pendiente = 1
          ORDER BY h.id'
    );
    $c->execute([$yo]);
    return array_map(fn(array $a): array => [
        'id'       => (int) $a['id'],
        'pieza'    => $a['pieza'],
        'cantidad' => (int) $a['cantidad'],
        'unidad'   => $a['unidad'],
    ], $c->fetchAll());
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
        'avisos'     => mis_avisos($pdo, (int) $_SESSION['usuario_id']),
    ], $extra);
}

/** Pieza del inventario por su clave (o 422). Con $bloquear se aparta la fila (FOR UPDATE). */
function pieza(PDO $pdo, string $clave, bool $bloquear = false): array
{
    $c = $pdo->prepare('SELECT * FROM inventario WHERE pieza_clave = ?' . ($bloquear ? ' FOR UPDATE' : ''));
    $c->execute([$clave]);
    $p = $c->fetch();
    if (!$p) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        responder(422, ['ok' => false, 'mensaje' => 'Elige una pieza de la lista.']);
    }
    return $p;
}

/** Piezas libres: existencias menos lo apartado por solicitudes pendientes de aprobar. */
function libres(PDO $pdo, array $p): int
{
    $c = $pdo->prepare("SELECT COALESCE(SUM(cantidad), 0) FROM herramientas_solicitadas WHERE pieza_clave = ? AND estatus = 'solicitada'");
    $c->execute([$p['pieza_clave']]);
    return max(0, (int) $p['existencias'] - (int) $c->fetchColumn());
}

/** Herramientas prestadas (aprobadas o entregadas que no se han devuelto). */
function prestadas(PDO $pdo, array $p): int
{
    if (!(int) $p['prestable']) {
        return 0;
    }
    $c = $pdo->prepare("SELECT COALESCE(SUM(cantidad), 0) FROM herramientas_solicitadas WHERE pieza_clave = ? AND estatus IN ('aprobada', 'entregada')");
    $c->execute([$p['pieza_clave']]);
    return (int) $c->fetchColumn();
}

/**
 * Cuando se desocupan piezas, los pedidos "en_espera" que ya alcanzan pasan a "solicitada"
 * (en orden de llegada) y se marca el aviso para quien los pidió.
 * Debe llamarse dentro de la transacción que liberó las piezas. Devuelve los pedidos avisados.
 */
function atender_lista_de_espera(PDO $pdo, string $clave): array
{
    $p = pieza($pdo, $clave, true);
    $libres = libres($pdo, $p);
    $c = $pdo->prepare(
        "SELECT h.id, h.cantidad, u.usuario FROM herramientas_solicitadas h JOIN usuarios u ON u.id = h.solicitado_por_id
          WHERE h.pieza_clave = ? AND h.estatus = 'en_espera' ORDER BY h.id FOR UPDATE"
    );
    $c->execute([$clave]);
    $avisados = [];
    foreach ($c->fetchAll() as $espera) {
        if ((int) $espera['cantidad'] > $libres) {
            continue; // todavía no alcanza para este; se revisa el siguiente
        }
        $pdo->prepare("UPDATE herramientas_solicitadas SET estatus = 'solicitada', aviso_pendiente = 1 WHERE id = ?")
            ->execute([$espera['id']]);
        $libres -= (int) $espera['cantidad'];
        $avisados[] = $espera;
        registrar_bitacora('herramienta_disponible', "Pedido #{$espera['id']} ({$espera['cantidad']} × {$p['pieza']}) salió de espera; se avisó a {$espera['usuario']}");
    }
    return $avisados;
}

/** Texto para decir a quién se avisó. */
function texto_avisados(array $avisados): string
{
    if (!$avisados) {
        return '';
    }
    $nombres = array_unique(array_map(fn(array $a): string => $a['usuario'], $avisados));
    $n = count($avisados);
    return ' ' . ($n === 1 ? '1 pedido en espera pasó' : "$n pedidos en espera pasaron")
        . ' a "Solicitada" y se avisó a: ' . implode(', ', $nombres) . '.';
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    responder(200, respuesta_completa($pdo));
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

$datos  = leer_json();
$accion = (string) ($datos['accion'] ?? 'solicitar');

try {
    switch ($accion) {
        case 'solicitar':
            exigir('herramientas.solicitar');
            $cantidad = filter_var($datos['cantidad'] ?? null, FILTER_VALIDATE_INT);
            if ($cantidad === false || $cantidad < 1 || $cantidad > CANTIDAD_MAX) {
                responder(422, ['ok' => false, 'mensaje' => 'Escribe una cantidad entera entre 1 y ' . CANTIDAD_MAX . '.']);
            }
            $citaId = entero($datos, 'cita_id') ?: null;
            if ($citaId) {
                $c = $pdo->prepare("SELECT 1 FROM citas WHERE id = ? AND estatus IN ('programada', 'confirmada', 'reprogramada')");
                $c->execute([$citaId]);
                if (!$c->fetchColumn()) {
                    responder(422, ['ok' => false, 'mensaje' => 'La cita elegida ya no está pendiente.']);
                }
            }

            $pdo->beginTransaction();
            $p = pieza($pdo, (string) ($datos['pieza'] ?? ''), true);

            // Una herramienta no se puede pedir en mayor cantidad de la que tiene el taller.
            $total = (int) $p['existencias'] + prestadas($pdo, $p);
            if ((int) $p['prestable'] && $cantidad > $total) {
                $pdo->rollBack();
                responder(422, ['ok' => false, 'mensaje' => $total > 0
                    ? "El taller solo tiene {$total} de «{$p['pieza']}» en total."
                    : "El taller no tiene «{$p['pieza']}»."]);
            }

            // Si no alcanzan las libres, el pedido queda en espera (nunca se presta de más).
            $libres = libres($pdo, $p);
            $estatus = $cantidad <= $libres ? 'solicitada' : 'en_espera';
            $pdo->prepare('INSERT INTO herramientas_solicitadas (pieza_clave, cantidad, cita_id, estatus, solicitado_por_id) VALUES (?, ?, ?, ?, ?)')
                ->execute([$p['pieza_clave'], $cantidad, $citaId, $estatus, $sesion['id']]);
            $pdo->commit();

            registrar_bitacora($estatus === 'solicitada' ? 'herramienta_solicitada' : 'herramienta_en_espera',
                "$cantidad × {$p['pieza']}" . ($citaId ? " (cita #$citaId)" : ''));
            responder(201, respuesta_completa($pdo, [
                'enEspera' => $estatus === 'en_espera',
                'mensaje'  => $estatus === 'solicitada'
                    ? "Solicitud registrada: {$cantidad} × {$p['pieza']}. Queda pendiente de aprobación."
                    : "Ahora solo hay {$libres} libre(s) de «{$p['pieza']}». Tu pedido de {$cantidad} quedó EN ESPERA: "
                      . 'te avisaremos en cuanto se desocupen.',
            ]));

        case 'cancelar':
            // Pedido equivocado: se puede quitar mientras siga "en_espera" o "solicitada".
            $id = entero($datos, 'id');
            $pdo->beginTransaction();
            $c = $pdo->prepare(
                'SELECT h.*, i.pieza FROM herramientas_solicitadas h
                   JOIN inventario i ON i.pieza_clave = h.pieza_clave
                  WHERE h.id = ? FOR UPDATE'
            );
            $c->execute([$id]);
            $h = $c->fetch();
            if (!$h || !in_array($h['estatus'], ['en_espera', 'solicitada'], true)) {
                $pdo->rollBack();
                responder(409, ['ok' => false, 'mensaje' => 'Solo se puede cancelar un pedido que no se ha aprobado. Se actualizará la tabla.']);
            }
            if (!puede('herramientas.aprobar') && (int) $h['solicitado_por_id'] !== $sesion['id']) {
                $pdo->rollBack();
                responder(403, ['ok' => false, 'mensaje' => 'Solo puedes cancelar los pedidos que hiciste tú.']);
            }
            $pdo->prepare('DELETE FROM herramientas_solicitadas WHERE id = ?')->execute([$id]);
            // Si estaba apartando piezas, quedan libres para los que esperan.
            $avisados = $h['estatus'] === 'solicitada' ? atender_lista_de_espera($pdo, $h['pieza_clave']) : [];
            $pdo->commit();

            registrar_bitacora('herramienta_cancelada', "Solicitud #$id: {$h['cantidad']} × {$h['pieza']}");
            responder(200, respuesta_completa($pdo, [
                'mensaje' => "Se canceló el pedido #$id ({$h['cantidad']} × {$h['pieza']})." . texto_avisados($avisados),
            ]));

        case 'aprobar':
        case 'rechazar':
        case 'entregar':
        case 'devolver':
            exigir(in_array($accion, ['entregar', 'devolver'], true) ? 'herramientas.entregar' : 'herramientas.aprobar');
            $id = entero($datos, 'id');

            $pdo->beginTransaction();
            $c = $pdo->prepare('SELECT * FROM herramientas_solicitadas WHERE id = ? FOR UPDATE');
            $c->execute([$id]);
            $h = $c->fetch();
            $requiere = [
                'aprobar'  => ['solicitada'],
                'rechazar' => ['solicitada', 'en_espera'],
                'entregar' => ['aprobada'],
                'devolver' => ['entregada'],
            ][$accion];
            if (!$h || !in_array($h['estatus'], $requiere, true)) {
                $pdo->rollBack();
                responder(409, ['ok' => false, 'mensaje' => 'La solicitud cambió mientras tanto. Se actualizará la tabla.']);
            }
            $p = pieza($pdo, $h['pieza_clave'], true);
            $avisados = [];

            if ($accion === 'aprobar') {
                // Se vuelve a revisar dentro de la transacción: nunca se presta más de lo que hay.
                if ((int) $p['existencias'] < (int) $h['cantidad']) {
                    $pdo->rollBack();
                    responder(409, ['ok' => false, 'mensaje' => "No hay suficientes existencias de {$p['pieza']} (hay {$p['existencias']}). Espera a que se devuelvan, agrega inventario o rechaza la solicitud."]);
                }
                $pdo->prepare('UPDATE inventario SET existencias = existencias - ? WHERE pieza_clave = ?')
                    ->execute([$h['cantidad'], $p['pieza_clave']]);
            }
            if ($accion === 'devolver') {
                if (!(int) $p['prestable']) {
                    $pdo->rollBack();
                    responder(422, ['ok' => false, 'mensaje' => "«{$p['pieza']}» es una refacción: se usa en el servicio y no se devuelve."]);
                }
                // La herramienta regresa al inventario.
                $pdo->prepare('UPDATE inventario SET existencias = existencias + ? WHERE pieza_clave = ?')
                    ->execute([$h['cantidad'], $p['pieza_clave']]);
            }

            $nuevo = ['aprobar' => 'aprobada', 'rechazar' => 'rechazada', 'entregar' => 'entregada', 'devolver' => 'devuelta'][$accion];
            $pdo->prepare(
                'UPDATE herramientas_solicitadas
                    SET estatus = ?, revisado_por_id = ?, aviso_pendiente = IF(? = \'rechazada\', 0, aviso_pendiente),
                        devuelto_en = IF(? = \'devuelta\', NOW(), devuelto_en)
                  WHERE id = ?'
            )->execute([$nuevo, $sesion['id'], $nuevo, $nuevo, $id]);

            // Devolver o rechazar una solicitud pendiente desocupa piezas: se atiende la lista de espera.
            if ($accion === 'devolver' || ($accion === 'rechazar' && $h['estatus'] === 'solicitada')) {
                $avisados = atender_lista_de_espera($pdo, $h['pieza_clave']);
            }
            $pdo->commit();

            registrar_bitacora('herramienta_' . $nuevo, "Solicitud #$id: {$h['cantidad']} × {$p['pieza']}");
            $textos = [
                'aprobada'  => "Solicitud #$id aprobada: se apartaron {$h['cantidad']} × {$p['pieza']} del inventario.",
                'rechazada' => "Solicitud #$id rechazada.",
                'entregada' => "Solicitud #$id entregada." . ((int) $p['prestable'] ? ' Cuando la regresen, márcala como devuelta.' : ''),
                'devuelta'  => "Se devolvieron {$h['cantidad']} × {$p['pieza']}: ya están otra vez en el inventario.",
            ];
            responder(200, respuesta_completa($pdo, ['mensaje' => $textos[$nuevo] . texto_avisados($avisados)]));

        case 'inventario':
            exigir('inventario.ajustar');
            $cantidad = filter_var($datos['cantidad'] ?? null, FILTER_VALIDATE_INT);
            if ($cantidad === false || $cantidad < 1 || $cantidad > ENTRADA_MAX) {
                responder(422, ['ok' => false, 'mensaje' => 'Escribe una cantidad entera entre 1 y ' . ENTRADA_MAX . '.']);
            }
            $pdo->beginTransaction();
            $p = pieza($pdo, (string) ($datos['pieza'] ?? ''), true);
            $pdo->prepare('UPDATE inventario SET existencias = existencias + ? WHERE pieza_clave = ?')
                ->execute([$cantidad, $p['pieza_clave']]);
            $avisados = atender_lista_de_espera($pdo, $p['pieza_clave']);
            $pdo->commit();
            registrar_bitacora('inventario_entrada', "+$cantidad × {$p['pieza']}");
            responder(200, respuesta_completa($pdo, ['mensaje' => "Se agregaron $cantidad a {$p['pieza']}." . texto_avisados($avisados)]));

        case 'avisos_vistos':
            $ids = array_values(array_filter(array_map('intval', (array) ($datos['ids'] ?? [])), fn(int $n): bool => $n > 0));
            if ($ids) {
                $marcas = implode(', ', array_fill(0, count($ids), '?'));
                $pdo->prepare("UPDATE herramientas_solicitadas SET aviso_pendiente = 0 WHERE solicitado_por_id = ? AND id IN ($marcas)")
                    ->execute(array_merge([$sesion['id']], $ids));
            }
            responder(200, ['ok' => true, 'avisos' => mis_avisos($pdo, $sesion['id'])]);
    }
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar el cambio. Inténtalo de nuevo.']);
}

responder(422, ['ok' => false, 'mensaje' => 'Acción no válida.']);
