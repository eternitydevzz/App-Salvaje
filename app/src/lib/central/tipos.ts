// Tipos del contrato del central (specs/002-maestria-clips-v2/contracts/central.md), derivados de los generados
// (`tipos-db.ts`, `bash central/scripts/tipos.sh`). Las columnas son las de la base; aquí solo se estrechan las que el
// central limita con un check (estado, rol, tipo, red) y los jsonb que la app lee como objeto. Fechas en ISO.
import type { Database } from "./tipos-db";

type Tablas = Database["public"]["Tables"];

/** Fila tal como la devuelve el central (generada). */
export type FilaCentral<T extends keyof Tablas> = Tablas[T]["Row"];

/** La fila generada con algunas columnas estrechadas (deben existir en la tabla). */
type Estrecha<T extends keyof Tablas, C extends { [K in keyof FilaCentral<T>]?: unknown }> = Omit<FilaCentral<T>, keyof C> & C;

/** Los 6 roles exactos de la v2. `superadmin` no es valor de `membresia.rol`: sale de `persona.es_superadmin`. */
export type Rol = "superadmin" | "admin" | "director" | "admin_clippers" | "clipper" | "usuario";
export const ROLES: readonly Rol[] = ["superadmin", "admin", "director", "admin_clippers", "clipper", "usuario"];
type RolMembresia = Exclude<Rol, "superadmin">;

export type PersonaCentral = Estrecha<"persona", { estado: "pendiente" | "activa" | "bloqueada" }>;
export type ClienteCentral = Estrecha<"cliente", { datos_marca: Record<string, unknown> }>;
export type MembresiaCentral = Estrecha<"membresia", { rol: RolMembresia }>;
export type CuentaSocialCentral = Estrecha<"cuenta_social", { red: "instagram" | "tiktok" | "youtube" | "facebook"; ubicacion: Record<string, unknown> | null }>;
export type PublicacionCentral = Estrecha<"publicacion", { tipo: "trial" | "feed" | "carrusel" | "fijado" }>;
export type MetricaCentral = FilaCentral<"metrica">;
export type EventoClipCentral = Estrecha<"evento_clip", { tipo: "editado" | "subido" }>;
export type EncargoCentral = Estrecha<
  "encargo",
  {
    tipo: "publicar" | "crear_versiones";
    datos: Record<string, unknown>;
    estado: "pendiente" | "en_curso" | "hecho" | "fallido";
    resultado: Record<string, unknown> | null;
  }
>;
export type ActividadCentral = Estrecha<"actividad", { detalle: Record<string, unknown> | null }>;
export type ErrorAppCentral = FilaCentral<"error_app">;
export type SolicitudAccesoCentral = Estrecha<"solicitud_acceso", { estado: "pendiente" | "aprobada" | "rechazada"; rol: RolMembresia | null }>;

/** Tablas a las que la app sube filas por la bandeja (B4) y la migración v1 (B6). */
export type TablaBandeja = Extract<keyof Tablas, "actividad" | "error_app" | "publicacion" | "evento_clip" | "metrica" | "cliente" | "cuenta_social">;
