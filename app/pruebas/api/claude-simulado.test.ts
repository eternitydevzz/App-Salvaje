// Simulación de Claude (MCLIPS_SIMULAR=1) para descripciones (regla 24) y rehacer (regla 25): las respuestas simuladas
// leen el prompt y pasan las mismas comprobaciones que las de verdad. Nunca se llama a `claude -p`.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as descripciones from "@/app/api/clips/[id]/descripciones/route";
import * as rehacer from "@/app/api/guiones/[id]/rehacer/route";
import * as marcaRuta from "@/app/api/marca/route";
import * as estructuras from "@/app/api/estructuras/route";
import * as guiones from "@/app/api/guiones/route";
import { fijarEjecutorIA } from "@/lib/ia";
import { primeraFrase } from "@/lib/guiones";
import { contarPalabras } from "@/lib/descripciones";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
const T = "2026-12-01T00:00:00Z";
const FORMATOS = ["base", "vertical_completo", "franjas_titulo", "titulo_subrayado", "titulo_desaparece"];
const ORIGINAL = "Casi todos graban mal sin darse cuenta. Aquí tienes tres consejos para grabar mejor: luz, sonido y encuadre. Comenta «mejor» y te lo envío.";
let simularAntes: string | undefined;

beforeEach(async () => {
  simularAntes = process.env.MCLIPS_SIMULAR;
  process.env.MCLIPS_SIMULAR = "1";
  fijarEjecutorIA(null);
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
});
afterEach(() => {
  if (simularAntes === undefined) delete process.env.MCLIPS_SIMULAR;
  else process.env.MCLIPS_SIMULAR = simularAntes;
});

function clipConVersiones(): { clip: string; versiones: string[] } {
  const bruto = nuevoId(), clip = nuevoId();
  const tr = `brutos/${bruto}/transcripcion.json`;
  fs.mkdirSync(path.join(datos, `brutos/${bruto}`), { recursive: true });
  fs.writeFileSync(path.join(datos, tr), JSON.stringify({ idioma: "es", palabras: [{ texto: "Hola", inicio: 10.5, fin: 11 }] }));
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, transcripcion_ruta, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?, ?)").run(bruto, ids.marca_id, ids.persona_id, tr, T, T);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 10, 16, 'clips/x.mp4', ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, T, T);
  const versiones = FORMATOS.map((f, i) => {
    const id = nuevoId(), c = `2026-12-01T00:00:0${i + 1}Z`;
    db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, ruta, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'v.mp4', 1, ?, ?)").run(id, ids.marca_id, ids.persona_id, clip, f, c, c);
    return id;
  });
  return { clip, versiones };
}

function guion(texto = ORIGINAL): string {
  const id = nuevoId();
  db.prepare("INSERT INTO guion (id, marca_id, persona_id, estructura_id, tema, texto, version, creado_en, actualizado_en) VALUES (?, ?, ?, NULL, 'Grabar mejor', ?, 1, ?, ?)").run(id, ids.marca_id, ids.persona_id, texto, T, T);
  return id;
}
const pedirRehacer = (id: string, accion: string) => rehacer.POST(peticion("POST", `/api/guiones/${id}/rehacer`, { cookie, cuerpo: { accion } }), params({ id }));
const palabras = (t: string) => t.trim().split(/\s+/).length;

describe("Simulación de Claude: descripciones (regla 24)", () => {
  it("responde 200 con los ids reales de las versiones, 5 hashtags distintos y ganchos de 4 a 9 palabras", async () => {
    const { clip, versiones } = clipConVersiones();
    const r = await descripciones.POST(peticion("POST", `/api/clips/${clip}/descripciones`, { cookie, cuerpo: { tema: "Grabar mejor" } }), params({ id: clip }));
    expect(r.status, await r.clone().text()).toBe(200);
    const c = await r.json();
    expect(c.versiones.map((v: { id: string }) => v.id)).toEqual(versiones);
    expect(new Set(c.hashtags).size).toBe(5);
    for (const v of c.versiones) {
      expect(contarPalabras(v.gancho)).toBeGreaterThanOrEqual(4);
      expect(contarPalabras(v.gancho)).toBeLessThanOrEqual(9);
      expect(v.descripcion.endsWith(c.hashtags.join(" "))).toBe(true);
    }
    const guardadas = db.prepare("SELECT gancho FROM version WHERE clip_id = ? AND gancho IS NOT NULL").all(clip);
    expect(guardadas).toHaveLength(5);
  });

  it("solo cuenta las versiones que hay (una borrada no aparece)", async () => {
    const { clip, versiones } = clipConVersiones();
    db.prepare("UPDATE version SET eliminado_en = ? WHERE id = ?").run(T, versiones[0]);
    const r = await descripciones.POST(peticion("POST", `/api/clips/${clip}/descripciones`, { cookie, cuerpo: {} }), params({ id: clip }));
    expect(r.status).toBe(200);
    expect((await r.json()).versiones.map((v: { id: string }) => v.id)).toEqual(versiones.slice(1));
  });
});

