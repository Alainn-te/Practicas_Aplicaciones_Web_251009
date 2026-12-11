<?php
/**
 * MecaGest - Consulta de la bitácora de actividad (solo PHP, responde JSON).
 * Permiso: "bitacora.ver" (admin).
 *
 *   GET bitacora.php -> { ok, registros: [{fecha, usuario, accion, detalle, ip}, ...] }  (últimos 100)
 */
require_once __DIR__ . '/includes/api.php';

iniciar_api('bitacora.ver');
$pdo = bd();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

$registros = $pdo->query(
    'SELECT b.creado AS fecha, u.usuario, b.accion, b.detalle, b.ip
       FROM bitacora b LEFT JOIN usuarios u ON u.id = b.usuario_id
      ORDER BY b.id DESC
      LIMIT 100'
)->fetchAll();

responder(200, ['ok' => true, 'registros' => $registros]);
