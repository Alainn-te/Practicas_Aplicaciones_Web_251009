<?php
/**
 * MecaGest - Funciones comunes de los archivos PHP que responden JSON
 * (registro.php, herramientas.php y cuenta.php).
 */
require_once __DIR__ . '/seguridad.php';
require_once __DIR__ . '/permisos.php';
require_once __DIR__ . '/conexion.php';

/** Envía una respuesta JSON con su código HTTP y termina el script. */
function responder(int $codigo, array $datos): void
{
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Prepara la respuesta JSON y exige:
 *   - una sesión activa (401 si no hay o expiró), salvo que $publico sea true,
 *   - permiso para el apartado (403 si el perfil no lo tiene),
 *   - el token CSRF en las peticiones POST (403 si falta o no coincide).
 * Devuelve los datos del usuario de la sesión ('usuario' => null si es público sin sesión).
 */
function iniciar_api(string $apartado, bool $publico = false): array
{
    sin_cache();
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');

    $estado = estado_sesion();
    if ($estado === 'ok' && !cuenta_activa()) {
        cerrar_sesion();
        iniciar_sesion();
        $estado = 'requerida';
    }
    if ($estado === 'ok') {
        $rol = $_SESSION['rol'] ?? '';
        if (!puede($rol, $apartado)) {
            responder(403, ['ok' => false, 'mensaje' => 'Tu perfil no tiene permiso para usar este apartado.']);
        }
        $datos = ['usuario' => $_SESSION['usuario'], 'rol' => $rol];
    } elseif ($publico) {
        iniciar_sesion(); // por si estado_sesion() cerró una sesión vieja
        $datos = ['usuario' => null, 'rol' => null];
    } else {
        responder(401, ['ok' => false, 'estado' => $estado, 'mensaje' => 'Tu sesión terminó. Vuelve a iniciar sesión.']);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST' && !verificar_csrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        responder(403, ['ok' => false, 'mensaje' => 'La página caducó. Recárgala e inténtalo de nuevo.']);
    }

    return $datos;
}

/**
 * ¿La cuenta de la sesión sigue activa? (el administrador pudo desactivarla).
 * Si la base de datos no responde, no se cierra la sesión por eso.
 */
function cuenta_activa(): bool
{
    try {
        $consulta = conexion()->prepare('SELECT activo FROM usuarios WHERE usuario = ?');
        $consulta->execute([$_SESSION['usuario'] ?? '']);
        $activo = $consulta->fetchColumn();
        return $activo === false ? false : (bool) $activo;
    } catch (PDOException $e) {
        return true;
    }
}

/** Abre la base de datos o responde 503 con un mensaje claro. */
function bd(): PDO
{
    try {
        return conexion();
    } catch (PDOException $e) {
        responder(503, ['ok' => false, 'mensaje' => 'No se pudo conectar con la base de datos. Revisa que MySQL esté iniciado en XAMPP.']);
    }
}

/**
 * Guarda un archivo subido en uploads/<carpeta>/ con un nombre aleatorio
 * (nunca se usa el nombre que manda el usuario). Devuelve el nombre guardado o null.
 */
function guardar_archivo(string $tmp, string $carpeta, string $extension): ?string
{
    $destino = __DIR__ . '/../uploads/' . $carpeta;
    if (!is_dir($destino) && !mkdir($destino, 0775, true)) {
        return null;
    }
    $nombre = bin2hex(random_bytes(16)) . '.' . $extension;
    return move_uploaded_file($tmp, $destino . '/' . $nombre) ? $nombre : null;
}

/** Borra un archivo guardado antes (por ejemplo, la foto anterior). */
function borrar_archivo(?string $nombre, string $carpeta): void
{
    if ($nombre && preg_match('/^[a-f0-9]{32}\.[a-z]{3,4}$/', $nombre)) {
        @unlink(__DIR__ . '/../uploads/' . $carpeta . '/' . $nombre);
    }
}

/**
 * Revisa que el archivo subido sea una imagen real (JPG, PNG, GIF o WEBP).
 * Devuelve la extensión o un mensaje de error.
 */
function revisar_imagen(array $archivo, int $maxMB): array
{
    if (($archivo['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        return ['error' => 'No se recibió la imagen. Inténtalo de nuevo.'];
    }
    if ($archivo['size'] > $maxMB * 1048576) {
        return ['error' => "La imagen no debe pesar más de {$maxMB} MB."];
    }
    $info = @getimagesize($archivo['tmp_name']);
    $tipos = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_GIF => 'gif', IMAGETYPE_WEBP => 'webp'];
    if (!$info || !isset($tipos[$info[2]])) {
        return ['error' => 'El archivo no es una imagen válida (JPG, PNG, GIF o WEBP).'];
    }
    return ['extension' => $tipos[$info[2]]];
}
