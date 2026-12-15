// Modo central (v2): la app habla con Supabase si están MCLIPS_CENTRAL_URL y MCLIPS_CENTRAL_ANON.
// Sin ellas, la URL y la `anon` guardadas desde Ajustes → Servidor central (F1b, V2-FR-093) en
// <datos>/servidor-central.json. Las variables de entorno mandan siempre (así siguen las pruebas).
// Sin nada de eso, modo local: la app hace exactamente lo de la v1.
import fs from "node:fs";
import path from "node:path";
import { ErrorApiLocal } from "../api";

type Entorno = NodeJS.ProcessEnv | Record<string, string | undefined>;

export const ARCHIVO_SERVIDOR = "servidor-central.json";

/** Lo que guarda Ajustes → Servidor central. El token va SOLO cifrado (v1:…, clave maestra del llavero). */
export interface ServidorGuardado {
  ref: string | null;
  url: string | null;
  anon: string | null;
  token_cifrado: string | null;
  /** La app usa este servidor (tras preparar y crear la primera cuenta). */
  activo: boolean;
  primera_cuenta_pendiente: boolean;
  actualizado_en: string;
}

/** Misma carpeta de datos que lib/base.ts (sin importarla: este archivo lo usan casi todas las rutas). */
export function rutaServidorGuardado(entorno: Entorno = process.env): string {
  return path.join(entorno.MCLIPS_DATOS || path.resolve(process.cwd(), "..", "datos"), ARCHIVO_SERVIDOR);
}

/**
 * Lo guardado desde Ajustes, o null. En simulación (MCLIPS_SIMULAR=1) solo con una carpeta de datos explícita
 * (MCLIPS_DATOS): así las pruebas nunca leen el servidor de verdad del dueño.
 */
export function leerServidorGuardado(entorno: Entorno = process.env): ServidorGuardado | null {
  if (entorno.MCLIPS_SIMULAR === "1" && !entorno.MCLIPS_DATOS) return null;
  let texto: string;
  try {
    texto = fs.readFileSync(rutaServidorGuardado(entorno), "utf8");
  } catch {
    return null;
  }
  try {
    const g = JSON.parse(texto) as ServidorGuardado;
    return g && typeof g === "object" ? g : null;
  } catch {
    return null;
  }
}

export interface ConfigCentral {
  url: string;
  anon: string;
}

export function modoCentral(entorno: Entorno = process.env): ConfigCentral | null {
  let url = entorno.MCLIPS_CENTRAL_URL?.trim();
  let anon = entorno.MCLIPS_CENTRAL_ANON?.trim();
  if (!url || !anon) {
    const g = leerServidorGuardado(entorno);
    if (!g?.activo || !g.url || !g.anon) return null;
    url = g.url.trim();
    anon = g.anon.trim();
  }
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
