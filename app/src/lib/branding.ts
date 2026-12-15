// Branding de la marca (diseño 2026-12-13 estilo-desde-enlace §5–6): colores (accent, good, bad, ink) y letra en
// datos/marca/branding.json, sin cambios de esquema. El logo no va aquí: ya está en marca.logo_ruta.
// Al editar un clip se pone encima del spec del estilo (aplicarBranding), como ponerPalabra.
import fs from "node:fs";
import path from "node:path";
import { ErrorApiLocal } from "./api";
import { carpetaDatos } from "./base";
import { ahoraIso } from "./fechas";
import { FUENTES } from "./replica";

export const COLORES_BRANDING = ["accent", "good", "bad", "ink"] as const;
export const LETRA_MAXIMA = 60;
const HEX = /^#[0-9a-fA-F]{6}$/;

export interface Branding {
  accent: string;
  good: string;
  bad: string;
  ink: string;
  /** Letra de la marca: una de las que trae el editor (replica.FUENTES). Va al render como spec.brand.font. */
  letra?: string | null;
}

const archivo = () => path.join(carpetaDatos(), "marca", "branding.json");

/** El branding de la marca, o null si no hay, no se lee o es de otra marca. */
export function leerBranding(marca_id: string): Branding | null {
  try {
    const j = JSON.parse(fs.readFileSync(archivo(), "utf8")) as Record<string, unknown>;
    if (j.marca_id !== marca_id) return null;
    if (!COLORES_BRANDING.every((c) => typeof j[c] === "string" && HEX.test(j[c] as string))) return null;
    return {
      accent: j.accent as string,
      good: j.good as string,
      bad: j.bad as string,
      ink: j.ink as string,
      letra: typeof j.letra === "string" && j.letra.trim() ? j.letra.trim() : null,
    };
  } catch {
    return null;
  }
}

const invalido = (mensaje: string, mensaje_en: string, campo: string) => new ErrorApiLocal("datos_invalidos", mensaje, 400, { mensaje_en, campo });

/** Comprueba lo que llega en PUT /api/marca/branding. null = quitarlo. */
export function brandingValido(v: unknown): Branding | null {
  if (v === null) return null;
  if (!v || typeof v !== "object" || Array.isArray(v)) {
    throw invalido("Envía { branding: { accent, good, bad, ink, letra? } } o { branding: null } para quitarlo.", "Send { branding: { accent, good, bad, ink, letra? } } or { branding: null } to remove it.", "branding");
  }
  const o = v as Record<string, unknown>;
  const permitidos = new Set<string>([...COLORES_BRANDING, "letra"]);
  for (const k of Object.keys(o)) if (!permitidos.has(k)) throw invalido(`Sobra el campo «${k}». Se admiten: accent, good, bad, ink y letra.`, `The field "${k}" is not allowed. Allowed: accent, good, bad, ink and letra.`, k);
  for (const c of COLORES_BRANDING) {
    if (typeof o[c] !== "string" || !HEX.test(o[c] as string)) throw invalido(`El color «${c}» tiene que ser #rrggbb (por ejemplo #1F7AF5).`, `The colour "${c}" must be #rrggbb (for example #1F7AF5).`, c);
  }
  let letra: string | null = null;
  if (o.letra !== undefined && o.letra !== null) {
    if (typeof o.letra !== "string" || o.letra.trim().length > LETRA_MAXIMA || /[\r\n<>{};]/.test(o.letra)) {
      throw invalido(`La letra es un nombre de hasta ${LETRA_MAXIMA} caracteres, en una línea.`, `The font is a name of up to ${LETRA_MAXIMA} characters, on one line.`, "letra");
    }
    letra = o.letra.trim() || null;
    if (letra && !(FUENTES as readonly string[]).includes(letra)) {
      throw invalido(`La letra tiene que ser una de las que trae el editor: ${FUENTES.join(", ")}.`, `The font must be one of the editor's own: ${FUENTES.join(", ")}.`, "letra");
    }
  }
  return { accent: o.accent as string, good: o.good as string, bad: o.bad as string, ink: o.ink as string, letra };
}

/** Guarda (o quita, con null) el branding de la marca. Devuelve lo que queda. */
export function guardarBranding(marca_id: string, b: Branding | null): Branding | null {
  if (!b) {
    if (leerBranding(marca_id)) fs.rmSync(archivo(), { force: true });
    return null;
  }
  fs.mkdirSync(path.dirname(archivo()), { recursive: true });
  const temporal = `${archivo()}.${process.pid}.tmp`;
  fs.writeFileSync(temporal, JSON.stringify({ marca_id, ...b, actualizado_en: ahoraIso() }, null, 2));
  fs.renameSync(temporal, archivo());
  return leerBranding(marca_id);
}

/** Pone los colores (y la letra, si es de la lista) de la marca en spec.brand: mandan sobre los del estilo
 * (diseño 2026-12-14 estilo-replica). Sin branding, el spec queda igual. No cambia el spec que recibe. */
export function aplicarBranding(spec: Record<string, unknown>, b: Branding | null): Record<string, unknown> {
  if (!b) return spec;
  const font = b.letra && (FUENTES as readonly string[]).includes(b.letra) ? { font: b.letra } : {};
  return { ...spec, brand: { accent: b.accent, good: b.good, bad: b.bad, ink: b.ink, ...font } };
}
