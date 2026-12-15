// POST /api/sistema/limpiar/vista-previa: paso 1 de 2 (regla 21). No borra nada: dice qué se borraría y da un token.
import { ok, conSesion } from "@/lib/api";
import { emitirToken } from "@/lib/confirmacion";
import { archivosLimpiables, describirLimpieza } from "@/lib/sistema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("sistema.limpiar_vista_previa", async (_req, ctx) => {
  const archivos = archivosLimpiables(ctx.db, ctx.marca_id);
  const { token, caduca_en } = emitirToken("limpiar", ctx.marca_id, archivos.map((a) => a.version_id));
  return ok({
    que_pasara: describirLimpieza(archivos),
    archivos,
    total_bytes: archivos.reduce((s, a) => s + a.bytes, 0),
    token_confirmacion: token,
    caduca_en,
  });
});
