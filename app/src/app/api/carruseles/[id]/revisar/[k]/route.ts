// GET /api/carruseles/:id/revisar/:k (regla 56): una de las imágenes que rehízo Codex, para elegir.
import { conSesion } from "@/lib/api";
import { archivoImagen, responderImagen } from "@/lib/carruseles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion<{ id: string; k: string }>("carrusel.ver", async (_req, ctx, { id, k }) => responderImagen(archivoImagen(ctx.db, ctx.marca_id, id, "revisar", k)));
