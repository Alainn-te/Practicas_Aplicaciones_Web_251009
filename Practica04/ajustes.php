<?php
/**
 * MecaGest - Preferencias de "Ajustes" guardadas por usuario (solo PHP, responde JSON).
 * Así los colores y el volumen siguen al usuario en cualquier computadora.
 *
 *   GET  ajustes.php -> { ok, ajustes: {fontColor, bgColor, volumen, previo, silenciado} | null }
 *   POST ajustes.php (JSON, header X-CSRF-Token) con esos mismos campos.
 */
require_once __DIR__ . '/includes/api.php';

$sesion = iniciar_api('apartado.ajustes');
$pdo = bd();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $c = $pdo->prepare('SELECT datos FROM ajustes WHERE usuario_id = ?');
    $c->execute([$sesion['id']]);
    $datos = $c->fetchColumn();
    responder(200, ['ok' => true, 'ajustes' => $datos ? json_decode($datos, true) : null]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'mensaje' => 'Método no permitido.']);
}

// Solo se guardan los campos conocidos y con valores válidos.
$entrada = leer_json();
$color = fn($v): ?string => is_string($v) && preg_match('/^#[0-9a-f]{6}$/i', $v) ? strtolower($v) : null;
$nivel = fn($v): int => max(0, min(100, (int) $v));
$ajustes = [
    'fontColor'  => $color($entrada['fontColor'] ?? null),
    'bgColor'    => $color($entrada['bgColor'] ?? null),
    'volumen'    => $nivel($entrada['volumen'] ?? 50),
    'previo'     => $nivel($entrada['previo'] ?? 50),
    'silenciado' => (bool) ($entrada['silenciado'] ?? false),
];

try {
    $pdo->prepare('INSERT INTO ajustes (usuario_id, datos) VALUES (?, ?) ON DUPLICATE KEY UPDATE datos = VALUES(datos)')
        ->execute([$sesion['id'], json_encode($ajustes)]);
} catch (PDOException $e) {
    responder(500, ['ok' => false, 'mensaje' => 'No se pudieron guardar tus ajustes.']);
}
responder(200, ['ok' => true, 'ajustes' => $ajustes]);
