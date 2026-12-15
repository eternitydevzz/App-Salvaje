// B7 (oleada 2): un clipper publica directo solo «tras el check» también por los caminos que no traen la sesión de la
// persona: una clave de CLI en modo central (POST /api/publicaciones y su vista previa). En modo local, como la v1.
// Central de mentira (DobleCentral); Zernio simulado (MCLIPS_SIMULAR=1).
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type Database from "better-sqlite3";
import type { SupabaseClient } from "@supabase/supabase-js";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import { DobleCentral, MATEO, ANA, ID_HUGO, activarModoCentral, desactivarModoCentral } from "../doble-central";
import { crearCuenta, crearVersion, entrarComo, type Ids } from "../central-fixtura";
import { fijarFabricaCentral } from "@/lib/central/cliente";
import { crearClaveCli } from "@/lib/claves-cli";
import { olvidarTokens } from "@/lib/confirmacion";
import { reiniciarLimites } from "@/lib/limite";
import { marcaActual } from "@/lib/api";
import * as sesion from "@/app/api/sesion/route";
import * as previa from "@/app/api/publicaciones/vista-previa/route";
import * as publicarRuta from "@/app/api/publicaciones/route";

let db: Database.Database;
let datos: string;

function conClave(ruta: string, clave: string, cuerpo: unknown): Request {
  return new Request(`http://127.0.0.1:4317${ruta}`, {
    method: "POST",
    headers: { authorization: `Bearer ${clave}`, "x-mclips-quien": "claude_cli", "content-type": "application/json" },
    body: JSON.stringify(cuerpo),
  });
}

/** Vista previa y confirmar con la clave: devuelve los dos estados y el código de error si lo hay. */
async function publicarConClave(clave: string, cuerpo: Record<string, unknown>): Promise<{ previa: number; codigo?: string; publicar?: number }> {
  const r = await previa.POST(conClave("/api/publicaciones/vista-previa", clave, cuerpo));
  const j = await r.json();
  if (r.status !== 200) return { previa: r.status, codigo: j.error?.codigo };
  const c = await publicarRuta.POST(conClave("/api/publicaciones", clave, { confirmar: true, token_confirmacion: j.token_confirmacion }));
  return { previa: r.status, publicar: c.status, codigo: c.status === 201 ? undefined : (await c.json()).error?.codigo };
}

beforeEach(() => {
  ({ db, datos } = prepararApp());
  process.env.MCLIPS_SIMULAR = "1";
  olvidarTokens();
  reiniciarLimites();
});

