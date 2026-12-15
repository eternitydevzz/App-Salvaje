// Lógica pura de las pantallas de contenido (teleprompter, FR-016). Sin navegador, para poder probarla en entorno node.

/** Velocidad del desplazamiento automático, en píxeles por segundo. */
export const VELOCIDAD = { min: 10, max: 200, paso: 10, porDefecto: 40 } as const;

/** Mantiene la velocidad dentro de los límites; un valor que no es número vuelve al valor por defecto. */
export function limitarVelocidad(v: number): number {
  if (!Number.isFinite(v)) return VELOCIDAD.porDefecto;
  return Math.min(VELOCIDAD.max, Math.max(VELOCIDAD.min, v));
}

/** Píxeles que avanza el texto en `ms` milisegundos. Máximo 250 ms por paso: si la pestaña se durmió, no se salta el guion. */
export function desplazamiento(velocidad: number, ms: number): number {
  const t = Math.min(Math.max(ms, 0), 250);
  return (velocidad * t) / 1000;
}

/** Nueva posición de desplazamiento, sin salirse del texto (0 … máximo). */
export function siguientePosicion(actual: number, delta: number, maximo: number): number {
  return Math.min(Math.max(actual + delta, 0), Math.max(maximo, 0));
}

export type AccionTeleprompter = "salir" | "pausa" | "mas_rapido" | "mas_lento" | "avanzar" | "retroceder";

/** Qué hace cada tecla en el teleprompter. */
export function accionTecla(tecla: string): AccionTeleprompter | null {
  switch (tecla) {
    case "Escape": return "salir";
    case " ": return "pausa";
    case "ArrowUp": return "mas_rapido";
    case "ArrowDown": return "mas_lento";
    case "PageDown": return "avanzar";
    case "PageUp": return "retroceder";
    default: return null;
  }
}

/** Con «reducir movimiento» se avanza a saltos: el 80 % de la pantalla, para que la última línea siga a la vista. */
export function saltoPagina(alto: number): number {
  return Math.round(Math.max(alto, 0) * 0.8);
}

/** Textos de los errores de las acciones con Claude (descripciones, B4; rehacer guion, B5). null = se enseña el mensaje de la API. */
const ERRORES_CLAUDE: Record<string, "p.desc_err_sin_versiones" | "p.desc_err_sin_transcripcion" | "p.ia_err_claude" | "p.ia_err_invalida"> = {
  sin_versiones: "p.desc_err_sin_versiones",
  sin_transcripcion: "p.desc_err_sin_transcripcion",
  claude_no_conectado: "p.ia_err_claude",
  respuesta_invalida: "p.ia_err_invalida",
};
export function claveErrorClaude(codigo: string) {
  return ERRORES_CLAUDE[codigo] ?? null;
}

/** La descripción guardada es «texto + línea en blanco + hashtags» (regla 24): se separan para pintarlos aparte. */
export function partirDescripcion(descripcion: string): { texto: string; hashtags: string } {
  const i = descripcion.lastIndexOf("\n\n");
  const cola = i >= 0 ? descripcion.slice(i + 2).trim() : "";
  if (!cola || !cola.split(/\s+/).every((h) => h.startsWith("#"))) return { texto: descripcion, hashtags: "" };
  return { texto: descripcion.slice(0, i), hashtags: cola };
}

/** Botones para rehacer un guion (B5, regla 25), en el orden del contrato. */
export const ACCIONES_REHACER_UI = [
  { accion: "otro_gancho", clave: "p.reh_otro_gancho", claveOcupado: "p.reh_otro_gancho_ocupado" },
  { accion: "acortar", clave: "p.reh_acortar", claveOcupado: "p.reh_acortar_ocupado" },
  { accion: "reforzar_cta", clave: "p.reh_reforzar_cta", claveOcupado: "p.reh_reforzar_cta_ocupado" },
] as const;
export type AccionRehacerUI = (typeof ACCIONES_REHACER_UI)[number]["accion"];
