<?php
/**
 * MecaGest - Perfiles (roles) y los apartados que cada uno puede usar.
 *
 * Los apartados son las secciones del menú de registrohorarios.html:
 *   registro, citas, agendar, herramientas, cuenta, ajustes, usuarios (panel del administrador)
 *
 * Esta lista es la única fuente de permisos: sesion.php se la manda a la página
 * (para mostrar solo los apartados permitidos) y los archivos PHP la revisan
 * antes de guardar algo (así nadie puede saltársela desde el navegador).
 */
const PERFILES = [
    'admin' => [
        'nombre'    => 'Administrador',
        'apartados' => ['registro', 'citas', 'agendar', 'herramientas', 'cuenta', 'ajustes', 'usuarios'],
    ],
    'gerente' => [
        'nombre'    => 'Gerente',
        'apartados' => ['citas', 'agendar', 'herramientas', 'cuenta', 'ajustes'],
    ],
    'cliente' => [
        'nombre'    => 'Cliente',
        // El cliente NO puede pedir herramientas ni registrar usuarios.
        'apartados' => ['citas', 'agendar', 'cuenta', 'ajustes'],
    ],
];

/** Apartados permitidos para un rol (vacío si el rol no existe). */
function apartados_de(string $rol): array
{
    return PERFILES[$rol]['apartados'] ?? [];
}

/** Nombre del perfil para mostrar ("Administrador", "Gerente", "Cliente"). */
function nombre_perfil(string $rol): string
{
    return PERFILES[$rol]['nombre'] ?? $rol;
}

/** ¿El rol puede usar ese apartado? */
function puede(string $rol, string $apartado): bool
{
    return in_array($apartado, apartados_de($rol), true);
}
