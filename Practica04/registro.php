<?php
/**
 * MecaGest - Registro de nuevos usuarios (solo PHP, responde JSON).
 * Lo pueden usar:
 *   - el perfil "admin" con sesión iniciada (apartado "registro"), y
 *   - cualquier persona SIN sesión, desde "Crear cuenta" del login.
 * La cuenta nueva siempre se crea con el perfil "cliente" y ya puede iniciar sesión.
 *
 *   GET  registro.php?usuario=FelixAlain  -> { "ok": true, "disponible": true|false }
 *   POST registro.php (FormData del formulario #registro, header X-CSRF-Token)
 *        -> 201 { "ok": true, "id": 5 }
 *        -> 422 { "ok": false, "errores": { "<id del campo>": "mensaje", ... } }
 *
 * Las reglas son las mismas que revisa registroscript.js, pero aquí se vuelven a
 * revisar porque lo que manda el navegador siempre se puede alterar.
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('registro', true);

const EDAD_MINIMA   = 18;
const TEL_DIGITOS   = 10;
const QR_MAX_MB     = 1;
const TITULOS       = ['Sr.', 'Sra.', 'Stra.', 'Ing.', 'Lic.', 'Mtr.', 'Ninguno de los anteriores'];
const GENEROS       = ['M', 'F', 'X'];
const REGEX_TEXTO   = '/^\p{L}+(?:[ \'’.-]\p{L}+)*$/u';
const REGEX_USUARIO = '/^[A-Za-z0-9._-]{4,20}$/';

/** ¿El nombre de usuario ya existe (como usuario del sistema o como solicitud)? */
function usuario_ocupado(PDO $pdo, string $usuario): bool
{
    $consulta = $pdo->prepare(
        'SELECT 1 FROM usuarios WHERE usuario = ? UNION SELECT 1 FROM solicitudes_registro WHERE usuario = ? LIMIT 1'
    );
    $consulta->execute([$usuario, $usuario]);
    return (bool) $consulta->fetchColumn();
}

$pdo = bd();