describe("clave de CLI en modo central", () => {
  let doble: DobleCentral;
  let ids: Ids;
  let cuenta: string;

  beforeEach(async () => {
    activarModoCentral();
    doble = new DobleCentral();
    // El doble común no sabe de publicaciones_de_cuenta: aquí responde vacío (o cae con el resto si `caido`).
    fijarFabricaCentral((t) => {
      const c = doble.clienteCon(t);
      const rpc = c.rpc.bind(c);
      return {
        ...c,
        from: c.from,
        auth: c.auth,
        rpc: async (nombre: string, args?: Record<string, unknown>) => {
          if (nombre !== "publicaciones_de_cuenta") return rpc(nombre as never, args as never);
          if (doble.caido) return { data: null, error: { message: "TypeError: fetch failed", code: "" } };
          return { data: [], error: null };
        },
      } as unknown as SupabaseClient;
    });
    doble.usuario(MATEO);
    doble.usuario(ANA);
    doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
    doble.membresia(MATEO.id, ID_HUGO, "clipper"); // en_prueba: true
    doble.membresia(ANA.id, ID_HUGO, "director");
    ids = { marca_id: ID_HUGO, persona_id: MATEO.id };
    await entrarComo(MATEO); // la sesión de MATEO en este equipo (rol del cliente activo)
    cuenta = crearCuenta(db, ids, "hugoestudiooficial");
  });

  afterEach(() => {
    fijarFabricaCentral(null);
    desactivarModoCentral();
  });

  const pedido = () => ({ version_id: crearVersion(db, datos, ids).version, cuenta_social_id: cuenta, tipo: "trial" });

  it("la clave de un clipper en prueba no publica directo: 403 en_prueba en la vista previa y en el confirmar", async () => {
    const { clave } = crearClaveCli(db, ids, "Claude de Mateo");
    expect(await publicarConClave(clave, pedido())).toEqual({ previa: 403, codigo: "en_prueba" });
    const c = await publicarRuta.POST(conClave("/api/publicaciones", clave, { confirmar: true, token_confirmacion: "conf_x" }));
    expect(c.status).toBe(403);
    expect((await c.json()).error.codigo).toBe("en_prueba");
  });

  it("con el check (en el central), la misma clave publica", async () => {
    const { clave } = crearClaveCli(db, ids, "Claude de Mateo");
    doble.tabla("membresia").get(`m-${MATEO.id}-${ID_HUGO}`)!.en_prueba = false;
    expect(await publicarConClave(clave, pedido())).toEqual({ previa: 200, publicar: 201 });
  });

  it("con el central caído vale el en_prueba guardado en la sesión de esa persona", async () => {
    const { clave } = crearClaveCli(db, ids, "Claude de Mateo");
    doble.caido = true;
    db.prepare("UPDATE sesion_central SET en_prueba = 1 WHERE persona_id = ?").run(MATEO.id);
    expect(await publicarConClave(clave, pedido())).toEqual({ previa: 403, codigo: "en_prueba" });
    db.prepare("UPDATE sesion_central SET en_prueba = 0 WHERE persona_id = ?").run(MATEO.id);
    expect((await publicarConClave(clave, pedido())).previa).toBe(200);
  });

  it("con el central caído y nada guardado: 503 (no publica a ciegas)", async () => {
    const { clave } = crearClaveCli(db, ids, "Claude de Mateo");
    doble.caido = true;
    db.prepare("UPDATE sesion_central SET en_prueba = NULL WHERE persona_id = ?").run(MATEO.id);
    expect(await publicarConClave(clave, pedido())).toEqual({ previa: 503, codigo: "sin_conexion" });
  });

  it("la sesión más reciente es de otra persona: no se usa su token; vale lo guardado de la persona de la clave", async () => {
    const { clave } = crearClaveCli(db, ids, "Claude de Mateo");
    doble.tabla("membresia").get(`m-${MATEO.id}-${ID_HUGO}`)!.en_prueba = false; // el central ya le dio el check…
    await entrarComo(ANA); // …pero la última sesión es de ANA, y lo guardado de MATEO dice «en prueba»
    db.prepare("UPDATE sesion_central SET en_prueba = 1, actualizado_en = '2026-01-01T00:00:00.000Z' WHERE persona_id = ?").run(MATEO.id);
    expect(await publicarConClave(clave, pedido())).toEqual({ previa: 403, codigo: "en_prueba" });
  });

  it("la clave de una persona sin rol conocido en ese cliente (sin sesión aquí): 403 sin_permiso", async () => {
    const ahora = new Date().toISOString();
    db.prepare("INSERT INTO persona (id, email, hash_contrasena, hash_recuperacion, creado_en, actualizado_en) VALUES ('persona-sin-sesion', 'x@ejemplo.com', 'central', 'central', ?, ?)").run(ahora, ahora);
    const { clave } = crearClaveCli(db, { marca_id: ID_HUGO, persona_id: "persona-sin-sesion" }, "Clave huérfana");
    expect(await publicarConClave(clave, pedido())).toEqual({ previa: 403, codigo: "sin_permiso" });
  });

  it("la clave de un director publica aunque su membresía diga en_prueba", async () => {
    await entrarComo(ANA);
    const { clave } = crearClaveCli(db, { marca_id: ID_HUGO, persona_id: ANA.id }, "Claude de Ana");
    expect(await publicarConClave(clave, pedido())).toEqual({ previa: 200, publicar: 201 });
  });
});

describe("modo local (v1): la clave de CLI publica como siempre", () => {
  it("vista previa y confirmar con la clave: 200 y 201", async () => {
    const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
    expect(cookieDe(r)).toMatch(/=/);
    const persona = (db.prepare("SELECT id FROM persona LIMIT 1").get() as { id: string }).id;
    const local: Ids = { marca_id: marcaActual(db)!, persona_id: persona };
    const cuenta = crearCuenta(db, local, "local_ig");
    const { clave } = crearClaveCli(db, local, "Claude Code");
    const cuerpo = { version_id: crearVersion(db, datos, local).version, cuenta_social_id: cuenta, tipo: "trial" };
    expect(await publicarConClave(clave, cuerpo)).toEqual({ previa: 200, publicar: 201 });
  });
});
