-- =====================================================================
--  MecaGest - Actualizar una base "mecagest" que YA existe, sin borrar datos.
--
--  Úsalo UNA sola vez si ya habías importado database/mecagest.sql de la versión
--  con roles, citas, vehículos e inventario (14 tablas) y quieres agregar lo nuevo:
--    - "Crear cuenta" desde el login (solicitudes sin quien las capture)
--    - límite de cuentas por hora y de "¿Olvidaste tu contraseña?" (intentos_acceso)
--    - datos de facturación del registro (facturacion)
--    - correos y RFC que no se repiten
--
--  Cómo correrlo:
--    - phpMyAdmin: elige la base "mecagest" -> pestaña "Importar" -> este archivo.
--    - MySQL Workbench: File > Open SQL Script -> este archivo -> ejecutar (rayo).
--  Si es una instalación nueva, importa mejor database/mecagest.sql (crea todo).
-- =====================================================================

SET NAMES utf8mb4;
USE mecagest;

-- Solicitudes: quien la captura puede ser nadie ("Crear cuenta"), se guarda la IP
-- y se buscan rápido por correo y por usuario creado.
ALTER TABLE solicitudes_registro
  MODIFY registrado_por_id INT UNSIGNED NULL,
  ADD COLUMN ip VARCHAR(45) NULL AFTER usuario_creado_id,
  ADD KEY ix_solicitudes_email (email),
  ADD KEY ix_solicitudes_usuario_creado (usuario_creado_id);

-- Correos de usuario y RFC sin repetir.
ALTER TABLE usuarios ADD UNIQUE KEY uk_usuarios_email (email);
ALTER TABLE cuentas  ADD UNIQUE KEY uk_cuentas_rfc (rfc);

-- Datos de facturación (opcionales) capturados al final del formulario de Registro.
CREATE TABLE IF NOT EXISTS facturacion (
  solicitud_id    INT UNSIGNED NOT NULL,
  usuario_id      INT UNSIGNED NULL,
  rfc             VARCHAR(13)  NOT NULL,
  razon_social    VARCHAR(120) NOT NULL,
  regimen_fiscal  CHAR(3)      NOT NULL,
  uso_cfdi        CHAR(3)      NOT NULL,
  codigo_postal   CHAR(5)      NOT NULL,
  correo          VARCHAR(150) NOT NULL,
  creado          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (solicitud_id),
  KEY ix_facturacion_usuario (usuario_id),
  CONSTRAINT fk_facturacion_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes_registro (id) ON DELETE CASCADE,
  CONSTRAINT fk_facturacion_usuario   FOREIGN KEY (usuario_id)   REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Límites de "Crear cuenta" y "¿Olvidaste tu contraseña?".
CREATE TABLE IF NOT EXISTS intentos_acceso (
  clave            VARCHAR(190) NOT NULL,
  intentos         INT UNSIGNED NOT NULL DEFAULT 0,
  bloqueado_hasta  INT UNSIGNED NOT NULL DEFAULT 0,
  actualizado      INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
