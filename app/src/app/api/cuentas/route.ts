// GET/POST /api/cuentas: cuentas propias de Instagram conectadas a Zernio.
import { ok, conSesion, leerJson } from "@/lib/api";
import { listarCuentas, crearCuenta } from "@/lib/cuentas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("cuenta.listar", async (_req, ctx) => ok({ cuentas: listarCuentas(ctx.db, ctx.marca_id) }));

export const POST = conSesion("cuenta.crear", async (req, ctx) => ok({ cuenta: crearCuenta(ctx.db, ctx, await leerJson(req)) }, 201));
