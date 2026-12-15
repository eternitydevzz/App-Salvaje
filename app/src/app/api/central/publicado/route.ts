// GET /api/central/publicado (F5a): Contenido publicado, solo lectura (el usuario ve todo lo de su cliente y no edita).
import { ok } from "@/lib/api";
import { conSesionCentral } from "@/lib/central/ruta";
import { clienteActivoDe } from "@/lib/central/clientes";
import { leerPublicado } from "@/lib/central/panel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesionCentral(async (_req, s) => {
  const rol = clienteActivoDe(s.db, s.tokenLocal)?.rol_activo ?? null;
  return ok({ rol, ...(await leerPublicado(s.access, s.cliente_activo)) });
});
