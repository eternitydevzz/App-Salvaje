// GET /api/estructuras y GET /api/guiones?estructura_id= (contrato, regla 27; FR-014): biblioteca de solo lectura.
import { describe, it, expect, beforeEach } from "vitest";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as estructuras from "@/app/api/estructuras/route";
import * as guiones from "@/app/api/guiones/route";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let otra: { marca_id: string; persona_id: string };
const PASOS = [
  { tipo: "gancho", resumen: "Afirma que casi todos cometen un error." },
  { tipo: "cta", resumen: "Invita a comentar una palabra." },
];

beforeEach(async () => {
  ({ db } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  // Otra marca en la misma base: lo suyo no debe salir nunca.
  otra = { marca_id: nuevoId(), persona_id: ids.persona_id };
  db.prepare("INSERT INTO marca (id, nombre, creado_en, actualizado_en) VALUES (?, 'Otra', ?, ?)").run(otra.marca_id, "2026-12-01T00:00:00Z", "2026-12-01T00:00:00Z");
});

function videoCompetencia(): string {
  const cuenta = nuevoId(), v = nuevoId(), t = "2026-12-01T00:00:00Z";
  db.prepare("INSERT INTO cuenta_competencia (id, marca_id, persona_id, red, usuario, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', ?, ?, ?)").run(cuenta, ids.marca_id, ids.persona_id, `rival_${cuenta}`, t, t);
  db.prepare("INSERT INTO video_competencia (id, marca_id, persona_id, cuenta_competencia_id, url, transcripcion, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'hola', ?, ?)").run(v, ids.marca_id, ids.persona_id, cuenta, `https://instagram.com/reel/${v}`, t, t);
  return v;
}
function estructura(creado: string, opciones: { marca?: { marca_id: string; persona_id: string }; video?: string | null; borrada?: boolean; id?: string; nombre?: string } = {}): string {
  const id = opciones.id ?? nuevoId();
  const m = opciones.marca ?? ids;
  db.prepare("INSERT INTO estructura (id, marca_id, persona_id, video_competencia_id, nombre, pasos_json, creado_en, actualizado_en, eliminado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
    id, m.marca_id, m.persona_id, opciones.video ?? null, opciones.nombre ?? `Estructura ${creado}`, JSON.stringify(PASOS), creado, creado, opciones.borrada ? creado : null,
  );
  return id;
}
function guion(estructuraId: string | null, creado: string, opciones: { marca?: { marca_id: string; persona_id: string }; borrado?: boolean; version?: number; id?: string } = {}): string {
  const id = opciones.id ?? nuevoId();
  const m = opciones.marca ?? ids;
  db.prepare("INSERT INTO guion (id, marca_id, persona_id, estructura_id, tema, texto, version, creado_en, actualizado_en, eliminado_en) VALUES (?, ?, ?, ?, 'Vender', ?, ?, ?, ?, ?)").run(
    id, m.marca_id, m.persona_id, estructuraId, `Texto ${creado}`, opciones.version ?? 1, creado, creado, opciones.borrado ? creado : null,
  );
  return id;
}
const leerEstructuras = (conSesion = true) => estructuras.GET(peticion("GET", "/api/estructuras", conSesion ? { cookie } : {}));
const leerGuiones = (consulta = "", conSesion = true) => guiones.GET(peticion("GET", `/api/guiones${consulta}`, conSesion ? { cookie } : {}));
const cuenta = () => (db.prepare("SELECT COUNT(*) AS n FROM actividad").get() as { n: number }).n;

describe("GET /api/estructuras", () => {
  it("devuelve las no borradas de la marca, de la más reciente a la más antigua, con los pasos leídos", async () => {
    const video = videoCompetencia();
    const vieja = estructura("2026-12-01T00:00:01Z", { video });
    const nueva = estructura("2026-12-01T00:00:03Z");
    // Mismo creado_en: desempata el id, descendente.
    const empateA = estructura("2026-12-01T00:00:02Z", { id: "01AAAAAAAAAAAAAAAAAAAAAAAA" });
    const empateB = estructura("2026-12-01T00:00:02Z", { id: "01BBBBBBBBBBBBBBBBBBBBBBBB" });
    estructura("2026-12-01T00:00:04Z", { borrada: true });
    estructura("2026-12-01T00:00:05Z", { marca: otra });
    const r = await leerEstructuras();
    expect(r.status).toBe(200);
    const { estructuras: lista } = await r.json();
    expect(lista.map((e: { id: string }) => e.id)).toEqual([nueva, empateB, empateA, vieja]);
    expect(lista[3]).toEqual({ id: vieja, video_competencia_id: video, nombre: "Estructura 2026-12-01T00:00:01Z", pasos: PASOS, creado_en: "2026-12-01T00:00:01Z" });
    expect(lista[0].video_competencia_id).toBeNull();
  });

  it("sin estructuras, la lista vacía", async () => {
    const r = await leerEstructuras();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ estructuras: [] });
  });

  it("401 sin sesión y no registra actividad ni escribe", async () => {
    expect((await leerEstructuras(false)).status).toBe(401);
    estructura("2026-12-01T00:00:01Z");
    const antes = cuenta();
    const filas = JSON.stringify(db.prepare("SELECT * FROM estructura").all());
    await leerEstructuras();
    expect(cuenta()).toBe(antes);
    expect(JSON.stringify(db.prepare("SELECT * FROM estructura").all())).toBe(filas);
  });
});

