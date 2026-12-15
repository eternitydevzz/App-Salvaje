// GET /api/errores?estado=pendientes|todos: errores con su contador de repeticiones (FR-038).
import { ok, conSesion } from "@/lib/api";
import { listarErrores } from "@/lib/registro";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("error.listar", async (req, ctx) => {
  const estado = new URL(req.url).searchParams.get("estado");
  return ok({ errores: listarErrores(ctx.db, ctx.marca_id, { soloPendientes: estado === "pendientes" }) });
});
