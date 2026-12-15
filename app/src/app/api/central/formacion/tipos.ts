// F9 · tipos y constantes de Formación y onboarding sin nada de servidor: los usan las rutas y las pantallas (cliente).
import type { Rol } from "@/lib/central/tipos";

export const PASOS_ONBOARDING = ["ffmpeg", "claude", "codex", "zernio", "drive", "cuentas"] as const;
export type PasoOnboarding = (typeof PASOS_ONBOARDING)[number];
export type Plataforma = "mac" | "windows";

export interface Leccion {
  id: string;
  cliente_id: string | null;
  titulo: string;
  duracion: string;
  video_url: string | null;
  /** Enlace del reproductor de Bunny para el iframe (solo iframe.mediadelivery.net); null si no hay o no se puede embeber. */
  video_embebido: string | null;
  resumen: string;
  pasos: string[];
  mapa: string[];
  orden: number;
  vista: boolean;
}

export interface DatosFormacion {
  cliente: { id: string; nombre: string };
  rol: Rol | null;
  puede_crear: boolean;
  lecciones: Leccion[];
}

export interface ProgresoOnboarding {
  plataforma: Plataforma;
  hechos: PasoOnboarding[];
  pospuesto: boolean;
}
