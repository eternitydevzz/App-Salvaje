// POST /api/estilos/:id/transcribir (contrato, regla 29, P8): vuelve a encolar «transcribir» con la muestra si falta transcripcion.json.
// Sin Whisper: motor «transcribir» falso con el contrato común de verdad (MCLIPS_RAIZ), como en estilos-crear.test.ts.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as transcribir from "@/app/api/estilos/[id]/transcribir/route";
import { colaDeLaApp } from "@/lib/trabajos";
import type Database from "better-sqlite3";

vi.setConfig({ testTimeout: 90_000 }); // cola real con el kit falso: con el Mac cargado pasaba de 30 s

const MOTORES_REALES = path.resolve(__dirname, "../../../motores");
const TRANSCRIPCION = { idioma: "es", modelo: "prueba", duracion_s: 3, texto: "hola", segmentos: [], palabras: [{ texto: "hola", inicio: 0.2, fin: 0.6 }] };

let db: Database.Database;
let datos: string;
let cookie: string;
let raizFalsa: string;

beforeAll(() => {
  raizFalsa = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mclips-estilo-tr-")), "raiz");
  fs.mkdirSync(path.join(raizFalsa, "motores", "transcribir"), { recursive: true });
  fs.writeFileSync(
    path.join(raizFalsa, "motores", "transcribir", "ejecutar.py"),
    `import json, sys
sys.path.insert(0, ${JSON.stringify(MOTORES_REALES)})
from comun import motor
def trabajo(ctx):
    ctx.ruta_entrada("video")
    d = ctx.salida / "transcripcion.json"
    d.write_text(${JSON.stringify(JSON.stringify(TRANSCRIPCION))})
    ctx.anadir_archivo(d, "json")
sys.exit(motor.ejecutar("transcribir", trabajo))
`,
  );
});

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});
afterEach(() => delete process.env.MCLIPS_RAIZ);

const marca = () => (db.prepare("SELECT id FROM marca LIMIT 1").get() as { id: string }).id;
const persona = () => (db.prepare("SELECT id FROM persona LIMIT 1").get() as { id: string }).id;
const trabajos = () => (db.prepare("SELECT COUNT(*) n FROM trabajo").get() as { n: number }).n;

function estiloDePrueba(id: string, archivos: Record<string, string>, opciones: { marca_id?: string; borrado?: boolean } = {}): string {
  const dir = path.join(datos, "estilos", id);
  fs.mkdirSync(dir, { recursive: true });
  for (const [n, c] of Object.entries(archivos)) fs.writeFileSync(path.join(dir, n), c);
  db.prepare(
    "INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en, eliminado_en) VALUES (?, ?, ?, ?, ?, 'reelkit', 'borrador', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z', ?)",
  ).run(id, opciones.marca_id ?? marca(), persona(), `Estilo ${id}`, `estilos/${id}`, opciones.borrado ? "2026-12-02T00:00:00Z" : null);
  return dir;
}

const pedir = (id: string, conCookie = true) => transcribir.POST(peticion("POST", `/api/estilos/${id}/transcribir`, conCookie ? { cookie } : {}), params({ id }));

async function error(r: Response, estado: number, codigo: string) {
  expect(r.status, await r.clone().text()).toBe(estado);
  expect((await r.json()).error.codigo).toBe(codigo);
  expect(trabajos()).toBe(0);
}

describe("POST /api/estilos/:id/transcribir", () => {
  it("202: encola transcribir con la muestra (dominio estilo_id) y al terminar copia transcripcion.json; el estado no cambia", async () => {
    process.env.MCLIPS_RAIZ = raizFalsa;
    const dir = estiloDePrueba("E1", { "spec.json": "{}", "muestra.mp4": "x" });
    const r = await pedir("E1");
    expect(r.status, await r.clone().text()).toBe(202);
    const cuerpo = await r.json();
    expect(Object.keys(cuerpo)).toEqual(["trabajo_id"]);
    await colaDeLaApp(db).esperarVacia();
    const t = db.prepare("SELECT tipo, estado, entrada_json FROM trabajo WHERE id = ?").get(cuerpo.trabajo_id) as { tipo: string; estado: string; entrada_json: string };
    expect(t.tipo).toBe("transcribir");
    expect(t.estado).toBe("hecho");
    const entrada = JSON.parse(t.entrada_json);
    expect(entrada.dominio).toEqual({ estilo_id: "E1" });
    expect(entrada.entradas.video).toBe(path.join(dir, "muestra.mp4"));
    expect(JSON.parse(fs.readFileSync(path.join(dir, "transcripcion.json"), "utf8"))).toEqual(TRANSCRIPCION);
    expect((db.prepare("SELECT estado FROM estilo WHERE id = 'E1'").get() as { estado: string }).estado).toBe("borrador");
    expect(trabajos()).toBe(1); // no lanza la validación
  });

  it("404 si no existe, es de otra marca o está borrado", async () => {
    db.prepare("INSERT INTO marca (id, nombre, creado_en, actualizado_en) VALUES ('M-OTRA', 'Otra', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')").run();
    estiloDePrueba("E2", { "muestra.mp4": "x" }, { marca_id: "M-OTRA" });
    estiloDePrueba("E3", { "muestra.mp4": "x" }, { borrado: true });
    for (const id of ["NO-EXISTE", "E2", "E3"]) await error(await pedir(id), 404, "no_encontrado");
  });

  it("409 estilo_completo si ya tiene transcripcion.json y 409 estilo_incompleto si falta muestra.mp4", async () => {
    estiloDePrueba("E1", { "muestra.mp4": "x", "transcripcion.json": "{}" });
    estiloDePrueba("E2", { "spec.json": "{}" });
    await error(await pedir("E1"), 409, "estilo_completo");
    await error(await pedir("E2"), 409, "estilo_incompleto");
  });

  it("queda en actividad como estilo.transcribir", async () => {
    estiloDePrueba("E1", { "muestra.mp4": "x", "transcripcion.json": "{}" });
    await pedir("E1");
    const act = db.prepare("SELECT resultado FROM actividad WHERE tipo = 'estilo.transcribir'").all() as { resultado: string }[];
    expect(act.map((a) => a.resultado)).toEqual(["error 409"]);
  });

  it("401 sin sesión", async () => {
    estiloDePrueba("E1", { "muestra.mp4": "x" });
    await error(await pedir("E1", false), 401, "sin_sesion");
  });
});
