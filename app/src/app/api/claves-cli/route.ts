// /api/claves-cli: claves de mclips y del MCP. Solo la persona con su sesión (una clave no crea otras).
import { ok, fallo, conSesion, leerJson } from "@/lib/api";
import { crearClaveCli, listarClavesCli, anularClaveCli } from "@/lib/claves-cli";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("clave_cli.listar", async (_req, ctx) => ok({ claves: listarClavesCli(ctx.db, ctx.marca_id) }), { soloPersona: true });

export const POST = conSesion(
  "clave_cli.crear",
  async (req, ctx) => {
    const { nombre } = await leerJson(req);
    if (typeof nombre !== "string" || !nombre.trim()) return fallo("datos_invalidos", "Ponle un nombre a la clave, por ejemplo «Claude Code».", 400, {}, { mensaje_en: "Give the key a name, for example \"Claude Code\".", campo: "nombre" });
    return ok(crearClaveCli(ctx.db, ctx, nombre.trim()), 201);
  },
  { soloPersona: true },
);

export const DELETE = conSesion(
  "clave_cli.anular",
  async (req, ctx) => {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    const clave = anularClaveCli(ctx.db, ctx.marca_id, id);
    return clave ? ok(clave) : fallo("no_encontrado", "No existe esa clave.", 404);
  },
  { soloPersona: true },
);
