<?php
/**
 * MecaGest - Estado de la sesión (solo PHP, responde en JSON).
 *
 * Lo consultan con fetch():
 *   - login.html (login.js): para obtener el token CSRF y saber si ya hay sesión.
 *   - registrohorarios.html (sesion.js): para saber si puede mostrarse, el nombre
 *     del usuario y el token CSRF del botón "Cerrar sesión".
 *
 * Respuesta:
 *   { "estado": "ok" | "requerida" | "inactividad", "usuario": ..., "nombre": ..., "csrf": ... }
 */
require_once __DIR__ . '/includes/seguridad.php';

sin_cache();
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

$estado = estado_sesion();
iniciar_sesion(); // si la sesión se cerró por inactividad, se abre una nueva para el token

$respuesta = [
    'estado' => $estado,
    'csrf'   => token_csrf(),
];

if ($estado === 'ok') {
    $respuesta['usuario'] = $_SESSION['usuario'];
    $respuesta['nombre']  = $_SESSION['nombre'];
}

echo json_encode($respuesta, JSON_UNESCAPED_UNICODE);
