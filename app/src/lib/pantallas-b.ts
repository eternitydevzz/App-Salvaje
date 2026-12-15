// Lógica pura de las pantallas B (competencia, vídeos y clips, versiones). Sin navegador: se prueba en pruebas/lib/pantallas-b.test.ts.
import type { Resultado } from "./llamar";
import type { TrabajoVisto } from "./seguir-trabajo";
import { TEXTOS, type ClaveTexto, type IdiomaInterfaz } from "@/i18n/textos";
import { localDe } from "./formato-graficos";

export const MAX_TITULO = 120;

/** «@Usuario » → «usuario» (como lo guarda la API). */
export function normalizarUsuario(texto: string): string {
  return texto.trim().replace(/^@/, "").toLowerCase();
}

export function usuarioValido(texto: string): boolean {
  return /^[a-z0-9._]{1,30}$/.test(normalizarUsuario(texto));
}

const vecesEs = new Intl.NumberFormat(localDe("es"), { maximumFractionDigits: 2, useGrouping: "always" } as Intl.NumberFormatOptions);
const vecesEn = new Intl.NumberFormat(localDe("en"), { maximumFractionDigits: 2, useGrouping: "always" } as Intl.NumberFormatOptions);

/** 2.5 → «2,5×», 1234 → «1.234×» (miles como `numero()`); sin dato o no finito → «—». Sin depender del idioma del navegador. */
export function vecesSobreMedia(n: number | null, idioma: "es" | "en"): string {
  if (n === null || !Number.isFinite(n)) return "—";
  return `${(idioma === "es" ? vecesEs : vecesEn).format(n)}×`;
}

export function superaMedia(n: number | null): boolean {
  return n !== null && n > 1;
}

/** Título opcional de las versiones: vacío = sin título; si no, 1 a 120 caracteres sin espacios en los extremos. */
export function validarTitulo(texto: string): { ok: true; titulo: string | undefined } | { ok: false } {
  const t = texto.trim();
  if (!t) return { ok: true, titulo: undefined };
  return t.length <= MAX_TITULO ? { ok: true, titulo: t } : { ok: false };
}

export type TipoSubida = "archivo" | "carpeta" | "enlace";

/**
 * Lo que la persona escribe al subir un bruto. «Archivo»: un enlace → { url }; si no, una ruta del equipo → { archivo }.
 * N4 · FR-018: «Carpeta» → { carpeta }; «Enlace» → { url } solo si empieza por http(s).
 */
export function cuerpoSubirBruto(texto: string, tipo: TipoSubida = "archivo"): { url: string } | { archivo: string } | { carpeta: string } | null {
  const t = texto.trim();
  if (!t) return null;
  const esEnlace = /^https?:\/\//i.test(t);
  if (tipo === "carpeta") return { carpeta: t };
  if (tipo === "enlace") return esEnlace ? { url: t } : null;
  return esEnlace ? { url: t } : { archivo: t };
}

export interface Saltado {
  nombre: string;
  motivo: string;
}

/** N4 · FR-018: de la respuesta 201 de POST /api/brutos ({ bruto } o { brutos, saltados }), cuántos se subieron y cuáles se saltaron. */
export function resumenSubida(datos: unknown): { subidos: number; saltados: Saltado[] } | null {
  const d = datos as { bruto?: unknown; brutos?: unknown; saltados?: unknown } | null;
  if (!d || typeof d !== "object") return null;
  if (d.bruto) return { subidos: 1, saltados: [] };
  if (!Array.isArray(d.brutos)) return null;
  const saltados = (Array.isArray(d.saltados) ? d.saltados : []).filter(
    (s): s is Saltado => typeof (s as Saltado)?.nombre === "string" && typeof (s as Saltado)?.motivo === "string",
  );
  return { subidos: d.brutos.length, saltados };
}

