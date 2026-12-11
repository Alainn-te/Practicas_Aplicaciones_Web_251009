<?php
/**
 * MecaGest - Estado de la sesión (solo PHP, responde en JSON).
 *
 * Lo consultan con fetch():
 *   - login.html (login.js): para obtener el token CSRF y saber si ya hay sesión.
 *   - registrohorarios.html (sesion.js): para saber si puede mostrarse, el nombre
 *     del usuario, su perfil, sus permisos y el token CSRF.
 *
 * Respuesta:
 *   { "estado": "ok" | "requerida" | "inactividad" | "desactivada", "inactividad": 900,
 *     "id": 1, "usuario": ..., "nombre": ..., "rol": "admin", "perfil": "Administrador",
 *     "apartados": [...], "permisos": [...], "csrf": ... }
 *
 * "apartados" son las pestañas del menú que el perfil puede ver y "permisos" lo
 * que puede hacer dentro (ambos salen de la tabla rol_permisos). La página solo
 * los usa para mostrar u ocultar cosas: cada archivo PHP los vuelve a revisar.
 */
require_once __DIR__ . '/includes/seguridad.php';
require_once __DIR__ . '/includes/permisos.php';

sin_cache();
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

$estado = estado_sesion();
iniciar_sesion(); // si la sesión se cerró, se abre una nueva para el token

$respuesta = [
    'estado'      => $estado,
    'csrf'        => token_csrf(),
    'inactividad' => TIEMPO_INACTIVIDAD, // segundos sin actividad antes de cerrar la sesión (aviso previo en sesion.js)
];

if ($estado === 'ok') {
    $respuesta['id']        = (int) $_SESSION['usuario_id'];
    $respuesta['usuario']   = $_SESSION['usuario'];
    $respuesta['nombre']    = $_SESSION['nombre'];
    $respuesta['rol']       = $_SESSION['rol'];
    $respuesta['perfil']    = $_SESSION['perfil'];
    $respuesta['apartados'] = apartados_permitidos();
    $respuesta['permisos']  = $_SESSION['permisos'];
}

echo json_encode($respuesta, JSON_UNESCAPED_UNICODE);