// ---------- Consulta: ¿el usuario está disponible? ----------
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $usuario = trim((string) ($_GET['usuario'] ?? ''));
    if (!preg_match(REGEX_USUARIO, $usuario)) {
        responder(200, ['ok' => true, 'disponible' => false]);
    }
    responder(200, ['ok' => true, 'disponible' => !usuario_ocupado($pdo, $usuario)]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

// ---------- Lectura de los campos ----------
$texto = fn(string $campo): string => trim(preg_replace('/\s+/u', ' ', (string) ($_POST[$campo] ?? '')));
$marcado = fn(string $campo): bool => ($_POST[$campo] ?? '') === '1';

$d = [
    'titulo'    => $texto('tituloCortesia'),
    'nombre'    => $texto('nombre'),
    'apPaterno' => $texto('apPaterno'),
    'apMaterno' => $texto('apMaterno'),
    'genero'    => $texto('genero'),
    'fechaNac'  => $texto('fechaNacimiento'),
    'email'     => mb_strtolower($texto('email')),
    'telefono'  => $texto('numeroTelefonico'),
    'horaIni'   => $texto('horarioContactoInicio'),
    'horaFin'   => $texto('horarioContactoFin'),
    'facebook'  => $marcado('chkFacebook') ? $texto('urlFacebook') : '',
    'linkedin'  => $marcado('chkLinkedin') ? $texto('urlLinkedin') : '',
    'usuario'   => $texto('usuario'),
    'pass'      => (string) ($_POST['contraseña'] ?? ''),
    'pass2'     => (string) ($_POST['confirmarContraseña'] ?? ''),
    'direccion' => $texto('direccion'),
    'pais'      => $texto('pais'),
    'estado'    => $texto('estado'),
    'ciudad'    => $texto('ciudad'),
    'cp'        => $texto('codigoPostal'),
];

// ---------- Validaciones (la llave del error es el id del campo en el HTML) ----------
$errores = [];
$obligatorios = [
    'nombre' => 'nombre', 'apPaterno' => 'apPaterno', 'fechaNac' => 'fechaNacimiento',
    'email' => 'email', 'telefono' => 'numeroTelefonico', 'horaIni' => 'horarioContactoInicio',
    'horaFin' => 'horarioContactoFin', 'usuario' => 'usuario', 'pass' => 'contraseña',
    'pass2' => 'confirmarContraseña', 'direccion' => 'direccion', 'pais' => 'pais',
    'estado' => 'estado', 'ciudad' => 'ciudad', 'cp' => 'codigoPostal',
];
foreach ($obligatorios as $llave => $id) {
    if ($d[$llave] === '') {
        $errores[$id] = 'Este campo es obligatorio.';
    }
}

if (!in_array($d['titulo'], TITULOS, true)) {
    $errores['tituloCortesia'] = 'Elige un título de la lista.';
}
if (!in_array($d['genero'], GENEROS, true)) {
    $errores['genero'] = 'Elige un género de la lista.';
}

$textos = ['nombre' => 'nombre', 'apPaterno' => 'apPaterno', 'apMaterno' => 'apMaterno',
           'pais' => 'pais', 'estado' => 'estado', 'ciudad' => 'ciudad'];
foreach ($textos as $llave => $id) {
    if ($d[$llave] !== '' && (!preg_match(REGEX_TEXTO, $d[$llave]) || mb_strlen($d[$llave]) > 80)) {
        $errores[$id] = 'Solo puede contener letras y espacios.';
    }
}

// Fecha de nacimiento y edad (mayor de edad).
$edad = null;
if ($d['fechaNac'] !== '') {
    $fecha = DateTimeImmutable::createFromFormat('!Y-m-d', $d['fechaNac']);
    if (!$fecha || $fecha->format('Y-m-d') !== $d['fechaNac']) {
        $errores['fechaNacimiento'] = 'La fecha de nacimiento no es válida.';
    } elseif ($fecha > new DateTimeImmutable('today')) {
        $errores['fechaNacimiento'] = 'La fecha de nacimiento no puede ser futura.';
    } else {
        $edad = $fecha->diff(new DateTimeImmutable('today'))->y;
        if ($edad > 120) {
            $errores['fechaNacimiento'] = 'Revisa la fecha de nacimiento.';
        } elseif ($edad < EDAD_MINIMA) {
            $errores['fechaNacimiento'] = 'Debes ser mayor de edad (' . EDAD_MINIMA . ' años o más) para registrarte.';
        }
    }
}

if ($d['email'] !== '' && (!filter_var($d['email'], FILTER_VALIDATE_EMAIL) || strlen($d['email']) > 150)) {
    $errores['email'] = 'Escribe un correo electrónico válido.';
}

if ($d['telefono'] !== '' && !preg_match('/^\d{' . TEL_DIGITOS . '}$/', $d['telefono'])) {
    $errores['numeroTelefonico'] = 'El número telefónico debe tener exactamente ' . TEL_DIGITOS . ' dígitos.';
}

$esHora = fn(string $h): bool => (bool) preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $h);
if ($d['horaIni'] !== '' && !$esHora($d['horaIni'])) {
    $errores['horarioContactoInicio'] = 'Hora no válida.';
}
if ($d['horaFin'] !== '' && (!$esHora($d['horaFin']) || $d['horaFin'] <= $d['horaIni'])) {
    $errores['horarioContactoFin'] = 'La hora final debe ser posterior a la inicial.';
}

// Redes sociales: la URL debe ser del sitio correcto.
$redes = [
    'facebook' => ['id' => 'urlFacebook', 'casilla' => 'chkFacebook', 'dominio' => '/(^|\.)(facebook|fb)\.com$/i', 'nombre' => 'Facebook'],
    'linkedin' => ['id' => 'urlLinkedin', 'casilla' => 'chkLinkedin', 'dominio' => '/(^|\.)linkedin\.com$/i', 'nombre' => 'LinkedIn'],
];
foreach ($redes as $llave => $red) {
    if (!$marcado($red['casilla'])) {
        continue;
    }
    $url = $d[$llave];
    $partes = parse_url($url);
    if ($url === '') {
        $errores[$red['id']] = "Escribe la URL de tu {$red['nombre']} o desmarca la casilla.";
    } elseif (strlen($url) > 255 || !$partes || !in_array(strtolower($partes['scheme'] ?? ''), ['http', 'https'], true)
        || !preg_match($red['dominio'], $partes['host'] ?? '')) {
        $errores[$red['id']] = "La URL debe pertenecer a {$red['nombre']}.";
    }
}

