// FR-016 (diseño 2026-12-14-fr040-fr016 §2): de qué guion salió un bruto. Migración 0019 (bruto.guion_id) y
// POST /api/brutos con `guion_id?` (archivo, carpeta y enlace). El teleprompter no crea brutos: solo lleva a subirlo.
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { prepararApp, peticion, cookieDe, CARPETA_MIGRACIONES } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as brutos from "@/app/api/brutos/route";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { guardarBruto } from "@/lib/brutos";
import { colaDeLaApp } from "@/lib/trabajos";
import type Database from "better-sqlite3";

const T = "2026-12-01T00:00:00Z";
let db: Database.Database;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let carpeta: string;
let mp4: string;

beforeAll(() => {
  carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-bruto-guion-"));
  mp4 = path.join(carpeta, "grabacion.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=108x192:rate=10", "-t", "1", "-c:v", "libx264", "-pix_fmt", "yuv420p", mp4]);
  fs.copyFileSync(mp4, path.join(carpeta, "otra.mp4"));
});

beforeEach(async () => {
  ({ db } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = {
    marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id,
    persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id,
  };
});

function guion(id: string, opciones: { marca_id?: string; borrado?: boolean } = {}) {
  db.prepare("INSERT INTO guion (id, marca_id, persona_id, tema, texto, creado_en, actualizado_en, eliminado_en) VALUES (?, ?, ?, 'Tema', 'Texto', ?, ?, ?)").run(
    id,
    opciones.marca_id ?? ids.marca_id,
    ids.persona_id,
    T,
    T,
    opciones.borrado ? T : null,
  );
  return id;
}
function otraMarca() {
  db.prepare("INSERT INTO marca (id, nombre, creado_en, actualizado_en) VALUES ('M-OTRA', 'Otra', ?, ?)").run(T, T);
  return "M-OTRA";
}
const subir = (cuerpo: unknown) => brutos.POST(peticion("POST", "/api/brutos", { cookie, cuerpo }));
const cuantos = () => (db.prepare("SELECT count(*) AS n FROM bruto").get() as { n: number }).n;

describe("migración 0019 (bruto.guion_id)", () => {
  it("añade guion_id vacío a lo ya subido sin perder filas", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-0019-"));
    for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < "0019")) fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(dir, f));
    const base = abrirBase(":memory:");
    aplicarMigraciones(base, dir);
    const c = crearCuenta(base, "ana@ejemplo.com", "contrasena-larga");
    base.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, ruta, nombre, creado_en, actualizado_en) VALUES ('B1', ?, ?, 'archivo', 'brutos/B1/original.mp4', 'a.mp4', ?, ?)").run(c.marca.id, c.persona.id, T, T);
    const antes = base.prepare("SELECT * FROM bruto").all();
    expect(aplicarMigraciones(base, CARPETA_MIGRACIONES).some((n) => n.startsWith("0019_"))).toBe(true);
    const col = (base.pragma("table_info(bruto)") as { name: string; notnull: number }[]).find((x) => x.name === "guion_id");
    expect(col?.notnull).toBe(0);
    expect((base.prepare("SELECT * FROM bruto").all() as Record<string, unknown>[]).map(({ guion_id, ...resto }) => (expect(guion_id).toBeNull(), resto))).toEqual(antes);
    expect(base.pragma("foreign_key_check")).toEqual([]);
  });
});

