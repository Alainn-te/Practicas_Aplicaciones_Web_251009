<?php
/**
 * MecaGest - "Mi Cuenta" del usuario que inició sesión (solo PHP).
 * Cada usuario solo ve y cambia SUS datos (se usa el usuario de la sesión, nunca uno enviado).
 *
 *   GET  cuenta.php                      -> { ok, rfc, fechaNacimiento, foto: url|null, constancia: {...}|null }
 *   GET  cuenta.php?archivo=foto         -> la imagen de la foto de perfil
 *   GET  cuenta.php?archivo=constancia   -> el PDF de la constancia fiscal
 *   POST cuenta.php (FormData, header X-CSRF-Token) con UNO de:
 *        rfc=<RFC o vacío>  |  foto=<imagen>  |  constancia=<PDF>
 */
require_once __DIR__ . '/includes/api.php';
require_once __DIR__ . '/includes/validaciones.php';

$sesion  = iniciar_api('cuenta');
$usuario = $sesion['usuario'];

const FOTO_MAX_MB       = 2;
const CONSTANCIA_MAX_MB = 5;

$pdo = bd();

function leer_cuenta(PDO $pdo, string $usuario): array
{
    $consulta = $pdo->prepare('SELECT * FROM cuentas WHERE usuario = ?');
    $consulta->execute([$usuario]);
    return $consulta->fetch() ?: [];
}

/** Fecha de nacimiento del usuario (si se registró con el formulario), para revisar su RFC. */
function fecha_nacimiento(PDO $pdo, string $usuario): ?string
{
    $consulta = $pdo->prepare('SELECT fecha_nacimiento FROM solicitudes_registro WHERE usuario = ?');
    $consulta->execute([$usuario]);
    return $consulta->fetchColumn() ?: null;
}

function respuesta_cuenta(array $c): array
{
    global $pdo, $usuario;
    $version = isset($c['actualizado']) ? strtotime($c['actualizado']) : 0;
    return [
        'ok'         => true,
        'rfc'        => $c['rfc'] ?? null,
        'fechaNacimiento' => fecha_nacimiento($pdo, $usuario),
        'foto'       => !empty($c['foto']) ? 'cuenta.php?archivo=foto&v=' . $version : null,
        'constancia' => !empty($c['constancia']) ? [
            'nombre' => $c['constancia_nombre'],
            'kb'     => (int) $c['constancia_kb'],
            'url'    => 'cuenta.php?archivo=constancia&v=' . $version,
        ] : null,
    ];
}

/** Guarda un campo de la cuenta (crea la fila si no existe). */
function actualizar(PDO $pdo, string $usuario, array $campos): void
{
    $columnas = array_keys($campos);
    $sql = 'INSERT INTO cuentas (usuario, ' . implode(', ', $columnas) . ') VALUES (?' . str_repeat(', ?', count($columnas)) . ')'
         . ' ON DUPLICATE KEY UPDATE ' . implode(', ', array_map(fn($c) => "$c = VALUES($c)", $columnas));
    $pdo->prepare($sql)->execute(array_merge([$usuario], array_values($campos)));
}

$cuenta = leer_cuenta($pdo, $usuario);

