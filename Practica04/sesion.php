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
 *   { "estado": "ok" | "requerida" | "inactividad", "usuario": ..., "nombre": ...,
 *     "rol": "admin" | "gerente" | "cliente", "perfil": "Administrador", "apartados": [...], "csrf": ... }
 *
 * "apartados" son las secciones del menú que el perfil puede ver (includes/permisos.php).
 */
require_once __DIR__ . '/includes/api.php'; // seguridad, permisos, conexión y cuenta_activa()

sin_cache();
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

$estado = estado_sesion();
if ($estado === 'ok' && !cuenta_activa()) {
    cerrar_sesion(); // el administrador desactivó la cuenta
    $estado = 'requerida';
}
iniciar_sesion(); // si la sesión se cerró por inactividad, se abre una nueva para el token

$respuesta = [
    'estado'      => $estado,
    'csrf'        => token_csrf(),
    'inactividad' => TIEMPO_INACTIVIDAD, // segundos sin actividad antes de cerrar la sesión
];

if ($estado === 'ok') {
    $respuesta['usuario'] = $_SESSION['usuario'];
    $respuesta['nombre']    = $_SESSION['nombre'];
    $respuesta['rol']       = $_SESSION['rol'] ?? '';
    $respuesta['perfil']    = nombre_perfil($respuesta['rol']);
    $respuesta['apartados'] = apartados_de($respuesta['rol']);
}

echo json_encode($respuesta, JSON_UNESCAPED_UNICODE);
