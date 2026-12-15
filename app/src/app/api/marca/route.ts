// GET/PUT /api/marca: perfil de «Mi marca».
import { ok, conSesion, leerJson } from "@/lib/api";
import { leerMarca, guardarMarca } from "@/lib/marca";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("marca.leer", async (_req, ctx) => ok(leerMarca(ctx.db, ctx.marca_id)));

export const PUT = conSesion("marca.guardar", async (req, ctx) => {
  const cambios = await leerJson(req);
  return ok(guardarMarca(ctx.db, ctx.marca_id, cambios));
});
