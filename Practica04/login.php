<?php
/**
 * MecaGest - Lógica del inicio de sesión (solo PHP, sin HTML).
 *
 * El diseño del login está en login.html; su formulario se envía aquí (POST).
 * Este archivo busca el usuario en la tabla "usuarios" de la base de datos (MySQL de XAMPP) y:
 *   - si son correctos, crea la sesión y envía a registrohorarios.html
 *   - si no, regresa a login.html?error=<código> para que la página muestre el mensaje
 */
require_once __DIR__ . '/includes/seguridad.php';
require_once __DIR__ . '/includes/permisos.php';
require_once __DIR__ . '/includes/conexion.php';
require_once __DIR__ . '/includes/limites.php';

// Intentos fallidos permitidos (se guardan en la base de datos, no en el navegador).
const INTENTOS_POR_USUARIO = MAX_INTENTOS; // 5 por usuario
const INTENTOS_POR_IP      = 20;           // 20 desde una misma computadora
const VENTANA_INTENTOS     = 15 * 60;      // se cuentan los de los últimos 15 minutos

iniciar_sesion();
sin_cache();

/** Redirige a otra página y termina el script. */
function ir_a(string $pagina): void
{
    header('Location: ' . $pagina, true, 303);
    exit;
}

// Si ya inició sesión, lo mandamos directo a la página principal.
if (estado_sesion() === 'ok') {
    ir_a('registrohorarios.html');
}
iniciar_sesion(); // por si estado_sesion() cerró una sesión vieja por inactividad

// Este archivo solo recibe el formulario; si alguien lo abre directo, va al diseño del login.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    ir_a('login.html');
}

$usuario    = trim($_POST['usuario'] ?? '');
$contrasena = $_POST['contrasena'] ?? '';

// 1. El formulario no salió de nuestra página (token CSRF incorrecto).
if (!verificar_csrf($_POST['csrf_token'] ?? null)) {
    ir_a('login.html?error=csrf');
}

// 2. Campos vacíos.
if ($usuario === '' || $contrasena === '') {
    ir_a('login.html?error=vacios');
}

// Claves de los contadores: por usuario y por IP.
$claveUsuario = 'login:u:' . mb_strtolower($usuario);
$claveIp      = 'login:ip:' . ip_cliente();

/** Regresa al login avisando cuántos minutos hay que esperar. */
function bloqueado(int $segundos): void
{
    ir_a('login.html?error=bloqueado&min=' . max(1, (int) ceil($segundos / 60)));
}

try {
    $pdo = conexion();

    // 3. Demasiados intentos fallidos (para ese usuario o desde esa IP): esperar.
    $espera = max(limite_restante($pdo, $claveUsuario), limite_restante($pdo, $claveIp));
    if ($espera > 0) {
        bloqueado($espera);
    }

    // 4. Se busca el usuario en la base de datos (consulta preparada: evita inyección SQL).
    $consulta = $pdo->prepare(
        'SELECT usuario, nombre, rol, password FROM usuarios WHERE usuario = ? AND activo = 1 LIMIT 1'
    );
    $consulta->execute([$usuario]);
    $registro = $consulta->fetch();
} catch (PDOException $e) {
    ir_a('login.html?error=bd');
}

// Si el usuario no existe se compara contra un hash falso, para que la respuesta
// tarde lo mismo y no se pueda adivinar qué usuarios existen.
$hash = $registro['password'] ?? '$2y$10$jvy1gEDgaqj7SGBh48FwGuLdBwMGfQWW4rh98i5TG1PLhfMundoEG';
$valida = password_verify($contrasena, $hash) && $registro && apartados_de($registro['rol']);

// 5. Datos correctos: se crea la sesión con el perfil (rol) del usuario.
if ($valida) {
    limite_limpiar($pdo, $claveUsuario);
    session_regenerate_id(true); // nuevo ID de sesión para evitar robo de sesión
    $_SESSION['usuario']           = $registro['usuario'];
    $_SESSION['nombre']            = $registro['nombre'];
    $_SESSION['rol']               = $registro['rol'];
    $_SESSION['ultimo_movimiento'] = time();

    ir_a('registrohorarios.html');
}

// 6. Datos incorrectos: se suma el intento (por usuario y por IP) y se responde
//    siempre con el mismo mensaje, para no revelar qué usuarios existen.
try {
    $espera = max(
        limite_sumar($pdo, $claveUsuario, INTENTOS_POR_USUARIO, VENTANA_INTENTOS, TIEMPO_BLOQUEO),
        limite_sumar($pdo, $claveIp, INTENTOS_POR_IP, VENTANA_INTENTOS, TIEMPO_BLOQUEO)
    );
} catch (PDOException $e) {
    ir_a('login.html?error=bd');
}
if ($espera > 0) {
    bloqueado($espera);
}
ir_a('login.html?error=credenciales');
