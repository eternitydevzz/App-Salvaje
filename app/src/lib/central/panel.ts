// F5a (A6): datos del Inicio por rol y de Contenido publicado, leídos del central con el JWT de la persona. Las cuentas
// las hace el central (kpis y metricas_por, con la RLS del rol): la app solo elige ventanas y cliente y las junta.
import { ErrorApiLocal } from "../api";
import { crearClienteCentral } from "./cliente";

export interface KpisPanel {
  subidos: number;
  editados: number;
  pegando: number;
  vistas: number;
  likes: number;
  comentarios: number;
  compartidos: number;
  cuentas_activas: number;
}

export interface FilaDesglose {
  clave: string;
  nombre: string;
  red: string | null;
  tipo: string | null;
  publicada_en: string | null;
  publicados: number;
  vistas: number;
  likes: number;
  comentarios: number;
  compartidos: number;
}

export interface Panel {
  desde: string;
  hasta: string;
  kpis: KpisPanel;
  umbral_pegando: number;
  por_red: FilaDesglose[];
  por_clipper: FilaDesglose[];
  por_cuenta: FilaDesglose[];
  pegando: FilaDesglose[];
  objetivos: { clips_hoy: number; trials_hoy: number; meta_clips_dia: number; meta_trials_dia: number };
}

export interface Publicado {
  umbral_pegando: number;
  publicaciones: FilaDesglose[];
  pegando: FilaDesglose[];
}

const DIA_MS = 24 * 3_600_000;
/** «Desde siempre» para Contenido publicado. */
const SIEMPRE = "1970-01-01T00:00:00.000Z";

function falloCentral(error: { message?: string } | null): ErrorApiLocal {
  return new ErrorApiLocal("sin_conexion", `No puedo leer las métricas del servidor central${error?.message ? ` (${error.message})` : ""}.`, 503, {
    mensaje_en: "I can't read the metrics from the central server.",
  });
}

const n = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0)) || 0;
const s = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

function aFila(f: Record<string, unknown>): FilaDesglose {
  return {
    clave: String(f.clave ?? ""),
    nombre: String(f.nombre ?? ""),
    red: s(f.red),
    tipo: s(f.tipo),
    publicada_en: s(f.publicada_en),
    publicados: n(f.publicados),
    vistas: n(f.vistas),
    likes: n(f.likes),
    comentarios: n(f.comentarios),
    compartidos: n(f.compartidos),
  };
}

type Rpc = (nombre: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;

async function llamarRpc(rpc: Rpc, nombre: string, args: Record<string, unknown>): Promise<unknown> {
  let r: { data: unknown; error: { message?: string } | null };
  try {
    r = await rpc(nombre, args);
  } catch (e) {
    throw falloCentral({ message: (e as Error).message });
  }
  if (r.error) throw falloCentral(r.error);
  return r.data;
}

async function kpis(rpc: Rpc, cliente: string | null, desde: string, hasta: string): Promise<KpisPanel> {
  const d = await llamarRpc(rpc, "kpis", { cliente, desde, hasta });
  const f = ((Array.isArray(d) ? d[0] : d) ?? {}) as Record<string, unknown>;
  return {
    subidos: n(f.subidos),
    editados: n(f.editados),
    pegando: n(f.pegando),
    vistas: n(f.vistas),
    likes: n(f.likes),
    comentarios: n(f.comentarios),
    compartidos: n(f.compartidos),
    cuentas_activas: n(f.cuentas_activas),
  };
}

async function desglose(rpc: Rpc, cliente: string | null, desde: string, hasta: string, por: "red" | "clipper" | "cuenta" | "publicacion"): Promise<FilaDesglose[]> {
  const d = await llamarRpc(rpc, "metricas_por", { cliente, desde, hasta, por });
  return ((Array.isArray(d) ? d : []) as Record<string, unknown>[]).map(aFila);
}

async function ajustes(access: string): Promise<{ umbral_pegando: number; meta_clips_dia: number; meta_trials_dia: number }> {
  const r = await crearClienteCentral(access).from("ajuste_global").select("umbral_pegando, meta_clips_dia, meta_trials_dia").eq("id", "global").maybeSingle();
  if (r.error) throw falloCentral(r.error);
  const a = (r.data ?? {}) as Record<string, unknown>;
  // Los valores por defecto del central (contrato): si la fila no se puede leer, los mismos.
  return { umbral_pegando: n(a.umbral_pegando ?? 10000), meta_clips_dia: n(a.meta_clips_dia ?? 5), meta_trials_dia: n(a.meta_trials_dia ?? 10) };
}

/** Medianoche local de `ahora` (los «hoy» de la maqueta: subidos y editados hoy). */
function inicioDelDia(ahora: Date): Date {
  const d = new Date(ahora);
  d.setHours(0, 0, 0, 0);
  return d;
}

const pegan = (filas: FilaDesglose[], umbral: number) => filas.filter((f) => f.vistas > 0 && f.vistas >= umbral);

/** Inicio por rol (V2-FR-041): 8 KPIs (subidos y editados de hoy; el resto, 24 h), desgloses y objetivos del día. */
export async function leerPanel(access: string, cliente: string | null, ahora: Date = new Date()): Promise<Panel> {
  const c = crearClienteCentral(access);
  const rpc: Rpc = (nombre, args) => c.rpc(nombre, args);
  const hasta = ahora.toISOString();
  const desde = new Date(ahora.getTime() - DIA_MS).toISOString();
  const hoy = inicioDelDia(ahora).toISOString();
  const [k24, kHoy, por_red, por_clipper, por_cuenta, pubs, a] = await Promise.all([
    kpis(rpc, cliente, desde, hasta),
    kpis(rpc, cliente, hoy, hasta),
    desglose(rpc, cliente, desde, hasta, "red"),
    desglose(rpc, cliente, desde, hasta, "clipper"),
    desglose(rpc, cliente, desde, hasta, "cuenta"),
    desglose(rpc, cliente, desde, hasta, "publicacion"),
    ajustes(access),
  ]);
  const enHoy = (f: FilaDesglose) => !!f.publicada_en && Date.parse(f.publicada_en) >= Date.parse(hoy);
  return {
    desde,
    hasta,
    kpis: { ...k24, subidos: kHoy.subidos, editados: kHoy.editados },
    umbral_pegando: a.umbral_pegando,
    por_red,
    por_clipper,
    por_cuenta,
    pegando: pegan(pubs, a.umbral_pegando),
    objetivos: {
      clips_hoy: kHoy.subidos,
      trials_hoy: pubs.filter((f) => f.tipo === "trial" && enHoy(f)).length,
      meta_clips_dia: a.meta_clips_dia,
      meta_trials_dia: a.meta_trials_dia,
    },
  };
}

/** Contenido publicado (usuario, solo lectura): todo lo publicado con su última lectura y lo que pega en 24 h. */
export async function leerPublicado(access: string, cliente: string | null, ahora: Date = new Date()): Promise<Publicado> {
  const c = crearClienteCentral(access);
  const rpc: Rpc = (nombre, args) => c.rpc(nombre, args);
  const hasta = ahora.toISOString();
  const [todas, ultimas24, a] = await Promise.all([
    desglose(rpc, cliente, SIEMPRE, hasta, "publicacion"),
    desglose(rpc, cliente, new Date(ahora.getTime() - DIA_MS).toISOString(), hasta, "publicacion"),
    ajustes(access),
  ]);
  return { umbral_pegando: a.umbral_pegando, publicaciones: todas, pegando: pegan(ultimas24, a.umbral_pegando) };
}
