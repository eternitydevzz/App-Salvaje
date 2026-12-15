// POST /api/publicaciones/:id/borrada: marca como borrada en Instagram una publicación que la persona quitó a mano
// (Zernio no deja despublicar en Instagram). Pone retirada_en y la app deja de leer sus métricas.
import { ok, conSesion, ErrorApiLocal } from "@/lib/api";
import { marcarBorrada } from "@/lib/publicaciones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion<{ id: string }>("publicacion.marcar_borrada", async (_req, ctx, { id }) => {
  const publicacion = marcarBorrada(ctx.db, ctx.marca_id, id);
  if (!publicacion) throw new ErrorApiLocal("no_encontrado", "Esa publicación no existe.", 404, { mensaje_en: "That post does not exist." });
  return ok({ publicacion });
});
