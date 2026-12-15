// Recorrido del 12-dic (informe 32 §9, hallazgo 3): Mi marca no enseñaba los documentos ya subidos.
// POST guarda el nombre real del archivo; GET /api/marca/archivos lista los de la marca (sin su texto) y Mi marca los pinta.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as archivos from "@/app/api/marca/archivos/route";
import { TEXTOS } from "@/i18n/textos";
import type Database from "better-sqlite3";

let db: Database.Database;
let cookie: string;

function subir(tipo: string, archivo: File) {
  const form = new FormData();
  form.set("tipo", tipo);
  form.set("archivo", archivo);
  return archivos.POST(new Request("http://127.0.0.1:3000/api/marca/archivos", { method: "POST", headers: { cookie }, body: form }));
}
const listar = (conCookie = true) => archivos.GET(peticion("GET", "/api/marca/archivos", conCookie ? { cookie } : {}));

beforeEach(async () => {
  ({ db } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});

describe("GET /api/marca/archivos", () => {
  it("lista los documentos subidos con su tipo y su nombre real, el más nuevo primero, sin el texto", async () => {
    expect((await subir("oferta", new File(["Programa de 8 semanas."], "oferta.txt"))).status).toBe(201);
    expect((await subir("cliente_ideal", new File(["Coaches."], "  cliente ideal.md"))).status).toBe(201);
    const r = await listar();
    expect(r.status).toBe(200);
    const { archivos: lista } = await r.json();
    expect(lista.map((a: { tipo: string; nombre: string; con_texto: boolean }) => [a.tipo, a.nombre, a.con_texto])).toEqual([
      ["cliente_ideal", "cliente ideal.md", true],
      ["oferta", "oferta.txt", true],
    ]);
    for (const a of lista) {
      expect(a).not.toHaveProperty("texto_extraido");
      expect(a).not.toHaveProperty("ruta");
      expect(typeof a.id).toBe("string");
      expect(typeof a.creado_en).toBe("string");
    }
  });

  it("un documento sin texto leído sale con con_texto false; los borrados y los de otra marca no salen", async () => {
    const pdf = await (await subir("competencia", new File(["no es un pdf"], "rivales.pdf"))).json();
    const borrado = await (await subir("oferta", new File(["x"], "vieja.txt"))).json();
    db.prepare("UPDATE archivo_marca SET eliminado_en = '2026-12-12T00:00:00Z' WHERE id = ?").run(borrado.id);
    db.pragma("foreign_keys = OFF");
    db.prepare("INSERT INTO archivo_marca (id, marca_id, persona_id, tipo, ruta, nombre, creado_en, actualizado_en) VALUES ('OTRA1', 'OTRA', 'P', 'oferta', 'marca/OTRA1.txt', 'ajeno.txt', 'x', 'x')").run();
    db.pragma("foreign_keys = ON");
    const { archivos: lista } = await (await listar()).json();
    expect(lista).toEqual([{ id: pdf.id, tipo: "competencia", nombre: "rivales.pdf", con_texto: false, creado_en: pdf.creado_en }]);
  });

  it("lo subido antes de guardar el nombre sale con nombre null", async () => {
    const a = await (await subir("oferta", new File(["x"], "oferta.txt"))).json();
    db.prepare("UPDATE archivo_marca SET nombre = NULL WHERE id = ?").run(a.id);
    const { archivos: lista } = await (await listar()).json();
    expect(lista[0].nombre).toBeNull();
  });

  it("sin sesión → 401", async () => {
    expect((await listar(false)).status).toBe(401);
  });
});

describe("Mi marca enseña los documentos subidos", () => {
  const fuente = fs.readFileSync(path.resolve(__dirname, "../../src/componentes/GMarca.tsx"), "utf8");
  it("lee GET /api/marca/archivos y vuelve a leerlo al subir uno", () => {
    expect(fuente).toContain('useCarga<{ archivos: ArchivoMarcaLista[] }>("/api/marca/archivos")');
    expect(fuente).toContain("EVENTO_ARCHIVOS_MARCA");
  });
  it("textos en los dos idiomas", () => {
    for (const k of ["g.mar_doc_sin_nombre", "g.mar_doc_sin_texto"] as const) {
      expect(TEXTOS.es[k], k).toBeTruthy();
      expect(TEXTOS.en[k], k).toBeTruthy();
    }
  });
});
