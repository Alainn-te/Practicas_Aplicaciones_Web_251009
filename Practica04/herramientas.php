<?php
/**
 * MecaGest - Solicitud de herramientas y refacciones (solo PHP, responde JSON).
 * Solo los perfiles "admin" y "gerente" tienen el apartado "herramientas";
 * si un cliente lo intenta (aunque sea desde la consola del navegador) recibe 403.
 *
 *   GET  herramientas.php  -> { "ok": true, "orden": [...], "inventario": { clave: {existencia, solicitado, disponible} } }
 *   POST herramientas.php  (JSON, header X-CSRF-Token)
 *        { "pieza": "llave_torx", "cantidad": 2 }               -> 201 agrega la pieza a la orden
 *        { "accion": "eliminar", "pieza": "llave_torx" }        -> 200 quita esa pieza de la orden
 *
 * Cada pieza tiene una existencia en el inventario (INVENTARIO): no se puede pedir
 * más de lo que queda disponible.
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('herramientas');

const CANTIDAD_MAX = 10;

// Catálogo permitido: la clave es el value de cada <option> del HTML.
// [nombre, categoría, unidad]
const CATALOGO = [
    'Bujía'               => ['Bujía',                    'Refacción de motor',        'Pieza'],
    'filtro_aceite'       => ['Filtro de aceite',         'Refacción de motor',        'Pieza'],
    'banda_distribucion'  => ['Banda de distribución',    'Refacción de motor',        'Pieza'],
    'disco_embrague'      => ['Disco de embrague',        'Refacción de transmisión',  'Pieza'],
    'junta_homocinetica'  => ['Junta homocinética',       'Refacción de transmisión',  'Pieza'],
    'semieje'             => ['Semieje de transmisión',   'Refacción de transmisión',  'Pieza'],
    'amortiguador'        => ['Amortiguador',             'Refacción de suspensión',   'Pieza'],
    'rotula'              => ['Rótula de suspensión',     'Refacción de suspensión',   'Pieza'],
    'llave_combinada'     => ['Llave combinada',          'Herramienta manual',        'Pieza'],
    'llave_torx'          => ['Llave Torx',               'Herramienta manual',        'Juego'],
    'llave_dinamometrica' => ['Llave dinamométrica',      'Herramienta especializada', 'Pieza'],
    'extractor_poleas'    => ['Extractor de poleas',      'Herramienta especializada', 'Juego'],
    'compresor_resortes'  => ['Compresor de resortes',    'Herramienta especializada', 'Pieza'],
    'scanner_obd2'        => ['Escáner automotriz OBD-II', 'Herramienta especializada', 'Pieza'],
];

// Existencia de cada pieza en el inventario del taller (tope total que se puede pedir).
const INVENTARIO = [
    'Bujía' => 40, 'filtro_aceite' => 25, 'banda_distribucion' => 10,
    'disco_embrague' => 8, 'junta_homocinetica' => 8, 'semieje' => 6,
    'amortiguador' => 12, 'rotula' => 12,
    'llave_combinada' => 20, 'llave_torx' => 10, 'llave_dinamometrica' => 6,
    'extractor_poleas' => 4, 'compresor_resortes' => 4, 'scanner_obd2' => 5,
];

/** Cuánto se ha pedido de cada pieza y cuánto queda disponible. */
function inventario(PDO $pdo): array
{
    $pedido = $pdo->query('SELECT pieza_clave, SUM(cantidad) FROM herramientas_solicitadas GROUP BY pieza_clave')
                  ->fetchAll(PDO::FETCH_KEY_PAIR);
    $resultado = [];
    foreach (INVENTARIO as $clave => $existencia) {
        $solicitado = (int) ($pedido[$clave] ?? 0);
        $resultado[$clave] = [
            'existencia' => $existencia,
            'solicitado' => $solicitado,
            'disponible' => max(0, $existencia - $solicitado),
        ];
    }
    return $resultado;
}

/** Orden de servicio: las piezas iguales se suman en una sola fila. */
function orden_de_servicio(PDO $pdo): array
{
    $filas = $pdo->query(
        'SELECT pieza_clave, MIN(pieza) AS pieza, MIN(categoria) AS categoria,
                SUM(cantidad) AS cantidad, MIN(unidad) AS unidad, MIN(id) AS primero
           FROM herramientas_solicitadas
          GROUP BY pieza_clave
          ORDER BY primero'
    )->fetchAll();

    return array_map(fn(array $f): array => [
        'clave'     => $f['pieza_clave'],
        'pieza'     => $f['pieza'],
        'categoria' => $f['categoria'],
        'cantidad'  => (int) $f['cantidad'],
        'unidad'    => $f['unidad'],
    ], $filas);
}

$pdo = bd();

/** Respuesta con la orden y el inventario actualizados. */
function respuesta(PDO $pdo, int $codigo, array $extra = []): void
{
    responder($codigo, array_merge(['ok' => true, 'orden' => orden_de_servicio($pdo), 'inventario' => inventario($pdo)], $extra));
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    respuesta($pdo, 200);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

$datos = json_decode(file_get_contents('php://input'), true);
$clave = is_array($datos) ? (string) ($datos['pieza'] ?? '') : '';

// ---------- Eliminar una pieza de la orden (pedido equivocado) ----------
if (is_array($datos) && ($datos['accion'] ?? '') === 'eliminar') {
    if (!isset(CATALOGO[$clave])) {
        responder(422, ['ok' => false, 'mensaje' => 'Esa pieza no está en la orden de servicio.']);
    }
    $borrar = $pdo->prepare('DELETE FROM herramientas_solicitadas WHERE pieza_clave = ?');
    $borrar->execute([$clave]);
    if ($borrar->rowCount() === 0) {
        responder(422, ['ok' => false, 'mensaje' => 'Esa pieza no está en la orden de servicio.']);
    }
    respuesta($pdo, 200, ['mensaje' => 'Se quitó «' . CATALOGO[$clave][0] . '» de la orden de servicio.']);
}
$cantidad = is_array($datos) ? filter_var($datos['cantidad'] ?? null, FILTER_VALIDATE_INT) : false;

if (!isset(CATALOGO[$clave])) {
    responder(422, ['ok' => false, 'mensaje' => 'Elige una pieza de la lista.']);
}
if ($cantidad === false || $cantidad < 1 || $cantidad > CANTIDAD_MAX) {
    responder(422, ['ok' => false, 'mensaje' => 'Escribe una cantidad entera entre 1 y ' . CANTIDAD_MAX . '.']);
}

$disponible = inventario($pdo)[$clave]['disponible'];
if ($cantidad > $disponible) {
    responder(422, ['ok' => false, 'mensaje' => $disponible > 0
        ? "Solo quedan {$disponible} en el inventario de «" . CATALOGO[$clave][0] . '».'
        : 'Ya no hay existencias de «' . CATALOGO[$clave][0] . '» en el inventario.']);
}

[$pieza, $categoria, $unidad] = CATALOGO[$clave];
try {
    $pdo->prepare(
        'INSERT INTO herramientas_solicitadas (pieza_clave, pieza, categoria, cantidad, unidad, solicitado_por)
         VALUES (?, ?, ?, ?, ?, ?)'
    )->execute([$clave, $pieza, $categoria, $cantidad, $unidad, $sesion['usuario']]);
} catch (PDOException $e) {
    responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar la solicitud. Inténtalo de nuevo.']);
}

respuesta($pdo, 201, ['pieza' => $pieza, 'mensaje' => "Se agregó a la orden de servicio: {$cantidad} × {$pieza}."]);
