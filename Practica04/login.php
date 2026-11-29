<?php
/**
 * MecaGest - Inicio de sesión.
 * Compara el usuario y la contraseña con la lista de includes/usuarios.php
 * y, si son correctos, envía al usuario a registrohorarios.php
 */
require_once __DIR__ . '/includes/seguridad.php';

iniciar_sesion();
sin_cache();

// Si ya inició sesión, lo mandamos directo a la página principal.
if (!empty($_SESSION['usuario'])) {
    header('Location: registrohorarios.php');
    exit;
}

$usuarios = require __DIR__ . '/includes/usuarios.php';
$error    = '';
$aviso    = '';
$usuario  = '';

// Mensajes que llegan por la URL. Solo se aceptan estos valores (nunca se imprime lo que venga en la URL).
$mensajes = [
    'requerida'   => 'Inicia sesión para acceder al sistema.',
    'inactividad' => 'Tu sesión se cerró por inactividad. Vuelve a iniciar sesión.',
    'salida'      => 'Cerraste sesión correctamente.',
];
$motivo = $_GET['motivo'] ?? '';
if (isset($mensajes[$motivo])) {
    $aviso = $mensajes[$motivo];
}

// Contador de intentos fallidos guardado en la sesión.
$_SESSION['intentos'] = $_SESSION['intentos'] ?? 0;
$_SESSION['bloqueado_hasta'] = $_SESSION['bloqueado_hasta'] ?? 0;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $usuario    = trim($_POST['usuario'] ?? '');
    $contrasena = $_POST['contrasena'] ?? '';

    if (!verificar_csrf($_POST['csrf_token'] ?? null)) {
        // 1. El formulario no salió de esta página.
        $error = 'El formulario caducó. Recarga la página e inténtalo de nuevo.';

    } elseif (time() < $_SESSION['bloqueado_hasta']) {
        // 2. Demasiados intentos fallidos: esperar.
        $minutos = ceil(($_SESSION['bloqueado_hasta'] - time()) / 60);
        $error = "Demasiados intentos fallidos. Intenta de nuevo en $minutos minuto(s).";

    } elseif ($usuario === '' || $contrasena === '') {
        // 3. Campos vacíos.
        $error = 'Escribe tu usuario y tu contraseña.';

    } elseif (isset($usuarios[$usuario]) && password_verify($contrasena, $usuarios[$usuario]['password'])) {
        // 4. Datos correctos: se crea la sesión.
        session_regenerate_id(true); // nuevo ID de sesión para evitar robo de sesión
        $_SESSION['usuario']           = $usuario;
        $_SESSION['nombre']            = $usuarios[$usuario]['nombre'];
        $_SESSION['ultimo_movimiento'] = time();
        $_SESSION['intentos']          = 0;

        header('Location: registrohorarios.php');
        exit;

    } else {
        // 5. Datos incorrectos: mismo mensaje siempre, para no revelar qué usuarios existen.
        $_SESSION['intentos']++;
        if ($_SESSION['intentos'] >= MAX_INTENTOS) {
            $_SESSION['bloqueado_hasta'] = time() + TIEMPO_BLOQUEO;
            $_SESSION['intentos'] = 0;
        }
        $error = 'Usuario o contraseña incorrectos.';
    }
}

$csrf = token_csrf();
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex, nofollow">
    <title>MecaGest | Iniciar sesión</title>
    <link rel="stylesheet" href="styless/login.css">
    <script src="login.js" defer></script>
</head>
<body class="login-body">

<main class="login-layout">

    <!-- Panel de marca -->
    <section class="login-brand" aria-hidden="true">
        <div class="brand-content">
            <div class="brand-logo">
                <span class="brand-gear">⚙</span>
                <span class="brand-name">MecaGest</span>
            </div>
            <h2 class="brand-title">Gestión inteligente para tu taller mecánico</h2>
            <ul class="brand-features">
                <li><span>📅</span> Agenda y seguimiento de citas</li>
                <li><span>🔧</span> Control de herramientas y refacciones</li>
                <li><span>👤</span> Registro de clientes y unidades</li>
            </ul>
        </div>
        <p class="brand-foot">Acceso exclusivo para personal autorizado</p>
    </section>

    <!-- Formulario -->
    <section class="login-panel">
        <div class="login-card">
            <header class="login-header">
                <span class="login-badge">🔒 Acceso seguro</span>
                <h1>Iniciar sesión</h1>
                <p>Ingresa tus credenciales para continuar.</p>
            </header>

            <?php if ($aviso && !$error): ?>
                <div class="alert alert-info" role="status"><?= e($aviso) ?></div>
            <?php endif; ?>

            <?php if ($error): ?>
                <div class="alert alert-error" role="alert"><?= e($error) ?></div>
            <?php endif; ?>

            <form method="post" action="login.php" class="login-form" autocomplete="on" novalidate>
                <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">

                <div class="field">
                    <label for="usuario">Usuario</label>
                    <div class="input-wrap">
                        <span class="input-icon" aria-hidden="true">👤</span>
                        <input type="text" id="usuario" name="usuario"
                               value="<?= e($usuario) ?>"
                               maxlength="50" autocomplete="username"
                               autocapitalize="none" spellcheck="false"
                               <?= $usuario === '' ? 'autofocus' : '' ?>
                               placeholder="Tu nombre de usuario">
                    </div>
                </div>

                <div class="field">
                    <label for="contrasena">Contraseña</label>
                    <div class="input-wrap">
                        <span class="input-icon" aria-hidden="true">🔑</span>
                        <input type="password" id="contrasena" name="contrasena"
                               maxlength="128" autocomplete="current-password" required
                               <?= $usuario !== '' ? 'autofocus' : '' ?>
                               placeholder="Tu contraseña">
                        <button type="button" class="toggle-pass" id="togglePass"
                                aria-label="Mostrar contraseña" aria-pressed="false">Mostrar</button>
                    </div>
                    <p class="caps-warning" id="capsWarning" hidden>⚠ Bloq Mayús está activado</p>
                </div>

                <button type="submit" class="btn-login" id="btnLogin">
                    <span>Entrar</span>
                </button>
            </form>

            <ul class="security-notes">
                <li>Conexión protegida con token anti-CSRF</li>
                <li>Bloqueo tras <?= MAX_INTENTOS ?> intentos fallidos</li>
                <li>Cierre automático tras <?= TIEMPO_INACTIVIDAD / 60 ?> min de inactividad</li>
            </ul>
        </div>
        <footer class="login-footer">© <?= date('Y') ?> MecaGest · Taller Mecánico</footer>
    </section>

</main>

</body>
</html>
