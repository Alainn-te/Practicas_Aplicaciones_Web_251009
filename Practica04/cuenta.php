<?php
/**
 * MecaGest - "Mi Cuenta" (solo PHP).
 * Cada usuario solo cambia SUS datos (se usa el usuario de la sesión, nunca uno enviado).
 *
 *   GET  cuenta.php                      -> { ok, rfc, fechaNacimiento, foto: url|null, constancia: {nombre, kb, url}|null }
 *   GET  cuenta.php?archivo=foto         -> la imagen de la foto de perfil
 *   GET  cuenta.php?archivo=constancia   -> el PDF de la constancia fiscal
 *   POST cuenta.php (FormData, header X-CSRF-Token) con UNO de:
 *        rfc=<RFC o vacío>  |  foto=<imagen>  |  constancia=<PDF>
 *        password_actual + password_nueva + password_confirmar   (cambiar contraseña)
 *
 * Solo lectura de los datos fiscales de un cliente (permiso "clientes.ver_fiscales": admin y gerente):
 *   GET  cuenta.php?cliente=2                       -> { ok, nombre, rfc, constancia }
 *   GET  cuenta.php?cliente=2&archivo=constancia    -> el PDF
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('apartado.cuenta');

const FOTO_MAX_MB       = 2;
const CONSTANCIA_MAX_MB = 5;

$pdo = bd();

function leer_cuenta(PDO $pdo, int $usuarioId): array
{
    $consulta = $pdo->prepare('SELECT * FROM cuentas WHERE usuario_id = ?');
    $consulta->execute([$usuarioId]);
    return $consulta->fetch() ?: [];
}

/** Fecha de nacimiento del usuario (si se registró con el formulario), para revisar su RFC. */
function fecha_nacimiento(PDO $pdo, int $usuarioId): ?string
{
    $consulta = $pdo->prepare(
        'SELECT fecha_nacimiento FROM solicitudes_registro WHERE usuario_creado_id = ? ORDER BY id DESC LIMIT 1'
    );
    $consulta->execute([$usuarioId]);
    return $consulta->fetchColumn() ?: null;
}

function respuesta_cuenta(array $c, string $prefijo = 'cuenta.php?', ?string $nacimiento = null): array
{
    $version = isset($c['actualizado']) ? strtotime($c['actualizado']) : 0;
    return [
        'ok'         => true,
        'rfc'        => $c['rfc'] ?? null,
        'fechaNacimiento' => $nacimiento,
        'foto'       => !empty($c['foto']) ? $prefijo . 'archivo=foto&v=' . $version : null,
        'constancia' => !empty($c['constancia']) ? [
            'nombre' => $c['constancia_nombre'],
            'kb'     => (int) $c['constancia_kb'],
            'url'    => $prefijo . 'archivo=constancia&v=' . $version,
        ] : null,
    ];
}

/** Envía la foto o la constancia guardada y termina. */
function enviar_archivo(array $cuenta, string $tipo): void
{
    $tipos = ['foto' => 'fotos', 'constancia' => 'constancias'];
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

/** Guarda campos de la cuenta (crea la fila si no existe). */
function actualizar(PDO $pdo, int $usuarioId, array $campos): void
{
    $columnas = array_keys($campos);
    $sql = 'INSERT INTO cuentas (usuario_id, ' . implode(', ', $columnas) . ') VALUES (?' . str_repeat(', ?', count($columnas)) . ')'
         . ' ON DUPLICATE KEY UPDATE ' . implode(', ', array_map(fn($c) => "$c = VALUES($c)", $columnas));
    $pdo->prepare($sql)->execute(array_merge([$usuarioId], array_values($campos)));
}

/* ---------- Datos fiscales de un cliente (solo lectura, admin y gerente) ---------- */
if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['cliente'])) {
    exigir('clientes.ver_fiscales');
    $clienteId = entero($_GET, 'cliente');
    $c = $pdo->prepare("SELECT nombre FROM usuarios WHERE id = ? AND rol = 'cliente'");
    $c->execute([$clienteId]);
    $nombre = $c->fetchColumn();
    if (!$nombre) {
        responder(404, ['ok' => false, 'mensaje' => 'El cliente no existe.']);
    }
    $cuentaCliente = leer_cuenta($pdo, $clienteId);
    if (($_GET['archivo'] ?? '') === 'constancia') {
        registrar_bitacora('fiscales_consultados', "Constancia del cliente #$clienteId");
        enviar_archivo($cuentaCliente, 'constancia');
    }
    $datos = respuesta_cuenta($cuentaCliente, "cuenta.php?cliente=$clienteId&");
    unset($datos['foto']); // solo datos fiscales
    responder(200, array_merge($datos, ['nombre' => $nombre]));
}

