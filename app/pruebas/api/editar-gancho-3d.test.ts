// Objeto 3D del gancho al render (diseño 2026-12-14 gancho-3d): el paso de antes de reelkit hace el objeto (aquí, de la
// caché de Blender), lo deja junto al spec y lo apunta en hook.archivo/hook.origen.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as editar from "@/app/api/clips/[id]/editar/route";
import { colaDeLaApp } from "@/lib/trabajos";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
const T = "2026-12-01T00:00:00Z";
const antes = process.env.MCLIPS_BLENDER;
const simular = process.env.MCLIPS_SIMULAR;

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  delete process.env.MCLIPS_SIMULAR; // en simulación no se usa Blender
  process.env.MCLIPS_BLENDER = path.join(datos, "blender-de-prueba");
  fs.writeFileSync(process.env.MCLIPS_BLENDER, "");
  fs.mkdirSync(path.join(datos, "3d"), { recursive: true });
  fs.writeFileSync(path.join(datos, "3d", "monedas_1f7af5_16a34a_e5322d.webm"), "webm");
});
afterEach(() => {
  if (simular !== undefined) process.env.MCLIPS_SIMULAR = simular;
  if (antes === undefined) delete process.env.MCLIPS_BLENDER;
  else process.env.MCLIPS_BLENDER = antes;
});

describe("editar con un gancho que pide un objeto 3D", () => {
  it("el spec del trabajo lleva el vídeo del objeto junto a él", async () => {
    const ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
    const b = nuevoId();
    fs.mkdirSync(path.join(datos, "brutos", b), { recursive: true });
    fs.writeFileSync(path.join(datos, "brutos", b, "t.json"), JSON.stringify({ palabras: [{ texto: "Hola", inicio: 10.2, fin: 10.6 }] }));
    db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, ruta, duracion_s, transcripcion_ruta, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', NULL, 8, ?, ?, ?)").run(b, ids.marca_id, ids.persona_id, `brutos/${b}/t.json`, T, T);
    const clip = nuevoId(), estilo = nuevoId();
    db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 10, 16, 'clips/x.mp4', ?, ?)").run(clip, ids.marca_id, ids.persona_id, b, T, T);
    fs.mkdirSync(path.join(datos, "estilos", estilo), { recursive: true });
    fs.writeFileSync(path.join(datos, "estilos", estilo, "spec.json"), JSON.stringify({ cta: { keyword: "GUIA", label: "Comenta:" }, hook: { words: 3, objeto: "monedas" } }));
    db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, validado_en, creado_en, actualizado_en) VALUES (?, ?, ?, 'Copiado', ?, 'reelkit', 'validado', ?, ?, ?)").run(estilo, ids.marca_id, ids.persona_id, `estilos/${estilo}`, T, T, T);

    const r = await editar.POST(peticion("POST", `/api/clips/${clip}/editar`, { cookie, cuerpo: { estilo_id: estilo } }), params({ id: clip }));
    expect(r.status, await r.clone().text()).toBe(202);
    const { trabajo_id } = await r.json();
    await colaDeLaApp(db).esperarVacia();
    const entrada = JSON.parse((db.prepare("SELECT entrada_json FROM trabajo WHERE id = ?").get(trabajo_id) as { entrada_json: string }).entrada_json);
    const dir = path.dirname(entrada.entradas.spec);
    const spec = JSON.parse(fs.readFileSync(entrada.entradas.spec, "utf8"));
    expect(spec.hook).toEqual({ words: 3, objeto: "monedas", archivo: "assets/3d/obj3d_99.webm", origen: path.join(dir, "3d", "obj3d_99.webm") });
    expect(fs.readFileSync(path.join(dir, "3d", "obj3d_99.webm"), "utf8")).toBe("webm");
  }, 60_000);
});
