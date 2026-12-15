// GET/PUT /api/marca/branding (diseño 2026-12-13 estilo-desde-enlace §5): colores y letra de la marca, que se ponen
// encima del spec del estilo al editar un clip. PUT { branding: {...} } lo guarda; PUT { branding: null } lo quita.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { brandingValido, guardarBranding, leerBranding } from "@/lib/branding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("marca.branding_leer", async (_req, ctx) => ok({ branding: leerBranding(ctx.marca_id) }));

export const PUT = conSesion("marca.branding_guardar", async (req, ctx) => {
  const cuerpo = await leerJson(req);
  if (!("branding" in cuerpo)) {
    throw new ErrorApiLocal("datos_invalidos", "Envía { branding: { accent, good, bad, ink, letra? } } o { branding: null }.", 400, {
      mensaje_en: "Send { branding: { accent, good, bad, ink, letra? } } or { branding: null }.",
      campo: "branding",
    });
  }
  return ok({ branding: guardarBranding(ctx.marca_id, brandingValido(cuerpo.branding)) });
});
