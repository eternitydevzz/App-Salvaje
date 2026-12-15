// POST /api/carruseles/:id/cerrar (regla 56): JPG 1080×1350 sin metadatos con la ubicación por defecto de la marca.
// No gasta. 202 { trabajo_id }. Hace falta tener todos los slides (409 sin_imagenes).
import { ok, conSesion } from "@/lib/api";
import { cerrarCarrusel, conExtras } from "@/lib/carruseles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion<{ id: string }>(
  "carrusel.cerrar",
  conExtras(async (_req, ctx, { id }: { id: string }) => ok({ trabajo_id: cerrarCarrusel(ctx.db, ctx, id) }, 202)),
);
