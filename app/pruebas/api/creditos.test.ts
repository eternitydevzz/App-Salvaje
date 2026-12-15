// GET /api/creditos (contrato, regla 30, FR-012): créditos de ScrapeCreators de este mes (hora de Mazatlán) y el tope de la marca.
import { describe, it, expect, beforeEach } from "vitest";
import { mesLocal } from "@/lib/fechas";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as creditos from "@/app/api/creditos/route";
import type Database from "better-sqlite3";

let db: Database.Database;
let cookie: string;

beforeEach(async () => {
  ({ db } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});

const ids = () => db.prepare("SELECT m.id marca_id, p.id persona_id FROM marca m, persona p LIMIT 1").get() as { marca_id: string; persona_id: string };
const mesActual = () => mesLocal(new Date());
let n = 0;
function gasto(creditosUsados: number, mes = mesActual(), servicio = "scrapecreators") {
  const { marca_id, persona_id } = ids();
  db.prepare("INSERT INTO credito_gasto (id, marca_id, persona_id, servicio, creditos, mes, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, 'x', 'x')").run(`G${++n}`, marca_id, persona_id, servicio, creditosUsados, mes);
}
const tope = (t: number | null) => db.prepare("UPDATE marca SET tope_creditos_mes = ?").run(t);
const pedir = (conCookie = true) => creditos.GET(peticion("GET", "/api/creditos", conCookie ? { cookie } : {}));
const leer = async () => {
  const r = await pedir();
  expect(r.status, await r.clone().text()).toBe(200);
  return r.json();
};

describe("GET /api/creditos", () => {
  it("sin gastos ni tope: 0 y nulls", async () => {
    expect(await leer()).toEqual({ usados_mes: 0, tope: null, porcentaje: null });
  });

  it("cuenta solo los de este mes (no los del anterior) y redondea el porcentaje", async () => {
    gasto(30);
    gasto(7);
    gasto(500, "2020-01");
    tope(45);
    expect(await leer()).toEqual({ usados_mes: 37, tope: 45, porcentaje: 82 });
  });

  it("sin tope, porcentaje null; con tope 0, también null", async () => {
    gasto(12);
    expect(await leer()).toEqual({ usados_mes: 12, tope: null, porcentaje: null });
    tope(0);
    expect(await leer()).toEqual({ usados_mes: 12, tope: 0, porcentaje: null });
  });

  it("pasado el tope el porcentaje pasa de 100", async () => {
    gasto(150);
    tope(100);
    expect(await leer()).toEqual({ usados_mes: 150, tope: 100, porcentaje: 150 });
  });

  it("solo lectura: no registra actividad", async () => {
    const antes = (db.prepare("SELECT COUNT(*) n FROM actividad").get() as { n: number }).n;
    await leer();
    expect((db.prepare("SELECT COUNT(*) n FROM actividad").get() as { n: number }).n).toBe(antes);
  });

  it("401 sin sesión", async () => {
    const r = await pedir(false);
    expect(r.status).toBe(401);
    expect((await r.json()).error.codigo).toBe("sin_sesion");
  });
});
