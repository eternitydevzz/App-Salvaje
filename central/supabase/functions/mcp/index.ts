// Edge Function `mcp` (/functions/v1/mcp): MCP remoto de Maestria Clips. Toda la lógica está en nucleo.ts.
// Va sin verificación de JWT de Supabase (la clave es mc_live_…, no un JWT): `verify_jwt = false` para esta función.
import { almacenRest } from "./almacen.ts";
import { crearManejador } from "./nucleo.ts";

const url = Deno.env.get("SUPABASE_URL");
const servicio = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY");
if (!url || !servicio) throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en la función mcp.");

const manejar = crearManejador({ almacen: almacenRest({ url, servicio }) });

Deno.serve(async (req) => {
  try {
    return await manejar(req);
  } catch (e) {
    console.error("[mcp]", e);
    return new Response(JSON.stringify({ error: { codigo: "error_interno", mensaje: "Algo salió mal en el servidor." } }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
