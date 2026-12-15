// Tú vs Ellos (Competencia) y progreso de Mi marca (diseño 2026-12-14-tu-vs-ellos-y-progreso-marca). Puro: se usa en el
// navegador con lo que la pantalla ya lee. null = sin dato (nunca se pinta como 0).

const DIAS_TUYOS = 90;
const DIA_MS = 24 * 60 * 60 * 1000;
/** Un texto de Mi marca con al menos esto cuenta como hecho; menos, a medias. */
export const MINIMO_TEXTO_MARCA = 80;

export interface Lado {
  media: number | null;
  mejor: number | null;
  /** Duración media en segundos. */
  duracion: number | null;
  n: number;
}

function lado(items: { vistas: number | null; duracion_s: number | null }[]): Lado {
  // Como en Arko: solo cuentan los que tienen vistas > 0 (un reel recién publicado hundiría la media).
  const con = items.filter((x) => (x.vistas ?? 0) > 0);
  if (!con.length) return { media: null, mejor: null, duracion: null, n: 0 };
  const vistas = con.map((x) => x.vistas as number);
  const dur = con.map((x) => x.duracion_s).filter((d): d is number => d !== null && d > 0);
  return {
    media: Math.round(vistas.reduce((a, b) => a + b, 0) / vistas.length),
    mejor: Math.max(...vistas),
    duracion: dur.length ? Math.round(dur.reduce((a, b) => a + b, 0) / dur.length) : null,
    n: con.length,
  };
}

/** Tus reels publicados en los últimos 90 días (última lectura de cada uno). */
export function ladoTuyo(reels: { vistas: number | null; publicada_en: string | null; duracion_s: number | null }[], ahora: Date): Lado {
  const desde = ahora.getTime() - DIAS_TUYOS * DIA_MS;
  return lado(reels.filter((r) => r.publicada_en && Date.parse(r.publicada_en) >= desde));
}

/** Los vídeos leídos de la competencia: de todas las cuentas o de una. */
export function ladoSuyo(videos: { cuenta_competencia_id: string; vistas: number | null; duracion_s: number | null }[], cuenta?: string): Lado {
  return lado(cuenta ? videos.filter((v) => v.cuenta_competencia_id === cuenta) : videos);
}

export type ClaveFila = "media" | "mejor" | "duracion" | "n";
export interface FilaComparada {
  clave: ClaveFila;
  tu: number | null;
  ellos: number | null;
  /** Ancho de cada barra (0–1) frente al mayor de los dos; null sin dato. */
  anchoTu: number | null;
  anchoEllos: number | null;
  /** (tú − ellos) / ellos, solo en vistas medias y mejor reel; null en las filas neutras o sin dato. */
  diferencia: number | null;
}

export function compararLados(tu: Lado, ellos: Lado): FilaComparada[] {
  const fila = (clave: ClaveFila, conDiferencia: boolean): FilaComparada => {
    const a = clave === "n" ? (tu.n || null) : tu[clave];
    const b = clave === "n" ? (ellos.n || null) : ellos[clave];
    const max = Math.max(a ?? 0, b ?? 0);
    return {
      clave,
      tu: clave === "n" ? tu.n : a,
      ellos: clave === "n" ? ellos.n : b,
      anchoTu: a === null || max === 0 ? null : a / max,
      anchoEllos: b === null || max === 0 ? null : b / max,
      diferencia: conDiferencia && a !== null && b !== null && b > 0 ? (a - b) / b : null,
    };
  };
  return [fila("media", true), fila("mejor", true), fila("duracion", false), fila("n", false)];
}

// ─── Progreso de Mi marca ────────────────────────────────────────────────────

export const PARTES_MARCA = ["tono", "cliente_ideal", "oferta", "competencia", "logo", "colores", "musica"] as const;
export type ParteMarca = (typeof PARTES_MARCA)[number];
export type EstadoParte = "hecho" | "a_medias" | "falta";
type CampoTexto = "tono" | "cliente_ideal" | "oferta" | "competencia";

export interface EntradaProgreso {
  marca: Record<CampoTexto, string | null> & { logo_ruta: string | null };
  archivos: { tipo: string; con_texto: boolean }[];
  branding: boolean;
  pistas: number;
}

export function progresoMarca(e: EntradaProgreso): { partes: { clave: ParteMarca; estado: EstadoParte }[]; fraccion: number } {
  const texto = (c: CampoTexto): EstadoParte => {
    const t = (e.marca[c] ?? "").trim();
    const docs = e.archivos.filter((a) => a.tipo === c);
    if (t.length >= MINIMO_TEXTO_MARCA || docs.some((a) => a.con_texto)) return "hecho";
    return t.length > 0 || docs.length > 0 ? "a_medias" : "falta";
  };
  const si = (b: boolean): EstadoParte => (b ? "hecho" : "falta");
  const estados: Record<ParteMarca, EstadoParte> = {
    tono: texto("tono"),
    cliente_ideal: texto("cliente_ideal"),
    oferta: texto("oferta"),
    competencia: texto("competencia"),
    logo: si(!!e.marca.logo_ruta),
    colores: si(e.branding),
    musica: si(e.pistas > 0),
  };
  const partes = PARTES_MARCA.map((clave) => ({ clave, estado: estados[clave] }));
  const puntos = partes.reduce((s, p) => s + (p.estado === "hecho" ? 1 : p.estado === "a_medias" ? 0.5 : 0), 0);
  return { partes, fraccion: puntos / partes.length };
}
