-- =====================================================================
--  MecaGest - Base de datos (MySQL 8 / MariaDB de XAMPP)
--
--  Cómo importarla:
--    - phpMyAdmin: pestaña "Importar" -> elige este archivo -> "Importar".
--    - MySQL Workbench: File > Open SQL Script -> este archivo -> ejecutar (rayo).
--  Crea la base "mecagest" desde cero (borra las tablas si ya existían).
--  ¿Ya tienes la base con datos y solo quieres agregar lo nuevo sin perderlos?
--  Usa database/actualizar_mecagest.sql en lugar de este archivo.
--
--  Usuarios de prueba:
--    usuario    contraseña    perfil
--    admin      alain_2007    Administrador
--    cliente    alain_5007    Cliente
--    gerente    alain_3007    Gerente
--
--  Los perfiles y lo que cada uno puede hacer están en las tablas
--  "roles", "permisos" y "rol_permisos": es la ÚNICA fuente de permisos
--  (el PHP los lee de aquí).
-- =====================================================================

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS mecagest
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE mecagest;

-- Se borran todas las tablas (también las de la versión anterior).
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS intentos_acceso;
DROP TABLE IF EXISTS facturacion;
DROP TABLE IF EXISTS bitacora;
DROP TABLE IF EXISTS intentos_login;
DROP TABLE IF EXISTS herramientas_solicitadas;
DROP TABLE IF EXISTS inventario;
DROP TABLE IF EXISTS citas;
DROP TABLE IF EXISTS sucursales;
DROP TABLE IF EXISTS vehiculos;
DROP TABLE IF EXISTS ajustes;
DROP TABLE IF EXISTS cuentas;
DROP TABLE IF EXISTS solicitudes_registro;
DROP TABLE IF EXISTS usuarios;
DROP TABLE IF EXISTS rol_permisos;
DROP TABLE IF EXISTS permisos;
DROP TABLE IF EXISTS roles;
SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- PERFILES Y PERMISOS
-- =====================================================================
CREATE TABLE roles (
  clave   VARCHAR(20)  NOT NULL,
  nombre  VARCHAR(50)  NOT NULL,
  orden   TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO roles (clave, nombre, orden) VALUES
  ('admin',   'Administrador', 1),
  ('gerente', 'Gerente',       2),
  ('cliente', 'Cliente',       3);

-- Los permisos "apartado.*" son las pestañas del menú; los demás son acciones.
CREATE TABLE permisos (
  clave        VARCHAR(50)  NOT NULL,
  descripcion  VARCHAR(150) NOT NULL,
  PRIMARY KEY (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO permisos (clave, descripcion) VALUES
  ('apartado.registro',           'Pestaña Registro: capturar solicitudes de cuenta'),
  ('apartado.usuarios',           'Pestaña Usuarios: solicitudes, usuarios y bitácora'),
  ('apartado.citas',              'Pestaña Mis Citas'),
  ('apartado.agendar',            'Pestaña Agendar Cita'),
  ('apartado.herramientas',       'Pestaña Herramientas'),
  ('apartado.cuenta',             'Pestaña Mi Cuenta'),
  ('apartado.ajustes',            'Pestaña Ajustes'),
  ('citas.ver_todas',             'Ver las citas de todos los clientes'),
  ('citas.gestionar',             'Confirmar, reprogramar, atender o cancelar cualquier cita'),
  ('citas.agendar_para_cliente',  'Agendar una cita a nombre de un cliente'),
  ('citas.agendar_propias',       'Agendar citas propias'),
  ('citas.cancelar_propias',      'Cancelar sus propias citas'),
  ('vehiculos.propios',           'Registrar sus propios vehículos'),
  ('herramientas.solicitar',      'Solicitar herramientas y refacciones'),
  ('herramientas.aprobar',        'Aprobar o rechazar solicitudes de herramientas'),
  ('herramientas.entregar',       'Marcar herramientas aprobadas como entregadas'),
  ('inventario.ajustar',          'Agregar existencias al inventario'),
  ('solicitudes.revisar',         'Aprobar o rechazar solicitudes de cuenta'),
  ('usuarios.administrar',        'Cambiar perfil, activar/desactivar y restablecer contraseñas'),
  ('bitacora.ver',                'Consultar la bitácora de actividad'),
  ('clientes.ver_fiscales',       'Consultar (solo lectura) los datos fiscales de los clientes');

CREATE TABLE rol_permisos (
  rol      VARCHAR(20) NOT NULL,
  permiso  VARCHAR(50) NOT NULL,
  PRIMARY KEY (rol, permiso),
  CONSTRAINT fk_rol_permisos_rol FOREIGN KEY (rol) REFERENCES roles (clave)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_rol_permisos_permiso FOREIGN KEY (permiso) REFERENCES permisos (clave)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO rol_permisos (rol, permiso) VALUES
  -- Administrador: todo.
  ('admin', 'apartado.registro'), ('admin', 'apartado.usuarios'), ('admin', 'apartado.citas'),
  ('admin', 'apartado.agendar'), ('admin', 'apartado.herramientas'), ('admin', 'apartado.cuenta'),
  ('admin', 'apartado.ajustes'), ('admin', 'citas.ver_todas'), ('admin', 'citas.gestionar'),
  ('admin', 'citas.agendar_para_cliente'), ('admin', 'herramientas.solicitar'),
  ('admin', 'herramientas.aprobar'), ('admin', 'herramientas.entregar'), ('admin', 'inventario.ajustar'),
  ('admin', 'solicitudes.revisar'), ('admin', 'usuarios.administrar'), ('admin', 'bitacora.ver'),
  ('admin', 'clientes.ver_fiscales'),
  -- Gerente: opera el taller (citas y herramientas), no administra usuarios ni aprueba herramientas.
  ('gerente', 'apartado.citas'), ('gerente', 'apartado.agendar'), ('gerente', 'apartado.herramientas'),
  ('gerente', 'apartado.cuenta'), ('gerente', 'apartado.ajustes'), ('gerente', 'citas.ver_todas'),
  ('gerente', 'citas.gestionar'), ('gerente', 'citas.agendar_para_cliente'),
  ('gerente', 'herramientas.solicitar'), ('gerente', 'herramientas.entregar'),
  ('gerente', 'clientes.ver_fiscales'),
  -- Cliente: solo sus citas, sus vehículos y su cuenta.
  ('cliente', 'apartado.citas'), ('cliente', 'apartado.agendar'), ('cliente', 'apartado.cuenta'),
  ('cliente', 'apartado.ajustes'), ('cliente', 'citas.agendar_propias'),
  ('cliente', 'citas.cancelar_propias'), ('cliente', 'vehiculos.propios');

-- =====================================================================
-- USUARIOS
-- La contraseña se guarda como HASH (password_hash de PHP), nunca tal cual.
-- =====================================================================
CREATE TABLE usuarios (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario     VARCHAR(50)  NOT NULL,
  nombre      VARCHAR(150) NOT NULL,
  email       VARCHAR(150) NULL,
  rol         VARCHAR(20)  NOT NULL,
  password    VARCHAR(255) NOT NULL,
  activo      TINYINT(1)   NOT NULL DEFAULT 1,
  creado      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_usuarios_usuario (usuario),
  UNIQUE KEY uk_usuarios_email (email),      -- no se repiten correos (NULL sí se permite varias veces)
  KEY ix_usuarios_rol (rol),
  CONSTRAINT fk_usuarios_rol FOREIGN KEY (rol) REFERENCES roles (clave) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO usuarios (id, usuario, nombre, rol, password) VALUES
  (1, 'admin',   'Administrador MecaGest', 'admin',   '$2y$10$6j71TVYFJdpf1YoIfxJS9O2cE6AsccEeFZR27cV06.ZBj7fJ.aI/a'), -- alain_2007
  (2, 'cliente', 'Cliente MecaGest',       'cliente', '$2y$10$Zdwt4uoGuVKGfSRtujF9NuifbU0vbZslarEKuHbnEpzeyRQufe6BK'), -- alain_5007
  (3, 'gerente', 'Gerente MecaGest',       'gerente', '$2y$10$jOcVhdxThg/pF97Agkg9S.EQf0GsejUI97InFjdz/qiM9UG4DxYQK'); -- alain_3007

-- Intentos fallidos de inicio de sesión (el bloqueo ya no depende de la cookie).
CREATE TABLE intentos_login (
  id       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario  VARCHAR(50)  NOT NULL,
  ip       VARCHAR(45)  NOT NULL,
  creado   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_intentos_ip (ip, creado),
  KEY ix_intentos_usuario (usuario, creado)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bitácora: quién hizo qué y cuándo.
CREATE TABLE bitacora (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id  INT UNSIGNED NULL,
  accion      VARCHAR(50)  NOT NULL,
  detalle     VARCHAR(255) NOT NULL DEFAULT '',
  ip          VARCHAR(45)  NOT NULL DEFAULT '',
  creado      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_bitacora_creado (creado),
  CONSTRAINT fk_bitacora_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- SOLICITUDES DE CUENTA (formulario "Registro")
-- El administrador las captura y después las aprueba (se crea el usuario
-- con el perfil elegido) o las rechaza.
-- =====================================================================
CREATE TABLE solicitudes_registro (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
  titulo             VARCHAR(30)  NOT NULL,
  nombre             VARCHAR(80)  NOT NULL,
  apellido_paterno   VARCHAR(80)  NOT NULL,
  apellido_materno   VARCHAR(80)  NULL,
  genero             CHAR(1)      NOT NULL,
  fecha_nacimiento   DATE         NOT NULL,
  edad               TINYINT UNSIGNED NOT NULL,
  email              VARCHAR(150) NOT NULL,
  telefono           VARCHAR(25)  NOT NULL,
  horario_inicio     TIME         NOT NULL,
  horario_fin        TIME         NOT NULL,
  facebook           VARCHAR(255) NULL,
  linkedin           VARCHAR(255) NULL,
  whatsapp_qr        VARCHAR(100) NULL,   -- nombre del archivo guardado en uploads/qr
  usuario            VARCHAR(20)  NOT NULL,
  password           VARCHAR(255) NOT NULL, -- hash
  direccion          VARCHAR(255) NOT NULL,
  pais               VARCHAR(80)  NOT NULL,
  estado             VARCHAR(80)  NOT NULL,
  ciudad             VARCHAR(80)  NOT NULL,
  codigo_postal      CHAR(5)      NOT NULL,
  estatus            ENUM('pendiente', 'aprobada', 'rechazada') NOT NULL DEFAULT 'pendiente',
  motivo_rechazo     VARCHAR(255) NULL,
  registrado_por_id  INT UNSIGNED NULL,     -- NULL = la persona creó su cuenta desde el login
  revisado_por_id    INT UNSIGNED NULL,
  revisado_en        TIMESTAMP    NULL,
  usuario_creado_id  INT UNSIGNED NULL,
  ip                 VARCHAR(45)  NULL,     -- desde dónde se registró (límite de cuentas por hora)
  creado             TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_solicitudes_estatus (estatus),
  KEY ix_solicitudes_usuario (usuario),
  KEY ix_solicitudes_email (email),
  KEY ix_solicitudes_usuario_creado (usuario_creado_id),
  CONSTRAINT fk_solicitudes_registrado_por FOREIGN KEY (registrado_por_id) REFERENCES usuarios (id),
  CONSTRAINT fk_solicitudes_revisado_por   FOREIGN KEY (revisado_por_id)   REFERENCES usuarios (id) ON DELETE SET NULL,
  CONSTRAINT fk_solicitudes_usuario_creado FOREIGN KEY (usuario_creado_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- MI CUENTA, AJUSTES Y VEHÍCULOS
-- =====================================================================
-- Datos de "Mi Cuenta" (foto, RFC y constancia). Los archivos van en uploads/.
CREATE TABLE cuentas (
  usuario_id         INT UNSIGNED NOT NULL,
  rfc                VARCHAR(13)  NULL,
  foto               VARCHAR(100) NULL,
  constancia         VARCHAR(100) NULL,
  constancia_nombre  VARCHAR(150) NULL,
  constancia_kb      INT UNSIGNED NULL,
  actualizado        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario_id),
  UNIQUE KEY uk_cuentas_rfc (rfc),          -- un RFC no puede ser de dos usuarios
  CONSTRAINT fk_cuentas_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Datos de facturación (opcionales) capturados al final del formulario de Registro.
-- Se ligan a la solicitud; usuario_id se llena cuando la cuenta ya existe.
CREATE TABLE facturacion (
  solicitud_id    INT UNSIGNED NOT NULL,
  usuario_id      INT UNSIGNED NULL,
  rfc             VARCHAR(13)  NOT NULL,
  razon_social    VARCHAR(120) NOT NULL,
  regimen_fiscal  CHAR(3)      NOT NULL,   -- clave del SAT (605, 612, 626, 601, 616)
  uso_cfdi        CHAR(3)      NOT NULL,   -- clave del SAT (G01, G03, S01)
  codigo_postal   CHAR(5)      NOT NULL,
  correo          VARCHAR(150) NOT NULL,
  creado          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (solicitud_id),
  KEY ix_facturacion_usuario (usuario_id),
  CONSTRAINT fk_facturacion_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes_registro (id) ON DELETE CASCADE,
  CONSTRAINT fk_facturacion_usuario   FOREIGN KEY (usuario_id)   REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Límites guardados en el servidor (no en el navegador) para "Crear cuenta" y
-- "¿Olvidaste tu contraseña?":  registro:ip:<ip>   recuperar:u:<usuario>   recuperar:ip:<ip>
-- (Los intentos del login van en la tabla intentos_login.)
CREATE TABLE intentos_acceso (
  clave            VARCHAR(190) NOT NULL,
  intentos         INT UNSIGNED NOT NULL DEFAULT 0,
  bloqueado_hasta  INT UNSIGNED NOT NULL DEFAULT 0,   -- hora UNIX hasta la que sigue bloqueado
  actualizado      INT UNSIGNED NOT NULL DEFAULT 0,   -- hora UNIX del último intento
  PRIMARY KEY (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Preferencias de "Ajustes" (colores y volumen): siguen al usuario en cualquier computadora.
CREATE TABLE ajustes (
  usuario_id   INT UNSIGNED NOT NULL,
  datos        TEXT         NOT NULL, -- JSON
  actualizado  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario_id),
  CONSTRAINT fk_ajustes_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Vehículos (unidades) de cada cliente.
CREATE TABLE vehiculos (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id  INT UNSIGNED NOT NULL,
  marca       VARCHAR(40)  NOT NULL,
  modelo      VARCHAR(40)  NOT NULL,
  anio        SMALLINT UNSIGNED NOT NULL,
  placas      VARCHAR(10)  NULL,
  activo      TINYINT(1)   NOT NULL DEFAULT 1,
  creado      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_vehiculos_usuario (usuario_id, activo),
  CONSTRAINT fk_vehiculos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO vehiculos (id, usuario_id, marca, modelo, anio, placas) VALUES
  (1, 2, 'Volkswagen', 'Jetta',  2020, 'PUE1234'),
  (2, 2, 'Renault',    'Duster', 2014, 'PUE5678'),
  (3, 2, 'Toyota',     'Hilux',  2012, NULL);

-- =====================================================================
-- CITAS
-- =====================================================================
CREATE TABLE sucursales (
  id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre  VARCHAR(80)  NOT NULL,
  activa  TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uk_sucursales_nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO sucursales (id, nombre) VALUES
  (1, 'Xicotepec, Centro'),
  (2, 'Xicotepec, Tabacal'),
  (3, 'San isidro , Tierra Negra'),
  (4, 'Necaxa, Canaditas'),
  (5, 'Huauchinango, Petrolera 1');

-- Estatus: programada -> confirmada / reprogramada -> atendida (o cancelada en cualquier momento antes).
CREATE TABLE citas (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  cliente_id      INT UNSIGNED NOT NULL,
  vehiculo_id     INT UNSIGNED NULL,
  sucursal_id     INT UNSIGNED NOT NULL,
  fecha_hora      DATETIME     NOT NULL,
  descripcion     VARCHAR(500) NOT NULL,
  estatus         ENUM('programada', 'confirmada', 'reprogramada', 'atendida', 'cancelada') NOT NULL DEFAULT 'programada',
  creado_por_id   INT UNSIGNED NOT NULL,
  atendida_por_id INT UNSIGNED NULL,
  creado          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_citas_fecha (fecha_hora),
  KEY ix_citas_sucursal_fecha (sucursal_id, fecha_hora),
  KEY ix_citas_cliente (cliente_id),
  CONSTRAINT fk_citas_cliente     FOREIGN KEY (cliente_id)      REFERENCES usuarios (id),
  CONSTRAINT fk_citas_vehiculo    FOREIGN KEY (vehiculo_id)     REFERENCES vehiculos (id) ON DELETE SET NULL,
  CONSTRAINT fk_citas_sucursal    FOREIGN KEY (sucursal_id)     REFERENCES sucursales (id),
  CONSTRAINT fk_citas_creado_por  FOREIGN KEY (creado_por_id)   REFERENCES usuarios (id),
  CONSTRAINT fk_citas_atendida_por FOREIGN KEY (atendida_por_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Las citas que antes estaban fijas en la tabla de la página.
INSERT INTO citas (cliente_id, vehiculo_id, sucursal_id, fecha_hora, descripcion, estatus, creado_por_id, atendida_por_id) VALUES
  (2, 1, 1, '2026-10-10 10:00:00', 'Entrega de unidad reparada: se realizó un cambio de bujías, la unidad está lista para entrega.', 'atendida', 3, 3),
  (2, 2, 1, '2026-10-26 12:00:00', 'Revisión del cuerpo de aceleración de la unidad para posible mantenimiento correctivo.', 'programada', 2, NULL),
  (2, 1, 2, '2026-10-17 09:00:00', 'A la unidad se le hicieron cambios de bujías, pero el cliente reporta un sonido extraño.', 'programada', 2, NULL),
  (2, 3, 4, '2026-10-16 11:00:00', 'Revisión del cuerpo de aceleración de la unidad para posible mantenimiento correctivo.', 'cancelada', 2, NULL),
  (2, 3, 4, '2026-10-20 16:00:00', 'Revisión del cuerpo de aceleración de la unidad para posible mantenimiento correctivo.', 'reprogramada', 3, NULL);

-- =====================================================================
-- HERRAMIENTAS E INVENTARIO
-- =====================================================================
-- Catálogo con existencias. La clave es el value de cada <option> del HTML.
--   existencias = piezas que están en el taller ahora (las prestadas no cuentan).
--   prestable   = 1 si es una HERRAMIENTA que se presta y se devuelve;
--                 0 si es una REFACCIÓN que se gasta (no regresa).
CREATE TABLE inventario (
  pieza_clave  VARCHAR(50)  NOT NULL,
  pieza        VARCHAR(80)  NOT NULL,
  categoria    VARCHAR(60)  NOT NULL,
  unidad       VARCHAR(20)  NOT NULL,   -- Pieza | Juego
  prestable    TINYINT(1)   NOT NULL DEFAULT 0,
  existencias  INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (pieza_clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO inventario (pieza_clave, pieza, categoria, unidad, existencias) VALUES
  ('Bujía',               'Bujía',                     'Refacción de motor',        'Pieza', 24),
  ('filtro_aceite',       'Filtro de aceite',          'Refacción de motor',        'Pieza', 15),
  ('banda_distribucion',  'Banda de distribución',     'Refacción de motor',        'Pieza', 6),
  ('disco_embrague',      'Disco de embrague',         'Refacción de transmisión',  'Pieza', 4),
  ('junta_homocinetica',  'Junta homocinética',        'Refacción de transmisión',  'Pieza', 5),
  ('semieje',             'Semieje de transmisión',    'Refacción de transmisión',  'Pieza', 2),
  ('amortiguador',        'Amortiguador',              'Refacción de suspensión',   'Pieza', 8),
  ('rotula',              'Rótula de suspensión',      'Refacción de suspensión',   'Pieza', 10),
  ('llave_combinada',     'Llave combinada',           'Herramienta manual',        'Pieza', 12),
  ('llave_torx',          'Llave Torx',                'Herramienta manual',        'Juego', 6),
  ('llave_dinamometrica', 'Llave dinamométrica',       'Herramienta especializada', 'Pieza', 3),
  ('extractor_poleas',    'Extractor de poleas',       'Herramienta especializada', 'Juego', 2),
  ('compresor_resortes',  'Compresor de resortes',     'Herramienta especializada', 'Pieza', 2),
  ('scanner_obd2',        'Escáner automotriz OBD-II', 'Herramienta especializada', 'Pieza', 1);

-- Las herramientas (manuales y especializadas) se prestan y se devuelven.
UPDATE inventario SET prestable = 1 WHERE categoria LIKE 'Herramienta%';

-- Estatus de una solicitud:
--   en_espera  -> no hay suficientes libres; se avisa cuando se desocupen
--   solicitada -> aprobada (se descuenta del inventario) -> entregada
--              -> devuelta (solo herramientas: regresan al inventario)
--   rechazada  (en cualquier momento antes de aprobarse)
CREATE TABLE herramientas_solicitadas (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
  pieza_clave        VARCHAR(50)  NOT NULL,
  cantidad           TINYINT UNSIGNED NOT NULL,
  cita_id            INT UNSIGNED NULL,
  estatus            ENUM('en_espera', 'solicitada', 'aprobada', 'entregada', 'devuelta', 'rechazada') NOT NULL DEFAULT 'solicitada',
  solicitado_por_id  INT UNSIGNED NOT NULL,
  revisado_por_id    INT UNSIGNED NULL,
  devuelto_en        TIMESTAMP    NULL,
  aviso_pendiente    TINYINT(1)   NOT NULL DEFAULT 0,  -- 1 = avisar a quien la pidió que ya hay disponible
  creado             TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_herramientas_estatus (estatus),
  KEY ix_herramientas_pieza_estatus (pieza_clave, estatus),
  KEY ix_herramientas_aviso (solicitado_por_id, aviso_pendiente),
  CONSTRAINT fk_herramientas_pieza          FOREIGN KEY (pieza_clave)       REFERENCES inventario (pieza_clave) ON UPDATE CASCADE,
  CONSTRAINT fk_herramientas_cita           FOREIGN KEY (cita_id)           REFERENCES citas (id) ON DELETE SET NULL,
  CONSTRAINT fk_herramientas_solicitado_por FOREIGN KEY (solicitado_por_id) REFERENCES usuarios (id),
  CONSTRAINT fk_herramientas_revisado_por   FOREIGN KEY (revisado_por_id)   REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Herramientas que ya tenía la orden de servicio (ya entregadas: están prestadas
-- y se pueden marcar como devueltas para que regresen al inventario).
INSERT INTO herramientas_solicitadas (pieza_clave, cantidad, estatus, solicitado_por_id, revisado_por_id) VALUES
  ('llave_combinada',     4, 'entregada', 1, 1),
  ('llave_dinamometrica', 2, 'entregada', 1, 1),
  ('extractor_poleas',    1, 'entregada', 1, 1),
  ('llave_torx',          3, 'entregada', 1, 1);
