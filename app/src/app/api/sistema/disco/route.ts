// GET /api/sistema/disco: espacio libre y cuánto ocupa cada cosa (FR-039). Nunca borra nada.
import { ok, conSesion } from "@/lib/api";
import { estadoDisco } from "@/lib/sistema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("sistema.disco", async () => ok(estadoDisco()));
