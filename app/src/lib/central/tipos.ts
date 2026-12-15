// Tipos del contrato del central (plan 2026-12-15-v2-oleada1-central.md, «Contrato del central»), escritos a mano.
// El orquestador los cambiará por los generados (`tipos-db.ts`, tarea A5). Fechas en ISO (timestamptz llega como texto).

/** Los 6 roles exactos de la v2. `superadmin` no es valor de `membresia.rol`: sale de `persona.es_superadmin`. */
export type Rol = "superadmin" | "admin" | "director" | "admin_clippers" | "clipper" | "usuario";
export const ROLES: readonly Rol[] = ["superadmin", "admin", "director", "admin_clippers", "clipper", "usuario"];

interface Comunes {
  creado_en: string;
  eliminado_en: string | null;
}

export interface PersonaCentral extends Comunes {
  id: string; // uuid de auth.users
  email: string;
  nombre: string;
  carpeta_drive: string | null;
  estado: "pendiente" | "activa" | "bloqueada";
  es_superadmin: boolean;
}

export interface ClienteCentral extends Comunes {
  id: string;
  nombre: string;
  logo_url: string | null;
  datos_marca: Record<string, unknown>;
}

export interface MembresiaCentral extends Comunes {
  id: string;
  persona_id: string;
  cliente_id: string;
  rol: Exclude<Rol, "superadmin">;
  responsable_id: string | null;
  en_prueba: boolean;
}

export interface CuentaSocialCentral extends Comunes {
  id: string;
  cliente_id: string;
  red: "instagram" | "tiktok" | "youtube" | "facebook";
  usuario: string;
  clipper_id: string | null;
  compartida: boolean;
  ubicacion: Record<string, unknown> | null;
  zernio_cuenta_id: string | null;
}

export interface PublicacionCentral extends Comunes {
  id: string;
  cliente_id: string;
  cuenta_social_id: string;
  persona_id: string;
  version_id: string;
  huella_dhash: string;
  tipo: "trial" | "feed" | "carrusel" | "fijado";
  estado: string;
  zernio_post_id: string | null;
  publicada_en: string | null;
}

export interface MetricaCentral extends Comunes {
  id: string;
  publicacion_id: string;
  leida_en: string;
  vistas: number;
  likes: number;
  comentarios: number;
  compartidos: number;
  guardados: number | null;
  retencion: number | null;
}

export interface EventoClipCentral extends Comunes {
  id: string;
  cliente_id: string;
  persona_id: string;
  clip_id: string;
  tipo: "editado" | "subido";
  ocurrido_en: string;
}

export interface EncargoCentral extends Comunes {
  id: string;
  cliente_id: string;
  pedido_por: string;
  ejecuta: string;
  tipo: "publicar" | "crear_versiones";
  datos: Record<string, unknown>;
  estado: "pendiente" | "en_curso" | "hecho" | "fallido";
  resultado: Record<string, unknown> | null;
  actualizado_en: string;
}

export interface ActividadCentral extends Comunes {
  id: string;
  cliente_id: string | null;
  persona_id: string | null;
  rol: string | null;
  quien: string;
  clave_nombre: string | null;
  tipo: string;
  donde: string;
  resultado: string;
  detalle: Record<string, unknown> | null;
}

export interface ErrorAppCentral extends Comunes {
  id: string;
  cliente_id: string | null;
  persona_id: string | null;
  sitio: string;
  texto: string;
  codigo: string | null;
  arreglado_en: string | null;
}

/** Tablas a las que la app sube filas por la bandeja (B4) y la migración v1 (B6). */
export type TablaBandeja = "actividad" | "error_app" | "publicacion" | "evento_clip" | "metrica" | "cliente" | "cuenta_social";
