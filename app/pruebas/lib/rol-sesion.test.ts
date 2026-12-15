// Review Focus 1 de la oleada 2: el rol que cambia con la sesión abierta. Al refrescar la sesión (y al elegir cliente con
// PUT /api/central/clientes) la app relee del central el rol y `en_prueba` del cliente activo; nada se queda con permisos
// viejos más de un refresco. Doble del central, nunca Supabase real.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type Database from "better-sqlite3";
import { prepararApp, peticion } from "../ayuda";
import { DobleCentral, ID_HUGO, ID_CRIS, activarModoCentral, desactivarModoCentral } from "../doble-central";
import { entrarComo } from "../central-fixtura";
import { conSesion, ok } from "@/lib/api";
import { tokenCentralDe, enPruebaDe } from "@/lib/central/sesion-central";
import * as clientes from "@/app/api/central/clientes/route";

const LUCIA = { id: "6b1d2a3c-0000-4000-8000-000000000006", email: "lucia@prueba.local", contrasena: "prueba-1234" };

let db: Database.Database;
let doble: DobleCentral;
let cookie: string;
let tokenLocal: string;

const verContexto = conSesion("prueba.contexto", async (_req, ctx) => ok({ marca_id: ctx.marca_id, rol_central: ctx.rol_central }));
const contexto = async () => {
  const r = await verContexto(peticion("GET", "/api/prueba", { cookie }));
  return { estado: r.status, cuerpo: (await r.json()) as { marca_id?: string; rol_central?: string; error?: { codigo: string } } };
};
const membresia = () => doble.tabla("membresia").get(`m-${LUCIA.id}-${ID_HUGO}`)!;
/** El access token está a punto de caducar: la siguiente petición refresca la sesión. */
const caducar = () => db.prepare("UPDATE sesion_central SET caduca_en = '2000-01-01T00:00:00.000Z'").run();

beforeEach(async () => {
  ({ db } = prepararApp());
  activarModoCentral();
  doble = new DobleCentral().instalar();
  doble.usuario(LUCIA);
  doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
  doble.membresia(LUCIA.id, ID_HUGO, "clipper");
  membresia().en_prueba = false; // lucia tiene el check
  ({ cookie, tokenLocal } = await entrarComo(LUCIA));
});

afterEach(() => {
  doble.quitar();
  desactivarModoCentral();
});

describe("Review Focus 1 · rol que cambia con la sesión abierta", () => {
  it("al entrar se lee en_prueba del cliente activo", () => {
    expect(enPruebaDe(db, tokenLocal)).toBe(false);
  });

  it("en_prueba se guarda en sesion_central.en_prueba (0/1; lo lee A5 cuando el central no responde)", async () => {
    const col = () => (db.prepare("SELECT en_prueba FROM sesion_central").get() as { en_prueba: number | null }).en_prueba;
    expect(col()).toBe(0);
    membresia().en_prueba = true;
    caducar();
    await tokenCentralDe(tokenLocal);
    expect(col()).toBe(1);
    membresia().eliminado_en = "2026-12-15T10:00:00Z";
    caducar();
    await tokenCentralDe(tokenLocal);
    expect(col()).toBeNull();
  });

  it("le quitan el check: tras el siguiente refresco, en_prueba vuelve a ser true", async () => {
    membresia().en_prueba = true;
    expect(enPruebaDe(db, tokenLocal)).toBe(false); // aún con la sesión de antes
    caducar();
    await tokenCentralDe(tokenLocal);
    expect(enPruebaDe(db, tokenLocal)).toBe(true);
  });

  it("le cambian el rol: tras el siguiente refresco, ctx.rol_central es el nuevo", async () => {
    expect((await contexto()).cuerpo.rol_central).toBe("clipper");
    membresia().rol = "director";
    caducar();
    await tokenCentralDe(tokenLocal);
    expect((await contexto()).cuerpo).toEqual({ marca_id: ID_HUGO, rol_central: "director" });
  });

  it("la quitan del cliente: tras el refresco se queda sin cliente activo (409 sin_cliente)", async () => {
    membresia().eliminado_en = "2026-12-15T10:00:00Z";
    caducar();
    await tokenCentralDe(tokenLocal);
    const c = await contexto();
    expect(c.estado).toBe(409);
    expect(c.cuerpo.error?.codigo).toBe("sin_cliente");
    expect(enPruebaDe(db, tokenLocal)).toBeNull();
  });

  it("la bloquean: tras el refresco tampoco tiene rol", async () => {
    doble.tabla("persona").get(LUCIA.id)!.estado = "bloqueada";
    caducar();
    await tokenCentralDe(tokenLocal);
    expect((await contexto()).estado).toBe(409);
  });

  it("si al refrescar no se puede leer el rol (red), se queda el de antes", async () => {
    membresia().rol = "director";
    caducar();
    // Refresca bien, pero la lectura del rol falla: simulamos la red caída solo para las tablas.
    const original = doble.clienteCon.bind(doble);
    doble.clienteCon = (t) => {
      const c = original(t);
      (c as unknown as { from: () => unknown }).from = () => ({ select: () => ({ eq: () => ({ eq: () => ({ is: () => ({ maybeSingle: async () => ({ data: null, error: { message: "fetch failed", code: "" } }) }) }), maybeSingle: async () => ({ data: null, error: { message: "fetch failed", code: "" } }) }) }) });
      return c;
    };
    await tokenCentralDe(tokenLocal);
    expect((await contexto()).cuerpo.rol_central).toBe("clipper");
  });

  it("PUT /api/central/clientes relee el rol y en_prueba del cliente elegido", async () => {
    doble.cliente(ID_CRIS, "Fernando Ortiz");
    doble.membresia(LUCIA.id, ID_CRIS, "clipper"); // en prueba en Fernando
    const r = await clientes.PUT(peticion("PUT", "/api/central/clientes", { cookie, cuerpo: { cliente_id: ID_CRIS } }));
    expect(r.status).toBe(200);
    expect(enPruebaDe(db, tokenLocal)).toBe(true);
    membresia().en_prueba = false;
    await clientes.PUT(peticion("PUT", "/api/central/clientes", { cookie, cuerpo: { cliente_id: ID_HUGO } }));
    expect(enPruebaDe(db, tokenLocal)).toBe(false);
  });
});
