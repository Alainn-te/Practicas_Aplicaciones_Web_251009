<?php
/**
 * MecaGest - Reglas de validación compartidas por registro.php, cuenta.php y recuperar.php.
 * Son las mismas que revisa registroscript.js en el navegador; aquí se vuelven a revisar
 * porque lo que manda el navegador siempre se puede alterar.
 */

const EDAD_MINIMA      = 18;
const TEL_DIGITOS      = 10;
const NOMBRE_MIN       = 2;     // nombre y apellidos
const NOMBRE_MAX       = 40;
const DIRECCION_MIN    = 10;
const PASSWORD_MIN     = 8;
const HORA_ABRE        = '08:00'; // horario del taller para contactar
const HORA_CIERRA      = '20:00';
const HORARIO_MIN_MIN  = 60;      // rango mínimo de contacto, en minutos

const TITULOS_MASCULINOS = ['Sr.'];
const TITULOS_FEMENINOS  = ['Sra.', 'Srta.'];

// RFC: 3 letras (persona moral) o 4 (persona física) + fecha AAMMDD + homoclave de 3.
const REGEX_RFC = '/^[A-ZÑ&]{3,4}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[A-Z0-9]{3}$/u';

// Primeros 2 dígitos del código postal de cada estado de México (SEPOMEX).
const CP_ESTADOS = [
    ['Ciudad de México', 1, 16],   ['Aguascalientes', 20, 20],   ['Baja California', 21, 22],
    ['Baja California Sur', 23, 23], ['Campeche', 24, 24],       ['Coahuila', 25, 27],
    ['Colima', 28, 28],            ['Chiapas', 29, 30],          ['Chihuahua', 31, 33],
    ['Durango', 34, 35],           ['Guanajuato', 36, 38],       ['Guerrero', 39, 41],
    ['Hidalgo', 42, 43],           ['Jalisco', 44, 49],          ['Estado de México', 50, 57],
    ['Michoacán', 58, 61],         ['Morelos', 62, 62],          ['Nayarit', 63, 63],
    ['Nuevo León', 64, 67],        ['Oaxaca', 68, 71],           ['Puebla', 72, 75],
    ['Querétaro', 76, 76],         ['Quintana Roo', 77, 77],     ['San Luis Potosí', 78, 79],
    ['Sinaloa', 80, 82],           ['Sonora', 83, 85],           ['Tabasco', 86, 86],
    ['Tamaulipas', 87, 89],        ['Tlaxcala', 90, 90],         ['Veracruz', 91, 96],
    ['Yucatán', 97, 97],           ['Zacatecas', 98, 99],
];

/** Minúsculas y sin acentos: "Michoacán" -> "michoacan". */
function normalizar_texto(string $texto): string
{
    $texto = mb_strtolower(trim($texto));
    return strtr($texto, ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n']);
}

/**
 * ¿El código postal corresponde al estado?
 * Devuelve null si el estado no está en el catálogo (no se puede revisar).
 */
function cp_corresponde_estado(string $cp, string $estado): ?bool
{
    $buscado = normalizar_texto($estado);
    if ($buscado === 'mexico') {
        $buscado = 'estado de mexico';
    }
    foreach (CP_ESTADOS as [$nombre, $desde, $hasta]) {
        if (normalizar_texto($nombre) === $buscado) {
            $prefijo = (int) substr($cp, 0, 2);
            return $prefijo >= $desde && $prefijo <= $hasta;
        }
    }
    return null;
}

/** Correo válido y con dominio completo (ana@correo.com, no ana@correo). */
function correo_valido(string $correo): bool
{
    return strlen($correo) <= 150
        && filter_var($correo, FILTER_VALIDATE_EMAIL) !== false
        && preg_match('/@[^@\s]+\.[a-z]{2,}$/i', $correo) === 1;
}

/** Devuelve el motivo por el que la contraseña no es segura, o null si está bien. */
function error_password(string $pass, string $usuario = ''): ?string
{
    if (strlen($pass) < PASSWORD_MIN || strlen($pass) > 128) {
        return 'La contraseña debe tener al menos ' . PASSWORD_MIN . ' caracteres.';
    }
    if (!preg_match('/[a-z]/', $pass) || !preg_match('/[A-Z]/', $pass) || !preg_match('/\d/', $pass)) {
        return 'La contraseña debe tener al menos una minúscula, una mayúscula y un número.';
    }
    if ($usuario !== '' && stripos($pass, $usuario) !== false) {
        return 'La contraseña no puede contener tu nombre de usuario.';
    }
    return null;
}

/** "09:30" -> 570 minutos; null si no es una hora válida. */
function minutos_de(string $hora): ?int
{
    if (!preg_match('/^([01]\d|2[0-3]):([0-5]\d)$/', $hora, $m)) {
        return null;
    }
    return (int) $m[1] * 60 + (int) $m[2];
}

/** ¿El RFC tiene un formato válido? */
function rfc_valido(string $rfc): bool
{
    return preg_match(REGEX_RFC, $rfc) === 1;
}

/**
 * ¿La fecha del RFC (AAMMDD) coincide con la fecha de nacimiento (AAAA-MM-DD)?
 * Solo aplica a personas físicas (RFC de 13 caracteres).
 */
function rfc_coincide_fecha(string $rfc, string $fechaNacimiento): bool
{
    if (mb_strlen($rfc) !== 13 || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $fechaNacimiento)) {
        return true;
    }
    $esperado = substr($fechaNacimiento, 2, 2) . substr($fechaNacimiento, 5, 2) . substr($fechaNacimiento, 8, 2);
    return mb_substr($rfc, 4, 6) === $esperado;
}
