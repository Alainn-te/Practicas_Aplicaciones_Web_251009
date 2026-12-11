<?php
/**
 * MecaGest - Registro de nuevos usuarios (solo PHP, responde JSON).
 *
 * Lo pueden usar:
 *   - Quien tiene el permiso "apartado.registro" (admin) con sesión iniciada:
 *     la solicitud queda "pendiente" hasta que se aprueba en la pestaña Usuarios
 *     (solicitudes.php), donde se elige el perfil.
 *   - Cualquier persona SIN sesión, desde "Crear cuenta" del login: la cuenta se crea
 *     de inmediato con el perfil "cliente" y ya puede iniciar sesión.
 *
 *   GET  registro.php?usuario=FelixAlain     -> { "ok": true, "disponible": true|false }
 *   GET  registro.php?email=ana@correo.com   -> { "ok": true, "disponible": true|false }
 *   POST registro.php (FormData del formulario #registro, header X-CSRF-Token)
 *        -> 201 { "ok": true, "id": 5, "usuario": "...", "cuentaCreada": true|false }
 *        -> 422 { "ok": false, "errores": { "<id del campo>": "mensaje", ... } }
 *        -> 429 { "ok": false, "mensaje" }   (demasiadas cuentas desde el mismo equipo)
 *
 * Las reglas son las mismas que revisa registroscript.js, pero aquí se vuelven a
 * revisar porque lo que manda el navegador siempre se puede alterar.
 */
require_once __DIR__ . '/includes/api.php';           // incluye validaciones.php
require_once __DIR__ . '/includes/limites.php';

$sesion = iniciar_api('apartado.registro', true);
$esPublico = $sesion['id'] === null; // "Crear cuenta" desde el login, sin sesión

const QR_MAX_MB          = 1;
const REGISTROS_POR_HORA = 5;   // cuentas que se pueden crear desde una misma IP por hora
const REGIMENES          = ['605', '612', '626', '601', '616'];
const USOS_CFDI          = ['G01', 'G03', 'S01'];
const TITULOS            = ['Sr.', 'Sra.', 'Srta.', 'Ing.', 'Lic.', 'Mtr.', 'Ninguno de los anteriores'];
const GENEROS            = ['M', 'F', 'X'];
const REGEX_TEXTO        = '/^\p{L}+(?:[ \'’.-]\p{L}+)*$/u';
const REGEX_USUARIO      = '/^[A-Za-z0-9._-]{4,20}$/';

/** ¿El nombre de usuario ya existe (como usuario del sistema o en una solicitud pendiente)? */
function usuario_ocupado(PDO $pdo, string $usuario): bool
{
    $consulta = $pdo->prepare(
        "SELECT 1 FROM usuarios WHERE usuario = ?
         UNION SELECT 1 FROM solicitudes_registro WHERE usuario = ? AND estatus = 'pendiente' LIMIT 1"
    );
    $consulta->execute([$usuario, $usuario]);
    return (bool) $consulta->fetchColumn();
}

/** ¿El correo ya es de una cuenta o de una solicitud que no fue rechazada? */
function correo_ocupado(PDO $pdo, string $correo): bool
{
    $consulta = $pdo->prepare(
        "SELECT 1 FROM usuarios WHERE email = ?
         UNION SELECT 1 FROM solicitudes_registro WHERE email = ? AND estatus <> 'rechazada' LIMIT 1"
    );
    $consulta->execute([$correo, $correo]);
    return (bool) $consulta->fetchColumn();
}

$pdo = bd();

// ---------- Consultas: ¿el usuario o el correo están disponibles? ----------
if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['email'])) {
    $correo = mb_strtolower(trim((string) $_GET['email']));
    if (!correo_valido($correo)) {
        responder(200, ['ok' => true, 'disponible' => false]);
    }
    responder(200, ['ok' => true, 'disponible' => !correo_ocupado($pdo, $correo)]);
}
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

