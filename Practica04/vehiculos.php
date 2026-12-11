<?php
/**
 * MecaGest - Vehículos del cliente (solo PHP, responde JSON).
 * Permiso: "vehiculos.propios" (cliente). Cada cliente solo ve y cambia SUS vehículos.
 *
 *   GET  vehiculos.php -> { ok, vehiculos: [{id, marca, modelo, anio, placas}] }
 *   POST vehiculos.php (JSON, header X-CSRF-Token)
 *        { "accion": "agregar", "marca": "Nissan", "modelo": "Versa", "anio": 2019, "placas": "ABC1234" }
 *        { "accion": "eliminar", "id": 3 }   (no se puede si tiene citas pendientes)
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('vehiculos.propios');
$pdo = bd();

const MAX_VEHICULOS = 10;
const REGEX_MARCA   = '/^[\p{L}\d][\p{L}\d .\-]{0,38}[\p{L}\d.]$/u';
const REGEX_PLACAS  = '/^[A-Z0-9-]{5,10}$/';

function mis_vehiculos(PDO $pdo, int $yo): array
{
    $c = $pdo->prepare('SELECT id, marca, modelo, anio, placas FROM vehiculos WHERE usuario_id = ? AND activo = 1 ORDER BY id');
    $c->execute([$yo]);
    return array_map(fn(array $v): array => [
        'id'     => (int) $v['id'],
        'marca'  => $v['marca'],
        'modelo' => $v['modelo'],
        'anio'   => (int) $v['anio'],
        'placas' => $v['placas'],
    ], $c->fetchAll());
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    responder(200, ['ok' => true, 'vehiculos' => mis_vehiculos($pdo, $sesion['id'])]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

$datos  = leer_json();
$accion = (string) ($datos['accion'] ?? '');

try {
    if ($accion === 'agregar') {
        $texto  = fn(string $c): string => trim(preg_replace('/\s+/u', ' ', (string) ($datos[$c] ?? '')));
        $marca  = $texto('marca');
        $modelo = $texto('modelo');
        $anio   = filter_var($datos['anio'] ?? null, FILTER_VALIDATE_INT);
        $placas = strtoupper(str_replace(' ', '', $texto('placas')));

        $errores = [];
        if (!preg_match(REGEX_MARCA, $marca)) {
            $errores[] = 'Escribe la marca (2 a 40 letras o números).';
        }
        if (!preg_match(REGEX_MARCA, $modelo)) {
            $errores[] = 'Escribe el modelo (2 a 40 letras o números).';
        }
        $maxAnio = (int) date('Y') + 1;
        if ($anio === false || $anio < 1950 || $anio > $maxAnio) {
            $errores[] = "El año debe estar entre 1950 y $maxAnio.";
        }
        if ($placas !== '' && !preg_match(REGEX_PLACAS, $placas)) {
            $errores[] = 'Las placas deben tener de 5 a 10 letras, números o guiones.';
        }
        if ($errores) {
            responder(422, ['ok' => false, 'mensaje' => "Revisa los datos del vehículo:\n\n• " . implode("\n• ", $errores)]);
        }

        $total = $pdo->prepare('SELECT COUNT(*) FROM vehiculos WHERE usuario_id = ? AND activo = 1');
        $total->execute([$sesion['id']]);
        if ((int) $total->fetchColumn() >= MAX_VEHICULOS) {
            responder(422, ['ok' => false, 'mensaje' => 'Solo puedes registrar hasta ' . MAX_VEHICULOS . ' vehículos.']);
        }

        $pdo->prepare('INSERT INTO vehiculos (usuario_id, marca, modelo, anio, placas) VALUES (?, ?, ?, ?, ?)')
            ->execute([$sesion['id'], $marca, $modelo, $anio, $placas !== '' ? $placas : null]);
        registrar_bitacora('vehiculo_agregado', "$marca $modelo $anio");
        responder(201, ['ok' => true, 'mensaje' => "Vehículo agregado: $marca $modelo $anio.", 'vehiculos' => mis_vehiculos($pdo, $sesion['id'])]);
    }

    if ($accion === 'eliminar') {
        $id = entero($datos, 'id');
        $c = $pdo->prepare('SELECT marca, modelo FROM vehiculos WHERE id = ? AND usuario_id = ? AND activo = 1');
        $c->execute([$id, $sesion['id']]);
        $v = $c->fetch();
        if (!$v) {
            responder(404, ['ok' => false, 'mensaje' => 'El vehículo no existe.']);
        }
        $pendientes = $pdo->prepare(
            "SELECT COUNT(*) FROM citas WHERE vehiculo_id = ? AND estatus IN ('programada', 'confirmada', 'reprogramada')"
        );
        $pendientes->execute([$id]);
        if ((int) $pendientes->fetchColumn() > 0) {
            responder(409, ['ok' => false, 'mensaje' => 'Ese vehículo tiene citas pendientes. Cancélalas o espera a que se atiendan.']);
        }
        // Se marca como inactivo (no se borra) para conservar el historial de citas.
        $pdo->prepare('UPDATE vehiculos SET activo = 0 WHERE id = ?')->execute([$id]);
        registrar_bitacora('vehiculo_eliminado', "{$v['marca']} {$v['modelo']}");
        responder(200, ['ok' => true, 'mensaje' => 'Vehículo eliminado.', 'vehiculos' => mis_vehiculos($pdo, $sesion['id'])]);
    }
} catch (PDOException $e) {
    responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar el cambio. Inténtalo de nuevo.']);
}

responder(422, ['ok' => false, 'mensaje' => 'Acción no válida.']);
