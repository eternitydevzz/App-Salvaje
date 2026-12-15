// Permisos por rol de la v2: copia literal de la tabla «5. Roles» de docs/plan-app-v2.html.
// Las pantallas lo usan para enseñar u ocultar; la barrera que vale es la RLS del central (el servidor).
import type { Rol } from "@/lib/central/tipos";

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

const TODOS: readonly Rol[] = ["superadmin", "admin", "director", "admin_clippers", "clipper", "usuario"];
const DIRECCION: readonly Rol[] = ["superadmin", "admin", "director"];

const TABLA: Record<Accion, readonly Rol[]> = {
  ver_metricas: TODOS, // cada uno lo suyo: el alcance lo pone la RLS
  editar: [...DIRECCION, "clipper"],
  publicar: [...DIRECCION, "clipper"], // clipper: «Tras el check» (enPrueba === false)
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
  ver_formacion: ["superadmin", "admin", "admin_clippers", "clipper"], // F9: quien tiene «Formación» en el menú de la maqueta v2
  crear_lecciones: ["superadmin", "admin", "admin_clippers"], // F9 (V2-FR-070): «Nueva lección»
};

/** ¿Puede este rol hacer esto? Sin rol (sin cliente elegido), nada. El clipper publica solo con `enPrueba === false`. */
export function puede(rol: Rol | null, accion: Accion, opciones: { enPrueba?: boolean } = {}): boolean {
  if (!rol || !TABLA[accion].includes(rol)) return false;
  if (accion === "publicar" && rol === "clipper") return opciones.enPrueba === false;
  return true;
}

const INVITA: Record<Rol, Rol[]> = {
  superadmin: ["admin", "director", "admin_clippers", "clipper", "usuario"],
  admin: ["director", "admin_clippers", "clipper", "usuario"], // «Hasta director»
  director: ["clipper"],
  admin_clippers: ["clipper"],
  clipper: [],
  usuario: [],
};

/** Los roles que este rol puede invitar o aprobar (tabla §5, «Invitar / aprobar gente»). */
export function quienPuedeInvitar(rol: Rol): Rol[] {
  return [...INVITA[rol]];
}
