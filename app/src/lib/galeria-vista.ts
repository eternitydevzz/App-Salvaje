// F4 (Versiones v2): lógica pura de la galería de clips y de la vista de un clip. Sin React ni red: se prueba en
// pruebas/lib/galeria-vista.test.ts. Contrato de GET /api/galeria en el diseño 2026-12-13-versiones-chat-design.md §9;
// mientras esa ruta no exista (404), la pantalla adapta GET /api/clips + GET /api/brutos con galeriaDesdeClips.
import { minutosSegundos } from "./pantallas-b";
import type { ClaveTexto, IdiomaInterfaz } from "@/i18n/textos";

export const ESTADOS_GALERIA = ["sin_editar", "editando", "editado", "versiones", "publicado"] as const;
export type EstadoGaleria = (typeof ESTADOS_GALERIA)[number];

export interface ClipGaleria {
  id: string;
  bruto_id: string;
  inicio_s: number;
  fin_s: number;
  duracion_s: number;
  estado: EstadoGaleria;
  estilo: { id: string; nombre: string } | null;
  primera_frase: string | null;
  /** 0–100, o null si el clip no tiene puntuación. */
  gancho_pt: number | null;
  ediciones: number;
  edicion_id: string | null;
  clip_origen_id: string | null;
  poster: string | null;
  video: string | null;
  /** Solo al adaptar /api/clips: los clips que van dentro de esta tarjeta (el original y sus ediciones). */
  miembros?: string[];
}

export interface BrutoGaleria {
  id: string;
  nombre: string | null;
  duracion_s: number | null;
  creado_en: string;
  clips: ClipGaleria[];
}

const texto = (v: unknown): string | null => (typeof v === "string" ? v : null);
const numero = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const objeto = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function leerEstilo(v: unknown): { id: string; nombre: string } | null {
  const o = objeto(v);
  const id = texto(o?.id);
  const nombre = texto(o?.nombre);
  return id && nombre ? { id, nombre } : null;
}

function leerClipGaleria(v: unknown, bruto_id: string): ClipGaleria | null {
  const o = objeto(v);
  const id = texto(o?.id);
  if (!o || !id) return null;
  const inicio = numero(o.inicio_s) ?? 0;
  const fin = numero(o.fin_s) ?? inicio;
  const estado = (ESTADOS_GALERIA as readonly string[]).includes(o.estado as string) ? (o.estado as EstadoGaleria) : "sin_editar";
  const gancho = numero(o.gancho_pt);
  return {
    id,
    bruto_id: texto(o.bruto_id) ?? bruto_id,
    inicio_s: inicio,
    fin_s: fin,
    duracion_s: numero(o.duracion_s) ?? Math.max(0, fin - inicio),
    estado,
    estilo: leerEstilo(o.estilo),
    primera_frase: texto(o.primera_frase),
    gancho_pt: gancho === null ? null : Math.max(0, Math.min(100, Math.round(gancho))),
    ediciones: Math.max(0, Math.round(numero(o.ediciones) ?? 0)),
    edicion_id: texto(o.edicion_id),
    clip_origen_id: texto(o.clip_origen_id),
    poster: texto(o.poster),
    video: texto(o.video),
  };
}

/** La respuesta de GET /api/galeria, comprobada pieza a pieza; null si no trae la lista de brutos. */
export function leerGaleria(datos: unknown): BrutoGaleria[] | null {
  const lista = objeto(datos)?.brutos;
  if (!Array.isArray(lista)) return null;
  const salida: BrutoGaleria[] = [];
  for (const b of lista) {
    const o = objeto(b);
    const id = texto(o?.id);
    if (!o || !id) continue;
    const clips = Array.isArray(o.clips) ? o.clips.map((c) => leerClipGaleria(c, id)).filter((c): c is ClipGaleria => c !== null) : [];
    salida.push({ id, nombre: texto(o.nombre), duracion_s: numero(o.duracion_s), creado_en: texto(o.creado_en) ?? "", clips });
  }
  return salida;
}

export interface ClipApi {
  id: string;
  bruto_id: string;
  inicio_s: number | null;
  fin_s: number | null;
  puntuacion: number | null;
  creado_en?: string;
  estado?: string;
}
export interface BrutoApi {
  id: string;
  nombre: string | null;
  duracion_s: number | null;
  creado_en: string;
}

