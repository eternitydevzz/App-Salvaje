// PUT /api/cuentas/:id (regla 20): cambia la ubicación propia de la cuenta (null = usar la de la marca).
import { ok, conSesion, leerJson } from "@/lib/api";
import { cambiarUbicacionCuenta } from "@/lib/cuentas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PUT = conSesion<{ id: string }>("cuenta.ubicacion", async (req, ctx, { id }) =>
  ok({ cuenta: cambiarUbicacionCuenta(ctx.db, ctx.marca_id, id, await leerJson(req)) }),
);
