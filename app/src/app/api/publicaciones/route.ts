// POST /api/publicaciones: paso 2 de 2. Solo con confirmar:true y el token de la vista previa; publica exactamente lo previsualizado.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { listarPublicaciones } from "@/lib/publicaciones";
import { consumirToken } from "@/lib/confirmacion";
import { prepararPublicacion, publicar, type PedidoPublicar } from "@/lib/publicaciones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("publicacion.publicar", async (req, ctx) => {
  const cuerpo = await leerJson(req);
  if (cuerpo.confirmar !== true || typeof cuerpo.token_confirmacion !== "string" || !cuerpo.token_confirmacion) {
    throw new ErrorApiLocal("sin_confirmacion", "Para publicar hace falta confirmar con el token de la vista previa. Pide antes la vista previa.");
  }
  const pedido = consumirToken<PedidoPublicar>("publicar", ctx.marca_id, cuerpo.token_confirmacion);
  // Las reglas y el archivo se comprueban otra vez: ha podido pasar tiempo (o otra subida) desde la vista previa.
  const preparada = prepararPublicacion(ctx.db, ctx.marca_id, pedido as unknown as Record<string, unknown>);
  // Regla 37: los avisos (p. ej. un 409 de duplicado sin id) van al lado de la publicación, en español y en inglés.
  const { avisos, avisos_en, ...publicacion } = await publicar(ctx.db, ctx, preparada);
  return ok({ publicacion, avisos, avisos_en }, 201);
});

export const GET = conSesion("publicacion.listar", async (_req, ctx) => ok({ publicaciones: listarPublicaciones(ctx.db, ctx.marca_id) }));