/** Los motivos fijos de `subirBrutos` (lib/brutos.ts) tienen su texto en la interfaz; el resto (errores) se enseña tal cual. */
export function claveMotivoSaltado(motivo: string): "n4.motivo_no_video" | "n4.motivo_maximo" | null {
  if (motivo === "No es un vídeo") return "n4.motivo_no_video";
  if (/^Se suben como máximo \d+ vídeos de una vez$/.test(motivo)) return "n4.motivo_maximo";
  return null;
}

export const MAX_CLIPS = 20;

/** N4 · «Cuántos clips» (opcional): vacío → {} (decide la duración); entero de 1 a 20 → { max_clips }; si no, null. */
export function cuerpoRecortar(texto: string): { max_clips?: number } | null {
  const t = texto.trim();
  if (!t) return {};
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= MAX_CLIPS ? { max_clips: n } : null;
}

/** 83.4 → «1:23». */
export function minutosSegundos(s: number | null): string {
  if (s === null || Number.isNaN(s)) return "—";
  const total = Math.max(0, Math.round(s));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export interface VersionVista {
  numero: number;
  formato: string;
}

/** Saca las versiones del resultado de un trabajo «versiones» ({ datos: { versiones: [{ numero, formato }] } }). */
export function versionesDeResultado(resultado: unknown): VersionVista[] {
  const datos = (resultado as { datos?: { versiones?: unknown } } | null)?.datos;
  if (!Array.isArray(datos?.versiones)) return [];
  const salida: VersionVista[] = [];
  for (const [i, v] of datos.versiones.entries()) {
    const o = v as { numero?: unknown; formato?: unknown };
    salida.push({ numero: typeof o.numero === "number" ? o.numero : i + 1, formato: typeof o.formato === "string" ? o.formato : "" });
  }
  return salida;
}

/** Mensaje de un trabajo fallido ({ error: { mensaje } } o texto), o null. Regla 45: con la interfaz en inglés, el texto
 *  de su `codigo` (`trab_err.<codigo>`); sin código o con uno desconocido, el mensaje tal cual. */
export function errorDeResultado(resultado: unknown, idioma: IdiomaInterfaz = "es"): string | null {
  const e = (resultado as { error?: unknown } | null)?.error;
  const codigo = (resultado as { codigo?: unknown } | null)?.codigo;
  if (idioma === "en" && typeof e === "string" && typeof codigo === "string") {
    const clave = `trab_err.${codigo}` as ClaveTexto;
    if (clave in TEXTOS.en) return TEXTOS.en[clave];
  }
  if (typeof e === "string") return e;
  const m = (e as { mensaje?: unknown } | null)?.mensaje;
  return typeof m === "string" ? m : null;
}

export interface VersionClip {
  id: string;
  formato: string;
  limpio: boolean;
}

/**
 * Versiones del clip (GET /api/clips/:id/versiones) con el formato que dio el motor.
 * La API las devuelve en el orden en que se crearon, igual que el motor las numera: si el trabajo recién
 * terminado trae el mismo número de versiones, se usa su formato; si no, el que guarda la base.
 */
export function unirVersiones(api: VersionClip[], delTrabajo: VersionVista[]): (VersionClip & { numero: number })[] {
  const usarTrabajo = delTrabajo.length === api.length;
  return api.map((v, i) => ({ ...v, numero: i + 1, formato: usarTrabajo && delTrabajo[i].formato ? delTrabajo[i].formato : v.formato }));
}

/** Texto del clip en el selector de Versiones (A10): número, tramo y puntuación, sin el id ULID en bruto. Con
 * `palabraEditado`, un clip sin puntuación (el que sale de editar con un estilo, pipeline.ts) lo dice. */
export function etiquetaClip(c: { id?: string; inicio_s: number | null; fin_s: number | null; puntuacion: number | null }, indice: number, palabraClip: string, palabraEditado?: string, numeroEdicion?: number): string {
  const partes = [`${palabraClip} ${indice + 1}`, `${minutosSegundos(c.inicio_s)}–${minutosSegundos(c.fin_s)}`];
  if (c.puntuacion !== null) partes.push(String(Math.round(c.puntuacion * 100) / 100));
  else if (palabraEditado) partes.push(numeroEdicion ? `${palabraEditado} ${numeroEdicion}` : palabraEditado);
  return partes.join(" · ");
}

/** Ediciones (clips sin puntuación) de un mismo tramo, numeradas 1, 2… por orden de creación (id ULID). Solo los tramos con
 *  más de una edición llevan número (R3-11, hallazgo 6: salían tres «Clip 1 · 0:11–0:54 · editado» iguales). */
export function numerosDeEdicion(clips: { id: string; bruto_id: string; inicio_s: number | null; fin_s: number | null; puntuacion?: number | null }[]): Map<string, number> {
  const grupos = new Map<string, string[]>();
  for (const c of clips) {
    if (c.puntuacion !== null && c.puntuacion !== undefined) continue;
    const k = `${c.bruto_id}|${c.inicio_s ?? 0}|${c.fin_s ?? 0}`;
    grupos.set(k, [...(grupos.get(k) ?? []), c.id]);
  }
  const r = new Map<string, number>();
  for (const ids of grupos.values()) {
    if (ids.length < 2) continue;
    [...ids].sort().forEach((id, i) => r.set(id, i + 1));
  }
  return r;
}

/** Índice (0 = «Clip 1») de cada clip: el orden de su tramo dentro de su bruto, por inicio y fin. El clip que sale de editar
 *  tiene el mismo tramo que su original y lleva su mismo número; así editar no renumera nada (informe 32 §9, hallazgo 6). */
export function indicesDeClips(clips: { id: string; bruto_id: string; inicio_s: number | null; fin_s: number | null }[]): Map<string, number> {
  const tramos = new Map<string, [number, number][]>();
  for (const c of clips) {
    const t: [number, number] = [c.inicio_s ?? 0, c.fin_s ?? 0];
    const lista = tramos.get(c.bruto_id) ?? [];
    if (!lista.some(([i, f]) => i === t[0] && f === t[1])) lista.push(t);
    tramos.set(c.bruto_id, lista);
  }
  for (const lista of tramos.values()) lista.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const r = new Map<string, number>();
  for (const c of clips) r.set(c.id, tramos.get(c.bruto_id)!.findIndex(([i, f]) => i === (c.inicio_s ?? 0) && f === (c.fin_s ?? 0)));
  return r;
}

/** Ids ULID dentro de un texto (p. ej. la ruta de Logs), acortados a «…» y sus 5 últimos caracteres (A10). */
export function acortarIds(texto: string): string {
  return texto.replace(/\b[0-9A-HJKMNP-TV-Z]{26}\b/g, (id) => `…${id.slice(-5)}`);
}

export type OrdenVideos = "veces" | "vistas";

/**
 * Vídeos de la competencia ordenados (FR-011): por veces sobre la media (el orden de la API) o por vistas.
 * Descendente, los que no tienen dato al final y, a igualdad, por id. Devuelve una copia.
 */
export function ordenarVideos<T extends { id: string; vistas: number | null; veces_sobre_media: number | null }>(videos: T[], orden: OrdenVideos): T[] {
  const valor = (x: T) => (orden === "vistas" ? x.vistas : x.veces_sobre_media);
  return [...videos].sort((a, b) => {
    const va = valor(a);
    const vb = valor(b);
    if (va === null || vb === null) {
      if (va !== vb) return va === null ? 1 : -1;
    } else if (va !== vb) return vb - va;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * El bruto de un vídeo de la competencia: el que se bajó por su mismo enlace (FR-013). Al transcribirlo, el gancho de
 * `pipeline.ts` copia la transcripción al vídeo de la competencia (mismo `url`). Si hay varios, manda el transcrito.
 */
export function brutoDeVideo(brutos: { id: string; url: string | null; transcripcion_ruta: string | null }[], url: string): { id: string; transcrito: boolean } | null {
  const mismos = brutos.filter((b) => b.url === url);
  const b = mismos.find((x) => x.transcripcion_ruta !== null) ?? mismos[0];
  return b ? { id: b.id, transcrito: b.transcripcion_ruta !== null } : null;
}

/**
 * N4 · FR-013: el chip «Transcrito / Sin transcribir» de un reel de la competencia se decide por
 * `video_competencia.transcripcion` (no vacía). Si GET /api/videos-competencia no trae el campo, se usa el bruto descargado.
 */
export function reelTranscrito(v: { transcripcion?: string | null }, bruto: { transcrito: boolean } | null): boolean {
  if (v.transcripcion !== undefined) return typeof v.transcripcion === "string" && v.transcripcion.trim() !== "";
  return bruto?.transcrito ?? false;
}

/** N4 · cuando falla una descarga: el mensaje del fallo (con su punto) y «Puedes descargarlo tú y subir el archivo». */
export function conAyudaDescarga(texto: string, ayuda: string): string {
  const t = texto.trim();
  if (!t) return ayuda;
  return `${/[.!?…]$/.test(t) ? t : `${t}.`} ${ayuda}`;
}

export interface DepsTranscribir {
  llamar: <T>(ruta: string, opciones?: { metodo?: string; cuerpo?: unknown }) => Promise<Resultado<T>>;
  /** Sigue el trabajo hasta que termina (hecho o fallido). */
  seguir: (trabajoId: string) => Promise<TrabajoVisto>;
  alPaso?: (paso: "descarga" | "transcripcion") => void;
  /** Idioma del mensaje de un trabajo fallido (regla 45). */
  idioma?: IdiomaInterfaz;
}

type FinTranscribir = { ok: true; bruto_id: string } | { ok: false; error: { codigo: string; mensaje: string } };

/**
 * «Transcribir» en un vídeo de la competencia (FR-013): si aún no hay bruto con su enlace, lo descarga
 * (POST /api/brutos { url } → trabajo «descargar» → resultado.datos.bruto_id) y después lo transcribe
 * (POST /api/transcripciones { video }). Para en el primer fallo.
 */
export async function transcribirVideoCompetencia(url: string, brutoId: string | null, deps: DepsTranscribir): Promise<FinTranscribir> {
  const esperar = async (trabajoId: string): Promise<{ ok: true; resultado: unknown } | { ok: false; error: { codigo: string; mensaje: string } }> => {
    try {
      const fin = await deps.seguir(trabajoId);
      if (fin.estado === "fallido") {
        // Regla 45: se conserva el código del resultado (sin_conexion → Reintentar) y el mensaje va en el idioma de la interfaz.
        const codigo = (fin.resultado as { codigo?: unknown } | null)?.codigo;
        return { ok: false, error: { codigo: typeof codigo === "string" && codigo ? codigo : "trabajo_fallido", mensaje: errorDeResultado(fin.resultado, deps.idioma) ?? "" } };
      }
      return { ok: true, resultado: fin.resultado };
    } catch (e) {
      const x = e as { codigo?: unknown; message?: unknown };
      return { ok: false, error: { codigo: typeof x.codigo === "string" ? x.codigo : "error_red", mensaje: typeof x.message === "string" ? x.message : "" } };
    }
  };

  let bruto = brutoId;
  if (!bruto) {
    deps.alPaso?.("descarga");
    const r = await deps.llamar<{ trabajo_id: string }>("/api/brutos", { metodo: "POST", cuerpo: { url } });
    if (r.error) return { ok: false, error: r.error };
    const fin = await esperar(r.datos.trabajo_id);
    if (!fin.ok) return fin;
    const id = (fin.resultado as { datos?: { bruto_id?: unknown } } | null)?.datos?.bruto_id;
    if (typeof id !== "string" || !id) return { ok: false, error: { codigo: "resultado_invalido", mensaje: "" } };
    bruto = id;
  }
  deps.alPaso?.("transcripcion");
  const r = await deps.llamar<{ trabajo_id: string }>("/api/transcripciones", { metodo: "POST", cuerpo: { video: bruto } });
  if (r.error) return { ok: false, error: r.error };
  const fin = await esperar(r.datos.trabajo_id);
  return fin.ok ? { ok: true, bruto_id: bruto } : fin;
}

/** FR-046: el 409 `archivo_grande` (más de 5 GB) no es un fallo: pide confirmar y reenviar con `aceptar_grande`. */
export function pideAceptarGrande(error: { codigo: string; mensaje?: string } | null | undefined, estado: number): boolean {
  return estado === 409 && error?.codigo === "archivo_grande";
}

export function conAceptarGrande<T extends object>(cuerpo: T): T & { aceptar_grande: true } {
  return { ...cuerpo, aceptar_grande: true };
}

/** FR-016: el guion del que sale lo que se va a subir (se enseña en el formulario y viaja como `guion_id`). */
export interface GuionDeSubida {
  id: string;
  tema: string;
}

/** FR-016 (regla 57): el cuerpo de POST /api/brutos con `guion_id` si la subida sale de un guion. */
export function conGuion<T extends object>(cuerpo: T, guion: GuionDeSubida | null): T | (T & { guion_id: string }) {
  return guion ? { ...cuerpo, guion_id: guion.id } : cuerpo;
}

/** Evento del navegador con el que «Subir el bruto» (guion o teleprompter) dice al formulario de qué guion sale. */
export const EVENTO_SUBIR_BRUTO = "mclips:subir-bruto";

export function pedirSubirBruto(objetivo: EventTarget, guion: GuionDeSubida | null): void {
  objetivo.dispatchEvent(new CustomEvent<GuionDeSubida | null>(EVENTO_SUBIR_BRUTO, { detail: guion }));
}

/** Llama a `alPedir` con el guion de cada EVENTO_SUBIR_BRUTO de `objetivo`; devuelve la función que deja de escuchar. */
export function escucharSubirBruto(objetivo: EventTarget, alPedir: (guion: GuionDeSubida | null) => void): () => void {
  const oyente = (e: Event) => alPedir((e as CustomEvent<GuionDeSubida | null>).detail ?? null);
  objetivo.addEventListener(EVENTO_SUBIR_BRUTO, oyente);
  return () => objetivo.removeEventListener(EVENTO_SUBIR_BRUTO, oyente);
}

/** «… pesa 6.2 GB (más de 5 GB) …» → «6.2»; también «6,2 GB» (mensaje nuevo de archivo_grande). */
export function gbDeMensaje(mensaje: string): string | null {
  return /pesa (\d+(?:[.,]\d+)?) GB/.exec(mensaje)?.[1] ?? null;
}

export type AccionCompetencia = "estructura" | "guion" | "transcribir";

/** Dónde se enseña el fallo de una acción de un reel de la competencia: junto a su botón (repaso del orquestador). */
export function lugarDelFallo(que: AccionCompetencia): "acciones" | "guion" {
  return que === "guion" ? "guion" : "acciones";
}

/**
 * Hallazgo 4 del ensayo: qué se enseña como título de un bruto. El enlace si vino de uno; si no, el nombre real del
 * archivo; y si se subió antes de guardar el nombre, la fecha de subida (la ruta interna «original.mp4» no dice nada).
 */
export function tituloBruto(
  b: { url: string | null; nombre: string | null; creado_en: string },
  idioma: "es" | "en",
  zona?: string,
): { texto: string } | { subido: string } {
  if (b.url) return { texto: b.url };
  if (b.nombre) return { texto: b.nombre };
  const f = new Date(b.creado_en);
  const fecha = f.toLocaleDateString(idioma === "es" ? "es-ES" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: zona }).replace(".", "");
  const hora = f.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: zona });
  return { subido: `${fecha}, ${hora}` };
}
