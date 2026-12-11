<?php
/**
 * MecaGest - Lógica del inicio de sesión (solo PHP, sin HTML).
 *
 * El diseño del login está en login.html; su formulario se envía aquí (POST).
 * Este archivo busca el usuario en la tabla "usuarios" de la base de datos y:
 *   - si son correctos, crea la sesión con los permisos de su perfil y envía a registrohorarios.html
 *   - si no, regresa a login.html?error=<código> para que la página muestre el mensaje
 *
 * Los intentos fallidos se guardan en la tabla "intentos_login" (no en la cookie),
 * así borrar la cookie no reinicia el contador.
 */
require_once __DIR__ . '/includes/seguridad.php';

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
iniciar_sesion(); // por si estado_sesion() cerró una sesión vieja

// Este archivo solo recibe el formulario; si alguien lo abre directo, va al diseño del login.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    ir_a('login.html');
}

$usuario    = mb_substr(trim((string) ($_POST['usuario'] ?? '')), 0, 50);
$contrasena = (string) ($_POST['contrasena'] ?? '');
$ip         = ip_cliente();

// 1. El formulario no salió de nuestra página (token CSRF incorrecto).
if (!verificar_csrf($_POST['csrf_token'] ?? null)) {
    ir_a('login.html?error=csrf');
}

// 2. Campos vacíos.
if ($usuario === '' || $contrasena === '') {
    ir_a('login.html?error=vacios');
}

try {
    $pdo = conexion();

    // Limpieza: los intentos de hace más de un día ya no sirven.
    $pdo->exec('DELETE FROM intentos_login WHERE creado < NOW() - INTERVAL 1 DAY');

    // 3. ¿Demasiados intentos fallidos recientes desde esta IP o contra este usuario?
    //    ($columna es siempre 'ip' o 'usuario', nunca un dato del usuario.)
    $revisar = function (string $columna, string $valor, int $maximo) use ($pdo): ?int {
        $consulta = $pdo->prepare(
            "SELECT COUNT(*) AS total, MIN(UNIX_TIMESTAMP(creado)) AS primero, UNIX_TIMESTAMP(NOW()) AS ahora
               FROM intentos_login
              WHERE $columna = ? AND creado > NOW() - INTERVAL " . TIEMPO_BLOQUEO . ' SECOND'
        );
        $consulta->execute([$valor]);
        $f = $consulta->fetch();
        if ((int) $f['total'] < $maximo) {
            return null;
        }
        // Minutos que faltan para que expire el intento más viejo de la ventana.
        return max(1, (int) ceil(((int) $f['primero'] + TIEMPO_BLOQUEO - (int) $f['ahora']) / 60));
    };
    $minutos = $revisar('ip', $ip, MAX_INTENTOS_IP) ?? $revisar('usuario', $usuario, MAX_INTENTOS_USUARIO);
    if ($minutos !== null) {
        registrar_bitacora('login_bloqueado', "Usuario intentado: $usuario");
        ir_a('login.html?error=bloqueado&min=' . $minutos);
    }

    // 4. Se busca el usuario activo (consulta preparada: evita inyección SQL).
    $consulta = $pdo->prepare(
        'SELECT u.id, u.usuario, u.nombre, u.rol, u.password, r.nombre AS perfil
           FROM usuarios u JOIN roles r ON r.clave = u.rol
          WHERE u.usuario = ? AND u.activo = 1
          LIMIT 1'
    );
    $consulta->execute([$usuario]);
    $registro = $consulta->fetch();

    // Si el usuario no existe se compara contra un hash falso, para que la respuesta
    // tarde lo mismo y no se pueda adivinar qué usuarios existen.
    $hash = $registro['password'] ?? '$2y$10$jvy1gEDgaqj7SGBh48FwGuLdBwMGfQWW4rh98i5TG1PLhfMundoEG';
    $valida = password_verify($contrasena, $hash) && $registro;

    // 5. Datos correctos: se crea la sesión con el perfil y sus permisos.
    if ($valida) {
        $pdo->prepare('DELETE FROM intentos_login WHERE usuario = ? OR ip = ?')->execute([$usuario, $ip]);

        session_regenerate_id(true); // nuevo ID de sesión para evitar robo de sesión
        cargar_usuario_en_sesion($pdo, $registro);
        $_SESSION['ultimo_movimiento'] = time();
        registrar_bitacora('inicio_sesion', 'Perfil: ' . $registro['perfil']);

        ir_a('registrohorarios.html');
    }

    // 6. Datos incorrectos: se anota el intento y siempre el mismo mensaje.
    $pdo->prepare('INSERT INTO intentos_login (usuario, ip) VALUES (?, ?)')->execute([$usuario, $ip]);
    registrar_bitacora('login_fallido', "Usuario intentado: $usuario", $registro ? (int) $registro['id'] : null);
} catch (PDOException $e) {
    ir_a('login.html?error=bd');
}

ir_a('login.html?error=credenciales');
