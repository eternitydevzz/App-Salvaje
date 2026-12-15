// F2 · rutas de equipo, clientes y solicitudes (/api/central/{equipo,solicitudes,clientes-admin}). Doble del central:
// aquí se prueba lo que decide la app; la RLS y las funciones, contra el local (central/pruebas/equipo.test.ts).
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { prepararApp, peticion } from "../ayuda";
import { DobleCentral, MATEO, FERNANDO, ID_HUGO, activarModoCentral, desactivarModoCentral } from "../doble-central";
import { entrarComo } from "../central-fixtura";
import * as equipo from "@/app/api/central/equipo/route";
import * as invitar from "@/app/api/central/equipo/invitar/route";
import * as quitar from "@/app/api/central/equipo/quitar/route";
import * as solicitudes from "@/app/api/central/solicitudes/route";
import * as aprobar from "@/app/api/central/solicitudes/[id]/aprobar/route";
import * as rechazar from "@/app/api/central/solicitudes/[id]/rechazar/route";
import * as clientesAdmin from "@/app/api/central/clientes-admin/route";
import { reiniciarLimites } from "@/lib/limite";

const NAVARRO = { id: "6b1d2a3c-0000-4000-8000-00000000000d", email: "navarro@prueba.local", contrasena: "prueba-1234" };

let doble: DobleCentral;
let rpcs: { nombre: string; args: Record<string, unknown> }[];
let altas: { email: string; password: string }[];
const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  prepararApp();
  reiniciarLimites();
  activarModoCentral();
  doble = new DobleCentral().instalar();
  for (const u of [MATEO, FERNANDO, NAVARRO]) doble.usuario(u);
  doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
  doble.membresia(MATEO.id, ID_HUGO, "clipper");
  doble.membresia(NAVARRO.id, ID_HUGO, "director");
  doble.poner("solicitud_acceso", { id: "S1", email: "nuevo@prueba.local", nombre: "Nuevo", estado: "pendiente", creado_en: "2026-12-15T10:00:00Z" });
  rpcs = [];
  altas = [];
  const original = doble.clienteCon.bind(doble);
  doble.clienteCon = (t: string | null): SupabaseClient => {
    const c = original(t);
    const x = c as unknown as { rpc: unknown; auth: Record<string, unknown> };
    x.rpc = async (nombre: string, args: Record<string, unknown>) => {
      rpcs.push({ nombre, args });
      return { data: nombre === "crear_cliente" ? "01JNUEVO000000000000000000" : null, error: null };
    };
    x.auth.signUp = async ({ email, password }: { email: string; password: string }) => {
      altas.push({ email, password });
      return { data: { user: { id: "u-nuevo" }, session: null }, error: null };
    };
    return c;
  };
});

afterEach(() => {
  doble.quitar();
  desactivarModoCentral();
});

describe("GET /api/central/equipo", () => {
  it("el director ve el equipo de su cliente activo", async () => {
    const { cookie } = await entrarComo(NAVARRO);
    const r = await equipo.GET(peticion("GET", "/api/central/equipo", { cookie }));
    expect(r.status).toBe(200);
    const d = (await r.json()) as { personas: { email: string; rol: string }[]; cliente_id: string };
    expect(d.cliente_id).toBe(ID_HUGO);
    expect(d.personas.map((p) => `${p.email}:${p.rol}`)).toEqual(["mateo@prueba.local:clipper", "navarro@prueba.local:director"]);
  });

  it("?cliente=todos solo para superadmin y admin; el director recibe 403", async () => {
    const { cookie } = await entrarComo(NAVARRO);
    expect((await equipo.GET(peticion("GET", "/api/central/equipo?cliente=todos", { cookie }))).status).toBe(403);
    const cris = await entrarComo(FERNANDO);
    const r = await equipo.GET(peticion("GET", "/api/central/equipo?cliente=todos", { cookie: cris.cookie }));
    expect(r.status).toBe(200);
  });

  it("el clipper no ve Equipo: 403 sin_permiso", async () => {
    const { cookie } = await entrarComo(MATEO);
    const r = await equipo.GET(peticion("GET", "/api/central/equipo", { cookie }));
    expect(r.status).toBe(403);
  });
});

