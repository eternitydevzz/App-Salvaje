// /api/claves-cli en modo central (F6, V2-FR-050): claves mc_live_ de Claude (CLI y MCP remoto) guardadas en el central.
// Con el JWT de la persona: crear_clave_mcp y revocar_clave_mcp solo dejan al superadmin y la RLS solo le deja a él leer
// la lista (sin el hash). La pantalla pregunta antes con puede(rol, "crear_claves"), pero la barrera es el central.
// La clave completa solo sale en la respuesta del POST (una vez); la lista da mc_live_••••XXXX.
import { ok, leerJson, ErrorApiLocal } from "@/lib/api";
import { registrarActividad } from "@/lib/registro";
import { conSesionCentral, type SesionRuta } from "@/lib/central/ruta";
import { crearClienteCentral } from "@/lib/central/cliente";
import { clienteActivoDe } from "@/lib/central/clientes";
import { puede } from "@/lib/permisos";
import { modoCentral } from "@/lib/central/config";

export const PERMISOS_CLAVE = ["leer_metricas", "leer_clippers", "crear_versiones", "publicar", "gestionar_cuentas", "ver_logs"] as const;
export type PermisoClave = (typeof PERMISOS_CLAVE)[number];
/** Caducidades de la pantalla: 30 o 90 días, o nunca (null). */
export const DIAS_CLAVE = [90, 30, null] as const;

export interface ClaveMcpPublica {
  id: string;
  nombre: string;
  persona_id: string;
  persona: string;
  permisos: string[];
  mascara: string;
  estado: "activa" | "revocada" | "caducada";
  caduca_en: string | null;
  ultimo_uso: string | null;
  creado_en: string;
}

interface FilaClave {
  id: string;
  nombre: string;
  persona_id: string;
  final: string;
  permisos: string[];
  caduca_en: string | null;
  revocada_en: string | null;
  ultimo_uso: string | null;
  creado_en: string;
}

const sinConexion = (m?: string) =>
  new ErrorApiLocal("sin_conexion", `No puedo hablar con el servidor central${m ? ` (${m})` : ""}.`, 503, { mensaje_en: "I can't reach the central server." });

function errorDelCentral(e: { code?: string; message?: string }): ErrorApiLocal {
  if (e.code === "42501") return new ErrorApiLocal("sin_permiso", "Solo el superadmin gestiona las claves de Claude.", 403, { mensaje_en: "Only the superadmin manages Claude keys." });
  if (e.code === "22023") return new ErrorApiLocal("datos_invalidos", e.message || "Datos no válidos.", 400, { mensaje_en: "Invalid data." });
  if (e.code === "P0002") return new ErrorApiLocal("no_encontrado", "No existe esa clave.", 404, { mensaje_en: "That key doesn't exist." });
  return sinConexion(e.message);
}

function rolDe(s: SesionRuta) {
  return clienteActivoDe(s.db, s.tokenLocal)?.rol_activo ?? null;
}

function exigirSuperadmin(s: SesionRuta): void {
  if (!puede(rolDe(s), "crear_claves")) throw errorDelCentral({ code: "42501" });
}

export function estadoClave(f: { revocada_en: string | null; caduca_en: string | null }, ahora = Date.now()): ClaveMcpPublica["estado"] {
  if (f.revocada_en) return "revocada";
  if (f.caduca_en && new Date(f.caduca_en).getTime() <= ahora) return "caducada";
  return "activa";
}

