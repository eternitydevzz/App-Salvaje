// F6 · /api/claves-cli en modo central: claves mc_live_ del central (V2-FR-050). Solo el superadmin; la clave se
// enseña una vez y la lista solo da mc_live_••••XXXX. Doble del central (nunca Supabase real); la barrera de verdad
// (crear_clave_mcp solo superadmin, el hash sin leer) la prueba central/pruebas/claves-mcp.test.ts.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import { DobleCentral, MATEO, FERNANDO, ID_HUGO, activarModoCentral, desactivarModoCentral } from "../doble-central";
import { fijarFabricaCentral } from "@/lib/central/cliente";
import * as sesion from "@/app/api/sesion/route";
import * as claves from "@/app/api/claves-cli/route";

let doble: DobleCentral;
let rpcs: { nombre: string; args: Record<string, unknown>; sub: string | null }[];
const CLAVE = "mc_live_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789Q7z2";

const subDe = (t: string | null) => (t ? (JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString("utf8")) as { sub: string }).sub : null);

beforeEach(() => {
  prepararApp();
  activarModoCentral();
  doble = new DobleCentral().instalar();
  doble.usuario(MATEO);
  doble.usuario(FERNANDO);
  doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
  doble.membresia(MATEO.id, ID_HUGO, "clipper");
  rpcs = [];
  // El doble no conoce crear_clave_mcp ni revocar_clave_mcp: aquí hacen lo que el central (solo superadmin).
  fijarFabricaCentral((t) => {
    const c = doble.clienteCon(t);
    const rpc = async (nombre: string, args: Record<string, unknown> = {}) => {
      const sub = subDe(t);
      rpcs.push({ nombre, args, sub });
      if (nombre !== "crear_clave_mcp" && nombre !== "revocar_clave_mcp") return c.rpc(nombre as never, args as never);
      if (sub !== FERNANDO.id) return { data: null, error: { message: "Solo el superadmin", code: "42501" } };
      if (nombre === "revocar_clave_mcp") {
        const f = doble.tabla("clave_mcp").get(args.id as string);
        if (!f) return { data: null, error: { message: "No existe", code: "P0002" } };
        f.revocada_en = "2026-12-15T10:00:00Z";
        return { data: null, error: null };
      }
      doble.poner("clave_mcp", {
        id: `K${doble.filas("clave_mcp").length + 1}`,
        persona_id: args.persona,
        nombre: args.nombre,
        hash: "f".repeat(64),
        final: CLAVE.slice(-4),
        permisos: args.permisos,
        caduca_en: args.dias ? new Date(Date.now() + (args.dias as number) * 86_400_000).toISOString() : null,
        revocada_en: null,
        ultimo_uso: null,
        creado_en: "2026-12-15T09:00:00Z",
      });
      return { data: CLAVE, error: null };
    };
    return { ...c, rpc } as unknown as SupabaseClient;
  });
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

const crear = (cookie: string, cuerpo: Record<string, unknown>) => claves.POST(peticion("POST", "/api/claves-cli", { cookie, cuerpo }));

describe("/api/claves-cli en modo central (superadmin)", () => {
  it("POST crea la clave en el central con persona, permisos y caducidad, y la enseña una vez", async () => {
    const cookie = await entrar(FERNANDO);
    const r = await crear(cookie, { nombre: "Claude de Mateo", persona_id: MATEO.id, permisos: ["leer_metricas", "publicar"], dias: 30 });
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ clave: CLAVE, nombre: "Claude de Mateo" });
    expect(rpcs.find((x) => x.nombre === "crear_clave_mcp")).toMatchObject({
      args: { persona: MATEO.id, nombre: "Claude de Mateo", permisos: ["leer_metricas", "publicar"], dias: 30 },
      sub: FERNANDO.id,
    });
  });

  it("GET da la lista con mc_live_••••XXXX, de quién es y su estado; nunca la clave ni el hash", async () => {
    const cookie = await entrar(FERNANDO);
    await crear(cookie, { nombre: "Solo lectura", persona_id: MATEO.id, permisos: ["leer_metricas"], dias: null });
    const r = await claves.GET(peticion("GET", "/api/claves-cli", { cookie }));
    expect(r.status).toBe(200);
    const texto = await r.text();
    expect(texto).not.toContain(CLAVE);
    expect(texto).not.toContain("f".repeat(64));
    const cuerpo = JSON.parse(texto);
    expect(cuerpo.modo).toBe("central");
    expect(cuerpo.puede_crear).toBe(true);
    expect(cuerpo.mcp_url).toBe("http://127.0.0.1:54321/functions/v1/mcp");
    expect(cuerpo.claves).toEqual([
      {
        id: "K1",
        nombre: "Solo lectura",
        persona_id: MATEO.id,
        persona: "mateo",
        permisos: ["leer_metricas"],
        mascara: "mc_live_••••Q7z2",
        estado: "activa",
        caduca_en: null,
        ultimo_uso: null,
        creado_en: "2026-12-15T09:00:00Z",
      },
    ]);
    expect(cuerpo.personas).toEqual(expect.arrayContaining([{ id: MATEO.id, nombre: "mateo", email: MATEO.email }]));
  });

  it("caducada y revocada salen con su estado", async () => {
    const cookie = await entrar(FERNANDO);
    await crear(cookie, { nombre: "Una", persona_id: MATEO.id, permisos: ["ver_logs"], dias: 30 });
    await crear(cookie, { nombre: "Dos", persona_id: MATEO.id, permisos: ["ver_logs"], dias: 90 });
    doble.tabla("clave_mcp").get("K1")!.caduca_en = "2026-01-01T00:00:00Z";
    expect((await claves.DELETE(peticion("DELETE", "/api/claves-cli?id=K2", { cookie }))).status).toBe(200);
    expect(rpcs.find((x) => x.nombre === "revocar_clave_mcp")?.args).toEqual({ id: "K2" });
    const lista = (await (await claves.GET(peticion("GET", "/api/claves-cli", { cookie }))).json()).claves as { id: string; estado: string }[];
    expect(Object.fromEntries(lista.map((c) => [c.id, c.estado]))).toEqual({ K1: "caducada", K2: "revocada" });
  });

  it("datos malos: sin nombre, sin persona, permiso desconocido o caducidad que no es 30, 90 o nunca → 400 sin llamar al central", async () => {
    const cookie = await entrar(FERNANDO);
    for (const cuerpo of [
      { nombre: " ", persona_id: MATEO.id, permisos: ["ver_logs"], dias: 30 },
      { nombre: "x", persona_id: "", permisos: ["ver_logs"], dias: 30 },
      { nombre: "x", persona_id: MATEO.id, permisos: ["borrar_todo"], dias: 30 },
      { nombre: "x", persona_id: MATEO.id, permisos: [], dias: 30 },
      { nombre: "x", persona_id: MATEO.id, permisos: ["ver_logs"], dias: 45 },
    ]) {
      expect((await crear(cookie, cuerpo)).status).toBe(400);
    }
    expect(rpcs.filter((x) => x.nombre === "crear_clave_mcp")).toHaveLength(0);
  });

  it("DELETE de una clave que no existe → 404", async () => {
    const cookie = await entrar(FERNANDO);
    expect((await claves.DELETE(peticion("DELETE", "/api/claves-cli?id=NADA", { cookie }))).status).toBe(404);
  });
});

describe("/api/claves-cli en modo central (no superadmin)", () => {
  it("un clipper no puede crear (403) y su GET dice puede_crear: false", async () => {
    const cookie = await entrar(MATEO);
    const g = await (await claves.GET(peticion("GET", "/api/claves-cli", { cookie }))).json();
    expect(g).toMatchObject({ modo: "central", puede_crear: false, claves: [] });
    const r = await crear(cookie, { nombre: "Mía", persona_id: MATEO.id, permisos: ["ver_logs"], dias: 30 });
    expect(r.status).toBe(403);
    expect(rpcs.filter((x) => x.nombre === "crear_clave_mcp")).toHaveLength(0);
  });

});