describe("POST /api/central/equipo/invitar", () => {
  it("el director invita a un clipper: 200 y llama a invitar", async () => {
    const { cookie } = await entrarComo(NAVARRO);
    const r = await invitar.POST(peticion("POST", "/api/central/equipo/invitar", { cookie, cuerpo: { email: "nuevo@prueba.local", rol: "clipper", cliente_id: ID_HUGO } }));
    expect(r.status).toBe(200);
    expect(rpcs).toEqual([{ nombre: "invitar", args: { email: "nuevo@prueba.local", cliente: ID_HUGO, rol: "clipper" } }]);
  });

  it("el director no invita a un admin: 403 sin_permiso sin llamar al central", async () => {
    const { cookie } = await entrarComo(NAVARRO);
    const r = await invitar.POST(peticion("POST", "/api/central/equipo/invitar", { cookie, cuerpo: { email: "nuevo@prueba.local", rol: "admin", cliente_id: ID_HUGO } }));
    expect(r.status).toBe(403);
    expect(((await r.json()) as { error: { codigo: string } }).error.codigo).toBe("sin_permiso");
    expect(rpcs).toEqual([]);
  });

  it("el central dice 42501 (la app se saltó o cambió el rol): 403 sin_permiso", async () => {
    const { cookie } = await entrarComo(NAVARRO);
    const original = doble.clienteCon;
    doble.clienteCon = (t) => {
      const c = original(t);
      (c as unknown as { rpc: unknown }).rpc = async () => ({ data: null, error: { code: "42501", message: "No puedes dar el rol" } });
      return c;
    };
    const r = await invitar.POST(peticion("POST", "/api/central/equipo/invitar", { cookie, cuerpo: { email: "nuevo@prueba.local", rol: "clipper", cliente_id: ID_HUGO } }));
    expect(r.status).toBe(403);
  });
});

describe("POST /api/central/equipo/quitar", () => {
  it("el director quita a mateo del cliente activo", async () => {
    const { cookie } = await entrarComo(NAVARRO);
    const r = await quitar.POST(peticion("POST", "/api/central/equipo/quitar", { cookie, cuerpo: { persona_id: MATEO.id } }));
    expect(r.status).toBe(200);
    expect(rpcs).toEqual([{ nombre: "quitar_de_cliente", args: { persona: MATEO.id, cliente: ID_HUGO } }]);
  });
});

describe("Pide acceso: POST /api/central/solicitudes (sin sesión)", () => {
  it("crea la cuenta (pendiente) y la solicitud", async () => {
    const r = await solicitudes.POST(peticion("POST", "/api/central/solicitudes", { cuerpo: { nombre: "Nuevo", email: "Otro@Prueba.local", contrasena: "contrasena-larga" } }));
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ estado: "pendiente" });
    expect(altas).toEqual([{ email: "otro@prueba.local", password: "contrasena-larga" }]);
    expect(doble.filas("solicitud_acceso").some((s) => s.email === "otro@prueba.local")).toBe(true);
  });

  it("contraseña corta: 400 sin llamar al central", async () => {
    const r = await solicitudes.POST(peticion("POST", "/api/central/solicitudes", { cuerpo: { nombre: "Nuevo", email: "otro@prueba.local", contrasena: "corta" } }));
    expect(r.status).toBe(400);
    expect(altas).toEqual([]);
  });

  it("más de 5 en 15 minutos desde este equipo: 429", async () => {
    let ultimo = 0;
    for (let i = 0; i < 6; i++) {
      ultimo = (await solicitudes.POST(peticion("POST", "/api/central/solicitudes", { cuerpo: { nombre: "N", email: `n${i}@prueba.local`, contrasena: "contrasena-larga" } }))).status;
    }
    expect(ultimo).toBe(429);
  });

  it("en modo local no existe: sin sesión 401, como todas las rutas (A8)", async () => {
    desactivarModoCentral();
    const r = await solicitudes.POST(peticion("POST", "/api/central/solicitudes", { cuerpo: { nombre: "Nuevo", email: "otro@prueba.local", contrasena: "contrasena-larga" } }));
    expect(r.status).toBe(401);
  });

  it("GET con sesión: las pendientes; el clipper no las ve (403)", async () => {
    const { cookie } = await entrarComo(NAVARRO);
    const r = await solicitudes.GET(peticion("GET", "/api/central/solicitudes", { cookie }));
    expect(((await r.json()) as { solicitudes: { id: string }[] }).solicitudes.map((s) => s.id)).toEqual(["S1"]);
    const m = await entrarComo(MATEO);
    expect((await solicitudes.GET(peticion("GET", "/api/central/solicitudes", { cookie: m.cookie }))).status).toBe(403);
  });
});

