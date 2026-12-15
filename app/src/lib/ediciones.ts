// La edición con nombre (Versiones v2, diseño docs/superpowers/specs/2026-12-13-versiones-chat-design.md §2 y §7).
// Cada render de reelkit de un clip es una fila `edicion`, numerada 1, 2, 3… por clip original (el recortado, sin editar).
// La crea POST /api/clips/:id/editar (origen 'estilo') y, más adelante, el chat y los cambios directos (F6); la cierra
// pipeline.ts al terminar o fallar su trabajo. Deshacer = volver a la edición padre: nunca se borra nada.
import type Database from "better-sqlite3";
import { ahoraIso } from "./fechas";
import { nuevoId } from "./ulid";

export type EstadoEdicion = "en_cola" | "en_curso" | "hecha" | "fallida";
export type OrigenEdicion = "estilo" | "chat" | "cambio_directo";

export interface Edicion {
  id: string;
  marca_id: string;
  persona_id: string;
  clip_origen_id: string;
  padre_id: string | null;
  numero: number;
  estilo_id: string | null;
  /** Relativa a datos: ediciones/<id>. */
  carpeta: string;
  cambios_json: string | null;
  pedido: string | null;
  origen: OrigenEdicion;
  trabajo_id: string | null;
  /** El clip editado que sale; null hasta que termina. */
  clip_id: string | null;
  estado: EstadoEdicion;
  calidad_json: string | null;
  creado_en: string;
  actualizado_en: string;
  eliminado_en: string | null;
}

export interface NuevaEdicion {
  marca_id: string;
  persona_id: string;
  clip_origen_id: string;
  carpeta: string;
  origen: OrigenEdicion;
  /** Si no se da, uno nuevo. POST /api/clips/:id/editar usa el mismo id que la carpeta ediciones/<id>. */
  id?: string;
  padre_id?: string | null;
  estilo_id?: string | null;
  trabajo_id?: string | null;
  /** Lista de cambios respecto al padre (diseño §4); se guarda como JSON. */
  cambios?: unknown;
  pedido?: string | null;
  estado?: EstadoEdicion;
}

/**
 * Crea la edición con el número siguiente de su clip original. El número cuenta también las borradas (el índice único
 * es por clip_origen_id y número): una borrada no deja hueco reutilizable. Llamarla dentro de la transacción que encola el
 * trabajo, para que dos peticiones a la vez no saquen el mismo número.
 */
export function crearEdicion(db: Database.Database, e: NuevaEdicion): Edicion {
  const ahora = ahoraIso();
  const id = e.id ?? nuevoId();
  const { siguiente } = db.prepare("SELECT COALESCE(MAX(numero), 0) + 1 AS siguiente FROM edicion WHERE clip_origen_id = ?").get(e.clip_origen_id) as { siguiente: number };
  db.prepare(
    `INSERT INTO edicion (id, marca_id, persona_id, clip_origen_id, padre_id, numero, estilo_id, carpeta, cambios_json, pedido, origen, trabajo_id, clip_id,
                          estado, calidad_json, creado_en, actualizado_en)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?, ?)`,
  ).run(
    id,
    e.marca_id,
    e.persona_id,
    e.clip_origen_id,
    e.padre_id ?? null,
    siguiente,
    e.estilo_id ?? null,
    e.carpeta,
    e.cambios === undefined ? null : JSON.stringify(e.cambios),
    e.pedido ?? null,
    e.origen,
    e.trabajo_id ?? null,
    e.estado ?? "en_cola",
    ahora,
    ahora,
  );
  return db.prepare("SELECT * FROM edicion WHERE id = ?").get(id) as Edicion;
}

/** La edición (no borrada) de la marca, o null. */
export function obtenerEdicion(db: Database.Database, marca_id: string, id: string): Edicion | null {
  return (db.prepare("SELECT * FROM edicion WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL").get(id, marca_id) as Edicion | undefined) ?? null;
}

/** La edición que renderiza el trabajo `trabajo_id`, o null (validaciones de estilo, trabajos de antes de la migración 0012). */
export function edicionDeTrabajo(db: Database.Database, marca_id: string, trabajo_id: string): Edicion | null {
  return (
    (db.prepare("SELECT * FROM edicion WHERE trabajo_id = ? AND marca_id = ? AND eliminado_en IS NULL ORDER BY id LIMIT 1").get(trabajo_id, marca_id) as Edicion | undefined) ?? null
  );
}

