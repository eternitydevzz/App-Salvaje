// FR-007: el texto de los archivos de «Mi marca» (cliente ideal, oferta y competencia) y `marca.competencia` entran en
// los prompts de guiones y descripciones, con tope de caracteres. DOCX se lee con `textutil` de macOS (de verdad, en una
// carpeta temporal); PDF sigue sin texto. Siempre con el ejecutor falso: nunca `claude -p` de verdad.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as marcaRuta from "@/app/api/marca/route";
import * as archivos from "@/app/api/marca/archivos/route";
import * as guiones from "@/app/api/guiones/route";
import * as rehacer from "@/app/api/guiones/[id]/rehacer/route";
import * as descripciones from "@/app/api/clips/[id]/descripciones/route";
import { fijarEjecutorIA } from "@/lib/ia";
import type { Ejecutor } from "@/integraciones/comun/ejecutor";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
const T = "2026-12-01T00:00:00Z";

function claudeFalso(respuesta: (prompt: string) => string) {
  const prompts: string[] = [];
  const ejecutor: Ejecutor = async (_programa, args) => {
    if (args.includes("--version")) return { codigo: 0, salida: "2.1.337 (Claude Code)" };
    if (args[0] === "auth") return { codigo: 0, salida: JSON.stringify({ loggedIn: true }) };
    const p = args[args.indexOf("-p") + 1];
    prompts.push(p);
    return { codigo: 0, salida: respuesta(p) };
  };
  return { ejecutor, prompts };
}

function subida(tipo: string, nombre: string, contenido: string | Uint8Array<ArrayBuffer>) {
  const form = new FormData();
  form.set("tipo", tipo);
  form.set("archivo", new File([contenido], nombre));
  return new Request("http://127.0.0.1:3000/api/marca/archivos", { method: "POST", headers: { cookie }, body: form });
}

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { nombre: "Tiendas Vivas", tono: "Cercano", cliente_ideal: "Dueñas de tiendas", oferta: "Mentoría", competencia: "Ventas Fáciles copia todo" } }));
});
afterEach(() => fijarEjecutorIA(null));

describe("POST /api/marca/archivos con DOCX", () => {
  it("extrae el texto de un DOCX con textutil", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-docx-"));
    fs.writeFileSync(path.join(tmp, "oferta.txt"), "Programa de 12 semanas para vender más en tienda física.");
    execFileSync("textutil", ["-convert", "docx", "-output", path.join(tmp, "oferta.docx"), path.join(tmp, "oferta.txt")]);
    const r = await archivos.POST(subida("oferta", "oferta.docx", new Uint8Array(fs.readFileSync(path.join(tmp, "oferta.docx")))));
    expect(r.status).toBe(201);
    expect((await r.json()).texto_extraido).toBe("Programa de 12 semanas para vender más en tienda física.");
  });

  it("un DOCX roto se guarda igual, sin texto (no se inventa)", async () => {
    const r = await archivos.POST(subida("oferta", "roto.docx", "esto no es un docx"));
    expect(r.status).toBe(201);
    expect((await r.json()).texto_extraido).toBeNull();
  });
});

describe("Los prompts llevan los archivos de la marca y la competencia", () => {
  async function conArchivos() {
    await archivos.POST(subida("cliente_ideal", "perfil.txt", "PERFIL-SECRETO: mujeres de 35 a 50 con tienda propia"));
    await archivos.POST(subida("oferta", "oferta.md", "OFERTA-DOC: mentoría grupal de 8 semanas"));
    await archivos.POST(subida("competencia", "rivales.txt", "RIVAL-DOC: @ventasfaciles publica a diario"));
    const borrado = await (await archivos.POST(subida("oferta", "vieja.txt", "OFERTA-VIEJA-BORRADA"))).json();
    db.prepare("UPDATE archivo_marca SET eliminado_en = ? WHERE id = ?").run(T, borrado.id);
    await archivos.POST(subida("oferta", "gigante.txt", `GIGANTE-INICIO ${"x".repeat(40000)} GIGANTE-FINAL`));
  }
  const comprobar = (p: string) => {
    for (const t of ["PERFIL-SECRETO", "OFERTA-DOC", "RIVAL-DOC", "Ventas Fáciles copia todo", "GIGANTE-INICIO"]) expect(p, t).toContain(t);
    expect(p).not.toContain("OFERTA-VIEJA-BORRADA");
    expect(p).not.toContain("GIGANTE-FINAL"); // recortado
    expect(p.length).toBeLessThan(20000);
  };

  it("al escribir un guion", async () => {
    await conArchivos();
    const estructura = nuevoId();
    db.prepare("INSERT INTO estructura (id, marca_id, persona_id, nombre, pasos_json, creado_en, actualizado_en) VALUES (?, ?, ?, 'E', '[]', ?, ?)").run(estructura, ids.marca_id, ids.persona_id, T, T);
    const f = claudeFalso(() => JSON.stringify({ texto: "Un guion." }));
    fijarEjecutorIA(f.ejecutor);
    const r = await guiones.POST(peticion("POST", "/api/guiones", { cookie, cuerpo: { estructura_id: estructura, tema: "Vender" } }));
    expect(r.status, await r.clone().text()).toBe(201);
    comprobar(f.prompts[0]);
  });

  it("al rehacer un guion", async () => {
    await conArchivos();
    const g = nuevoId();
    db.prepare("INSERT INTO guion (id, marca_id, persona_id, estructura_id, tema, texto, version, creado_en, actualizado_en) VALUES (?, ?, ?, NULL, 'Vender', 'Hola a todos. Comenta.', 1, ?, ?)").run(g, ids.marca_id, ids.persona_id, T, T);
    const f = claudeFalso(() => JSON.stringify({ texto: "Hola a todos. Comenta ya «quiero»." }));
    fijarEjecutorIA(f.ejecutor);
    const r = await rehacer.POST(peticion("POST", `/api/guiones/${g}/rehacer`, { cookie, cuerpo: { accion: "reforzar_cta" } }), params({ id: g }));
    expect(r.status, await r.clone().text()).toBe(201);
    comprobar(f.prompts[0]);
  });

  it("al escribir las descripciones", async () => {
    await conArchivos();
    const bruto = nuevoId(), clip = nuevoId(), v = nuevoId();
    const tr = `brutos/${bruto}/transcripcion.json`;
    fs.mkdirSync(path.join(datos, `brutos/${bruto}`), { recursive: true });
    fs.writeFileSync(path.join(datos, tr), JSON.stringify({ idioma: "es", palabras: [{ texto: "Hola", inicio: 10.5, fin: 11 }] }));
    db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, transcripcion_ruta, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?, ?)").run(bruto, ids.marca_id, ids.persona_id, tr, T, T);
    db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 10, 16, 'c.mp4', ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, T, T);
    db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, ruta, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'base', 'v.mp4', 1, ?, ?)").run(v, ids.marca_id, ids.persona_id, clip, T, T);
    const f = claudeFalso(() => JSON.stringify({ hashtags: ["#a", "#b", "#c", "#d", "#e"], versiones: [{ id: v, gancho: "Uno dos tres cuatro", descripcion: "Texto." }] }));
    fijarEjecutorIA(f.ejecutor);
    const r = await descripciones.POST(peticion("POST", `/api/clips/${clip}/descripciones`, { cookie, cuerpo: {} }), params({ id: clip }));
    expect(r.status, await r.clone().text()).toBe(200);
    comprobar(f.prompts[0]);
  });
});