describe("aprobar y rechazar", () => {
  it("el director aprueba como clipper en su cliente activo", async () => {
    const { cookie } = await entrarComo(NAVARRO);
    const r = await aprobar.POST(peticion("POST", "/api/central/solicitudes/S1/aprobar", { cookie, cuerpo: { rol: "clipper" } }), params("S1"));
    expect(r.status).toBe(200);
    expect(rpcs).toEqual([{ nombre: "aprobar_solicitud", args: { solicitud: "S1", cliente: ID_HUGO, rol: "clipper" } }]);
  });

  it("el director no aprueba como admin: 403", async () => {
    const { cookie } = await entrarComo(NAVARRO);
    const r = await aprobar.POST(peticion("POST", "/api/central/solicitudes/S1/aprobar", { cookie, cuerpo: { rol: "admin", cliente_id: ID_HUGO } }), params("S1"));
    expect(r.status).toBe(403);
    expect(rpcs).toEqual([]);
  });

  it("rechazar llama a rechazar_solicitud", async () => {
    const { cookie } = await entrarComo(NAVARRO);
    const r = await rechazar.POST(peticion("POST", "/api/central/solicitudes/S1/rechazar", { cookie }), params("S1"));
    expect(r.status).toBe(200);
    expect(rpcs).toEqual([{ nombre: "rechazar_solicitud", args: { solicitud: "S1" } }]);
  });
});

describe("Clientes: /api/central/clientes-admin", () => {
  it("GET da el resumen de cada cliente", async () => {
    const { cookie } = await entrarComo(FERNANDO);
    const r = await clientesAdmin.GET(peticion("GET", "/api/central/clientes-admin", { cookie }));
    expect(r.status).toBe(200);
    expect(((await r.json()) as { clientes: { id: string }[] }).clientes.map((c) => c.id)).toEqual([ID_HUGO]);
  });

  it("«Nuevo cliente» solo superadmin: el director recibe 403 sin llamar al central", async () => {
    const { cookie } = await entrarComo(NAVARRO);
    const r = await clientesAdmin.POST(peticion("POST", "/api/central/clientes-admin", { cookie, cuerpo: { nombre: "Marca nueva" } }));
    expect(r.status).toBe(403);
    expect(rpcs).toEqual([]);
  });

  it("el superadmin crea el cliente e invita a su director y su usuario", async () => {
    const { cookie } = await entrarComo(FERNANDO);
    const r = await clientesAdmin.POST(peticion("POST", "/api/central/clientes-admin", { cookie, cuerpo: { nombre: "Marca nueva", email_usuario: "cliente@prueba.local", email_director: "dir@prueba.local" } }));
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ id: "01JNUEVO000000000000000000" });
    expect(rpcs.map((x) => `${x.nombre}:${String(x.args.rol ?? x.args.nombre)}`)).toEqual(["crear_cliente:Marca nueva", "invitar:director", "invitar:usuario"]);
  });
});
