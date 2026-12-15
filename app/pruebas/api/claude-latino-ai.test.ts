// FR-008: en español latino, el prompt pide escribir «AI» y no «IA» (guiones, rehacer y descripciones). Ejecutor falso.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as marcaRuta from "@/app/api/marca/route";
import * as guiones from "@/app/api/guiones/route";
import * as rehacer from "@/app/api/guiones/[id]/rehacer/route";
import * as descripciones from "@/app/api/clips/[id]/descripciones/route";
import * as estructuras from "@/app/api/estructuras/route";
import { normalizarAI } from "@/lib/guiones";
import { fijarEjecutorIA } from "@/lib/ia";
import type { Ejecutor } from "@/integraciones/comun/ejecutor";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
const T = "2026-12-01T00:00:00Z";
const AVISO = "escribe «AI» y nunca «IA»";

function claudeFalso(respuesta: string) {
  const prompts: string[] = [];
  const ejecutor: Ejecutor = async (_programa, args) => {
    if (args.includes("--version")) return { codigo: 0, salida: "2.1.337 (Claude Code)" };
    if (args[0] === "auth") return { codigo: 0, salida: JSON.stringify({ loggedIn: true }) };
    prompts.push(args[args.indexOf("-p") + 1]);
    return { codigo: 0, salida: respuesta };
  };
  return { ejecutor, prompts };
}

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
});
afterEach(() => fijarEjecutorIA(null));

async function promptGuion(idioma?: string) {
  const e = nuevoId();
  db.prepare("INSERT INTO estructura (id, marca_id, persona_id, nombre, pasos_json, creado_en, actualizado_en) VALUES (?, ?, ?, 'E', '[]', ?, ?)").run(e, ids.marca_id, ids.persona_id, T, T);
  const f = claudeFalso(JSON.stringify({ texto: "Un guion." }));
  fijarEjecutorIA(f.ejecutor);
  const r = await guiones.POST(peticion("POST", "/api/guiones", { cookie, cuerpo: { estructura_id: e, tema: "La AI en tu tienda", ...(idioma ? { idioma } : {}) } }));
  expect(r.status).toBe(201);
  return f.prompts[0];
}

describe("FR-008: «AI» en español latino", () => {
  it("guion en latino: el prompt pide «AI»; en neutro, España e inglés no", async () => {
    expect(await promptGuion("latino")).toContain(AVISO);
    for (const idioma of ["neutro", "es-ES", "en"]) expect(await promptGuion(idioma)).not.toContain(AVISO);
  });

  it("sin idioma, vale el de la marca (latino)", async () => {
    await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { idioma_textos: "latino" } }));
    expect(await promptGuion()).toContain(AVISO);
  });

  it("rehacer en latino", async () => {
    const g = nuevoId();
    db.prepare("INSERT INTO guion (id, marca_id, persona_id, estructura_id, tema, texto, version, creado_en, actualizado_en) VALUES (?, ?, ?, NULL, 'T', 'Hola. Comenta.', 1, ?, ?)").run(g, ids.marca_id, ids.persona_id, T, T);
    const f = claudeFalso(JSON.stringify({ texto: "Hola. Comenta ya." }));
    fijarEjecutorIA(f.ejecutor);
    const r = await rehacer.POST(peticion("POST", `/api/guiones/${g}/rehacer`, { cookie, cuerpo: { accion: "reforzar_cta", idioma: "latino" } }), params({ id: g }));
    expect(r.status).toBe(201);
    expect(f.prompts[0]).toContain(AVISO);
  });

  it("descripciones en latino", async () => {
    const bruto = nuevoId(), clip = nuevoId(), v = nuevoId();
    const tr = `brutos/${bruto}/transcripcion.json`;
    fs.mkdirSync(path.join(datos, `brutos/${bruto}`), { recursive: true });
    fs.writeFileSync(path.join(datos, tr), JSON.stringify({ idioma: "es", palabras: [] }));
    db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, transcripcion_ruta, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?, ?)").run(bruto, ids.marca_id, ids.persona_id, tr, T, T);
    db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 10, 16, 'c.mp4', ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, T, T);
    db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, ruta, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'base', 'v.mp4', 1, ?, ?)").run(v, ids.marca_id, ids.persona_id, clip, T, T);
    const f = claudeFalso(JSON.stringify({ hashtags: ["#a", "#b", "#c", "#d", "#e"], versiones: [{ id: v, gancho: "Uno dos tres cuatro", descripcion: "Texto." }] }));
    fijarEjecutorIA(f.ejecutor);
    const r = await descripciones.POST(peticion("POST", `/api/clips/${clip}/descripciones`, { cookie, cuerpo: { idioma: "latino" } }), params({ id: clip }));
    expect(r.status).toBe(200);
    expect(f.prompts[0]).toContain(AVISO);
  });
});

