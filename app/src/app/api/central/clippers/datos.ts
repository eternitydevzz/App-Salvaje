// F3b · datos de la pantalla Clippers (agente A3). Todo con el JWT de la persona: quién ve a quién lo decide
// resumen_clippers en el central (superadmin/admin/director todos; admin de clippers los suyos; clipper su fila).
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "@/lib/api";
import { crearClienteCentral } from "@/lib/central/cliente";
import { clienteActivoDe } from "@/lib/central/clientes";
import type { SesionRuta } from "@/lib/central/ruta";
import type { Rol } from "@/lib/central/tipos";

export interface Tramo {
  desde: string;
  hasta: string;
}

export interface FilaClipper {
  persona_id: string;
  nombre: string;
  cuentas: number;
  clips_hoy: number;
  trials_hoy: number;
  vistas_mes: number;
  en_prueba: boolean;
}

export interface CuentaFicha {
  id: string;
  red: "instagram" | "tiktok" | "youtube" | "facebook";
  usuario: string;
  compartida: boolean;
}

export interface ResumenClippers {
  cliente: { id: string; nombre: string };
  rol: Rol | null;
  metas: { clips: number; trials: number };
  tarifa_por_mil: number;
  clippers: FilaClipper[];
}

interface FilaCentral {
  persona_id: string;
  nombre: string;
  cuentas: number;
  clips: number;
  trials: number;
  vistas: number;
  en_prueba: boolean;
}

/** «Hoy» (de medianoche a medianoche) y «este mes» (del día 1 al día 1 siguiente), en la hora de este equipo. */
export function rangos(ahora: Date): { hoy: Tramo; mes: Tramo } {
  const a = ahora.getFullYear();
  const m = ahora.getMonth();
  const d = ahora.getDate();
  return {
    hoy: { desde: new Date(a, m, d).toISOString(), hasta: new Date(a, m, d + 1).toISOString() },
    mes: { desde: new Date(a, m, 1).toISOString(), hasta: new Date(a, m + 1, 1).toISOString() },
  };
}

function sinConexion(error: { message?: string } | null): ErrorApiLocal {
  return new ErrorApiLocal("sin_conexion", `No puedo leer los clippers del servidor central${error?.message ? ` (${error.message})` : ""}.`, 503, {
    mensaje_en: "I can't read the clippers from the central server.",
  });
}

/** Cliente activo de la sesión (o 409 sin_cliente, como el resto de rutas con cliente). */
export function clienteDe(s: SesionRuta): { id: string; nombre: string; rol: Rol | null } {
  if (!s.cliente_activo) {
    throw new ErrorApiLocal("sin_cliente", "Aún no tienes clientes asignados.", 409, { mensaje_en: "You have not been assigned any clients yet." });
  }
  const activo = clienteActivoDe(s.db, s.tokenLocal);
  return { id: s.cliente_activo, nombre: nombreDeMarca(s.db, s.cliente_activo), rol: activo?.rol_activo ?? null };
}

function nombreDeMarca(db: Database.Database, id: string): string {
  return (db.prepare("SELECT nombre FROM marca WHERE id = ?").get(id) as { nombre: string } | undefined)?.nombre ?? id;
}

/** Clips y trials de hoy, vistas del mes, metas diarias y tarifa (ajuste_global). */
export async function resumenClippers(access: string, cliente: { id: string; nombre: string; rol: Rol | null }, ahora = new Date()): Promise<ResumenClippers> {
  const c = crearClienteCentral(access);
  const r = rangos(ahora);
  const hoy = await c.rpc("resumen_clippers", { cliente: cliente.id, ...r.hoy });
  if (hoy.error) throw sinConexion(hoy.error);
  const mes = await c.rpc("resumen_clippers", { cliente: cliente.id, ...r.mes });
  if (mes.error) throw sinConexion(mes.error);
  const ajustes = await c.from("ajuste_global").select("tarifa_por_mil, meta_clips_dia, meta_trials_dia").eq("id", "global").maybeSingle();
  if (ajustes.error) throw sinConexion(ajustes.error);
  const aj = (ajustes.data ?? {}) as { tarifa_por_mil?: number | string; meta_clips_dia?: number; meta_trials_dia?: number };
  const vistasMes = new Map(((mes.data ?? []) as FilaCentral[]).map((f) => [f.persona_id, Number(f.vistas) || 0]));
  return {
    cliente: { id: cliente.id, nombre: cliente.nombre },
    rol: cliente.rol,
    metas: { clips: aj.meta_clips_dia ?? 5, trials: aj.meta_trials_dia ?? 10 },
    tarifa_por_mil: Number(aj.tarifa_por_mil ?? 1),
    clippers: ((hoy.data ?? []) as FilaCentral[]).map((f) => ({
      persona_id: f.persona_id,
      nombre: f.nombre,
      cuentas: f.cuentas,
      clips_hoy: f.clips,
      trials_hoy: f.trials,
      vistas_mes: vistasMes.get(f.persona_id) ?? 0,
      en_prueba: f.en_prueba,
    })),
  };
}

/** Cuentas propias del clipper en el cliente (la RLS de cuenta_social decide si se pueden ver). */
export async function cuentasDeClipper(access: string, cliente: string, persona: string): Promise<CuentaFicha[]> {
  const r = await crearClienteCentral(access)
    .from("cuenta_social")
    .select("id, red, usuario, compartida")
    .eq("cliente_id", cliente)
    .eq("clipper_id", persona)
    .is("eliminado_en", null)
    .order("usuario");
  if (r.error) throw sinConexion(r.error);
  return ((r.data ?? []) as CuentaFicha[]).map((x) => ({ id: x.id, red: x.red, usuario: x.usuario, compartida: !!x.compartida }));
}