/**
 * El estado REAL de una edición: el de su trabajo manda mientras la edición diga en_cola o en_curso. Así una edición cuyo
 * trabajo quedó fallido por un cierre de la app (recuperarTrasCierre, que no toca la edición) se ve fallida, y una cuyo
 * trabajo ya terminó se ve hecha. Sin trabajo (borrado o perdido) nadie la va a renderizar: fallida. Una edición ya
 * cerrada (hecha o fallida) no cambia.
 */
export function estadoReal(estado: EstadoEdicion, estadoTrabajo: string | null | undefined): EstadoEdicion {
  if (estado === "hecha" || estado === "fallida") return estado;
  switch (estadoTrabajo) {
    case "hecho":
      return "hecha";
    case "fallido":
      return "fallida";
    case "en_cola":
    case "en_curso":
      return estadoTrabajo;
    default:
      return "fallida";
  }
}

/** Cambia el estado de la edición y, si se dan, el clip editado que salió y la salida del control de calidad (JSON). */
export function marcarEdicion(db: Database.Database, id: string, c: { estado: EstadoEdicion; clip_id?: string; calidad?: unknown }): void {
  db.prepare(
    `UPDATE edicion SET estado = ?, clip_id = COALESCE(?, clip_id), calidad_json = COALESCE(?, calidad_json), actualizado_en = ? WHERE id = ?`,
  ).run(c.estado, c.clip_id ?? null, c.calidad === undefined ? null : JSON.stringify(c.calidad), ahoraIso(), id);
}

/** La edición (no borrada) de la que salió el clip editado `clip_id`, o null si el clip no salió de ninguna. */
function edicionQueDio(db: Database.Database, marca_id: string, clip_id: string): Edicion | null {
  return (db.prepare("SELECT * FROM edicion WHERE clip_id = ? AND marca_id = ? AND eliminado_en IS NULL ORDER BY id LIMIT 1").get(clip_id, marca_id) as Edicion | undefined) ?? null;
}

/** El clip original de un clip: si es un clip editado, el clip original de su edición; si no, él mismo. */
export function clipOrigenDe(db: Database.Database, marca_id: string, clip_id: string): string {
  return edicionQueDio(db, marca_id, clip_id)?.clip_origen_id ?? clip_id;
}

/** El estilo con el que se editó el clip `clip_id` (para version.estilo_id), o null si no es un clip editado o no tiene estilo. */
export function estiloDeClip(db: Database.Database, marca_id: string, clip_id: string): string | null {
  return edicionQueDio(db, marca_id, clip_id)?.estilo_id ?? null;
}

/** Palabra de la transcripción de un bruto (transcripcion.json de «transcribir»). */
export interface PalabraBruto {
  texto: string;
  inicio: number;
  fin: number;
}

/**
 * Solo las palabras que caen enteras dentro del tramo del clip, con los tiempos en el reloj del clip (reelkit trabaja con
 * el vídeo del clip). Lo usan POST /api/clips/:id/editar (transcripcion.json de la edición) y las ediciones viejas sin ella.
 */
export function palabrasDelClip(palabras: readonly PalabraBruto[], clip: { inicio_s: number; fin_s: number }): PalabraBruto[] {
  return palabras
    .filter((p) => p.inicio >= clip.inicio_s && p.fin <= clip.fin_s)
    .map((p) => ({ ...p, inicio: +(p.inicio - clip.inicio_s).toFixed(3), fin: +(p.fin - clip.inicio_s).toFixed(3) }));
}

export interface NodoEdicion extends Edicion {
  hijas: NodoEdicion[];
}

/**
 * Las ediciones (no borradas) de un clip original, como árbol por padre_id y en orden de número. Una edición cuyo padre no
 * está (borrado u otro clip) queda en la raíz: nunca se pierde.
 */
