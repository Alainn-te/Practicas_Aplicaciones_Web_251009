-- =====================================================================
--  MecaGest - Base de datos (MySQL / MariaDB de XAMPP)
--
--  Cómo importarla:
--    1. En el panel de XAMPP inicia "Apache" y "MySQL".
--    2. Abre http://localhost/phpmyadmin
--    3. Pestaña "Importar" -> elige este archivo -> "Importar".
--  (Crea la base "mecagest" con sus tablas y los 3 usuarios de prueba.)
--
--  Usuarios de prueba:
--    usuario    contraseña    perfil
--    admin      alain_2007    Administrador
--    cliente    alain_5007    Cliente
--    gerente    alain_3007    Gerente
-- =====================================================================

-- Los textos del archivo están en UTF-8 (acentos y ñ).
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS mecagest
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE mecagest;

-- Se borran en orden inverso por las llaves foráneas.
DROP TABLE IF EXISTS intentos_acceso;
DROP TABLE IF EXISTS facturacion;
DROP TABLE IF EXISTS herramientas_solicitadas;
DROP TABLE IF EXISTS solicitudes_registro;
DROP TABLE IF EXISTS cuentas;
DROP TABLE IF EXISTS usuarios;

-- ---------------------------------------------------------------------
-- Usuarios que pueden iniciar sesión y su perfil (rol).
-- La contraseña se guarda como HASH (password_hash de PHP), nunca tal cual.
-- ---------------------------------------------------------------------
CREATE TABLE usuarios (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario    VARCHAR(50)  NOT NULL,
  nombre     VARCHAR(100) NOT NULL,
  rol        ENUM('admin', 'gerente', 'cliente') NOT NULL,
  password   VARCHAR(255) NOT NULL,
  activo     TINYINT(1)   NOT NULL DEFAULT 1,
  creado     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_usuarios_usuario (usuario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO usuarios (usuario, nombre, rol, password) VALUES
  ('admin',   'Administrador MecaGest', 'admin',   '$2y$10$6j71TVYFJdpf1YoIfxJS9O2cE6AsccEeFZR27cV06.ZBj7fJ.aI/a'), -- alain_2007
  ('cliente', 'Cliente MecaGest',       'cliente', '$2y$10$Zdwt4uoGuVKGfSRtujF9NuifbU0vbZslarEKuHbnEpzeyRQufe6BK'), -- alain_5007
  ('gerente', 'Gerente MecaGest',       'gerente', '$2y$10$jOcVhdxThg/pF97Agkg9S.EQf0GsejUI97InFjdz/qiM9UG4DxYQK'); -- alain_3007

-- ---------------------------------------------------------------------
-- Solicitudes de cuenta capturadas en el formulario "Registro".
-- ---------------------------------------------------------------------
CREATE TABLE solicitudes_registro (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  titulo            VARCHAR(30)  NOT NULL,
  nombre            VARCHAR(80)  NOT NULL,
  apellido_paterno  VARCHAR(80)  NOT NULL,
  apellido_materno  VARCHAR(80)  NULL,
  genero            CHAR(1)      NOT NULL,
  fecha_nacimiento  DATE         NOT NULL,
  edad              TINYINT UNSIGNED NOT NULL,
  email             VARCHAR(150) NOT NULL,
  telefono          VARCHAR(25)  NOT NULL,
  horario_inicio    TIME         NOT NULL,
  horario_fin       TIME         NOT NULL,
  facebook          VARCHAR(255) NULL,
  linkedin          VARCHAR(255) NULL,
  whatsapp_qr       VARCHAR(100) NULL,   -- nombre del archivo guardado en uploads/qr
  usuario           VARCHAR(20)  NOT NULL,
  password          VARCHAR(255) NOT NULL, -- hash
  direccion         VARCHAR(255) NOT NULL,
  pais              VARCHAR(80)  NOT NULL,
  estado            VARCHAR(80)  NOT NULL,
  ciudad            VARCHAR(80)  NOT NULL,
  codigo_postal     CHAR(5)      NOT NULL,
  estatus           ENUM('pendiente', 'aprobada', 'rechazada') NOT NULL DEFAULT 'pendiente',
  registrado_por    VARCHAR(50)  NOT NULL,
  ip                VARCHAR(45)  NULL,     -- desde dónde se registró (límite de registros por hora)
  creado            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_solicitudes_usuario (usuario),
  UNIQUE KEY uk_solicitudes_email (email),   -- no se repiten correos
  KEY ix_solicitudes_ip (ip, creado),
  CONSTRAINT fk_solicitudes_registrado_por
    FOREIGN KEY (registrado_por) REFERENCES usuarios (usuario)
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Herramientas y refacciones pedidas para la orden de servicio.
-- Solo los perfiles admin y gerente pueden pedirlas.
-- ---------------------------------------------------------------------
CREATE TABLE herramientas_solicitadas (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  pieza_clave     VARCHAR(50)  NOT NULL,
  pieza           VARCHAR(80)  NOT NULL,
  categoria       VARCHAR(60)  NOT NULL,
  cantidad        TINYINT UNSIGNED NOT NULL,
  unidad          VARCHAR(20)  NOT NULL,   -- Pieza | Juego
  solicitado_por  VARCHAR(50)  NOT NULL,
  creado          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_herramientas_pieza (pieza_clave),
  CONSTRAINT fk_herramientas_solicitado_por
    FOREIGN KEY (solicitado_por) REFERENCES usuarios (usuario)
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Herramientas que ya tenía la orden de servicio.
INSERT INTO herramientas_solicitadas (pieza_clave, pieza, categoria, cantidad, unidad, solicitado_por) VALUES
  ('llave_combinada',     'Llave combinada',     'Herramienta manual',        4, 'Pieza', 'admin'),
  ('llave_dinamometrica', 'Llave dinamométrica', 'Herramienta especializada', 2, 'Pieza', 'admin'),
  ('extractor_poleas',    'Extractor de poleas', 'Herramienta especializada', 1, 'Juego', 'admin'),
  ('llave_torx',          'Llave Torx',          'Herramienta manual',        3, 'Juego', 'admin');

-- ---------------------------------------------------------------------
-- Datos de "Mi Cuenta" de cada usuario (foto, RFC y constancia fiscal).
-- Los archivos se guardan en la carpeta uploads/ y aquí solo su nombre.
-- ---------------------------------------------------------------------
CREATE TABLE cuentas (
  usuario            VARCHAR(50)  NOT NULL,
  rfc                VARCHAR(13)  NULL,
  foto               VARCHAR(100) NULL,
  constancia         VARCHAR(100) NULL,
  constancia_nombre  VARCHAR(150) NULL,
  constancia_kb      INT UNSIGNED NULL,
  actualizado        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario),
  UNIQUE KEY uk_cuentas_rfc (rfc),           -- un RFC no puede ser de dos usuarios
  CONSTRAINT fk_cuentas_usuario
    FOREIGN KEY (usuario) REFERENCES usuarios (usuario)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Datos de facturación (opcionales) capturados al final del Registro.
-- ---------------------------------------------------------------------
CREATE TABLE facturacion (
  usuario        VARCHAR(50)  NOT NULL,
  rfc            VARCHAR(13)  NOT NULL,
  razon_social   VARCHAR(120) NOT NULL,
  regimen_fiscal CHAR(3)      NOT NULL,   -- clave del SAT (605, 612, 626, 601, 616)
  uso_cfdi       CHAR(3)      NOT NULL,   -- clave del SAT (G01, G03, S01)
  codigo_postal  CHAR(5)      NOT NULL,
  correo         VARCHAR(150) NOT NULL,
  creado         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario),
  CONSTRAINT fk_facturacion_usuario
    FOREIGN KEY (usuario) REFERENCES usuarios (usuario)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Intentos y límites guardados en el servidor (no en el navegador):
--   login:u:<usuario>      intentos fallidos de un usuario
--   login:ip:<ip>          intentos fallidos desde una misma IP
--   registro:ip:<ip>       cuentas creadas desde una misma IP por hora
--   recuperar:u:<usuario>  intentos de recuperar contraseña
-- ---------------------------------------------------------------------
CREATE TABLE intentos_acceso (
  clave            VARCHAR(190) NOT NULL,
  intentos         INT UNSIGNED NOT NULL DEFAULT 0,
  bloqueado_hasta  INT UNSIGNED NOT NULL DEFAULT 0,   -- hora UNIX hasta la que sigue bloqueado
  actualizado      INT UNSIGNED NOT NULL DEFAULT 0,   -- hora UNIX del último intento
  PRIMARY KEY (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
