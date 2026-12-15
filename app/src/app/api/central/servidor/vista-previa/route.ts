// GET /api/central/servidor/vista-previa: lo que «Preparar» o «Actualizar mi Supabase» haría (V2-FR-092/095), sin cambiar
// nada en el proyecto. Necesita el token guardado. Solo superadmin.
import { ok } from "@/lib/api";
import { carpetaPaquete, clienteGestionPara, leerPaquete, vistaPrevia } from "@/lib/central/servidor";
import { conSuperadminServidor } from "../guardia";
import { exigirToken } from "../token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSuperadminServidor("central.servidor.vista_previa", async () => {
  const { token, ref } = exigirToken();
  return ok(await vistaPrevia(clienteGestionPara(token, ref), ref, leerPaquete(carpetaPaquete())));
});