export const GET = conSesionCentral(async (_req, s) => {
  const puedeCrear = puede(rolDe(s), "crear_claves");
  if (!puedeCrear) return ok({ modo: "central", puede_crear: false, claves: [], personas: [] });
  const c = crearClienteCentral(s.access);
  const [claves, personas] = await Promise.all([
    c.from("clave_mcp").select("id, nombre, persona_id, final, permisos, caduca_en, revocada_en, ultimo_uso, creado_en").is("eliminado_en", null).order("creado_en", { ascending: false }),
    c.from("persona").select("id, nombre, email").is("eliminado_en", null).order("nombre"),
  ]);
  if (claves.error) throw errorDelCentral(claves.error);
  if (personas.error) throw errorDelCentral(personas.error);
  const gente = ((personas.data ?? []) as { id: string; nombre: string; email: string }[]).map((p) => ({ id: p.id, nombre: p.nombre, email: p.email }));
  const nombreDe = new Map(gente.map((p) => [p.id, p.nombre]));
  const lista: ClaveMcpPublica[] = ((claves.data ?? []) as FilaClave[]).map((f) => ({
    id: f.id,
    nombre: f.nombre,
    persona_id: f.persona_id,
    persona: nombreDe.get(f.persona_id) ?? "—",
    permisos: f.permisos,
    mascara: `mc_live_••••${f.final}`,
    estado: estadoClave(f),
    caduca_en: f.caduca_en,
    ultimo_uso: f.ultimo_uso,
    creado_en: f.creado_en,
  }));
  // Dirección del MCP remoto para «claude mcp add … --transport http» y «mclips login --central».
  const mcp_url = `${(modoCentral()?.url ?? "").replace(/\/+$/, "")}/functions/v1/mcp`;
  return ok({ modo: "central", puede_crear: true, claves: lista, personas: gente, mcp_url });
});

const invalido = (mensaje: string, mensaje_en: string, campo: string) => new ErrorApiLocal("datos_invalidos", mensaje, 400, { mensaje_en, campo });

export const POST = conSesionCentral(async (req, s) => {
  exigirSuperadmin(s);
  const { nombre, persona_id, permisos, dias } = await leerJson(req);
  if (typeof nombre !== "string" || !nombre.trim() || nombre.trim().length > 80) throw invalido("Ponle un nombre a la clave, por ejemplo «Claude de Luis».", "Give the key a name, for example \"Luis's Claude\".", "nombre");
  if (typeof persona_id !== "string" || !persona_id.trim()) throw invalido("Elige para quién es la clave.", "Choose who the key is for.", "persona_id");
  if (!Array.isArray(permisos) || !permisos.length || !permisos.every((p) => (PERMISOS_CLAVE as readonly unknown[]).includes(p))) {
    throw invalido("Elige al menos un permiso de la lista.", "Choose at least one permission from the list.", "permisos");
  }
  if (!(DIAS_CLAVE as readonly unknown[]).includes(dias ?? null)) throw invalido("La clave caduca en 30 o 90 días, o nunca.", "The key expires in 30 or 90 days, or never.", "dias");
  const r = await crearClienteCentral(s.access).rpc("crear_clave_mcp", { persona: persona_id.trim(), nombre: nombre.trim(), permisos, dias: dias ?? null });
  if (r.error) throw errorDelCentral(r.error);
  if (s.cliente_activo) {
    registrarActividad(s.db, { marca_id: s.cliente_activo, persona_id: s.persona_id, quien: "persona", tipo: "clave_mcp.crear", donde: "POST /api/claves-cli", resultado: "ok" });
  }
  return ok({ clave: r.data as string, nombre: nombre.trim() }, 201);
});

export const DELETE = conSesionCentral(async (req, s) => {
  exigirSuperadmin(s);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id) throw invalido("Falta la clave que quieres revocar.", "The key to revoke is missing.", "id");
  const r = await crearClienteCentral(s.access).rpc("revocar_clave_mcp", { id });
  if (r.error) throw errorDelCentral(r.error);
  if (s.cliente_activo) {
    registrarActividad(s.db, { marca_id: s.cliente_activo, persona_id: s.persona_id, quien: "persona", tipo: "clave_mcp.revocar", donde: "DELETE /api/claves-cli", resultado: "ok" });
  }
  return ok({ id, revocada: true });
});