describe("POST /api/brutos con guion_id (FR-016)", () => {
  it("con un guion de la marca, el bruto lo guarda y lo devuelve; GET también", async () => {
    const g = guion("G1");
    const r = await subir({ archivo: mp4, guion_id: g });
    expect(r.status, await r.clone().text()).toBe(201);
    const b = (await r.json()).bruto;
    expect(b.guion_id).toBe(g);
    expect(db.prepare("SELECT guion_id FROM bruto WHERE id = ?").get(b.id)).toEqual({ guion_id: g });
    const lista = (await (await brutos.GET(peticion("GET", "/api/brutos", { cookie }))).json()).brutos;
    expect(lista.map((x: { guion_id: string | null }) => x.guion_id)).toEqual([g]);
  });

  it("sin guion_id (o con null) el bruto queda sin guion, como hasta ahora", async () => {
    expect((await (await subir({ archivo: mp4 })).json()).bruto.guion_id).toBeNull();
    expect((await (await subir({ archivo: mp4, guion_id: null })).json()).bruto.guion_id).toBeNull();
  });

  it("una carpeta con guion_id: todos sus vídeos salen de ese guion", async () => {
    const g = guion("G1");
    const r = await subir({ carpeta, guion_id: g });
    expect(r.status).toBe(201);
    const { brutos: lista } = await r.json();
    expect(lista).toHaveLength(2);
    expect(lista.every((b: { guion_id: string }) => b.guion_id === g)).toBe(true);
  });

  it.each([
    ["un texto que no es id de ningún guion", () => "NO-EXISTE"],
    ["un guion borrado", () => guion("G-BORRADO", { borrado: true })],
    ["un guion de otra marca", () => guion("G-OTRA", { marca_id: otraMarca() })],
    ["algo que no es texto", () => 42],
    ["un texto vacío", () => "  "],
  ])("rechaza %s con 400 datos_invalidos (campo guion_id) y no guarda nada", async (_que, valor) => {
    const r = await subir({ archivo: mp4, guion_id: valor() });
    expect(r.status).toBe(400);
    const e = (await r.json()).error;
    expect(e).toMatchObject({ codigo: "datos_invalidos", campo: "guion_id" });
    expect(e.mensaje_en).toEqual(expect.any(String));
    expect(cuantos()).toBe(0);
  });

  it("con { url }: el guion va en el dominio del trabajo de descarga; uno que no vale, 400 sin encolar", async () => {
    const g = guion("G1");
    const r = await subir({ url: "http://127.0.0.1:9/reel/GUION/", guion_id: g });
    expect(r.status).toBe(202);
    const { trabajo_id } = await r.json();
    const entrada = JSON.parse((db.prepare("SELECT entrada_json FROM trabajo WHERE id = ?").get(trabajo_id) as { entrada_json: string }).entrada_json);
    expect(entrada.dominio).toMatchObject({ url: "http://127.0.0.1:9/reel/GUION/", guion_id: g });
    await colaDeLaApp(db).esperarVacia();

    const mal = await subir({ url: "http://127.0.0.1:9/reel/MAL/", guion_id: "NO-EXISTE" });
    expect(mal.status).toBe(400);
    expect((await mal.json()).error.campo).toBe("guion_id");
    expect((db.prepare("SELECT count(*) AS n FROM trabajo").get() as { n: number }).n).toBe(1);
  });

  it("al guardar lo descargado: con el guion vivo lo apunta; si se borró entretanto, el bruto entra sin guion", async () => {
    const g = guion("G1");
    const vivo = await guardarBruto(db, ids, mp4, false, { origen: "url", url: "https://ejemplo.com/v", guion_id: g });
    expect(vivo.guion_id).toBe(g);
    db.prepare("UPDATE guion SET eliminado_en = ? WHERE id = ?").run(T, g);
    const tarde = await guardarBruto(db, ids, mp4, false, { origen: "url", url: "https://ejemplo.com/v", guion_id: g });
    expect(tarde.guion_id).toBeNull();
  });
});

describe("GET /api/brutos con el tema del guion (FR-016, tarjeta del bruto)", () => {
  it("cada bruto trae guion_tema: el tema de su guion vivo; null sin guion o si el guion se borró", async () => {
    const g = guion("G1");
    const conGuion = (await (await subir({ archivo: mp4, guion_id: g })).json()).bruto;
    expect(conGuion.guion_tema).toBe("Tema");
    await subir({ archivo: mp4 });
    const leer = async () => (await (await brutos.GET(peticion("GET", "/api/brutos", { cookie }))).json()).brutos as { guion_id: string | null; guion_tema: string | null }[];
    expect((await leer()).map((b) => [b.guion_id, b.guion_tema])).toEqual([[null, null], [g, "Tema"]]);
    db.prepare("UPDATE guion SET eliminado_en = ? WHERE id = ?").run(T, g);
    expect((await leer()).map((b) => [b.guion_id, b.guion_tema])).toEqual([[null, null], [g, null]]);
  });
});
