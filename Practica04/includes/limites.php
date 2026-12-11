<?php
/**
 * MecaGest - Límites de intentos guardados en la base de datos (tabla intentos_acceso).
 *
 * Antes los intentos fallidos se contaban en la sesión del navegador: bastaba con borrar
 * las cookies para volver a empezar. Ahora se guardan en el servidor por una "clave":
 *   login:u:<usuario>   login:ip:<ip>   registro:ip:<ip>   recuperar:u:<usuario>
 */

/** IP de quien hace la petición. */
function ip_cliente(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? 'desconocida'), 0, 45);
}

/** Segundos que faltan para que la clave se desbloquee (0 = no está bloqueada). */
function limite_restante(PDO $pdo, string $clave): int
{
    $consulta = $pdo->prepare('SELECT bloqueado_hasta FROM intentos_acceso WHERE clave = ?');
    $consulta->execute([$clave]);
    return max(0, (int) $consulta->fetchColumn() - time());
}

/**
 * Suma un intento a la clave. Si en la ventana de tiempo se llega al máximo,
 * la clave queda bloqueada $bloqueo segundos. Devuelve los segundos de bloqueo (0 si no).
 */
function limite_sumar(PDO $pdo, string $clave, int $maximo, int $ventana, int $bloqueo): int
{
    $ahora = time();
    $consulta = $pdo->prepare('SELECT intentos, actualizado FROM intentos_acceso WHERE clave = ?');
    $consulta->execute([$clave]);
    $fila = $consulta->fetch();

    // Si el último intento fue hace más tiempo que la ventana, se empieza de cero.
    $intentos = ($fila && $ahora - (int) $fila['actualizado'] <= $ventana) ? (int) $fila['intentos'] + 1 : 1;
    $hasta = 0;
    if ($intentos >= $maximo) {
        $hasta = $ahora + $bloqueo;
        $intentos = 0;
    }

    $pdo->prepare(
        'INSERT INTO intentos_acceso (clave, intentos, bloqueado_hasta, actualizado) VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE intentos = VALUES(intentos), bloqueado_hasta = VALUES(bloqueado_hasta),
                                 actualizado = VALUES(actualizado)'
    )->execute([$clave, $intentos, $hasta, $ahora]);

    return $hasta ? $bloqueo : 0;
}

/** Borra los intentos de la clave (por ejemplo, al iniciar sesión correctamente). */
function limite_limpiar(PDO $pdo, string $clave): void
{
    $pdo->prepare('DELETE FROM intentos_acceso WHERE clave = ?')->execute([$clave]);
}
