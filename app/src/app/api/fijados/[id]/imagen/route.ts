// GET /api/fijados/:id/imagen: el JPG 1080×1350 de un fijado de la marca activa (F8).
import fs from "node:fs";
import { conSesion } from "@/lib/api";
import { archivoFijado } from "../../fijados";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion<{ id: string }>("fijado.ver", async (_req, ctx, { id }) => {
  const ruta = archivoFijado(ctx.db, ctx.marca_id, id);
  return new Response(new Uint8Array(fs.readFileSync(ruta)), { status: 200, headers: { "content-type": "image/jpeg", "cache-control": "no-store" } });
});
