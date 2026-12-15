// F2 · equipo y clientes (lib/central/equipo.ts) con el doble del central. La barrera de verdad (RLS y funciones) se
// prueba en central/pruebas/equipo.test.ts y en pruebas/central/equipo-integracion.test.ts contra el local.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { prepararApp } from "../ayuda";
import { DobleCentral, MATEO, ANA, FERNANDO, ID_HUGO, ID_CRIS, activarModoCentral, desactivarModoCentral, jwtDePrueba } from "../doble-central";
import { listarEquipo, invitarPersona, resumenClientes, errorDeRpc } from "@/lib/central/equipo";
import { opcionesSelectorCliente } from "@/componentes/EqClientes";
import { ErrorApiLocal } from "@/lib/api";
import type { ClienteMio } from "@/lib/central/clientes";

const NAVARRO = { id: "6b1d2a3c-0000-4000-8000-00000000000d", email: "navarro@prueba.local", contrasena: "prueba-1234" };

let doble: DobleCentral;
let rpcs: { nombre: string; args: unknown }[];
const token = (id: string) => jwtDePrueba(id, Math.floor(Date.now() / 1000) + 3600);

beforeEach(() => {
  prepararApp();
  activarModoCentral();
  doble = new DobleCentral().instalar();
  for (const u of [MATEO, ANA, FERNANDO, NAVARRO]) doble.usuario(u);
  doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
  doble.cliente(ID_CRIS, "Fernando Ortiz");
  doble.membresia(MATEO.id, ID_HUGO, "clipper");
  doble.membresia(NAVARRO.id, ID_HUGO, "director");
  doble.membresia(ANA.id, ID_CRIS, "clipper");
  doble.tabla("persona").get(NAVARRO.id)!.nombre = "Navarro";
  // Las funciones del central que la app llama: aquí solo se apuntan (sus reglas se prueban contra el local).
  rpcs = [];
  const original = doble.clienteCon.bind(doble);
  doble.clienteCon = (t: string | null): SupabaseClient => {
    const c = original(t);
    (c as unknown as { rpc: (n: string, a: unknown) => Promise<unknown> }).rpc = async (nombre: string, args: unknown) => {
      rpcs.push({ nombre, args });
      return { data: nombre === "crear_cliente" ? "01JNUEVO000000000000000000" : null, error: null };
    };
    return c;
  };
});

afterEach(() => {
  doble.quitar();
  desactivarModoCentral();
});

describe("listarEquipo", () => {
  it("da las personas del cliente con su rol, en_prueba y responsable", async () => {
    const lista = await listarEquipo(token(NAVARRO.id), ID_HUGO);
    expect(lista).toEqual([
      { persona_id: MATEO.id, nombre: "mateo", email: MATEO.email, rol: "clipper", en_prueba: true, responsable_id: null, cliente_id: ID_HUGO },
      { persona_id: NAVARRO.id, nombre: "Navarro", email: NAVARRO.email, rol: "director", en_prueba: true, responsable_id: null, cliente_id: ID_HUGO },
    ]);
  });

  it("no cuenta las membresías borradas", async () => {
    doble.tabla("membresia").get(`m-${MATEO.id}-${ID_HUGO}`)!.eliminado_en = "2026-12-15T00:00:00Z";
    expect((await listarEquipo(token(NAVARRO.id), ID_HUGO)).map((p) => p.persona_id)).toEqual([NAVARRO.id]);
  });

  it("sin cliente (Todos los clientes) da todas las membresías que deja ver el central y los superadmin", async () => {
    const lista = await listarEquipo(token(FERNANDO.id), null);
    expect(lista.map((p) => `${p.nombre}:${p.rol}`)).toEqual(["ana:clipper", "fernando:superadmin", "mateo:clipper", "Navarro:director"]);
  });
});

