// GET /api/carruseles/:id/original/:n (regla 56): un slide del carrusel original de Instagram.
import { conSesion } from "@/lib/api";
import { archivoImagen, responderImagen } from "@/lib/carruseles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion<{ id: string; n: string }>("carrusel.ver", async (_req, ctx, { id, n }) => responderImagen(archivoImagen(ctx.db, ctx.marca_id, id, "original", n)));