/**
 * Sin GET /api/galeria: la galería con lo que ya da GET /api/clips (y los nombres de GET /api/brutos).
 * Una tarjeta por tramo (bruto + inicio + fin): el clip con puntuación es el original y los que comparten su tramo sin
 * puntuación son sus ediciones (pipeline.ts). La tarjeta abre la edición más nueva. Un clip sin puntuación y sin
 * original (el de la semilla) NO es una edición: sale «sin editar» (M1).
 */
export function galeriaDesdeClips(clips: ClipApi[], brutos: BrutoApi[]): BrutoGaleria[] {
  const porTramo = new Map<string, ClipApi[]>();
  for (const c of clips) {
    const k = `${c.bruto_id}|${c.inicio_s ?? 0}|${c.fin_s ?? 0}`;
    porTramo.set(k, [...(porTramo.get(k) ?? []), c]);
  }
  const tarjetas = new Map<string, ClipGaleria[]>();
  for (const grupo of porTramo.values()) {
    const original = grupo.find((c) => c.puntuacion !== null) ?? null;
    const ediciones = original ? grupo.filter((c) => c !== original).sort((a, b) => (a.id < b.id ? -1 : 1)) : [];
    // Sin original, cada clip del tramo va por su cuenta (no se sabe de quién es edición).
    const sueltos = original ? [] : grupo;
    const hacer = (c: ClipApi, origen: ClipApi | null, eds: number, miembros: string[]): ClipGaleria => {
      const inicio = c.inicio_s ?? 0;
      const fin = c.fin_s ?? inicio;
      const base: EstadoGaleria = c.estado === "publicado" ? "publicado" : c.estado === "con_versiones" ? "versiones" : eds > 0 && origen ? "editado" : "sin_editar";
      const p = (origen ?? c).puntuacion;
      return {
        id: c.id,
        bruto_id: c.bruto_id,
        inicio_s: inicio,
        fin_s: fin,
        duracion_s: Math.max(0, fin - inicio),
        estado: base,
        estilo: null,
        primera_frase: null,
        gancho_pt: p === null ? null : Math.round(p * 100),
        ediciones: eds,
        edicion_id: null,
        clip_origen_id: origen && origen !== c ? origen.id : null,
        poster: null,
        video: `/api/clips/${encodeURIComponent(c.id)}/video`,
        miembros,
      };
    };
    const lista: ClipGaleria[] = [];
    if (original) {
      const miembros = [original.id, ...ediciones.map((e) => e.id)];
      const ultima = ediciones[ediciones.length - 1];
      lista.push(ultima ? hacer(ultima, original, ediciones.length, miembros) : hacer(original, null, 0, miembros));
    }
    for (const s of sueltos) lista.push(hacer(s, null, 0, [s.id]));
    for (const t of lista) tarjetas.set(t.bruto_id, [...(tarjetas.get(t.bruto_id) ?? []), t]);
  }
  const ids = new Set([...tarjetas.keys()]);
  const conocidos = brutos.filter((b) => ids.has(b.id));
  // Brutos que /api/brutos no trajo (p. ej. si falló): con lo que se sepa.
  for (const id of ids) if (!conocidos.some((b) => b.id === id)) conocidos.push({ id, nombre: null, duracion_s: null, creado_en: "" });
  return conocidos
    .sort((a, b) => (a.creado_en < b.creado_en ? 1 : a.creado_en > b.creado_en ? -1 : a.id < b.id ? 1 : -1))
    .map((b) => ({ ...b, clips: (tarjetas.get(b.id) ?? []).sort((x, y) => x.inicio_s - y.inicio_s || x.fin_s - y.fin_s) }));
}

/** El clip (o la tarjeta que lo lleva dentro de su pila) y su bruto. */
export function buscarClip(galeria: BrutoGaleria[], id: string): { tarjeta: ClipGaleria; bruto: BrutoGaleria } | null {
  for (const bruto of galeria)
    for (const tarjeta of bruto.clips) if (tarjeta.id === id || tarjeta.miembros?.includes(id) || tarjeta.clip_origen_id === id) return { tarjeta, bruto };
  return null;
}

export type FiltroGaleria = "todos" | "sin_editar" | "editados" | "con_versiones" | "publicados";
export const FILTROS_GALERIA: FiltroGaleria[] = ["todos", "sin_editar", "editados", "con_versiones", "publicados"];
export type OrdenGaleria = "recientes" | "gancho" | "cortos";
export const ORDENES_GALERIA: OrdenGaleria[] = ["recientes", "gancho", "cortos"];

