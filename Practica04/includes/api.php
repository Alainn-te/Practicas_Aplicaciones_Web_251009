<?php
/**
 * MecaGest - Funciones comunes de los archivos PHP que responden JSON
 * (registro, usuarios, solicitudes, bitacora, citas, vehiculos,
 *  herramientas, cuenta y ajustes).
 */
require_once __DIR__ . '/seguridad.php';
require_once __DIR__ . '/permisos.php';
require_once __DIR__ . '/validaciones.php'; // reglas compartidas (contraseña, correo, RFC, ...)

/** Envía una respuesta JSON con su código HTTP y termina el script. */
function responder(int $codigo, array $datos): void
{
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Prepara la respuesta JSON y exige:
 *   - una sesión activa (401 si no hay, expiró o la cuenta se desactivó),
 *   - el permiso del apartado (403 si el perfil no lo tiene),
 *   - el token CSRF en las peticiones POST (403 si falta o no coincide).
 * Devuelve los datos del usuario de la sesión.
 *
 * Con $publico = true también se permite entrar SIN sesión (por ejemplo "Crear cuenta"
 * desde el login); en ese caso devuelve 'id' => null y 'usuario' => null.
 */
function iniciar_api(string $permiso, bool $publico = false): array
{
    sin_cache();
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');

    $estado = estado_sesion();
    if ($estado === 'ok') {
        exigir($permiso);
        $datos = [
            'id'      => (int) $_SESSION['usuario_id'],
            'usuario' => $_SESSION['usuario'],
            'rol'     => $_SESSION['rol'],
        ];
    } elseif ($publico) {
        iniciar_sesion(); // por si estado_sesion() cerró una sesión vieja
        $datos = ['id' => null, 'usuario' => null, 'rol' => null];
    } else {
        $mensaje = $estado === 'desactivada'
            ? 'Tu cuenta fue desactivada. Comunícate con el administrador.'
            : 'Tu sesión terminó. Vuelve a iniciar sesión.';
        responder(401, ['ok' => false, 'estado' => $estado, 'mensaje' => $mensaje]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST' && !verificar_csrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        responder(403, ['ok' => false, 'mensaje' => 'La página caducó. Recárgala e inténtalo de nuevo.']);
    }

    return $datos;
}

/** Responde 403 si el usuario de la sesión no tiene el permiso. */
function exigir(string $permiso): void
{
    if (!puede($permiso)) {
        responder(403, ['ok' => false, 'mensaje' => 'Tu perfil no tiene permiso para hacer esto.']);
    }
}

/** Abre la base de datos o responde 503 con un mensaje claro. */
function bd(): PDO
{
    try {
        return conexion();
    } catch (PDOException $e) {
        responder(503, ['ok' => false, 'mensaje' => 'No se pudo conectar con la base de datos. Revisa que MySQL esté iniciado.']);
    }
}

/** Lee el cuerpo JSON de la petición (arreglo vacío si no es JSON válido). */
function leer_json(): array
{
    $datos = json_decode((string) file_get_contents('php://input'), true);
    return is_array($datos) ? $datos : [];
}

/** Entero positivo de un arreglo, o 0 si no lo es. */
function entero(array $datos, string $llave): int
{
    $valor = filter_var($datos[$llave] ?? null, FILTER_VALIDATE_INT);
    return $valor !== false && $valor > 0 ? $valor : 0;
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
