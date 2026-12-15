// /api/claves-cli: claves de mclips y del MCP. Solo la persona con su sesión (una clave no crea otras).
// Modo local (v1): claves mclips_ de este equipo. Modo central (v2, F6): claves mc_live_ del central (central.ts).
import { ok, fallo, conSesion, leerJson } from "@/lib/api";
import { crearClaveCli, listarClavesCli, anularClaveCli } from "@/lib/claves-cli";
import { hayCentral } from "@/lib/central/config";
import * as central from "./central";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const getLocal = conSesion("clave_cli.listar", async (_req, ctx) => ok({ claves: listarClavesCli(ctx.db, ctx.marca_id) }), { soloPersona: true });

const postLocal = conSesion(
  "clave_cli.crear",
  async (req, ctx) => {
    const { nombre } = await leerJson(req);
    if (typeof nombre !== "string" || !nombre.trim()) return fallo("datos_invalidos", "Ponle un nombre a la clave, por ejemplo «Claude Code».", 400, {}, { mensaje_en: "Give the key a name, for example \"Claude Code\".", campo: "nombre" });
    return ok(crearClaveCli(ctx.db, ctx, nombre.trim()), 201);
  },
  { soloPersona: true },
);

const deleteLocal = conSesion(
  "clave_cli.anular",
  async (req, ctx) => {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    const clave = anularClaveCli(ctx.db, ctx.marca_id, id);
    return clave ? ok(clave) : fallo("no_encontrado", "No existe esa clave.", 404);
  },
  { soloPersona: true },
);

export const GET = (req: Request) => (hayCentral() ? central.GET(req) : getLocal(req));
export const POST = (req: Request) => (hayCentral() ? central.POST(req) : postLocal(req));
export const DELETE = (req: Request) => (hayCentral() ? central.DELETE(req) : deleteLocal(req));
