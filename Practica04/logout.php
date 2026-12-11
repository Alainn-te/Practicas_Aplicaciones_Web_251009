<?php
/**
 * MecaGest - Cerrar sesión (solo PHP, sin HTML).
 * Solo funciona desde el botón "Cerrar sesión" de registrohorarios.html (POST con token CSRF),
 * así ningún enlace de otra página puede cerrar la sesión del usuario.
 */
require_once __DIR__ . '/includes/seguridad.php';

iniciar_sesion();
sin_cache();

if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !verificar_csrf($_POST['csrf_token'] ?? null)) {
    header('Location: registrohorarios.html', true, 303);
    exit;
}

if (!empty($_SESSION['usuario_id'])) {
    registrar_bitacora('cierre_sesion');
}
cerrar_sesion();
header('Location: login.html?motivo=salida', true, 303);
exit;
