// Hallazgo 7 del recorrido del 12-dic (informe 32 §9): con la interfaz en inglés, Errores enseñaba el mensaje del motor en
// español («El vídeo no tiene sonido…»), porque el registro no guardaba el código. Ahora error_app.codigo (migración 0009)
// lo guarda y Errores enseña `trab_err.<codigo>` en inglés, como Inicio (regla 45).
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { baseDePrueba } from "../ayuda";
import { crearCuenta } from "@/lib/sesion";
import { registrarError, listarErrores } from "@/lib/registro";
import { textoErrorRegistrado } from "@/lib/errores-ui";
import { TEXTOS } from "@/i18n/textos";

let db: Database.Database;
let ids: { marca_id: string; persona_id: string };
const ES = "El vídeo no tiene sonido: no hay nada que transcribir.";

beforeEach(() => {
  db = baseDePrueba();
  const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
  ids = { marca_id: c.marca.id, persona_id: c.persona.id };
});

describe("registrarError guarda el código", () => {
  it("con código, se guarda y se lista; sin código, null", () => {
    registrarError(db, { ...ids, sitio: "trabajo.transcribir", texto: ES, codigo: "sin_audio" });
    registrarError(db, { ...ids, sitio: "sistema.limpiar", texto: "Otra cosa" });
    const lista = listarErrores(db, ids.marca_id, {});
    expect(lista.map((e) => [e.sitio, e.codigo]).sort()).toEqual([["sistema.limpiar", null], ["trabajo.transcribir", "sin_audio"]]);
  });

  it("al repetirse, cuenta una vez más y conserva el código", () => {
    registrarError(db, { ...ids, sitio: "trabajo.transcribir", texto: ES, codigo: "sin_audio" });
    const e = registrarError(db, { ...ids, sitio: "trabajo.transcribir", texto: ES, codigo: "sin_audio" });
    expect([e.veces, e.codigo]).toEqual([2, "sin_audio"]);
  });
});

describe("textoErrorRegistrado", () => {
  it("en inglés, con un código conocido, el texto en inglés", () => {
    expect(textoErrorRegistrado({ texto: ES, codigo: "sin_audio" }, "en")).toBe(TEXTOS.en["trab_err.sin_audio"]);
  });
  it("en español, o sin código, o con uno desconocido, el texto tal cual", () => {
    expect(textoErrorRegistrado({ texto: ES, codigo: "sin_audio" }, "es")).toBe(ES);
    expect(textoErrorRegistrado({ texto: ES, codigo: null }, "en")).toBe(ES);
    expect(textoErrorRegistrado({ texto: ES, codigo: "no_existe" }, "en")).toBe(ES);
  });
});

describe("la cola y Errores usan el código", () => {
  const fuente = (r: string) => fs.readFileSync(path.resolve(__dirname, "../../src", r), "utf8");
  it("la cola pasa el código del trabajo fallido a registrarError", () => {
    expect(fuente("lib/cola.ts")).toMatch(/registrarError\(this\.db, \{[\s\S]{0,200}codigo: typeof codigo === "string" && codigo \? codigo : undefined/);
  });
  it("Errores (Logs.tsx) enseña textoErrorRegistrado, no el texto tal cual", () => {
    const f = fuente("componentes/Logs.tsx");
    expect(f.match(/textoErrorRegistrado\(e, idioma\)/g)?.length).toBe(2);
    expect(f).not.toContain("{e.texto}");
  });
});
