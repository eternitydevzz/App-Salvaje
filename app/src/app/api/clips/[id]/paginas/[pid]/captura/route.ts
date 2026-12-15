// GET /api/clips/:id/paginas/:pid/captura (contrato, regla 46; FR-043): el JPG de una página oficial capturada.
// Solo lectura; 404 si el clip no es de la marca, si el id de la página no es válido o si no tiene captura.
import fs from "node:fs";
import { fallo, conSesion } from "@/lib/api";
import { leerClip } from "@/lib/brutos";
import { rutaCapturaPagina } from "@/lib/paginas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion<{ id: string; pid: string }>("clip.paginas_captura", async (_req, ctx, { id, pid }) => {
  if (!leerClip(ctx.db, ctx.marca_id, id)) return fallo("no_encontrado", "No existe ese clip.", 404);
  const ruta = rutaCapturaPagina(id, pid);
  if (!ruta) return fallo("no_encontrado", "Esa página no tiene captura.", 404);
  return new Response(new Uint8Array(fs.readFileSync(ruta)), { status: 200, headers: { "content-type": "image/jpeg", "cache-control": "no-store" } });
});
