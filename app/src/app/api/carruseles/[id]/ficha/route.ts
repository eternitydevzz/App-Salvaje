// PUT /api/carruseles/:id/ficha { ficha } (regla 56): guarda la ficha (guardar_ficha) y la comprueba (comprobar).
// Responde { carrusel } con avisos_ficha; con fallos no es un error de la ruta (sale en los avisos).
import { ok, conSesion, leerJson } from "@/lib/api";
import { conExtras, guardarFicha } from "@/lib/carruseles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PUT = conSesion<{ id: string }>(
  "carrusel.ficha",
  conExtras(async (req, ctx, { id }: { id: string }) => ok({ carrusel: await guardarFicha(ctx.db, ctx, id, await leerJson(req)) })),
);