// WhatsApp: imagen del código QR.
$qr = null;
if ($marcado('chkWhatsapp')) {
    $qr = revisar_imagen($_FILES['qrWhatsapp'] ?? [], QR_MAX_MB);
    if (isset($qr['error'])) {
        $errores['qrWhatsapp'] = $qr['error'];
    }
}

// Usuario y contraseña.
if ($d['usuario'] !== '') {
    if (!preg_match(REGEX_USUARIO, $d['usuario'])) {
        $errores['usuario'] = 'El usuario debe tener de 4 a 20 caracteres: letras, números, punto, guion y guion bajo.';
    } elseif (usuario_ocupado($pdo, $d['usuario'])) {
        $errores['usuario'] = 'Ese nombre de usuario ya está en uso. Elige otro.';
    }
}
if ($d['pass'] !== '' && (strlen($d['pass']) < 8 || strlen($d['pass']) > 128
    || !preg_match('/[A-Za-z]/', $d['pass']) || !preg_match('/\d/', $d['pass']))) {
    $errores['contraseña'] = 'La contraseña debe tener al menos 8 caracteres y combinar letras y números.';
}
if ($d['pass2'] !== '' && $d['pass2'] !== $d['pass']) {
    $errores['confirmarContraseña'] = 'Las contraseñas no coinciden.';
}

if ($d['direccion'] !== '' && mb_strlen($d['direccion']) > 255) {
    $errores['direccion'] = 'La dirección es demasiado larga.';
}
if ($d['cp'] !== '' && !preg_match('/^\d{5}$/', $d['cp'])) {
    $errores['codigoPostal'] = 'El código postal debe tener 5 dígitos.';
}
if (!$marcado('terminos')) {
    $errores['terminos'] = 'Debes aceptar los términos y condiciones.';
}

if ($errores) {
    responder(422, ['ok' => false, 'mensaje' => 'Revisa los datos marcados.', 'errores' => $errores]);
}

// ---------- Guardado ----------
$archivoQr = null;
if ($qr) {
    $archivoQr = guardar_archivo($_FILES['qrWhatsapp']['tmp_name'], 'qr', $qr['extension']);
    if (!$archivoQr) {
        responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar la imagen del QR. Inténtalo de nuevo.']);
    }
}

$hash = password_hash($d['pass'], PASSWORD_DEFAULT);
$nombreCompleto = mb_substr(trim("{$d['nombre']} {$d['apPaterno']} {$d['apMaterno']}"), 0, 100);

try {
    $pdo->beginTransaction();

    // 1. La cuenta para iniciar sesión (perfil cliente).
    $pdo->prepare('INSERT INTO usuarios (usuario, nombre, rol, password) VALUES (?, ?, \'cliente\', ?)')
        ->execute([$d['usuario'], $nombreCompleto, $hash]);

    // 2. Los datos completos del registro.
    $insertar = $pdo->prepare(
        'INSERT INTO solicitudes_registro
            (titulo, nombre, apellido_paterno, apellido_materno, genero, fecha_nacimiento, edad, email,
             telefono, horario_inicio, horario_fin, facebook, linkedin, whatsapp_qr, usuario, password,
             direccion, pais, estado, ciudad, codigo_postal, estatus, registrado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, \'aprobada\', ?)'
    );
    $insertar->execute([
        $d['titulo'], $d['nombre'], $d['apPaterno'], $d['apMaterno'] !== '' ? $d['apMaterno'] : null,
        $d['genero'], $d['fechaNac'], $edad, $d['email'], $d['telefono'], $d['horaIni'], $d['horaFin'],
        $d['facebook'] !== '' ? $d['facebook'] : null, $d['linkedin'] !== '' ? $d['linkedin'] : null,
        $archivoQr, $d['usuario'], $hash,
        $d['direccion'], $d['pais'], $d['estado'], $d['ciudad'], $d['cp'],
        $sesion['usuario'] ?? $d['usuario'], // sin sesión: la persona se registró a sí misma
    ]);

    $pdo->commit();
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    borrar_archivo($archivoQr, 'qr');
    if ($e->getCode() === '23000') { // llave duplicada: otro registro ganó ese usuario
        responder(422, ['ok' => false, 'errores' => ['usuario' => 'Ese nombre de usuario ya está en uso. Elige otro.']]);
    }
    responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar la solicitud. Inténtalo de nuevo.']);
}

responder(201, ['ok' => true, 'usuario' => $d['usuario']]);
