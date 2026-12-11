<?php
/**
 * MecaGest - Permisos del usuario que inició sesión.
 *
 * Los perfiles y sus permisos viven SOLO en la base de datos (tablas roles,
 * permisos y rol_permisos). Al iniciar sesión, y en cada petición, se copian
 * a $_SESSION['permisos'] (ver includes/seguridad.php).
 *
 * Hay dos tipos de permiso:
 *   - "apartado.<nombre>": las pestañas del menú de registrohorarios.html
 *   - "<tema>.<acción>":   lo que se puede hacer dentro (citas.gestionar, ...)
 */

// Orden de las pestañas en el menú.
const APARTADOS = ['registro', 'usuarios', 'citas', 'agendar', 'herramientas', 'cuenta', 'ajustes'];

/** ¿El usuario de la sesión tiene ese permiso? */
function puede(string $permiso): bool
{
    return in_array($permiso, $_SESSION['permisos'] ?? [], true);
}

/** Pestañas que el usuario de la sesión puede ver, en el orden del menú. */
function apartados_permitidos(): array
{
    return array_values(array_filter(APARTADOS, fn(string $a): bool => puede('apartado.' . $a)));
}
