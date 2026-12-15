// Modo central (v2): la app habla con Supabase si están MCLIPS_CENTRAL_URL y MCLIPS_CENTRAL_ANON.
// Sin alguna de las dos, modo local: la app hace exactamente lo de la v1.
import { ErrorApiLocal } from "../api";

export interface ConfigCentral {
  url: string;
  anon: string;
}

export function modoCentral(entorno: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): ConfigCentral | null {
  const url = entorno.MCLIPS_CENTRAL_URL?.trim();
  const anon = entorno.MCLIPS_CENTRAL_ANON?.trim();
  if (!url || !anon) return null;
  let protocolo: string;
  try {
    protocolo = new URL(url).protocol;
  } catch {
    protocolo = "";
  }
  if (protocolo !== "http:" && protocolo !== "https:") {
    throw new ErrorApiLocal("config_central", "La dirección del central (MCLIPS_CENTRAL_URL) debe empezar por http:// o https://.", 500, {
      mensaje_en: "The central server address (MCLIPS_CENTRAL_URL) must start with http:// or https://.",
    });
  }
  return { url, anon };
}

/** Como modoCentral, pero sin lanzar: una configuración rota cuenta como modo local (para trabajos de fondo). */
export function hayCentral(): boolean {
  try {
    return modoCentral() !== null;
  } catch {
    return false;
  }
}
