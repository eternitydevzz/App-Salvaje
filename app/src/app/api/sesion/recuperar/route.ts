// POST /api/sesion/recuperar: nueva contraseña con la clave de recuperación (FR-002). Entrega una clave nueva.
import { obtenerBase } from "@/lib/base";
import { ok, fallo, leerJson, ErrorApiLocal, marcaActual, exigirPeticionLocal } from "@/lib/api";
import { recuperarCuenta, abrirSesion, cerrarSesionesDe, cookieSesion, emailValido, contrasenaValida } from "@/lib/sesion";
import { bloqueado, anotarFallo, anotarAcierto, respuestaDemasiadosIntentos } from "@/lib/intentos";
import { registrarActividad } from "@/lib/registro";
import { hayCentral } from "@/lib/central/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const noLocal = exigirPeticionLocal(req);
  if (noLocal) return noLocal;
  if (hayCentral()) {
    // Modo central (v2): la cuenta es de Supabase y no hay clave de recuperación local.
    return fallo("modo_central", "Con el servidor central no hay clave de recuperación: pide a tu administrador que te cambie la contraseña.", 409, {}, {
      mensaje_en: "With the central server there is no recovery key: ask your administrator to reset your password.",
    });
  }
  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await leerJson(req);
  } catch (e) {
    const err = e as ErrorApiLocal;
    return fallo(err.codigo, err.message, err.estado);
  }
  const { email, clave_recuperacion, contrasena_nueva } = cuerpo;
  if (!emailValido(email)) return fallo("datos_invalidos", "Escribe un email válido.");
  if (typeof clave_recuperacion !== "string" || !clave_recuperacion.trim()) return fallo("datos_invalidos", "Escribe tu clave de recuperación.");
  if (!contrasenaValida(contrasena_nueva)) return fallo("datos_invalidos", "La contraseña nueva debe tener al menos 8 caracteres.");
  // Regla 40: con 5 fallos en 15 minutos no se comprueba nada.
  const espera = bloqueado("recuperar", email);
  if (espera !== null) return respuestaDemasiadosIntentos(espera);
  const db = obtenerBase();
  const r = recuperarCuenta(db, email, clave_recuperacion, contrasena_nueva);
  if (!r) {
    anotarFallo("recuperar", email);
    return fallo("credenciales", "El email o la clave de recuperación no son correctos.", 401);
  }
  anotarAcierto(email);
  // Regla 40: la contraseña cambió, así que se cierran todas las sesiones anteriores; la nueva se abre abajo.
  cerrarSesionesDe(r.persona.id);
  const marca_id = marcaActual(db);
  if (marca_id) {
    registrarActividad(db, { marca_id, persona_id: r.persona.id, quien: "persona", tipo: "sesion.recuperar", donde: "POST /api/sesion/recuperar", resultado: "ok" });
  }
  return ok({ persona: r.persona, clave_recuperacion: r.clave_recuperacion }, 200, { "set-cookie": cookieSesion(abrirSesion(r.persona.id)) });
}
