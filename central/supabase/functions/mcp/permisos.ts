// Permisos de la función mcp. La tabla es una COPIA de app/src/lib/permisos.ts (tabla §5 del plan): Deno no carga la
// app tal cual. permisos_test.ts compara las dos celda a celda para que no se separen nunca.
// Una clave actúa con el MENOR de dos permisos (Review Focus 5): el de la clave y el del rol de su persona en ese cliente,
// leído en cada petición (si el rol bajó después de crear la clave, manda el rol de ahora).

export type Rol = "superadmin" | "admin" | "director" | "admin_clippers" | "clipper" | "usuario";
export const ROLES: readonly Rol[] = ["superadmin", "admin", "director", "admin_clippers", "clipper", "usuario"];

export const ACCIONES = [
  "ver_metricas",
  "editar",
  "publicar",
  "revisar",
  "pasar_feed",
  "conectar_cuentas",
  "conectar_cuentas_propias",
  "invitar",
  "metas_pagos_configurar",
  "metas_pagos_ver",
  "crear_estilos",
  "crear_estilos_globales",
  "ver_logs",
  "crear_claves",
  "ajustes_globales",
  "ver_formacion",
  "crear_lecciones",
] as const;
export type Accion = (typeof ACCIONES)[number];

const TODOS: readonly Rol[] = ROLES;
const DIRECCION: readonly Rol[] = ["superadmin", "admin", "director"];

const TABLA: Record<Accion, readonly Rol[]> = {
  ver_metricas: TODOS,
  editar: [...DIRECCION, "clipper"],
  publicar: [...DIRECCION, "clipper"],
  revisar: DIRECCION,
  pasar_feed: DIRECCION,
  conectar_cuentas: [...DIRECCION, "admin_clippers"],
  conectar_cuentas_propias: [...DIRECCION, "admin_clippers", "clipper"],
  invitar: [...DIRECCION, "admin_clippers"],
  metas_pagos_configurar: ["superadmin", "admin"],
  metas_pagos_ver: [...DIRECCION, "admin_clippers", "clipper"],
  crear_estilos: DIRECCION,
  crear_estilos_globales: ["superadmin"],
  ver_logs: ["superadmin", "admin"],
  crear_claves: ["superadmin"],
  ajustes_globales: ["superadmin"],
  ver_formacion: ["superadmin", "admin", "admin_clippers", "clipper"],
  crear_lecciones: ["superadmin", "admin", "admin_clippers"],
};

export function puede(rol: Rol | null, accion: Accion, opciones: { enPrueba?: boolean } = {}): boolean {
  if (!rol || !TABLA[accion].includes(rol)) return false;
  if (accion === "publicar" && rol === "clipper") return opciones.enPrueba === false;
  return true;
}

/** Los permisos que puede llevar una clave (V2-FR-050), en el orden de la pantalla. */
export const PERMISOS_CLAVE = ["leer_metricas", "leer_clippers", "crear_versiones", "publicar", "gestionar_cuentas", "ver_logs"] as const;
export type PermisoClave = (typeof PERMISOS_CLAVE)[number];

/** Qué acción de la tabla §5 pide cada permiso de clave. «Leer clippers» = quien gestiona gente (invitar). */
const ACCION_DE: Record<PermisoClave, Accion> = {
  leer_metricas: "ver_metricas",
  leer_clippers: "invitar",
  crear_versiones: "editar",
  publicar: "publicar",
  gestionar_cuentas: "conectar_cuentas",
  ver_logs: "ver_logs",
};

export function accionDe(permiso: PermisoClave): Accion {
  return ACCION_DE[permiso];
}

/** El menor de los dos: la clave tiene el permiso Y el rol de ahora deja hacer su acción. */
export function permitido(permisosClave: readonly string[], permiso: PermisoClave, rol: Rol | null, enPrueba: boolean): boolean {
  return permisosClave.includes(permiso) && puede(rol, accionDe(permiso), { enPrueba });
}
