<?php
/**
 * MecaGest - Conexión a la base de datos MySQL / MariaDB de XAMPP.
 *
 * Valores por defecto de XAMPP: servidor "localhost", usuario "root" y sin contraseña.
 *
 * La contraseña de MySQL NO se escribe aquí (este archivo se sube a GitHub).
 * Cada computadora la pone en includes/conexion.local.php, que no se sube:
 * copia includes/conexion.local.ejemplo.php con ese nombre y escribe tu contraseña.
 * Si no existe, se usa la de XAMPP recién instalado (vacía).
 */
const DB_SERVIDOR = 'localhost';
const DB_PUERTO   = 3306;
const DB_NOMBRE   = 'mecagest';
const DB_USUARIO  = 'root';

$__local = is_file(__DIR__ . '/conexion.local.php') ? require __DIR__ . '/conexion.local.php' : [];
define('DB_CONTRASENA', is_array($__local) ? (string) ($__local['contrasena'] ?? '') : '');
unset($__local);

/**
 * Devuelve la conexión PDO (se crea una sola vez por petición).
 * Lanza PDOException si MySQL no está iniciado o no existe la base de datos.
 */
function conexion(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $dsn = 'mysql:host=' . DB_SERVIDOR . ';port=' . DB_PUERTO . ';dbname=' . DB_NOMBRE . ';charset=utf8mb4';
        $pdo = new PDO($dsn, DB_USUARIO, DB_CONTRASENA, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION, // errores como excepciones
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,                  // consultas preparadas reales
        ]);
    }
    return $pdo;
}
