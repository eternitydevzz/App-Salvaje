// B6 · paso de una instalación v1 al central (V2-FR-005): la marca sube como cliente (mismo id) con sus cuentas,
// publicaciones y métricas, por la bandeja de B4. Solo superadmin; repetirla no duplica. Doble del central.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type Database from "better-sqlite3";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import { DobleCentral, MATEO, FERNANDO, ID_HUGO, activarModoCentral, desactivarModoCentral } from "../doble-central";
import { crearCuenta, crearVersion, entrarComo, type Ids } from "../central-fixtura";
import { migrarV1 } from "@/lib/central/migrar-v1";
import { tokenCentralDe } from "@/lib/central/sesion-central";
import * as sesion from "@/app/api/sesion/route";
import * as migrar from "@/app/api/central/migrar/route";
import { nuevoId } from "@/lib/ulid";

let db: Database.Database;
let datos: string;
let doble: DobleCentral;
let v1: Ids;

/** Base v1 de prueba: 1 marca, 2 cuentas, 3 publicaciones y 6 métricas, creada en modo local. */
async function baseV1(): Promise<void> {
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "dueno@ejemplo.com", contrasena: "contrasena-larga" } }));
  expect(r.status).toBe(201);
  void cookieDe(r);
  v1 = {
    marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id,
    persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id,
  };
  const cuentas = [crearCuenta(db, v1, "uno"), crearCuenta(db, v1, "dos")];
  for (let i = 0; i < 3; i++) {
    const { version } = crearVersion(db, datos, v1);
    const pub = nuevoId();
    const cuando = new Date(Date.now() - (i + 1) * 86400_000).toISOString();
    db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, zernio_post_id, publicada_en, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, 'publicada', ?, ?, ?, ?)").run(
      pub, v1.marca_id, v1.persona_id, version, cuentas[i % 2], i === 2 ? "normal" : "trial", `zp-${i}`, cuando, cuando, cuando,
    );
    for (let j = 0; j < 2; j++) {
      db.prepare("INSERT INTO metrica (id, marca_id, persona_id, publicacion_id, leida_en, vistas, likes, comentarios, compartidos, guardados, retencion, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, 1, 0, NULL, NULL, NULL, ?, ?)").run(
        nuevoId(), v1.marca_id, v1.persona_id, pub, cuando, 100 * (j + 1), cuando, cuando,
      );
    }
  }
}

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  await baseV1();
  activarModoCentral();
  doble = new DobleCentral().instalar();
  doble.usuario(FERNANDO);
  doble.usuario(MATEO);
  doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
  doble.membresia(MATEO.id, ID_HUGO, "clipper");
});

afterEach(() => {
  doble.quitar();
  desactivarModoCentral();
});

const cifras = () => ({
  cliente: doble.filas("cliente").filter((c) => c.id === v1.marca_id).length,
  cuentas: doble.filas("cuenta_social").length,
  publicaciones: doble.filas("publicacion").length,
  metricas: doble.filas("metrica").length,
});

describe("migrarV1", () => {
  it("sube 1 marca como cliente (mismo id), 2 cuentas, 3 publicaciones y 6 métricas", async () => {
    const { tokenLocal } = await entrarComo(FERNANDO);
    const r = await migrarV1(db, (await tokenCentralDe(tokenLocal))!);
    expect(r).toEqual({ cliente_id: v1.marca_id, cuentas: 2, publicaciones: 3, metricas: 6 });
    expect(cifras()).toEqual({ cliente: 1, cuentas: 2, publicaciones: 3, metricas: 6 });
    expect(doble.tabla("cliente").get(v1.marca_id)!.nombre).toBe("Maestria");
    // La persona v1 no existe en el central: las publicaciones quedan a nombre de quien migra (la RLS lo exige).
    expect(doble.filas("publicacion").every((p) => p.persona_id === FERNANDO.id && p.cliente_id === v1.marca_id)).toBe(true);
    expect(doble.filas("publicacion").map((p) => p.tipo).sort()).toEqual(["feed", "trial", "trial"]);
    expect(doble.filas("metrica").map((m) => m.vistas).sort()).toEqual([100, 100, 100, 200, 200, 200]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM bandeja_central").get()).toEqual({ n: 0 });
  });

  it("dos pasadas dejan las mismas cifras en el central (upsert por id)", async () => {
    const { tokenLocal } = await entrarComo(FERNANDO);
    const t = (await tokenCentralDe(tokenLocal))!;
    await migrarV1(db, t);
    const r2 = await migrarV1(db, t);
    expect(r2).toEqual({ cliente_id: v1.marca_id, cuentas: 2, publicaciones: 3, metricas: 6 });
    expect(cifras()).toEqual({ cliente: 1, cuentas: 2, publicaciones: 3, metricas: 6 });
  });

  it("con el central caído responde sin_conexion; la siguiente pasada sube todo sin duplicar", async () => {
    const { tokenLocal } = await entrarComo(FERNANDO);
    const t = (await tokenCentralDe(tokenLocal))!;
    doble.caido = true;
    await expect(migrarV1(db, t)).rejects.toMatchObject({ codigo: "sin_conexion" });
    doble.caido = false;
    await migrarV1(db, t);
    expect(cifras()).toEqual({ cliente: 1, cuentas: 2, publicaciones: 3, metricas: 6 });
  });

  it("un no superadmin → 403 sin_permiso y no sube nada", async () => {
    const { tokenLocal } = await entrarComo(MATEO);
    await expect(migrarV1(db, (await tokenCentralDe(tokenLocal))!)).rejects.toMatchObject({ codigo: "sin_permiso", estado: 403 });
    expect(cifras()).toEqual({ cliente: 0, cuentas: 0, publicaciones: 0, metricas: 0 });
  });
});

describe("POST /api/central/migrar", () => {
  it("superadmin → 200 con las cifras", async () => {
    const { cookie } = await entrarComo(FERNANDO);
    const r = await migrar.POST(peticion("POST", "/api/central/migrar", { cookie, cuerpo: {} }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ cliente_id: v1.marca_id, cuentas: 2, publicaciones: 3, metricas: 6 });
  });

  it("no superadmin → 403", async () => {
    const { cookie } = await entrarComo(MATEO);
    const r = await migrar.POST(peticion("POST", "/api/central/migrar", { cookie, cuerpo: {} }));
    expect(r.status).toBe(403);
    expect((await r.json()).error.codigo).toBe("sin_permiso");
  });

  it("una marca que no existe → 404", async () => {
    const { cookie } = await entrarComo(FERNANDO);
    const r = await migrar.POST(peticion("POST", "/api/central/migrar", { cookie, cuerpo: { marca_id: "01JNOEXISTE000000000000000" } }));
    expect(r.status).toBe(404);
  });
});
