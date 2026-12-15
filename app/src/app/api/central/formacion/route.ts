// GET /api/central/formacion (F9): lecciones del cliente activo y de todos, con «vista» de quien pregunta.
// POST /api/central/formacion: «Nueva lección» (superadmin, admin, admin de clippers). Solo en modo central; nunca llama a Bunny.
import { ok, leerJson } from "@/lib/api";
import { conSesionCentral } from "@/lib/central/ruta";
import { clienteDeSesion, crearLeccion, datosFormacion } from "./datos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesionCentral(async (_req, s) => ok(await datosFormacion(s.access, s.persona_id, clienteDeSesion(s))));

export const POST = conSesionCentral(async (req, s) => {
  const cliente = clienteDeSesion(s);
  const cuerpo = await leerJson(req);
  return ok({ leccion: await crearLeccion(s.access, cliente, cuerpo) }, 201);
});
