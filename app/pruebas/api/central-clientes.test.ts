// B3 · cliente activo, rol y selector (Review Focus 3: persona sin clientes). Doble del central, nunca Supabase real.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type Database from "better-sqlite3";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import { DobleCentral, MATEO, ANA, FERNANDO, ID_HUGO, ID_CRIS, activarModoCentral, desactivarModoCentral } from "../doble-central";
import * as sesion from "@/app/api/sesion/route";
import * as clientes from "@/app/api/central/clientes/route";
import * as marca from "@/app/api/marca/route";
import { conSesion, ok } from "@/lib/api";
import { misClientes } from "@/lib/central/clientes";
import { tokenCentralDe } from "@/lib/central/sesion-central";

let db: Database.Database;
let doble: DobleCentral;

beforeEach(() => {
  ({ db } = prepararApp());
  activarModoCentral();
  doble = new DobleCentral().instalar();
  doble.usuario(MATEO);
  doble.usuario(ANA);
  doble.usuario(FERNANDO);
  doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
  doble.cliente(ID_CRIS, "Fernando Ortiz");
  doble.membresia(MATEO.id, ID_HUGO, "clipper");
  doble.membresia(MATEO.id, ID_CRIS, "director");
});

afterEach(() => {
  doble.quitar();
  desactivarModoCentral();
});

async function entrar(u: { email: string; contrasena: string }): Promise<string> {
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: u.email, contrasena: u.contrasena } }));
  expect(r.status).toBe(200);
  return cookieDe(r);
}

/** Lo que ve una ruta con conSesion: marca y rol del contexto. */
const verContexto = conSesion("prueba.contexto", async (_req, ctx) => ok({ marca_id: ctx.marca_id, rol_central: ctx.rol_central, persona_id: ctx.persona_id }));

describe("misClientes", () => {
  it("devuelve los clientes con su rol, por nombre", async () => {
    const cookie = await entrar(MATEO);
    const token = await tokenCentralDe(cookie.split("=")[1]);
    expect(await misClientes(token!)).toEqual([
      { id: ID_CRIS, nombre: "Fernando Ortiz", rol: "director" },
      { id: ID_HUGO, nombre: "Hugo · Digital Guidance", rol: "clipper" },
    ]);
  });

  it("al superadmin le da todos los clientes con rol superadmin, sin membresía", async () => {
    const cookie = await entrar(FERNANDO);
    const token = await tokenCentralDe(cookie.split("=")[1]);
    expect((await misClientes(token!)).map((c) => c.rol)).toEqual(["superadmin", "superadmin"]);
  });

  it("no cuenta las membresías borradas", async () => {
    doble.tabla("membresia").get(`m-${MATEO.id}-${ID_CRIS}`)!.eliminado_en = "2026-12-01T00:00:00Z";
    const cookie = await entrar(MATEO);
    const token = await tokenCentralDe(cookie.split("=")[1]);
    expect((await misClientes(token!)).map((c) => c.id)).toEqual([ID_HUGO]);
  });
});

