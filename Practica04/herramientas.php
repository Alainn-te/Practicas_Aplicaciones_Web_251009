<?php
/**
 * MecaGest - Solicitud de herramientas y refacciones (solo PHP, responde JSON).
 * Solo los perfiles "admin" y "gerente" tienen el apartado "herramientas";
 * si un cliente lo intenta (aunque sea desde la consola del navegador) recibe 403.
 *
 *   GET  herramientas.php  -> { "ok": true, "orden": [ {pieza, categoria, cantidad, unidad}, ... ] }
 *   POST herramientas.php  (JSON { "pieza": "llave_torx", "cantidad": 2 }, header X-CSRF-Token)
 *                          -> 201 { "ok": true, "orden": [...] }
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('herramientas');

const CANTIDAD_MAX = 10;

// Catálogo permitido: la clave es el value de cada <option> del HTML.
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
        'pieza'     => $f['pieza'],
        'categoria' => $f['categoria'],
        'cantidad'  => (int) $f['cantidad'],
        'unidad'    => $f['unidad'],
    ], $filas);
}

$pdo = bd();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    responder(200, ['ok' => true, 'orden' => orden_de_servicio($pdo)]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

$datos = json_decode(file_get_contents('php://input'), true);
$clave = is_array($datos) ? (string) ($datos['pieza'] ?? '') : '';
$cantidad = is_array($datos) ? filter_var($datos['cantidad'] ?? null, FILTER_VALIDATE_INT) : false;

if (!isset(CATALOGO[$clave])) {
    responder(422, ['ok' => false, 'mensaje' => 'Elige una pieza de la lista.']);
}
if ($cantidad === false || $cantidad < 1 || $cantidad > CANTIDAD_MAX) {
    responder(422, ['ok' => false, 'mensaje' => 'Escribe una cantidad entera entre 1 y ' . CANTIDAD_MAX . '.']);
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

responder(201, [
    'ok'      => true,
    'pieza'   => $pieza,
    'mensaje' => "Se agregó a la orden de servicio: {$cantidad} × {$pieza}.",
    'orden'   => orden_de_servicio($pdo),
]);
