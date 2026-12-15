// Regla 31 (FR-030): umbral de «pegando» configurable. Migración 0004, PUT /api/marca { umbral_pegando } y GET /api/ganadores.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { prepararApp, peticion, cookieDe, CARPETA_MIGRACIONES } from "../ayuda";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import * as sesion from "@/app/api/sesion/route";
import * as marca from "@/app/api/marca/route";
import * as ganadores from "@/app/api/ganadores/route";
import { nuevoId } from "@/lib/ulid";

const MIGRACION = "0004_umbral_pegando.sql";

describe("migración 0004 · marca.umbral_pegando", () => {
  it("en una base nueva la columna existe y una marca nueva sale con 10.000", () => {
    const db = abrirBase(":memory:");
    aplicarMigraciones(db, CARPETA_MIGRACIONES);
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    expect((db.prepare("SELECT umbral_pegando FROM marca WHERE id = ?").get(c.marca.id) as { umbral_pegando: number }).umbral_pegando).toBe(10_000);
    expect(db.prepare("SELECT 1 FROM migracion WHERE nombre = ?").get(MIGRACION)).toBeTruthy();
  });

  it("en una base con datos (antes de 0004) conserva la marca y le pone 10.000", () => {
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-mig4-"));
    for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^000[123]_/.test(f))) fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(carpeta, f));
    const db = abrirBase(":memory:");
    aplicarMigraciones(db, carpeta);
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    db.prepare("UPDATE marca SET nombre = 'Maestria', tope_creditos_mes = 50 WHERE id = ?").run(c.marca.id);
    fs.copyFileSync(path.join(CARPETA_MIGRACIONES, MIGRACION), path.join(carpeta, MIGRACION));
    expect(aplicarMigraciones(db, carpeta)).toEqual([MIGRACION]);
    expect(db.prepare("SELECT nombre, tope_creditos_mes, umbral_pegando FROM marca WHERE id = ?").get(c.marca.id)).toEqual({ nombre: "Maestria", tope_creditos_mes: 50, umbral_pegando: 10_000 });
  });
});

describe("PUT /api/marca { umbral_pegando } y GET /api/ganadores", () => {
  let db: Database.Database;
  let cookie: string;
  let ids: { marca_id: string; persona_id: string };

  beforeEach(async () => {
    ({ db } = prepararApp());
    cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
    ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  });

  const poner = (valor: unknown) => marca.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { umbral_pegando: valor } }));
  const actual = () => (db.prepare("SELECT umbral_pegando FROM marca").get() as { umbral_pegando: number }).umbral_pegando;

  it("GET /api/marca lo devuelve (10.000 por defecto)", async () => {
    expect((await (await marca.GET(peticion("GET", "/api/marca", { cookie }))).json()).umbral_pegando).toBe(10_000);
  });

  it("acepta los límites (100 y 10.000.000), lo devuelve y queda en actividad como marca.guardar", async () => {
    const r = await poner(100);
    expect(r.status).toBe(200);
    expect((await r.json()).umbral_pegando).toBe(100);
    expect(actual()).toBe(100);
    expect((await (await poner(10_000_000)).json()).umbral_pegando).toBe(10_000_000);
    expect(actual()).toBe(10_000_000);
    expect((db.prepare("SELECT COUNT(*) n FROM actividad WHERE tipo = 'marca.guardar'").get() as { n: number }).n).toBe(2);
  });

  it("fuera del rango, decimal, texto o null: 400 datos_invalidos sin guardar nada (ni el resto de campos)", async () => {
    await poner(5000);
    for (const malo of [99, 10_000_001, 1500.5, "5000", null, true, -1, 0]) {
      const r = await poner(malo);
      expect(r.status, JSON.stringify(malo)).toBe(400);
      expect((await r.json()).error.codigo).toBe("datos_invalidos");
    }
    const mixto = await marca.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { nombre: "Otro nombre", umbral_pegando: 50 } }));
    expect(mixto.status).toBe(400);
    expect(actual()).toBe(5000);
    expect((db.prepare("SELECT nombre FROM marca").get() as { nombre: string }).nombre).not.toBe("Otro nombre");
  });

  it("GET /api/ganadores usa el umbral de la marca para «pegando» y lo devuelve", async () => {
    const cuenta = nuevoId();
    db.prepare("INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, zernio_cuenta_id, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', 'x', 'Z1', 'a', 'a')").run(cuenta, ids.marca_id, ids.persona_id);
    const hace = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString().replace(/\.\d+Z$/, "Z");
    const t = "2026-12-01T00:00:00Z";
    const bruto = nuevoId(), clip = nuevoId(), v = nuevoId(), p = nuevoId();
    db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(bruto, ids.marca_id, ids.persona_id, t, t);
    db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 30, ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, t, t);
    db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, huella_dhash, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'vertical_completo', '[\"aa\"]', 1, ?, ?)").run(v, ids.marca_id, ids.persona_id, clip, t, t);
    db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, zernio_post_id, publicada_en, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'trial', 'publicada', 'Z', ?, ?, ?)").run(p, ids.marca_id, ids.persona_id, v, cuenta, hace(20), t, t);
    db.prepare("INSERT INTO metrica (id, marca_id, persona_id, publicacion_id, leida_en, vistas, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 6000, ?, ?)").run(nuevoId(), ids.marca_id, ids.persona_id, p, hace(10), t, t);

    const leer = async () => (await ganadores.GET(peticion("GET", "/api/ganadores", { cookie }))).json();
    const antes = await leer();
    expect(antes.umbral_pegando).toBe(10_000);
    expect(antes.pegando).toEqual([]); // 6.000 no pasa de 10.000
    await poner(5000);
    const despues = await leer();
    expect(despues.umbral_pegando).toBe(5000);
    expect(despues.pegando).toEqual([p]);
    await poner(6000); // «más de»: 6.000 exactos no cuentan
    expect((await leer()).pegando).toEqual([]);
  });
});