// H19: el prompt no basta; la respuesta de Claude se normaliza en latino («IA» suelta → «AI»). En los demás idiomas no se toca.
describe("FR-008: la respuesta en latino se normaliza «IA» → «AI»", () => {
  it("cambia «IA» como palabra suelta (con puntuación alrededor) y el hashtag exacto #IA", () => {
    expect(normalizarAI("La IA ya está aquí. ¿IA? (IA), «IA»: IA-generativa", "latino")).toBe("La AI ya está aquí. ¿AI? (AI), «AI»: AI-generativa");
    expect(normalizarAI("IA\nIA", "latino")).toBe("AI\nAI");
    expect(normalizarAI("Sigue #IA y #marketing", "latino")).toBe("Sigue #AI y #marketing");
  });

  it("no toca «IA» dentro de otras palabras, en minúsculas, en URLs ni en otros hashtags", () => {
    for (const t of [
      "Una IDEA en MEDIA hora, vía Lucía y GUIA",
      "ia o Ia no se cambian",
      "Mira https://ejemplo.com/IA/curso?x=IA y www.IA.com",
      "Sigue #IAparaTodos, #IA_latam y #miIA",
      "Escribe a IA@ejemplo.com",
      "IAs y CIA",
    ]) expect(normalizarAI(t, "latino")).toBe(t);
  });

  it("en neutro, España e inglés no cambia nada", () => {
    for (const idioma of ["neutro", "es-ES", "en"] as const) expect(normalizarAI("La IA y #IA", idioma)).toBe("La IA y #IA");
  });

  async function guionCon(idioma: string, texto: string) {
    const e = nuevoId();
    db.prepare("INSERT INTO estructura (id, marca_id, persona_id, nombre, pasos_json, creado_en, actualizado_en) VALUES (?, ?, ?, 'E', '[]', ?, ?)").run(e, ids.marca_id, ids.persona_id, T, T);
    fijarEjecutorIA(claudeFalso(JSON.stringify({ texto })).ejecutor);
    const r = await guiones.POST(peticion("POST", "/api/guiones", { cookie, cuerpo: { estructura_id: e, tema: "T", idioma } }));
    expect(r.status).toBe(201);
    return (await r.json()).guion;
  }

  it("guion: en latino se guarda y devuelve con «AI»; en España se deja «IA»", async () => {
    const lat = await guionCon("latino", "La IA te ahorra horas. Comenta IA.");
    expect(lat.texto).toBe("La AI te ahorra horas. Comenta AI.");
    expect((db.prepare("SELECT texto FROM guion WHERE id = ?").get(lat.id) as { texto: string }).texto).toBe(lat.texto);
    expect((await guionCon("es-ES", "La IA te ahorra horas.")).texto).toBe("La IA te ahorra horas.");
  });

  it("rehacer en latino normaliza el texto nuevo", async () => {
    const g = nuevoId();
    db.prepare("INSERT INTO guion (id, marca_id, persona_id, estructura_id, tema, texto, version, creado_en, actualizado_en) VALUES (?, ?, ?, NULL, 'T', 'Hola. Comenta.', 1, ?, ?)").run(g, ids.marca_id, ids.persona_id, T, T);
    fijarEjecutorIA(claudeFalso(JSON.stringify({ texto: "Hola. Comenta IA ya." })).ejecutor);
    const r = await rehacer.POST(peticion("POST", `/api/guiones/${g}/rehacer`, { cookie, cuerpo: { accion: "reforzar_cta", idioma: "latino" } }), params({ id: g }));
    expect(r.status).toBe(201);
    expect((await r.json()).guion.texto).toBe("Hola. Comenta AI ya.");
  });

  it("estructura con la marca en latino: nombre y resúmenes con «AI»", async () => {
    await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { idioma_textos: "latino" } }));
    const cuenta = nuevoId(), v = nuevoId();
    db.prepare("INSERT INTO cuenta_competencia (id, marca_id, persona_id, red, usuario, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', 'rival', ?, ?)").run(cuenta, ids.marca_id, ids.persona_id, T, T);
    db.prepare("INSERT INTO video_competencia (id, marca_id, persona_id, cuenta_competencia_id, url, transcripcion, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'https://instagram.com/reel/x', 'hola', ?, ?)").run(v, ids.marca_id, ids.persona_id, cuenta, T, T);
    fijarEjecutorIA(claudeFalso(JSON.stringify({ nombre: "Gancho con IA", pasos: [{ tipo: "gancho", resumen: "Una promesa sobre la IA." }] })).ejecutor);
    const r = await estructuras.POST(peticion("POST", "/api/estructuras", { cookie, cuerpo: { video_competencia_id: v } }));
    expect(r.status).toBe(201);
    const j = (await r.json()).estructura;
    expect(j.nombre).toBe("Gancho con AI");
    expect(j.pasos[0].resumen).toBe("Una promesa sobre la AI.");
  });

  async function clipConVersion() {
    const bruto = nuevoId(), clip = nuevoId(), v = nuevoId();
    const tr = `brutos/${bruto}/transcripcion.json`;
    fs.mkdirSync(path.join(datos, `brutos/${bruto}`), { recursive: true });
    fs.writeFileSync(path.join(datos, tr), JSON.stringify({ idioma: "es", palabras: [] }));
    db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, transcripcion_ruta, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?, ?)").run(bruto, ids.marca_id, ids.persona_id, tr, T, T);
    db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 10, 16, 'c.mp4', ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, T, T);
    db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, ruta, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'base', 'v.mp4', 1, ?, ?)").run(v, ids.marca_id, ids.persona_id, clip, T, T);
    return { clip, v };
  }

  it("descripciones en latino: gancho, descripción y hashtag #IA con «AI»", async () => {
    const { clip, v } = await clipConVersion();
    fijarEjecutorIA(claudeFalso(JSON.stringify({ hashtags: ["#IA", "#b", "#c", "#d", "#e"], versiones: [{ id: v, gancho: "La IA trabaja por ti", descripcion: "Usa la IA hoy." }] })).ejecutor);
    const r = await descripciones.POST(peticion("POST", `/api/clips/${clip}/descripciones`, { cookie, cuerpo: { idioma: "latino" } }), params({ id: clip }));
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.hashtags[0]).toBe("#AI");
    expect(j.versiones[0].gancho).toBe("La AI trabaja por ti");
    expect(j.versiones[0].descripcion).toBe("Usa la AI hoy.\n\n#AI #b #c #d #e");
  });

  it("descripciones en latino: #IA y #AI quedan repetidos tras normalizar → respuesta_invalida (regla 24: exactamente 5 distintos)", async () => {
    const { clip, v } = await clipConVersion();
    fijarEjecutorIA(claudeFalso(JSON.stringify({ hashtags: ["#b", "#IA", "#c", "#ai", "#d"], versiones: [{ id: v, gancho: "Uno dos tres cuatro", descripcion: "Texto." }] })).ejecutor);
    const r = await descripciones.POST(peticion("POST", `/api/clips/${clip}/descripciones`, { cookie, cuerpo: { idioma: "latino" } }), params({ id: clip }));
    expect(r.status).toBe(502);
    expect((await r.json()).error.codigo).toBe("respuesta_invalida");
    expect((db.prepare("SELECT descripcion FROM version WHERE id = ?").get(v) as { descripcion: string | null }).descripcion).toBeNull();
  });

  it("descripciones en España: no se normaliza, así que #IA y #ai son hashtags distintos y se guardan los 5", async () => {
    const { clip, v } = await clipConVersion();
    fijarEjecutorIA(claudeFalso(JSON.stringify({ hashtags: ["#b", "#IA", "#c", "#ai", "#d"], versiones: [{ id: v, gancho: "Uno dos tres cuatro", descripcion: "Texto." }] })).ejecutor);
    const r = await descripciones.POST(peticion("POST", `/api/clips/${clip}/descripciones`, { cookie, cuerpo: { idioma: "es-ES" } }), params({ id: clip }));
    expect(r.status).toBe(200);
    expect((await r.json()).hashtags).toEqual(["#b", "#IA", "#c", "#ai", "#d"]);
  });
});