// Límite de cuentas nuevas por hora desde una misma IP (solo "Crear cuenta", no el administrador).
$claveRegistro = 'registro:ip:' . ip_cliente();
if ($esPublico) {
    $espera = limite_restante($pdo, $claveRegistro);
    if ($espera > 0) {
        responder(429, ['ok' => false, 'mensaje' => 'Se crearon demasiadas cuentas desde este equipo. Intenta de nuevo en '
            . (int) ceil($espera / 60) . ' minuto(s).']);
    }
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

// Datos de facturación (opcionales).
$conFactura = $marcado('chkFacturacion');
$f = [
    'rfc'     => mb_strtoupper($texto('factRfc')),
    'razon'   => $texto('factRazonSocial'),
    'regimen' => $texto('factRegimen'),
    'uso'     => $texto('factUsoCfdi'),
    'cp'      => $texto('factCodigoPostal'),
    'correo'  => mb_strtolower($texto('factCorreo')),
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
} elseif (!isset($errores['tituloCortesia'])) {
    // El título debe concordar con el género (si eligió "Prefiero no decirlo", cualquiera).
    if (($d['genero'] === 'M' && in_array($d['titulo'], TITULOS_FEMENINOS, true))
        || ($d['genero'] === 'F' && in_array($d['titulo'], TITULOS_MASCULINOS, true))) {
        $errores['tituloCortesia'] = 'El título «' . $d['titulo'] . '» no concuerda con el género elegido.';
    }
}

$textos = ['nombre' => 'nombre', 'apPaterno' => 'apPaterno', 'apMaterno' => 'apMaterno',
           'pais' => 'pais', 'estado' => 'estado', 'ciudad' => 'ciudad'];
foreach ($textos as $llave => $id) {
    if ($d[$llave] !== '' && (!preg_match(REGEX_TEXTO, $d[$llave]) || mb_strlen($d[$llave]) > 80)) {
        $errores[$id] = 'Solo puede contener letras y espacios.';
    }
}
// Nombre y apellidos: de 2 a 40 letras.
foreach (['nombre' => 'nombre', 'apPaterno' => 'apPaterno', 'apMaterno' => 'apMaterno'] as $llave => $id) {
    $largo = mb_strlen($d[$llave]);
    if ($d[$llave] !== '' && !isset($errores[$id]) && ($largo < NOMBRE_MIN || $largo > NOMBRE_MAX)) {
        $errores[$id] = 'Debe tener entre ' . NOMBRE_MIN . ' y ' . NOMBRE_MAX . ' letras.';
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

if ($d['email'] !== '') {
    if (!correo_valido($d['email'])) {
        $errores['email'] = 'Escribe un correo válido con dominio completo, por ejemplo ana@gmail.com.';
    } elseif (correo_ocupado($pdo, $d['email'])) {
        $errores['email'] = 'Ese correo ya está registrado. Usa otro o recupera tu contraseña.';
    }
}

if ($d['telefono'] !== '' && !preg_match('/^\d{' . TEL_DIGITOS . '}$/', $d['telefono'])) {
    $errores['numeroTelefonico'] = 'El número telefónico debe tener exactamente ' . TEL_DIGITOS . ' dígitos.';
}

// Horario de contacto: dentro del horario del taller y con al menos 1 hora de rango.
$ini = minutos_de($d['horaIni']);
$fin = minutos_de($d['horaFin']);
$abre = minutos_de(HORA_ABRE);
$cierra = minutos_de(HORA_CIERRA);
if ($d['horaIni'] !== '' && ($ini === null || $ini < $abre || $ini > $cierra)) {
    $errores['horarioContactoInicio'] = 'Elige una hora entre ' . HORA_ABRE . ' y ' . HORA_CIERRA . '.';
}
if ($d['horaFin'] !== '' && ($fin === null || $fin < $abre || $fin > $cierra)) {
    $errores['horarioContactoFin'] = 'Elige una hora entre ' . HORA_ABRE . ' y ' . HORA_CIERRA . '.';
} elseif ($ini !== null && $fin !== null && $fin - $ini < HORARIO_MIN_MIN) {
    $errores['horarioContactoFin'] = 'La hora final debe ser al menos 1 hora después de la inicial.';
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
if ($d['pass'] !== '' && ($motivo = error_password($d['pass'], $d['usuario'])) !== null) {
    $errores['contraseña'] = $motivo;
}
if ($d['pass2'] !== '' && $d['pass2'] !== $d['pass']) {
    $errores['confirmarContraseña'] = 'Las contraseñas no coinciden.';
}

if ($d['direccion'] !== '') {
    if (mb_strlen($d['direccion']) < DIRECCION_MIN || mb_strlen($d['direccion']) > 255) {
        $errores['direccion'] = 'Escribe la dirección completa (mínimo ' . DIRECCION_MIN . ' caracteres).';
    } elseif (!preg_match('/\d/', $d['direccion'])) {
        $errores['direccion'] = 'La dirección debe incluir el número de la casa o edificio.';
    }
}
if ($d['cp'] !== '' && !preg_match('/^\d{5}$/', $d['cp'])) {
    $errores['codigoPostal'] = 'El código postal debe tener 5 dígitos.';
} elseif ($d['cp'] !== '' && normalizar_texto($d['pais']) === 'mexico'
    && cp_corresponde_estado($d['cp'], $d['estado']) === false) {
    $errores['codigoPostal'] = 'El código postal no corresponde al estado de ' . $d['estado'] . '.';
}

// Datos de facturación: solo si se marcó la casilla.
if ($conFactura) {
    if (!rfc_valido($f['rfc'])) {
        $errores['factRfc'] = 'RFC no válido: 12 caracteres (persona moral) o 13 (persona física).';
    } elseif ($d['fechaNac'] !== '' && !rfc_coincide_fecha($f['rfc'], $d['fechaNac'])) {
        $errores['factRfc'] = 'La fecha del RFC no coincide con tu fecha de nacimiento.';
    }
    if (mb_strlen($f['razon']) < 3 || mb_strlen($f['razon']) > 120
        || !preg_match('/^[\p{L}\d][\p{L}\d .,&\'-]*$/u', $f['razon'])) {
        $errores['factRazonSocial'] = 'Escribe el nombre o razón social (de 3 a 120 caracteres).';
    }
    if (!in_array($f['regimen'], REGIMENES, true)) {
        $errores['factRegimen'] = 'Elige el régimen fiscal.';
    }
    if (!in_array($f['uso'], USOS_CFDI, true)) {
        $errores['factUsoCfdi'] = 'Elige el uso del CFDI.';
    }
    if (!preg_match('/^\d{5}$/', $f['cp'])) {
        $errores['factCodigoPostal'] = 'El código postal fiscal debe tener 5 dígitos.';
    }
    if (!correo_valido($f['correo'])) {
        $errores['factCorreo'] = 'Escribe un correo válido para recibir tus facturas.';
    }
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
$nombreCompleto = mb_substr(trim("{$d['nombre']} {$d['apPaterno']} {$d['apMaterno']}"), 0, 150);
$usuarioCreado = null;

try {
    $pdo->beginTransaction();

    // 1. "Crear cuenta" (sin sesión): la cuenta se crea de inmediato con el perfil cliente.
    if ($esPublico) {
        $pdo->prepare("INSERT INTO usuarios (usuario, nombre, email, rol, password) VALUES (?, ?, ?, 'cliente', ?)")
            ->execute([$d['usuario'], $nombreCompleto, $d['email'], $hash]);
        $usuarioCreado = (int) $pdo->lastInsertId();
    }

    // 2. Los datos completos del registro (pendiente si lo capturó el administrador).
    $pdo->prepare(
        'INSERT INTO solicitudes_registro
            (titulo, nombre, apellido_paterno, apellido_materno, genero, fecha_nacimiento, edad, email,
             telefono, horario_inicio, horario_fin, facebook, linkedin, whatsapp_qr, usuario, password,
             direccion, pais, estado, ciudad, codigo_postal, estatus, registrado_por_id,
             revisado_en, usuario_creado_id, ip)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([
        $d['titulo'], $d['nombre'], $d['apPaterno'], $d['apMaterno'] !== '' ? $d['apMaterno'] : null,
        $d['genero'], $d['fechaNac'], $edad, $d['email'], $d['telefono'], $d['horaIni'], $d['horaFin'],
        $d['facebook'] !== '' ? $d['facebook'] : null, $d['linkedin'] !== '' ? $d['linkedin'] : null,
        $archivoQr, $d['usuario'], $hash,
        $d['direccion'], $d['pais'], $d['estado'], $d['ciudad'], $d['cp'],
        $esPublico ? 'aprobada' : 'pendiente',
        $sesion['id'],                               // null = la persona se registró a sí misma
        $esPublico ? date('Y-m-d H:i:s') : null,
        $usuarioCreado,
        ip_cliente(),
    ]);
    $idSolicitud = (int) $pdo->lastInsertId();

    // 3. Datos de facturación (si los capturó).
    if ($conFactura) {
        $pdo->prepare(
            'INSERT INTO facturacion (solicitud_id, usuario_id, rfc, razon_social, regimen_fiscal, uso_cfdi, codigo_postal, correo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([$idSolicitud, $usuarioCreado, $f['rfc'], $f['razon'], $f['regimen'], $f['uso'], $f['cp'], $f['correo']]);
    }

    $pdo->commit();
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    borrar_archivo($archivoQr, 'qr');
    if ($e->getCode() === '23000') { // llave duplicada: otro registro ganó ese usuario o ese correo
        $campo = stripos($e->getMessage(), 'email') !== false
            ? ['email' => 'Ese correo ya está registrado. Usa otro o recupera tu contraseña.']
            : ['usuario' => 'Ese nombre de usuario ya está en uso. Elige otro.'];
        responder(422, ['ok' => false, 'errores' => $campo]);
    }
    responder(500, ['ok' => false, 'mensaje' => 'No se pudo guardar la solicitud. Inténtalo de nuevo.']);
}

if ($esPublico) {
    limite_sumar($pdo, $claveRegistro, REGISTROS_POR_HORA, 3600, 3600);
    registrar_bitacora('cuenta_creada', "La persona creó su cuenta (cliente): {$d['usuario']}", $usuarioCreado);
} else {
    registrar_bitacora('solicitud_capturada', "Solicitud #$idSolicitud para el usuario {$d['usuario']}");
}

responder(201, ['ok' => true, 'id' => $idSolicitud, 'usuario' => $d['usuario'], 'cuentaCreada' => $esPublico]);
