// Música de la marca (diseño 2026-12-14, parte B): lo que también usa el navegador (sin node:fs). El resto, en musica.ts.

/** Lo que acepta el selector de archivos de «Subir pista». El servidor mira los bytes, no la extensión. */
export const ACEPTA_MUSICA = ".mp3,.m4a,.wav";
export const MAXIMO_PISTA_MB = 30;
export const MAXIMO_PISTA_BYTES = MAXIMO_PISTA_MB * 1024 * 1024;
export const DURACION_MIN_PISTA_S = 5;
export const DURACION_MAX_PISTA_S = 15 * 60;

/** Una pista como la dan GET y POST /api/marca/musica (sin ruta del disco). */
export interface PistaPublica {
  id: string;
  nombre: string;
  duracion_s: number;
  creado_en: string;
}

/** Duración en m:ss (6,4 s → «0:06»; 125 s → «2:05»). */
export function duracionPista(s: number): string {
  const total = Math.max(0, Math.round(s));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