// ---------- Descarga de la foto o de la constancia (solo las del propio usuario) ----------
if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['archivo'])) {
    $tipos = ['foto' => 'fotos', 'constancia' => 'constancias'];
    $tipo = (string) $_GET['archivo'];
    $nombre = $cuenta[$tipo] ?? null;
    $ruta = isset($tipos[$tipo]) && $nombre && preg_match('/^[a-f0-9]{32}\.[a-z]{3,4}$/', $nombre)
        ? __DIR__ . '/uploads/' . $tipos[$tipo] . '/' . $nombre : null;
    if (!$ruta || !is_file($ruta)) {
        responder(404, ['ok' => false, 'mensaje' => 'Archivo no encontrado.']);
    }
    $mime = [
        'jpg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif',
        'webp' => 'image/webp', 'pdf' => 'application/pdf',
    ][pathinfo($ruta, PATHINFO_EXTENSION)] ?? 'application/octet-stream';
    header('Content-Type: ' . $mime);
    header('Content-Length: ' . filesize($ruta));
    if ($tipo === 'constancia') {
        $descarga = preg_replace('/[^\w.\- ]/u', '_', $cuenta['constancia_nombre'] ?: 'constancia.pdf');
        header('Content-Disposition: inline; filename="' . $descarga . '"');
    }
    readfile($ruta);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    responder(200, respuesta_cuenta($cuenta));
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

// ---------- RFC ----------
if (isset($_POST['rfc'])) {
    $rfc = mb_strtoupper(trim((string) $_POST['rfc']));
    if ($rfc !== '' && !rfc_valido($rfc)) {
        responder(422, ['ok' => false, 'mensaje' => 'RFC no válido: debe tener 12 caracteres (persona moral) o 13 (persona física), por ejemplo XAXX010101000.']);
    }
    $nacimiento = fecha_nacimiento($pdo, $usuario);
    if ($rfc !== '' && $nacimiento && !rfc_coincide_fecha($rfc, $nacimiento)) {
        responder(422, ['ok' => false, 'mensaje' => 'La fecha del RFC no coincide con tu fecha de nacimiento ('
            . date('d/m/Y', strtotime($nacimiento)) . ').']);
    }
    if ($rfc !== '') {
        $repetido = $pdo->prepare('SELECT 1 FROM cuentas WHERE rfc = ? AND usuario <> ?');
        $repetido->execute([$rfc, $usuario]);
        if ($repetido->fetchColumn()) {
            responder(422, ['ok' => false, 'mensaje' => 'Ese RFC ya está registrado por otro usuario.']);
        }
    }
    actualizar($pdo, $usuario, ['rfc' => $rfc !== '' ? $rfc : null]);
    responder(200, respuesta_cuenta(leer_cuenta($pdo, $usuario)));
}

// ---------- Foto de perfil ----------
if (isset($_FILES['foto'])) {
    $imagen = revisar_imagen($_FILES['foto'], FOTO_MAX_MB);
    if (isset($imagen['error'])) {
        responder(422, ['ok' => false, 'mensaje' => $imagen['error']]);
    }
    $nombre = guardar_archivo($_FILES['foto']['tmp_name'], 'fotos', $imagen['extension']);
    if (!$nombre) {
        responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar la foto. Inténtalo de nuevo.']);
    }
    actualizar($pdo, $usuario, ['foto' => $nombre]);
    borrar_archivo($cuenta['foto'] ?? null, 'fotos');
    responder(200, respuesta_cuenta(leer_cuenta($pdo, $usuario)));
}

// ---------- Constancia de situación fiscal (PDF) ----------
if (isset($_FILES['constancia'])) {
    $archivo = $_FILES['constancia'];
    if ($archivo['error'] !== UPLOAD_ERR_OK) {
        responder(422, ['ok' => false, 'mensaje' => 'No se recibió el PDF. Inténtalo de nuevo.']);
    }
    if ($archivo['size'] > CONSTANCIA_MAX_MB * 1048576) {
        responder(422, ['ok' => false, 'mensaje' => 'El PDF no debe pesar más de ' . CONSTANCIA_MAX_MB . ' MB.']);
    }
    // Un PDF real siempre empieza con "%PDF-".
    if (file_get_contents($archivo['tmp_name'], false, null, 0, 5) !== '%PDF-') {
        responder(422, ['ok' => false, 'mensaje' => 'La constancia de situación fiscal debe ser un archivo PDF.']);
    }
    $nombre = guardar_archivo($archivo['tmp_name'], 'constancias', 'pdf');
    if (!$nombre) {
        responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar el PDF. Inténtalo de nuevo.']);
    }
    actualizar($pdo, $usuario, [
        'constancia'        => $nombre,
        'constancia_nombre' => mb_substr(basename((string) $archivo['name']), 0, 150),
        'constancia_kb'     => (int) round($archivo['size'] / 1024),
    ]);
    borrar_archivo($cuenta['constancia'] ?? null, 'constancias');
    responder(200, respuesta_cuenta(leer_cuenta($pdo, $usuario)));
}

responder(422, ['ok' => false, 'mensaje' => 'No se recibió ningún dato.']);
