// Diseño 2026-12-14 graficos-animados §4: si el spec del estilo trae `graficos` (la gramática copiada del Reel), al
// editar cada clip Claude elige los gráficos con la transcripción de esa persona; la app los limpia y los pone en
// `graficos_clip` del spec de la edición. Si Claude falla, el reel sale sin gráficos (la edición sigue).
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as editar from "@/app/api/clips/[id]/editar/route";
import { colaDeLaApp } from "@/lib/trabajos";
import { fijarEjecutorIA } from "@/lib/ia";
import type { Ejecutor } from "@/integraciones/comun/ejecutor";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let llamadas: string[][];
const T = "2026-12-01T00:00:00Z";

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  llamadas = [];
});
afterEach(() => fijarEjecutorIA(null));

function claude(...respuestas: unknown[]) {
  const ejecutor: Ejecutor = async (_p, args) => {
    if (args.includes("--version")) return { codigo: 0, salida: "2.1.337 (Claude Code)" };
    if (args[0] === "auth") return { codigo: 0, salida: JSON.stringify({ loggedIn: true }) };
    llamadas.push(args);
    const r = respuestas[Math.min(llamadas.length - 1, respuestas.length - 1)];
    return { codigo: 0, salida: typeof r === "string" ? r : JSON.stringify(r) };
  };
  fijarEjecutorIA(ejecutor);
}

function preparar(spec: Record<string, unknown>, largo = 6): { clip: string; estilo: string } {
  const bruto = nuevoId(), clip = nuevoId(), estilo = nuevoId();
  const tr = `brutos/${bruto}/transcripcion.json`;
  fs.mkdirSync(path.join(datos, `brutos/${bruto}`), { recursive: true });
  const base = ["Aprender", "técnicas", "de", "venta", "cambia", "tu", "vida", "de", "verdad"];
  const n = Math.max(base.length, Math.floor((largo - 0.4) / 0.6));
  const palabras = Array.from({ length: n }, (_, i) => ({ texto: base[i % base.length], inicio: 10.2 + i * 0.6, fin: 10.6 + i * 0.6 }));
  fs.writeFileSync(path.join(datos, tr), JSON.stringify({ palabras }));
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, transcripcion_ruta, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?, ?)").run(bruto, ids.marca_id, ids.persona_id, tr, T, T);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 10, ?, 'clips/x.mp4', ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, 10 + largo, T, T);
  fs.mkdirSync(path.join(datos, "estilos", estilo), { recursive: true });
  fs.writeFileSync(path.join(datos, "estilos", estilo, "spec.json"), JSON.stringify({ cta: { keyword: "GUIA", label: "Comenta:" }, ...spec }));
  db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, validado_en, creado_en, actualizado_en) VALUES (?, ?, ?, 'Copiado', ?, 'reelkit', 'validado', ?, ?, ?)").run(
    estilo, ids.marca_id, ids.persona_id, `estilos/${estilo}`, T, T, T,
  );
  return { clip, estilo };
}

async function specDeLaEdicion(clip: string, estilo: string): Promise<Record<string, unknown>> {
  const r = await editar.POST(peticion("POST", `/api/clips/${clip}/editar`, { cookie, cuerpo: { estilo_id: estilo } }), params({ id: clip }));
  expect(r.status, await r.clone().text()).toBe(202);
  const { trabajo_id } = await r.json();
  await colaDeLaApp(db).esperarVacia(); // el render falla (no hay vídeo): solo importa el spec
  const entrada = JSON.parse((db.prepare("SELECT entrada_json FROM trabajo WHERE id = ?").get(trabajo_id) as { entrada_json: string }).entrada_json);
  return JSON.parse(fs.readFileSync(entrada.entradas.spec, "utf8"));
}

const GRAFICOS = { cada_s: 4, tipos: ["icono", "nota"] };

