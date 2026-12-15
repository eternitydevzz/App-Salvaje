// Cliente de Supabase con el JWT de la persona: así la RLS del central aplica sus permisos (forma A).
// En pruebas se sustituye por un doble con fijarFabricaCentral.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ErrorApiLocal } from "../api";
import { modoCentral } from "./config";

type Fabrica = (accessToken: string | null) => SupabaseClient;

let fabrica: Fabrica | null = null;

/** Solo para pruebas: sustituye la creación del cliente (null = la real). */
export function fijarFabricaCentral(f: Fabrica | null): void {
  fabrica = f;
}

export function crearClienteCentral(accessToken: string | null): SupabaseClient {
  if (fabrica) return fabrica(accessToken);
  const config = modoCentral();
  if (!config) {
    throw new ErrorApiLocal("config_central", "No hay central configurado (faltan MCLIPS_CENTRAL_URL y MCLIPS_CENTRAL_ANON).", 500, {
      mensaje_en: "No central server is configured (MCLIPS_CENTRAL_URL and MCLIPS_CENTRAL_ANON are missing).",
    });
  }
  return createClient(config.url, config.anon, {
    // La app guarda la sesión ella misma (cifrada en sesion_central): supabase-js no guarda ni refresca nada por su cuenta.
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
  });
}
