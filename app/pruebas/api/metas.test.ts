// Metas del mes (diseño 2026-12-14-metas): migración 0017 y GET/PUT /api/metas.
import { describe, it, expect, beforeEach } from "vitest";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as metas from "@/app/api/metas/route";
import type Database from "better-sqlite3";

let db: Database.Database;
let cookie: string;

beforeEach(async () => {
  ({ db } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});

const leer = async (c = cookie) => metas.GET(peticion("GET", "/api/metas", { cookie: c }));
const guardar = async (cuerpo: unknown, c = cookie) => metas.PUT(peticion("PUT", "/api/metas", { cookie: c, cuerpo }));
const VACIAS = { vistas: null, interacciones: null, engagement: null, publicadas: null };

describe("migración 0017 · objetivo_mensual", () => {
  it("una meta por marca y métrica; solo las 4 métricas y objetivo > 0", () => {
    const marca = (db.prepare("SELECT id FROM marca").get() as { id: string }).id;
    const persona = (db.prepare("SELECT id FROM persona").get() as { id: string }).id;
    const T = "2026-12-14T00:00:00Z";
    let n = 0;
    const meter = (m: string, v: number) =>
      db.prepare("INSERT INTO objetivo_mensual (id, marca_id, persona_id, metrica, objetivo, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?)").run(`O${++n}`, marca, persona, m, v, T, T);
    meter("vistas", 1000);
    expect(() => meter("vistas", 2000)).toThrow(/UNIQUE|PRIMARY/);
    expect(() => meter("seguidores", 10)).toThrow(/CHECK/);
    expect(() => meter("publicadas", 0)).toThrow(/CHECK/);
  });
});

describe("GET/PUT /api/metas", () => {
  it("sin sesión, 401 en las dos", async () => {
    expect((await leer("")).status).toBe(401);
    expect((await guardar({ vistas: 10 }, "")).status).toBe(401);
  });

  it("sin metas, las 4 a null", async () => {
    expect(await (await leer()).json()).toEqual({ metas: VACIAS });
  });

  it("guarda, cambia y quita metas; solo toca las claves enviadas; queda en Logs", async () => {
    let r = await guardar({ vistas: 100_000, engagement: 0.06, publicadas: 12 });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ metas: { vistas: 100_000, interacciones: null, engagement: 0.06, publicadas: 12 } });
    r = await guardar({ vistas: 150_000, publicadas: null });
    expect((await r.json()).metas).toEqual({ vistas: 150_000, interacciones: null, engagement: 0.06, publicadas: null });
    expect((await (await leer()).json()).metas).toEqual({ vistas: 150_000, interacciones: null, engagement: 0.06, publicadas: null });
    // quitar es marcar como borrada; volver a poner reaprovecha la fila
    expect(db.prepare("SELECT eliminado_en IS NOT NULL AS borrada FROM objetivo_mensual WHERE metrica = 'publicadas'").get()).toEqual({ borrada: 1 });
    r = await guardar({ publicadas: 8 });
    expect((await r.json()).metas.publicadas).toBe(8);
    expect(db.prepare("SELECT COUNT(*) AS n FROM objetivo_mensual WHERE metrica = 'publicadas' AND eliminado_en IS NULL").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT tipo, resultado FROM actividad WHERE tipo = 'meta.guardar'").all()).toEqual([
      { tipo: "meta.guardar", resultado: "ok" },
      { tipo: "meta.guardar", resultado: "ok" },
      { tipo: "meta.guardar", resultado: "ok" },
    ]);
  });

  it.each([
    [{ seguidores: 10 }, "seguidores"],
    [{ vistas: 0 }, "vistas"],
    [{ vistas: 10.5 }, "vistas"],
    [{ vistas: "100" }, "vistas"],
    [{ interacciones: 2_000_000_000 }, "interacciones"],
    [{ publicadas: 1001 }, "publicadas"],
    [{ engagement: 0 }, "engagement"],
    [{ engagement: 6 }, "engagement"],
  ])("datos malos %j → 400 en el campo %s y no guarda nada", async (cuerpo, campo) => {
    const r = await guardar({ publicadas: 5, ...cuerpo });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: { codigo: "datos_invalidos", campo } });
    expect((await (await leer()).json()).metas).toEqual(VACIAS);
  });

  it("un cuerpo que no es un objeto da 400", async () => {
    expect((await guardar([1, 2])).status).toBe(400);
  });
});