describe("editar con un estilo que trae gráficos", () => {
  it("Claude elige los del clip y quedan limpios en graficos_clip", async () => {
    claude({ graficos: [{ tipo: "nota", t: 1.5, dur: 3, titulo: "La clave", texto: "Aprender técnicas de venta", resalta: "técnicas" }, { tipo: "golpe", t: 4, dur: 1, palabra: "YA" }] });
    const { clip, estilo } = preparar({ graficos: GRAFICOS });
    const spec = await specDeLaEdicion(clip, estilo);
    expect(spec.graficos_clip).toEqual([{ tipo: "nota", t: 1.5, dur: 3, titulo: "La clave", texto: "Aprender técnicas de venta", resalta: "técnicas" }]);
    expect(llamadas).toHaveLength(1);
    const prompt = llamadas[0][llamadas[0].indexOf("-p") + 1];
    expect(prompt).toContain("técnicas");
  });

  it("si Claude no da nada que valga dos veces, el reel sale sin gráficos", async () => {
    claude("esto no es json");
    const { clip, estilo } = preparar({ graficos: GRAFICOS });
    const spec = await specDeLaEdicion(clip, estilo);
    expect(spec.graficos_clip).toBeUndefined();
    expect(llamadas).toHaveLength(2);
  });

  it("sin graficos en el estilo no se llama a Claude", async () => {
    claude({ graficos: [] });
    const { clip, estilo } = preparar({});
    const spec = await specDeLaEdicion(clip, estilo);
    expect(spec.graficos_clip).toBeUndefined();
    expect(llamadas).toHaveLength(0);
  });
});

describe("ritmo mínimo (revisión del primer reel real, 14-dic)", () => {
  it("si Claude pone muchos menos gráficos de los pedidos, reintenta pidiendo más y se queda con la respuesta más completa", async () => {
    const uno = { graficos: [{ tipo: "nota", t: 1.5, dur: 1.5, titulo: "A", texto: "Aprender técnicas" }] };
    const dos = { graficos: [{ tipo: "nota", t: 1.5, dur: 1.2, titulo: "A", texto: "Aprender técnicas" }, { tipo: "icono", t: 3.5, dur: 1.2, emoji: "🔥", texto: "vida" }] };
    claude(uno, dos);
    const { clip, estilo } = preparar({ graficos: { cada_s: 4, tipos: ["icono", "nota"] } }, 40); // 40 s: unos 8, mínimo 4
    const r = await editar.POST(peticion("POST", `/api/clips/${clip}/editar`, { cookie, cuerpo: { estilo_id: estilo } }), params({ id: clip }));
    const cuerpo = await r.json();
    expect(r.status, JSON.stringify(cuerpo)).toBe(202);
    const { trabajo_id } = cuerpo;
    await colaDeLaApp(db).esperarVacia();
    const entrada = JSON.parse((db.prepare("SELECT entrada_json FROM trabajo WHERE id = ?").get(trabajo_id) as { entrada_json: string }).entrada_json);
    const spec = JSON.parse(fs.readFileSync(entrada.entradas.spec, "utf8"));
    expect(llamadas, JSON.stringify(db.prepare("SELECT resultado_json FROM trabajo WHERE id = ?").get(trabajo_id))).toHaveLength(2);
    expect(llamadas[1][llamadas[1].indexOf("-p") + 1]).toMatch(/al menos 4/);
    expect(spec.graficos_clip).toHaveLength(2);
  });
});

describe("validar un estilo no escribe en su spec.json (bug visto en el primer reel real, 14-dic)", () => {
  it("los gráficos de la muestra van a una copia del trabajo; el estilo sigue igual y la siguiente edición los vuelve a pedir", async () => {
    const { clip, estilo } = preparar({ graficos: GRAFICOS });
    const carpeta = path.join(datos, "estilos", estilo);
    const antes = fs.readFileSync(path.join(carpeta, "spec.json"), "utf8");
    // Lo que encola POST /api/estilos/:id/validar: reelkit con el spec.json del propio estilo.
    claude({ graficos: [{ tipo: "nota", t: 1.5, dur: 2, titulo: "A", texto: "Aprender técnicas" }] });
    const tr = (db.prepare("SELECT transcripcion_ruta FROM bruto WHERE id = (SELECT bruto_id FROM clip WHERE id = ?)").get(clip) as { transcripcion_ruta: string }).transcripcion_ruta;
    colaDeLaApp(db).encolar({ tipo: "reelkit", marca_id: ids.marca_id, persona_id: ids.persona_id, entrada: { entradas: { video: path.join(carpeta, "muestra.mp4"), transcripcion: path.join(datos, tr), spec: path.join(carpeta, "spec.json") } } });
    await colaDeLaApp(db).esperarVacia();
    expect(llamadas).toHaveLength(1);
    expect(fs.readFileSync(path.join(carpeta, "spec.json"), "utf8")).toBe(antes);
    const spec = await specDeLaEdicion(clip, estilo);
    expect(llamadas).toHaveLength(2); // la edición pidió sus propios gráficos
    expect(spec.graficos_clip).toBeDefined();
  });
});