$cuenta = leer_cuenta($pdo, $sesion['id']);

// ---------- Descarga de la foto o de la constancia (solo las del propio usuario) ----------
if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['archivo'])) {
    enviar_archivo($cuenta, (string) $_GET['archivo']);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    responder(200, respuesta_cuenta($cuenta, 'cuenta.php?', fecha_nacimiento($pdo, $sesion['id'])));
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

// ---------- Cambiar contraseña ----------
if (isset($_POST['password_nueva'])) {
    $actual = (string) ($_POST['password_actual'] ?? '');
    $nueva  = (string) $_POST['password_nueva'];
    $c = $pdo->prepare('SELECT password FROM usuarios WHERE id = ?');
    $c->execute([$sesion['id']]);
    if (!password_verify($actual, (string) $c->fetchColumn())) {
        registrar_bitacora('password_fallido', 'Contraseña actual incorrecta al intentar cambiarla');
        responder(422, ['ok' => false, 'mensaje' => 'La contraseña actual no es correcta.']);
    }
    if ($error = error_password($nueva, $sesion['usuario'])) {
        responder(422, ['ok' => false, 'mensaje' => $error]);
    }
    if ($nueva !== (string) ($_POST['password_confirmar'] ?? '')) {
        responder(422, ['ok' => false, 'mensaje' => 'La confirmación no coincide con la nueva contraseña.']);
    }
    if ($nueva === $actual) {
        responder(422, ['ok' => false, 'mensaje' => 'La nueva contraseña debe ser distinta de la actual.']);
    }
    $pdo->prepare('UPDATE usuarios SET password = ? WHERE id = ?')->execute([password_hash($nueva, PASSWORD_DEFAULT), $sesion['id']]);
    session_regenerate_id(true);
    registrar_bitacora('password_cambiado');
    responder(200, ['ok' => true, 'mensaje' => 'Tu contraseña se cambió correctamente.']);
}

// ---------- RFC ----------
if (isset($_POST['rfc'])) {
    $rfc = mb_strtoupper(trim((string) $_POST['rfc']));
    if ($rfc !== '' && !rfc_valido($rfc)) {
        responder(422, ['ok' => false, 'mensaje' => 'RFC no válido: debe tener 12 caracteres (persona moral) o 13 (persona física), por ejemplo XAXX010101000.']);
    }
    $nacimiento = fecha_nacimiento($pdo, $sesion['id']);
    if ($rfc !== '' && $nacimiento && !rfc_coincide_fecha($rfc, $nacimiento)) {
        responder(422, ['ok' => false, 'mensaje' => 'La fecha del RFC no coincide con tu fecha de nacimiento ('
            . date('d/m/Y', strtotime($nacimiento)) . ').']);
    }
    if ($rfc !== '') {
        $repetido = $pdo->prepare('SELECT 1 FROM cuentas WHERE rfc = ? AND usuario_id <> ?');
        $repetido->execute([$rfc, $sesion['id']]);
        if ($repetido->fetchColumn()) {
            responder(422, ['ok' => false, 'mensaje' => 'Ese RFC ya está registrado por otro usuario.']);
        }
    }
    actualizar($pdo, $sesion['id'], ['rfc' => $rfc !== '' ? $rfc : null]);
    registrar_bitacora('cuenta_rfc');
    responder(200, respuesta_cuenta(leer_cuenta($pdo, $sesion['id']), 'cuenta.php?', $nacimiento));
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
    actualizar($pdo, $sesion['id'], ['foto' => $nombre]);
    borrar_archivo($cuenta['foto'] ?? null, 'fotos');
    registrar_bitacora('cuenta_foto');
    responder(200, respuesta_cuenta(leer_cuenta($pdo, $sesion['id'])));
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
    actualizar($pdo, $sesion['id'], [
        'constancia'        => $nombre,
        'constancia_nombre' => mb_substr(basename((string) $archivo['name']), 0, 150),
        'constancia_kb'     => (int) round($archivo['size'] / 1024),
    ]);
    borrar_archivo($cuenta['constancia'] ?? null, 'constancias');
    registrar_bitacora('cuenta_constancia');
    responder(200, respuesta_cuenta(leer_cuenta($pdo, $sesion['id'])));
}

responder(422, ['ok' => false, 'mensaje' => 'No se recibió ningún dato.']);
