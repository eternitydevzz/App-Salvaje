// GET /api/marca/publica (regla 39, FR-006): sin sesión, solo el nombre de la marca y si tiene logo, para la entrada y la bienvenida.
import { ok, exigirPeticionLocal } from "@/lib/api";
import { obtenerBase } from "@/lib/base";
import { marcaPublica } from "@/lib/marca";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Sin sesión, pero solo desde este equipo (A8).
export async function GET(req: Request): Promise<Response> {
  const noLocal = exigirPeticionLocal(req);
  if (noLocal) return noLocal;
  return ok(marcaPublica(obtenerBase()));
}
