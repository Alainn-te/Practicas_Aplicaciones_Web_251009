-- =====================================================================
--  MecaGest - Actualización 2: préstamo y devolución de herramientas.
--
--  Úsalo UNA sola vez, después de database/actualizar_mecagest.sql, si ya tienes
--  la base "mecagest" con datos. No borra nada. Agrega:
--    - inventario.prestable: 1 = herramienta (se presta y se devuelve),
--                            0 = refacción (se gasta).
--    - estatus "en_espera" (no hay suficientes libres: se avisa al desocuparse)
--      y "devuelta" (la herramienta regresó al inventario).
--    - devuelto_en y aviso_pendiente en herramientas_solicitadas.
--
--  Cómo correrlo:
--    - phpMyAdmin: elige la base "mecagest" -> pestaña "Importar" -> este archivo.
--    - MySQL Workbench: File > Open SQL Script -> este archivo -> ejecutar (rayo).
--  Si es una instalación nueva, importa mejor database/mecagest.sql (ya lo trae).
-- =====================================================================

SET NAMES utf8mb4;
USE mecagest;

ALTER TABLE inventario
  ADD COLUMN prestable TINYINT(1) NOT NULL DEFAULT 0 AFTER unidad;

UPDATE inventario SET prestable = 1 WHERE categoria LIKE 'Herramienta%';

ALTER TABLE herramientas_solicitadas
  MODIFY estatus ENUM('en_espera', 'solicitada', 'aprobada', 'entregada', 'devuelta', 'rechazada') NOT NULL DEFAULT 'solicitada',
  ADD COLUMN devuelto_en     TIMESTAMP  NULL AFTER revisado_por_id,
  ADD COLUMN aviso_pendiente TINYINT(1) NOT NULL DEFAULT 0 AFTER devuelto_en,
  ADD KEY ix_herramientas_pieza_estatus (pieza_clave, estatus),
  ADD KEY ix_herramientas_aviso (solicitado_por_id, aviso_pendiente);
