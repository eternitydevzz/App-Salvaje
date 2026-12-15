// N5 · regla 38: al encolar un trabajo pesado con menos de 2 GB libres en la carpeta de datos, 507 sin_espacio y no se encola nada.
import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as brutos from "@/app/api/brutos/route";
import * as transcripciones from "@/app/api/transcripciones/route";
import { colaDeLaApp } from "@/lib/trabajos";
import { ErrorApiLocal } from "@/lib/api";
import { fijarEspacioLibre } from "@/lib/sistema";
import type Database from "better-sqlite3";

const GB = 1024 ** 3;
const MENSAJE = "No queda espacio en el disco: libera espacio o limpia lo publicado en Sistema.";
let db: Database.Database;
let cookie: string;
let clip: string;
let ids: { marca_id: string; persona_id: string };

beforeAll(() => {
  clip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mclips-n5-")), "v.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "mandelbrot=size=160x90:rate=10", "-t", "2", "-c:v", "libx264", "-pix_fmt", "yuv420p", clip]);
});
beforeEach(async () => {
  ({ db } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = {
    marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id,
    persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id,
  };
});
afterEach(() => fijarEspacioLibre(null));

const trabajos = () => (db.prepare("SELECT COUNT(*) n FROM trabajo").get() as { n: number }).n;

describe("n5 · regla 38: sin espacio al procesar", () => {
  it("POST /api/transcripciones con menos de 2 GB libres: 507 sin_espacio con el mensaje del contrato y sin trabajo", async () => {
    fijarEspacioLibre(() => 100 * GB);
    const subida = await brutos.POST(peticion("POST", "/api/brutos", { cookie, cuerpo: { archivo: clip } }));
    expect(subida.status).toBe(201);
    const { bruto } = await subida.json();
    fijarEspacioLibre(() => 2 * GB - 1);
    const r = await transcripciones.POST(peticion("POST", "/api/transcripciones", { cookie, cuerpo: { video: bruto.id } }));
    expect(r.status).toBe(507);
    expect((await r.json()).error).toMatchObject({ codigo: "sin_espacio", mensaje: MENSAJE });
    expect(trabajos()).toBe(0);
  });

  it("los cuatro pesados se niegan con poco disco; con 2 GB justos o en un trabajo ligero, se encola", async () => {
    const cola = colaDeLaApp(db);
    fijarEspacioLibre(() => 2 * GB - 1);
    for (const tipo of ["transcribir", "recortar", "reelkit", "versiones"]) {
      let error: unknown;
      try {
        cola.encolar({ ...ids, tipo, entrada: { entradas: {} } });
      } catch (e) {
        error = e;
      }
      expect(error, tipo).toBeInstanceOf(ErrorApiLocal);
      expect(error).toMatchObject({ codigo: "sin_espacio", estado: 507, message: MENSAJE });
    }
    expect(trabajos()).toBe(0);
    expect(cola.encolar({ ...ids, tipo: "huella", entrada: { entradas: {} } }).estado).toBe("en_cola");
    fijarEspacioLibre(() => 2 * GB);
    expect(cola.encolar({ ...ids, tipo: "transcribir", entrada: { entradas: {} } }).estado).toBe("en_cola");
    expect(trabajos()).toBe(2);
    await cola.esperarVacia(); // sin entradas, los dos fallan enseguida: no queda nada en marcha
  });
});
