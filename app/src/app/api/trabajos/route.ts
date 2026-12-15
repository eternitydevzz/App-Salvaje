// GET /api/trabajos: la cola (más recientes primero).
import { ok, conSesion } from "@/lib/api";
import { listarTrabajos } from "@/lib/trabajos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("trabajo.listar", async (_req, ctx) => ok({ trabajos: listarTrabajos(ctx.db, ctx.marca_id) }));
