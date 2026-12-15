// Lógica pura de las pantallas de configuración (zona G: Ajustes, Mi marca, Sistema). Sin navegador, para probarla en node.
import type { IdiomaTextos } from "@/contratos/tipos";

/** Idiomas de los textos que genera la app (FR-008), en el orden en que se ofrecen. */
export const IDIOMAS_GENERADOS: IdiomaTextos[] = ["neutro", "latino", "es-ES", "en"];

/**
 * Cuerpo de PUT /api/marca desde Ajustes: idioma de los textos y tope mensual de créditos (FR-012).
 * El tope es un entero ≥ 0 escrito con cifras; vacío = sin tope (null). Si algo no vale, no se llama a la API.
 */
export function cuerpoAjustes(
  idioma: string,
  tope: string,
): { ok: true; cuerpo: { idioma_textos: IdiomaTextos; tope_creditos_mes: number | null } } | { ok: false; error: "idioma" | "tope" } {
  if (!IDIOMAS_GENERADOS.includes(idioma as IdiomaTextos)) return { ok: false, error: "idioma" };
  const limpio = tope.trim();
  if (limpio && !/^\d+$/.test(limpio)) return { ok: false, error: "tope" };
  const n = limpio ? Number(limpio) : null;
  if (n !== null && !Number.isSafeInteger(n)) return { ok: false, error: "tope" };
  return { ok: true, cuerpo: { idioma_textos: idioma as IdiomaTextos, tope_creditos_mes: n } };
}

// ── A5 · Mi marca ──

/** Los mismos límites que valida `guardarMarca` en lib/marca.ts. */
export const LIMITES_MARCA = { nombre: 120, texto: 50000 } as const;
export const CAMPOS_TEXTO_MARCA = ["tono", "cliente_ideal", "oferta", "competencia"] as const;
export type CampoTextoMarca = (typeof CAMPOS_TEXTO_MARCA)[number];
export type FormMarca = { nombre: string } & Record<CampoTextoMarca, string>;

/** Cuerpo de PUT /api/marca desde Mi marca. Un texto vacío lo guarda la API como null. */
export function cuerpoMarca(
  f: FormMarca,
): { ok: true; cuerpo: FormMarca } | { ok: false; error: "nombre_vacio" | "nombre_largo" } | { ok: false; error: "texto_largo"; campo: CampoTextoMarca } {
  const nombre = f.nombre.trim();
  if (!nombre) return { ok: false, error: "nombre_vacio" };
  if (nombre.length > LIMITES_MARCA.nombre) return { ok: false, error: "nombre_largo" };
  for (const campo of CAMPOS_TEXTO_MARCA) if (f[campo].length > LIMITES_MARCA.texto) return { ok: false, error: "texto_largo", campo };
  return { ok: true, cuerpo: { nombre, tono: f.tono, cliente_ideal: f.cliente_ideal, oferta: f.oferta, competencia: f.competencia } };
}

/** Tipos que admite POST /api/marca/archivos (FR-007; el tono, desde la migración 0005). */
export const TIPOS_ARCHIVO_MARCA = ["cliente_ideal", "oferta", "competencia", "tono"] as const;
/** Tope de un archivo de Mi marca (regla 43): más de 50 MB → 413 `archivo_demasiado_grande`. */
export const MAXIMO_ARCHIVO_MARCA_BYTES = 50 * 1024 * 1024;
export type TipoArchivoMarca = (typeof TIPOS_ARCHIVO_MARCA)[number];
export const ACEPTA_ARCHIVO_MARCA = ".pdf,.docx,.txt,.md";

/** ¿Se puede subir este archivo? De todos se extrae el texto: TXT y MD tal cual, DOCX con textutil y PDF con PDFKit. */
export function revisarArchivoMarca(nombre: string): { ok: true; extraeTexto: boolean } | { ok: false } {
  const ext = /\.([a-z0-9]+)$/i.exec(nombre)?.[1]?.toLowerCase();
  if (ext === "txt" || ext === "md" || ext === "docx" || ext === "pdf") return { ok: true, extraeTexto: true };
  return { ok: false };
}

/** Formulario multipart de POST /api/marca/archivos: `tipo` y `archivo`. */
export function formularioArchivo(tipo: TipoArchivoMarca, archivo: File): FormData {
  const f = new FormData();
  f.set("tipo", tipo);
  f.set("archivo", archivo);
  return f;
}

// ── A7 · Sistema y claves de CLI ──

/** Bytes legibles (B, KB, MB, GB, TB; base 1024), con un decimal como mucho y el separador del idioma. */
export function formatoBytes(n: number, idioma: string): string {
  const unidades = ["B", "KB", "MB", "GB", "TB"];
  let v = Math.max(0, n);
  let i = 0;
  while (v >= 1024 && i < unidades.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString(idioma === "en" ? "en-GB" : "es-ES", { maximumFractionDigits: 1 })} ${unidades[i]}`;
}

/** Cuerpo de POST /api/claves-cli: el nombre recortado; vacío no vale. */
export function cuerpoClaveCli(nombre: string): { ok: true; cuerpo: { nombre: string } } | { ok: false } {
  const limpio = nombre.trim();
  return limpio ? { ok: true, cuerpo: { nombre: limpio } } : { ok: false };
}

export function estadoClaveCli(c: { anulada_en: string | null }): "activa" | "anulada" {
  return c.anulada_en ? "anulada" : "activa";
}

/** Qué enseñar tras pulsar «Actualizar»: hoy la API da 501 y la pantalla lo convierte en la instrucción de hacer doble clic en «Actualizar Maestria Clips.command» (spec.md, historia 8). */
export function resultadoActualizar(estado: number, codigo?: string): "hecho" | "instruccion" | "fallo" {
  if (estado >= 200 && estado < 300) return "hecho";
  if (estado === 501 && codigo === "no_disponible") return "instruccion";
  return "fallo";
}

// ── B7 · Limpiar lo publicado (regla 21) ──

export interface VistaLimpieza {
  que_pasara?: string;
  archivos: { version_id: string; ruta: string; bytes: number }[];
  total_bytes: number;
  token_confirmacion: string;
  caduca_en?: string;
}

/** Lo que enseña la tarjeta de la vista previa: cuántos vídeos, cuánto ocupan y si no hay nada. */
export function resumenLimpieza(v: VistaLimpieza, idioma: string): { vacia: boolean; n: number; tamano: string } {
  return { vacia: v.archivos.length === 0, n: v.archivos.length, tamano: formatoBytes(v.total_bytes, idioma) };
}

/** Cuerpo de POST /api/sistema/limpiar: siempre con el token de la vista previa. */
export function cuerpoConfirmarLimpieza(v: Pick<VistaLimpieza, "token_confirmacion">): { confirmar: true; token_confirmacion: string } {
  return { confirmar: true, token_confirmacion: v.token_confirmacion };
}
