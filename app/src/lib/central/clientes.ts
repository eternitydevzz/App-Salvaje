// Clientes de la persona en el central y cliente activo de la sesión (B3). Con el JWT de la persona: la RLS decide.
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "../api";
import { ahoraIso } from "../fechas";
import { huella } from "../sesion";
import { crearClienteCentral } from "./cliente";
import type { Rol } from "./tipos";

export type { Rol } from "./tipos";

export interface ClienteMio {
  id: string;
  nombre: string;
  rol: Rol;
}

/** `sub` del JWT del central (el uuid de la persona). No comprueba la firma: eso lo hace el central en cada llamada. */
export function personaDelToken(token: string): string {
  try {
    const sub = (JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { sub?: unknown }).sub;
    if (typeof sub === "string" && sub) return sub;
  } catch {
    /* abajo */
  }
  throw new ErrorApiLocal("sin_sesion", "Entra con tu email y contraseña para continuar.", 401);
}

function errorCentral(error: { message?: string } | null): ErrorApiLocal {
  return new ErrorApiLocal("sin_conexion", `No puedo leer tus clientes del servidor central${error?.message ? ` (${error.message})` : ""}.`, 503, {
    mensaje_en: "I can't read your clients from the central server.",
  });
}

export async function misClientes(token: string): Promise<ClienteMio[]> {
  const uid = personaDelToken(token);
  const c = crearClienteCentral(token);
  const yo = await c.from("persona").select("es_superadmin").eq("id", uid).maybeSingle();
  if (yo.error) throw errorCentral(yo.error);
  let lista: ClienteMio[];
  if ((yo.data as { es_superadmin?: boolean } | null)?.es_superadmin) {
    const r = await c.from("cliente").select("id, nombre").is("eliminado_en", null);
    if (r.error) throw errorCentral(r.error);
    lista = ((r.data ?? []) as { id: string; nombre: string }[]).map((x) => ({ id: x.id, nombre: x.nombre, rol: "superadmin" as Rol }));
  } else {
    const m = await c.from("membresia").select("cliente_id, rol").eq("persona_id", uid).is("eliminado_en", null);
    if (m.error) throw errorCentral(m.error);
    const membresias = (m.data ?? []) as { cliente_id: string; rol: Rol }[];
    if (!membresias.length) return [];
    const r = await c.from("cliente").select("id, nombre").in("id", membresias.map((x) => x.cliente_id)).is("eliminado_en", null);
    if (r.error) throw errorCentral(r.error);
    const nombres = new Map(((r.data ?? []) as { id: string; nombre: string }[]).map((x) => [x.id, x.nombre]));
    lista = membresias.filter((x) => nombres.has(x.cliente_id)).map((x) => ({ id: x.cliente_id, nombre: nombres.get(x.cliente_id)!, rol: x.rol }));
  }
  return lista.sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || a.id.localeCompare(b.id));
}

/** La marca local del cliente: mismo id y nombre que en el central (marca_id de la v1 = cliente.id). */
export function asegurarMarcaLocal(db: Database.Database, cliente: { id: string; nombre: string }): void {
  const ahora = ahoraIso();
  const r = db.prepare("UPDATE marca SET nombre = ?, actualizado_en = ? WHERE id = ? AND nombre <> ?").run(cliente.nombre, ahora, cliente.id, cliente.nombre);
  if (r.changes) return;
  db.prepare("INSERT OR IGNORE INTO marca (id, nombre, creado_en, actualizado_en) VALUES (?, ?, ?, ?)").run(cliente.id, cliente.nombre, ahora, ahora);
}

/** Deja `cliente` como activo de la sesión local (y crea su marca local). */
export function fijarClienteActivo(db: Database.Database, tokenLocal: string, cliente: ClienteMio): void {
  db.transaction(() => {
    asegurarMarcaLocal(db, cliente);
    db.prepare("UPDATE sesion_central SET cliente_activo = ?, rol_activo = ?, actualizado_en = ? WHERE token_local_hash = ?").run(cliente.id, cliente.rol, ahoraIso(), huella(tokenLocal));
  })();
}

export function clienteActivoDe(db: Database.Database, tokenLocal: string): { persona_id: string; cliente_activo: string | null; rol_activo: Rol | null } | null {
  return (
    (db.prepare("SELECT persona_id, cliente_activo, rol_activo FROM sesion_central WHERE token_local_hash = ?").get(huella(tokenLocal)) as
      | { persona_id: string; cliente_activo: string | null; rol_activo: Rol | null }
      | undefined) ?? null
  );
}