describe("GET /api/guiones", () => {
  it("sin estructura_id, todos los no borrados de la marca en orden descendente", async () => {
    const e = estructura("2026-12-01T00:00:00Z");
    const g1 = guion(e, "2026-12-01T00:00:01Z");
    const g2 = guion(null, "2026-12-01T00:00:03Z");
    const g3 = guion(e, "2026-12-01T00:00:02Z", { version: 2 });
    guion(e, "2026-12-01T00:00:04Z", { borrado: true });
    guion(null, "2026-12-01T00:00:05Z", { marca: otra });
    const r = await leerGuiones();
    expect(r.status).toBe(200);
    const { guiones: lista } = await r.json();
    expect(lista.map((g: { id: string }) => g.id)).toEqual([g2, g3, g1]);
    expect(lista[1]).toEqual({ id: g3, estructura_id: e, tema: "Vender", texto: "Texto 2026-12-01T00:00:02Z", version: 2, creado_en: "2026-12-01T00:00:02Z" });
    expect(lista[0].estructura_id).toBeNull();
  });

  it("con estructura_id, solo los de esa estructura; ajena o inexistente da []", async () => {
    const e1 = estructura("2026-12-01T00:00:00Z");
    const e2 = estructura("2026-12-01T00:00:00Z");
    const ajena = estructura("2026-12-01T00:00:00Z", { marca: otra });
    const a = guion(e1, "2026-12-01T00:00:01Z");
    const b = guion(e1, "2026-12-01T00:00:02Z");
    guion(e2, "2026-12-01T00:00:03Z");
    guion(ajena, "2026-12-01T00:00:04Z", { marca: otra });
    const r = await leerGuiones(`?estructura_id=${e1}`);
    expect(r.status).toBe(200);
    expect((await r.json()).guiones.map((g: { id: string }) => g.id)).toEqual([b, a]);
    expect(await (await leerGuiones(`?estructura_id=${ajena}`)).json()).toEqual({ guiones: [] });
    expect(await (await leerGuiones("?estructura_id=NOEXISTE")).json()).toEqual({ guiones: [] });
  });

  it("estructura_id vacío o repetido: 400 datos_invalidos", async () => {
    for (const consulta of ["?estructura_id=", "?estructura_id=%20", "?estructura_id=a&estructura_id=b"]) {
      const r = await leerGuiones(consulta);
      expect(r.status, consulta).toBe(400);
      expect((await r.json()).error.codigo).toBe("datos_invalidos");
    }
  });

  it("401 sin sesión y no registra actividad", async () => {
    expect((await leerGuiones("", false)).status).toBe(401);
    guion(null, "2026-12-01T00:00:01Z");
    const antes = cuenta();
    await leerGuiones();
    await leerGuiones("?estructura_id=");
    expect(cuenta()).toBe(antes);
  });
});
