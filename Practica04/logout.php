<?php
/**
 * MecaGest - Cerrar sesión.
 * Solo funciona desde el botón "Cerrar sesión" (POST con token CSRF),
 * así ningún enlace de otra página puede cerrar la sesión del usuario.
 */
require_once __DIR__ . '/includes/seguridad.php';

iniciar_sesion();

if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !verificar_csrf($_POST['csrf_token'] ?? null)) {
    header('Location: registrohorarios.php');
    exit;
}

cerrar_sesion();
header('Location: login.php?motivo=salida');
exit;