describe("GET/PUT /api/central/clientes", () => {
  it("al entrar queda elegido el primer cliente y existe su marca local con el mismo id y nombre", async () => {
    const cookie = await entrar(MATEO);
    const r = await clientes.GET(peticion("GET", "/api/central/clientes", { cookie }));
    expect(r.status).toBe(200);
    const cuerpo = await r.json();
    expect(cuerpo.activo).toBe(ID_CRIS);
    expect(cuerpo.clientes).toHaveLength(2);
    expect(db.prepare("SELECT id, nombre FROM marca WHERE id = ?").get(ID_CRIS)).toEqual({ id: ID_CRIS, nombre: "Fernando Ortiz" });
    const c = await (await verContexto(peticion("GET", "/api/x", { cookie }))).json();
    expect(c).toEqual({ marca_id: ID_CRIS, rol_central: "director", persona_id: MATEO.id });
  });

  it("PUT al segundo cliente cambia ctx.marca_id y el rol", async () => {
    const cookie = await entrar(MATEO);
    const r = await clientes.PUT(peticion("PUT", "/api/central/clientes", { cookie, cuerpo: { cliente_id: ID_HUGO } }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ activo: ID_HUGO, rol: "clipper" });
    const c = await (await verContexto(peticion("GET", "/api/x", { cookie }))).json();
    expect(c.marca_id).toBe(ID_HUGO);
    expect(c.rol_central).toBe("clipper");
    const m = await (await marca.GET(peticion("GET", "/api/marca", { cookie }))).json();
    expect(m.nombre).toBe("Hugo · Digital Guidance");
  });

  it("PUT a un cliente ajeno → 403 sin_acceso y no cambia nada", async () => {
    doble.cliente("01JCLIENTEAJENO000000000000", "Ajeno");
    const cookie = await entrar(MATEO);
    const r = await clientes.PUT(peticion("PUT", "/api/central/clientes", { cookie, cuerpo: { cliente_id: "01JCLIENTEAJENO000000000000" } }));
    expect(r.status).toBe(403);
    expect((await r.json()).error.codigo).toBe("sin_acceso");
    expect(db.prepare("SELECT 1 FROM marca WHERE id = '01JCLIENTEAJENO000000000000'").get()).toBeUndefined();
    const c = await (await verContexto(peticion("GET", "/api/x", { cookie }))).json();
    expect(c.marca_id).toBe(ID_CRIS);
  });

  it("PUT sin cliente_id → 400 datos_invalidos", async () => {
    const cookie = await entrar(MATEO);
    const r = await clientes.PUT(peticion("PUT", "/api/central/clientes", { cookie, cuerpo: {} }));
    expect(r.status).toBe(400);
  });

  it("sin sesión → 401 sin_sesion", async () => {
    const r = await clientes.GET(peticion("GET", "/api/central/clientes"));
    expect(r.status).toBe(401);
  });

  it("en modo local, con la sesión de la v1, la ruta no aplica (404 sin_central)", async () => {
    desactivarModoCentral();
    const cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
    const r = await clientes.GET(peticion("GET", "/api/central/clientes", { cookie }));
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe("sin_central");
  });
});

describe("persona sin ningún cliente (Review Focus 3)", () => {
  it("entra; GET da { clientes: [], activo: null } y las rutas con sesión responden 409 sin_cliente, nunca 500", async () => {
    const cookie = await entrar(ANA);
    const r = await clientes.GET(peticion("GET", "/api/central/clientes", { cookie }));
    expect(await r.json()).toEqual({ clientes: [], activo: null });
    for (const respuesta of [await marca.GET(peticion("GET", "/api/marca", { cookie })), await verContexto(peticion("POST", "/api/x", { cookie }))]) {
      expect(respuesta.status).toBe(409);
      const e = (await respuesta.json()).error;
      expect(e.codigo).toBe("sin_cliente");
      expect(e.mensaje).toBe("Aún no tienes clientes asignados.");
    }
  });

  it("si le asignan un cliente después, lo elige con PUT y ya puede trabajar", async () => {
    const cookie = await entrar(ANA);
    doble.membresia(ANA.id, ID_CRIS, "clipper");
    const r = await clientes.PUT(peticion("PUT", "/api/central/clientes", { cookie, cuerpo: { cliente_id: ID_CRIS } }));
    expect(r.status).toBe(200);
    expect((await marca.GET(peticion("GET", "/api/marca", { cookie }))).status).toBe(200);
  });
});

describe("modo local", () => {
  it("ctx.rol_central es null y la marca es la de la v1", async () => {
    desactivarModoCentral();
    const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
    const cookie = cookieDe(r);
    const c = await (await verContexto(peticion("GET", "/api/x", { cookie }))).json();
    const v1 = db.prepare("SELECT id FROM marca").get() as { id: string };
    expect(c.marca_id).toBe(v1.id);
    expect(c.rol_central).toBeNull();
  });
});
