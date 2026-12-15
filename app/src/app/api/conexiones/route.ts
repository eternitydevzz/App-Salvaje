// GET /api/conexiones: estado de cada servicio. Nunca incluye claves (regla 4 de api-local.md).
import { ok, conSesion } from "@/lib/api";
import { listarConexiones } from "@/lib/conexiones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("conexion.listar", async (_req, ctx) => ok({ conexiones: listarConexiones(ctx.db, ctx.marca_id) }));