const ESTADOS_DE_FILTRO: Record<Exclude<FiltroGaleria, "todos">, EstadoGaleria[]> = {
  sin_editar: ["sin_editar"],
  editados: ["editado", "editando"],
  con_versiones: ["versiones"],
  publicados: ["publicado"],
};

export function pasaFiltro(estado: EstadoGaleria, filtro: FiltroGaleria): boolean {
  return filtro === "todos" || ESTADOS_DE_FILTRO[filtro].includes(estado);
}

/** Minúsculas y sin tildes, para buscar «dolares» y encontrar «dólares». */
export function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Filtro, búsqueda (frase, nombre del bruto y del estilo) y orden. Los brutos sin clips que pasen se quitan. Copia. */
export function filtrarGaleria(galeria: BrutoGaleria[], o: { filtro: FiltroGaleria; orden: OrdenGaleria; q: string }): BrutoGaleria[] {
  const q = normalizar(o.q.trim());
  const ordenar = (a: ClipGaleria, b: ClipGaleria): number => {
    if (o.orden === "gancho") {
      if (a.gancho_pt === null || b.gancho_pt === null) return a.gancho_pt === b.gancho_pt ? 0 : a.gancho_pt === null ? 1 : -1;
      return b.gancho_pt - a.gancho_pt;
    }
    if (o.orden === "cortos") return a.duracion_s - b.duracion_s;
    return 0;
  };
  const brutos = [...galeria].sort((a, b) => (a.creado_en < b.creado_en ? 1 : a.creado_en > b.creado_en ? -1 : 0));
  const salida: BrutoGaleria[] = [];
  for (const b of brutos) {
    const nombre = normalizar(b.nombre ?? "");
    const clips = b.clips
      .filter((c) => pasaFiltro(c.estado, o.filtro))
      .filter((c) => !q || normalizar(c.primera_frase ?? "").includes(q) || nombre.includes(q) || normalizar(c.estilo?.nombre ?? "").includes(q))
      .map((c, i) => [c, i] as const)
      .sort(([a, i], [b2, j]) => ordenar(a, b2) || i - j)
      .map(([c]) => c);
    if (clips.length) salida.push({ ...b, clips });
  }
  return salida;
}

export type AccionVideo = "entrar" | "salir" | "tocar" | "pulsar";

/**
 * Qué vídeo se reproduce (uno a la vez) y si hay que abrir el clip. Ratón: entrar reproduce, salir para, pulsar abre.
 * Táctil: el primer toque reproduce, el segundo (en el mismo) abre. Con movimiento reducido, pasar el ratón no reproduce.
 */
export function siguienteVivo(vivo: string | null, id: string, accion: AccionVideo, reducirMovimiento = false): { vivo: string | null; abrir: boolean } {
  switch (accion) {
    case "entrar":
      return { vivo: reducirMovimiento ? vivo : id, abrir: false };
    case "salir":
      return { vivo: vivo === id ? null : vivo, abrir: false };
    case "tocar":
      return vivo === id ? { vivo, abrir: true } : { vivo: id, abrir: false };
    case "pulsar":
      return { vivo, abrir: true };
  }
}

export interface VistaVersiones {
  clip: string | null;
  estudio: boolean;
}

/** La vista sale de la dirección: sin ?clip la galería; con ?clip el clip; con &estudio=1 el estudio. */
export function leerVista(search: string): VistaVersiones {
  const q = new URLSearchParams(search);
  const clip = q.get("clip") || null;
  return { clip, estudio: clip !== null && q.get("estudio") === "1" };
}

export function urlVista(v: VistaVersiones): string {
  if (!v.clip) return "/versiones";
  return `/versiones?clip=${encodeURIComponent(v.clip)}${v.estudio ? "&estudio=1" : ""}`;
}

/** M6: al acabar una edición, el clip nuevo se elige solo si la persona sigue en el clip donde la empezó. */
export function debeSaltarAlClipNuevo(clipAlEmpezar: string, clipActual: string | null): boolean {
  return clipActual === clipAlEmpezar;
}

/** Duración «0:49». */
export const duracion = (s: number | null) => minutosSegundos(s);