describe("invitarPersona (la app respeta quienPuedeInvitar antes de llamar al central)", () => {
  it("navarro (director) invita a un clipper: llama a invitar del central", async () => {
    await invitarPersona(token(NAVARRO.id), { email: " Nuevo@Prueba.local ", rol: "clipper", cliente_id: ID_HUGO });
    expect(rpcs).toEqual([{ nombre: "invitar", args: { email: "nuevo@prueba.local", cliente: ID_HUGO, rol: "clipper" } }]);
  });

  it("navarro no puede invitar a un admin: 403 sin_permiso y no llega al central", async () => {
    const e = await invitarPersona(token(NAVARRO.id), { email: "x@prueba.local", rol: "admin", cliente_id: ID_HUGO }).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorApiLocal);
    expect((e as ErrorApiLocal).codigo).toBe("sin_permiso");
    expect((e as ErrorApiLocal).estado).toBe(403);
    expect(rpcs).toEqual([]);
  });

  it("mateo (clipper) no invita a nadie; tampoco en un cliente ajeno", async () => {
    for (const [quien, cliente] of [[MATEO.id, ID_HUGO], [NAVARRO.id, ID_CRIS]] as const) {
      const e = await invitarPersona(token(quien), { email: "x@prueba.local", rol: "clipper", cliente_id: cliente }).catch((x) => x);
      expect((e as ErrorApiLocal).codigo).toBe("sin_permiso");
    }
    expect(rpcs).toEqual([]);
  });

  it("email mal escrito o rol desconocido: 400 datos_invalidos", async () => {
    const a = await invitarPersona(token(NAVARRO.id), { email: "no-es-email", rol: "clipper", cliente_id: ID_HUGO }).catch((x) => x);
    expect((a as ErrorApiLocal).codigo).toBe("datos_invalidos");
    const b = await invitarPersona(token(FERNANDO.id), { email: "x@prueba.local", rol: "superadmin", cliente_id: ID_HUGO }).catch((x) => x);
    expect((b as ErrorApiLocal).codigo).toBe("datos_invalidos");
  });
});

describe("errorDeRpc", () => {
  it("42501 → 403 sin_permiso; 22023 → 400; P0002 → 404; sin código (red) → 503 sin_conexion", () => {
    expect(errorDeRpc({ code: "42501", message: "x" })).toMatchObject({ codigo: "sin_permiso", estado: 403 });
    expect(errorDeRpc({ code: "22023", message: "x" })).toMatchObject({ codigo: "datos_invalidos", estado: 400 });
    expect(errorDeRpc({ code: "P0002", message: "x" })).toMatchObject({ codigo: "no_existe", estado: 404 });
    expect(errorDeRpc({ code: "", message: "fetch failed" })).toMatchObject({ codigo: "sin_conexion", estado: 503 });
  });
});

describe("opcionesSelectorCliente (V2-FR-013, pintar() de la maqueta)", () => {
  const dos: ClienteMio[] = [
    { id: ID_CRIS, nombre: "Fernando Ortiz", rol: "admin" },
    { id: ID_HUGO, nombre: "Hugo · Digital Guidance", rol: "admin" },
  ];
  it("«Todos los clientes» solo para superadmin y admin", () => {
    expect(opcionesSelectorCliente("superadmin", dos)?.[0]).toEqual({ id: "todos", nombre: null });
    expect(opcionesSelectorCliente("admin", dos)?.[0]).toEqual({ id: "todos", nombre: null });
    expect(opcionesSelectorCliente("director", dos)?.map((o) => o.id)).toEqual([ID_CRIS, ID_HUGO]);
    expect(opcionesSelectorCliente("clipper", dos)?.map((o) => o.id)).toEqual([ID_CRIS, ID_HUGO]);
  });
  it("admin de clippers y usuario no tienen selector", () => {
    expect(opcionesSelectorCliente("admin_clippers", dos)).toBeNull();
    expect(opcionesSelectorCliente("usuario", dos)).toBeNull();
    expect(opcionesSelectorCliente(null, dos)).toBeNull();
  });
});

describe("resumenClientes", () => {
  it("cada cliente con su director, cuentas y clippers", async () => {
    doble.poner("cuenta_social", { id: "c1", cliente_id: ID_HUGO, red: "instagram", usuario: "a" });
    doble.poner("cuenta_social", { id: "c2", cliente_id: ID_HUGO, red: "tiktok", usuario: "b" });
    const r = await resumenClientes(token(FERNANDO.id));
    expect(r).toEqual([
      { id: ID_CRIS, nombre: "Fernando Ortiz", directores: [], cuentas: 0, clippers: 1 },
      { id: ID_HUGO, nombre: "Hugo · Digital Guidance", directores: ["Navarro"], cuentas: 2, clippers: 1 },
    ]);
  });
});
