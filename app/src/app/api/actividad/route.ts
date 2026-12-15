// GET /api/actividad?limite=&quien=: registro de lo que se hizo, quién y dónde (FR-037).
import { ok, conSesion, ErrorApiLocal } from "@/lib/api";
import { listarActividad, QUIENES } from "@/lib/registro";
import type { Quien } from "@/contratos/tipos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("actividad.listar", async (req, ctx) => {
  const url = new URL(req.url);
  const quien = url.searchParams.get("quien");
  if (quien && !QUIENES.includes(quien as Quien)) throw new ErrorApiLocal("datos_invalidos", "Filtro «quien» no válido.", 400, { mensaje_en: "The \"quien\" filter is not valid.", campo: "quien" });
  const limite = Number(url.searchParams.get("limite") ?? 200);
  return ok({
    actividad: listarActividad(ctx.db, ctx.marca_id, {
      limite: Number.isFinite(limite) ? limite : 200,
      quien: (quien as Quien) || undefined,
    }),
  });
});