/** Tramo «0:25–1:20» del bruto. */
export const tramo = (inicio: number | null, fin: number | null) => `${minutosSegundos(inicio)}–${minutosSegundos(fin)}`;

const MESES: Record<IdiomaInterfaz, string[]> = {
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

/** Fecha corta «13 dic» / «Dec 13», en la hora local de quien mira (una edición de las 00:30 es de ese día, no del anterior). */
export function fechaCorta(iso: string, idioma: IdiomaInterfaz): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const mes = MESES[idioma][d.getMonth()];
  return idioma === "en" ? `${mes} ${d.getDate()}` : `${d.getDate()} ${mes}`;
}

/** M1: el bruto se nombra (su archivo) o, si no tiene nombre, «Vídeo del 13 dic». `plantilla` lleva {fecha}. */
export function nombreBruto(b: { nombre: string | null; creado_en: string }, idioma: IdiomaInterfaz, plantilla: string): string {
  const n = b.nombre?.trim();
  return n ? n : plantilla.replace("{fecha}", fechaCorta(b.creado_en, idioma));
}

/**
 * M1: texto de un clip con lo que es de verdad: bruto, número, tramo y gancho rotulado; «edición n» solo si es una
 * edición con número. Nunca «editado» por no tener puntuación.
 */
export function textoClip(
  c: { indice: number; inicio_s: number | null; fin_s: number | null; gancho_pt: number | null; estado: EstadoGaleria; numeroEdicion: number | null },
  bruto: string,
  p: { clip: string; gancho: string; edicion: string },
): string {
  const partes = [bruto, `${p.clip} ${c.indice + 1}`, tramo(c.inicio_s, c.fin_s)];
  if (c.gancho_pt !== null) partes.push(p.gancho.replace("{n}", String(c.gancho_pt)));
  if (c.numeroEdicion !== null) partes.push(p.edicion.replace("{n}", String(c.numeroEdicion)));
  return partes.join(" · ");
}

/** Chip de estado: clave de texto y clase de color de .chip. */
export function chipEstado(estado: EstadoGaleria): { clave: ClaveTexto; clase: "" | "gris" | "aviso" | "morado" | "ok" } {
  const clase = ({ sin_editar: "gris", editando: "aviso", editado: "", versiones: "morado", publicado: "ok" } as const)[estado];
  return { clave: `v2.estado.${estado}` as ClaveTexto, clase };
}

export interface EdicionVista {
  id: string;
  numero: number;
  padre_id: string | null;
  origen: string;
  pedido: string | null;
  estado: string;
  clip_id: string | null;
  estilo: { id: string; nombre: string } | null;
  creado_en: string;
}

/**
 * Qué dice una edición en el historial: lo que pidió la persona; si no pidió nada, «Con el estilo X» SOLO si se hizo con
 * un estilo (origen «estilo»; las hijas heredan el estilo pero no son «con el estilo»), «Cambio directo» si salió de un
 * botón, y si no, el texto de sin pedido.
 */
export function textoDeEdicion(e: { pedido: string | null; origen: string; estilo: { nombre: string } | null }): { texto: string } | { clave: ClaveTexto; vars?: Record<string, string> } {
  if (e.pedido) return { texto: e.pedido };
  if (e.origen === "estilo" && e.estilo) return { clave: "v2.historial_estilo", vars: { estilo: e.estilo.nombre } };
  if (e.origen === "cambio_directo") return { clave: "v2.est.directo" };
  return { clave: "v2.historial_sin_pedido" };
}

/** La respuesta de GET /api/clips/:id/ediciones, la más nueva primero; null si no trae la lista. */
export function leerEdiciones(datos: unknown): EdicionVista[] | null {
  const lista = objeto(datos)?.ediciones;
  if (!Array.isArray(lista)) return null;
  const salida: EdicionVista[] = [];
  for (const e of lista) {
    const o = objeto(e);
    const id = texto(o?.id);
    const n = numero(o?.numero);
    if (!o || !id || n === null) continue;
    salida.push({
      id,
      numero: n,
      padre_id: texto(o.padre_id),
      origen: texto(o.origen) ?? "estilo",
      pedido: texto(o.pedido),
      estado: texto(o.estado) ?? "",
      clip_id: texto(o.clip_id),
      estilo: leerEstilo(o.estilo),
      creado_en: texto(o.creado_en) ?? "",
    });
  }
  return salida.sort((a, b) => b.numero - a.numero);
}
