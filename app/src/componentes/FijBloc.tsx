// F8 · Bloc de frases de los fijados (una por línea, hasta 100). Sin "use client": `lineasDelBloc` y `problemaDelBloc`
// también los usa la API (app/api/fijados) para decir lo mismo que la pantalla antes de lanzar el motor.
import type { ClaveTexto } from "@/i18n/textos";

/** Los mismos topes que el motor `fijado_youtube` (motores/fijado_youtube/ejecutar.py). */
export const MAX_FRASES = 100;
export const MAX_CARACTERES = 150;

/** Las frases del bloc: una por línea, sin espacios de sobra y sin las líneas vacías. */
export function lineasDelBloc(texto: string): string[] {
  return texto
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export interface ProblemaBloc {
  codigo: "sin_frases" | "demasiadas_frases" | "frase_larga";
  es: string;
  en: string;
  /** Para la pantalla: la clave del texto y sus valores. */
  clave: ClaveTexto;
  valores: Record<string, number>;
}

/** Lo que impide generar con estas frases (null si se puede). */
export function problemaDelBloc(frases: string[]): ProblemaBloc | null {
  if (!frases.length) {
    return { codigo: "sin_frases", es: "Escribe al menos una frase (una por línea).", en: "Write at least one phrase (one per line).", clave: "v2.f8.error.sin_frases", valores: {} };
  }
  if (frases.length > MAX_FRASES) {
    const n = frases.length;
    return {
      codigo: "demasiadas_frases",
      es: `Hay ${n} frases y el máximo es ${MAX_FRASES}. Quita ${n - MAX_FRASES}.`,
      en: `There are ${n} phrases and the maximum is ${MAX_FRASES}. Remove ${n - MAX_FRASES}.`,
      clave: "v2.f8.error.demasiadas",
      valores: { n, max: MAX_FRASES, sobran: n - MAX_FRASES },
    };
  }
  const larga = frases.findIndex((f) => f.length > MAX_CARACTERES);
  if (larga >= 0) {
    const n = frases[larga].length;
    return {
      codigo: "frase_larga",
      es: `La frase ${larga + 1} tiene ${n} caracteres y el máximo es ${MAX_CARACTERES}. Acórtala.`,
      en: `Phrase ${larga + 1} has ${n} characters and the maximum is ${MAX_CARACTERES}. Shorten it.`,
      clave: "v2.f8.error.larga",
      valores: { i: larga + 1, n, max: MAX_CARACTERES },
    };
  }
  return null;
}

/** El cuadro del bloc con su contador («3 de 100»). Lo pinta FijPantalla (cliente). */
export function FijBloc({ texto, cambiar, t }: { texto: string; cambiar: (v: string) => void; t: (k: ClaveTexto, v?: Record<string, string | number>) => string }) {
  const frases = lineasDelBloc(texto);
  const problema = texto.trim() ? problemaDelBloc(frases) : null;
  return (
    <div>
      <label className="et" htmlFor="fij-bloc">
        {t("v2.f8.bloc")}
      </label>
      <textarea id="fij-bloc" value={texto} onChange={(e) => cambiar(e.target.value)} style={{ minHeight: 170 }} aria-describedby="fij-bloc-cuenta" />
      <p id="fij-bloc-cuenta" className="sub" style={{ marginTop: 6, ...(problema ? { color: "var(--mal)" } : {}) }} aria-live="polite">
        {problema ? t(problema.clave, problema.valores) : t("v2.f8.cuenta", { n: frases.length, max: MAX_FRASES })}
      </p>
    </div>
  );
}
