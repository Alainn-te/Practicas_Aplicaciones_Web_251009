<?php
/**
 * MecaGest - Lista de usuarios autorizados.
 *
 * Las contraseñas NO se escriben tal cual: se guarda su HASH (cifrado de un solo sentido).
 * Para generar el hash de una contraseña nueva, en la terminal:
 *     php -r "echo password_hash('TuContraseña', PASSWORD_DEFAULT);"
 * y pega el resultado en 'password'.
 */
return [
    'admin' => [
        'nombre'   => 'Administrador MecaGest',
        'password' => '$2y$12$ij1G2OESigblGAz7JhNZnuKy2odNEazkAdfxH73nVLEp.lHZvxs.S',
    ],
];