describe("Simulación de Claude: rehacer un guion (regla 25)", () => {
  it("«acortar» devuelve menos palabras", async () => {
    const r = await pedirRehacer(guion(), "acortar");
    expect(r.status, await r.clone().text()).toBe(201);
    const { guion: g } = await r.json();
    expect(palabras(g.texto)).toBeLessThan(palabras(ORIGINAL));
    expect(g.version).toBe(2);
  });

  it("«otro gancho» cambia la primera frase (4 a 9 palabras), también si se pide dos veces seguidas", async () => {
    const r1 = await pedirRehacer(guion(), "otro_gancho");
    expect(r1.status, await r1.clone().text()).toBe(201);
    const g1 = (await r1.json()).guion;
    const p1 = primeraFrase(g1.texto);
    expect(p1).not.toBe(primeraFrase(ORIGINAL));
    expect(palabras(p1)).toBeGreaterThanOrEqual(4);
    expect(palabras(p1)).toBeLessThanOrEqual(9);
    expect(g1.texto).toContain("Aquí tienes tres consejos");
    const r2 = await pedirRehacer(g1.id, "otro_gancho");
    expect(r2.status, await r2.clone().text()).toBe(201);
    expect(primeraFrase((await r2.json()).guion.texto)).not.toBe(p1);
  });

  it("«reforzar CTA» cambia el texto, también dos veces seguidas", async () => {
    const r1 = await pedirRehacer(guion(), "reforzar_cta");
    expect(r1.status, await r1.clone().text()).toBe(201);
    const g1 = (await r1.json()).guion;
    expect(g1.texto).not.toBe(ORIGINAL);
    const r2 = await pedirRehacer(g1.id, "reforzar_cta");
    expect(r2.status, await r2.clone().text()).toBe(201);
  });
});

describe("Simulación de Claude en inglés (FR-009): sigue el idioma de los textos, no el español fijo", () => {
  /** Rastro de español en un texto simulado: tildes, ñ, «» o palabras que solo usa la simulación en español. */
  const ESPANOL = /[áéíóúñ¿¡«»]|\b(simulad[oa]|Comenta|Escríbeme|Aquí|Gancho|Guion|Descripción|versión)\b/i;

  it("estructura con la marca en inglés: nombre y resúmenes en inglés", async () => {
    await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { idioma_textos: "en" } }));
    const cuenta = nuevoId(), v = nuevoId();
    db.prepare("INSERT INTO cuenta_competencia (id, marca_id, persona_id, red, usuario, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', 'rival', ?, ?)").run(cuenta, ids.marca_id, ids.persona_id, T, T);
    db.prepare("INSERT INTO video_competencia (id, marca_id, persona_id, cuenta_competencia_id, url, transcripcion, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'Hello there.', ?, ?)").run(v, ids.marca_id, ids.persona_id, cuenta, `https://instagram.com/reel/${v}`, T, T);
    const r = await estructuras.POST(peticion("POST", "/api/estructuras", { cookie, cuerpo: { video_competencia_id: v } }));
    expect(r.status, await r.clone().text()).toBe(201);
    const { estructura } = await r.json();
    expect(estructura.nombre).toMatch(/simulated/i);
    for (const t of [estructura.nombre, ...estructura.pasos.map((p: { resumen: string }) => p.resumen)]) expect(t).not.toMatch(ESPANOL);
  });

  it("guion en inglés", async () => {
    const e = nuevoId();
    db.prepare("INSERT INTO estructura (id, marca_id, persona_id, nombre, pasos_json, creado_en, actualizado_en) VALUES (?, ?, ?, 'E', '[]', ?, ?)").run(e, ids.marca_id, ids.persona_id, T, T);
    const r = await guiones.POST(peticion("POST", "/api/guiones", { cookie, cuerpo: { estructura_id: e, tema: "Film better", idioma: "en" } }));
    expect(r.status, await r.clone().text()).toBe(201);
    const { guion: g } = await r.json();
    expect(g.texto).toMatch(/simulated/i);
    expect(g.texto).not.toMatch(ESPANOL);
  });

  it("descripciones en inglés: ganchos y descripciones sin español y con los mismos límites", async () => {
    const { clip } = clipConVersiones();
    const r = await descripciones.POST(peticion("POST", `/api/clips/${clip}/descripciones`, { cookie, cuerpo: { tema: "Film better", idioma: "en" } }), params({ id: clip }));
    expect(r.status, await r.clone().text()).toBe(200);
    const c = await r.json();
    for (const v of c.versiones) {
      expect(v.gancho).not.toMatch(ESPANOL);
      expect(v.descripcion).not.toMatch(ESPANOL);
      expect(v.descripcion).toMatch(/simulated/i);
      expect(contarPalabras(v.gancho)).toBeGreaterThanOrEqual(4);
      expect(contarPalabras(v.gancho)).toBeLessThanOrEqual(9);
    }
  });

  it("rehacer en inglés: el gancho nuevo y el CTA añadido salen en inglés", async () => {
    const ORIGINAL_EN = "Most people film badly. Here are three tips. Comment better below.";
    const pedir = (id: string, accion: string) => rehacer.POST(peticion("POST", `/api/guiones/${id}/rehacer`, { cookie, cuerpo: { accion, idioma: "en" } }), params({ id }));
    const r1 = await pedir(guion(ORIGINAL_EN), "otro_gancho");
    expect(r1.status, await r1.clone().text()).toBe(201);
    expect((await r1.json()).guion.texto).not.toMatch(ESPANOL);
    const r2 = await pedir(guion(ORIGINAL_EN), "reforzar_cta");
    expect(r2.status, await r2.clone().text()).toBe(201);
    const g2 = (await r2.json()).guion;
    expect(g2.texto).not.toMatch(ESPANOL);
    const r3 = await pedir(g2.id, "reforzar_cta");
    expect(r3.status, await r3.clone().text()).toBe(201);
    const t3 = (await r3.json()).guion.texto;
    expect(t3).not.toBe(g2.texto);
    expect(t3).not.toMatch(ESPANOL);
  });
});