export function listarEdicionesDeClip(db: Database.Database, marca_id: string, clip_origen_id: string): NodoEdicion[] {
  const filas = db.prepare("SELECT * FROM edicion WHERE clip_origen_id = ? AND marca_id = ? AND eliminado_en IS NULL ORDER BY numero").all(clip_origen_id, marca_id) as Edicion[];
  const nodos = new Map(filas.map((f) => [f.id, { ...f, hijas: [] as NodoEdicion[] }]));
  const raiz: NodoEdicion[] = [];
  for (const n of nodos.values()) {
    const padre = n.padre_id ? nodos.get(n.padre_id) : undefined;
    (padre ? padre.hijas : raiz).push(n);
  }
  return raiz;
}

export interface EdicionPublica {
  id: string;
  numero: number;
  padre_id: string | null;
  origen: OrigenEdicion;
  pedido: string | null;
  /** El estado real (estadoReal). */
  estado: EstadoEdicion;
  clip_id: string | null;
  estilo: { id: string; nombre: string } | null;
  trabajo_id: string | null;
  creado_en: string;
  /** Lo que cambió respecto a su padre: la lista de `cambios_json`, o null (primera edición, o no se lee). */
  cambios: unknown[] | null;
}

export interface MensajePublico {
  id: string;
  rol: "persona" | "claude";
  texto: string;
  resultado: "cambio" | "no_se_puede" | "invalido" | "error" | null;
  edicion_base_id: string;
  edicion_nueva_id: string | null;
  no_se_puede: unknown[];
  creado_en: string;
}

/** La lista de un texto JSON, o null si no hay texto o no es una lista. */
function listaJsonONull(texto: string | null): unknown[] | null {
  if (!texto) return null;
  try {
    const v = JSON.parse(texto);
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

function listaJson(texto: string | null): unknown[] {
  if (!texto) return [];
  try {
    const v = JSON.parse(texto);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Las ediciones (no borradas, por número) y el chat (en orden) de un clip original, para GET /api/clips/:id/ediciones. */
export function historialDeClip(db: Database.Database, marca_id: string, clip_origen_id: string): { ediciones: EdicionPublica[]; chat: MensajePublico[] } {
  type Fila = Omit<EdicionPublica, "estilo" | "cambios"> & { estado_trabajo: string | null; estilo_id: string | null; estilo_nombre: string | null; cambios_json: string | null };
  const ediciones = (
    db
      .prepare(
        `SELECT e.id, e.numero, e.padre_id, e.origen, e.pedido, e.estado, t.estado AS estado_trabajo, e.clip_id, e.estilo_id, s.nombre AS estilo_nombre,
                e.trabajo_id, e.creado_en, e.cambios_json
           FROM edicion e
           LEFT JOIN trabajo t ON t.id = e.trabajo_id AND t.eliminado_en IS NULL
           LEFT JOIN estilo s ON s.id = e.estilo_id
          WHERE e.clip_origen_id = ? AND e.marca_id = ? AND e.eliminado_en IS NULL
          ORDER BY e.numero`,
      )
      .all(clip_origen_id, marca_id) as Fila[]
  ).map(({ estado_trabajo, estilo_id, estilo_nombre, cambios_json, ...e }) => ({
    id: e.id,
    numero: e.numero,
    padre_id: e.padre_id,
    origen: e.origen,
    pedido: e.pedido,
    estado: estadoReal(e.estado, estado_trabajo),
    clip_id: e.clip_id,
    estilo: estilo_id ? { id: estilo_id, nombre: estilo_nombre ?? "" } : null,
    trabajo_id: e.trabajo_id,
    creado_en: e.creado_en,
    cambios: listaJsonONull(cambios_json),
  }));
  type FilaMensaje = Omit<MensajePublico, "no_se_puede"> & { no_se_puede_json: string | null };
  const chat = (
    db
      .prepare(
        `SELECT id, rol, texto, resultado, edicion_base_id, edicion_nueva_id, no_se_puede_json, creado_en FROM chat_mensaje
          WHERE clip_origen_id = ? AND marca_id = ? AND eliminado_en IS NULL ORDER BY creado_en, id`,
      )
      .all(clip_origen_id, marca_id) as FilaMensaje[]
  ).map(({ no_se_puede_json, ...m }) => ({
    id: m.id,
    rol: m.rol,
    texto: m.texto,
    resultado: m.resultado,
    edicion_base_id: m.edicion_base_id,
    edicion_nueva_id: m.edicion_nueva_id,
    no_se_puede: listaJson(no_se_puede_json),
    creado_en: m.creado_en,
  }));
  return { ediciones, chat };
}
