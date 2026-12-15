// Cambiar de marca fácil (14-dic): propone los colores sacados del logo de la marca (no guarda nada: la persona los ve en
// el formulario y pulsa «Guardar colores»). Sin logo propio, los de Maestria.
import fs from "node:fs";
import path from "node:path";
import { ok, conSesion } from "@/lib/api";
import { leerMarca } from "@/lib/marca";
import { rutaEnDatos } from "@/lib/brutos";
import { BRANDING_MAESTRIA, coloresDeLogo } from "@/lib/colores-logo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("marca.branding_desde_logo", async (_req, ctx) => {
  const archivo = rutaEnDatos(leerMarca(ctx.db, ctx.marca_id).logo_ruta);
  const valido = archivo && path.isAbsolute(archivo) && fs.existsSync(archivo) && fs.statSync(archivo).isFile();
  return ok({ sugerido: valido ? await coloresDeLogo(archivo) : BRANDING_MAESTRIA });
});
