// Logo de la marca (contrato, regla 23; FR-006). Por defecto, el de Maestria (/maestria-m.png).
// POST: sube PNG, JPEG o WebP (por bytes mágicos, ≤ 2 MB) a datos/marca/logo-<ulid>.<ext>. GET (sin sesión, regla 39): la imagen. DELETE: vuelve al de Maestria.
import fs from "node:fs";
import path from "node:path";
import { ok, fallo, conSesion, ErrorApiLocal, exigirPeticionLocal } from "@/lib/api";
import { carpetaDatos, obtenerBase } from "@/lib/base";
import { nuevoId } from "@/lib/ulid";
import { MAXIMO_LOGO_BYTES, fijarLogo, formatoLogo, logoDeLaMarca } from "@/lib/marca";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("marca.subir_logo", async (req, ctx) => {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ErrorApiLocal("datos_invalidos", "Envía el logo como formulario (multipart/form-data).");
  }
  const archivo = form.get("archivo");
  if (!(archivo instanceof File)) throw new ErrorApiLocal("datos_invalidos", "Falta el archivo del logo.");
  if (archivo.size > MAXIMO_LOGO_BYTES) throw new ErrorApiLocal("datos_invalidos", "El logo pasa de 2 MB. Usa una imagen más ligera.");
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  if (bytes.length > MAXIMO_LOGO_BYTES) throw new ErrorApiLocal("datos_invalidos", "El logo pasa de 2 MB. Usa una imagen más ligera.");
  const formato = formatoLogo(bytes);
  if (!formato) throw new ErrorApiLocal("datos_invalidos", "Formato no admitido: el logo tiene que ser PNG, JPEG o WebP (SVG no).");

  const relativa = `marca/logo-${nuevoId()}.${formato.ext}`;
  const absoluta = path.join(carpetaDatos(), relativa);
  fs.mkdirSync(path.dirname(absoluta), { recursive: true });
  fs.writeFileSync(absoluta, bytes);
  return ok(fijarLogo(ctx.db, ctx.marca_id, relativa), 201);
});

// Regla 39: el GET no pide sesión (la entrada enseña el logo) y no registra actividad. Sí exige petición local (A8).
export async function GET(req: Request): Promise<Response> {
  const noLocal = exigirPeticionLocal(req);
  if (noLocal) return noLocal;
  const logo = logoDeLaMarca(obtenerBase());
  if (!logo) return fallo("sin_logo", "La marca no tiene logo propio: se usa el de Maestria.", 404);
  return new Response(new Uint8Array(logo.bytes), {
    status: 200,
    headers: { "content-type": logo.tipo, "content-length": String(logo.bytes.length), "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}

export const DELETE = conSesion("marca.quitar_logo", async (_req, ctx) => ok(fijarLogo(ctx.db, ctx.marca_id, null)));
