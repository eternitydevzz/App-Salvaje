// Regla 3 del contrato (P12 de la matriz de A1): las lecturas (GET) no se registran en `actividad`. Recorre TODAS las
// rutas de src/app/api que exportan GET (una ruta nueva entra sola) y las llama con datos sembrados: con ids que existen,
// con ids que no existen y sin sesión. La tabla `actividad` no cambia en ningún caso.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

const API = path.resolve(__dirname, "../../src/app/api");

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
/** Un id que existe para cada segmento dinámico ([id], [pid]) según la ruta. */
let existentes: Record<string, Record<string, string>>;

function rutasConGet(): string[] {
  const r: string[] = [];
  const recorrer = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) recorrer(p);
      else if (e.name === "route.ts" && /export\s+(const|async function)\s+GET\b/.test(fs.readFileSync(p, "utf8"))) r.push(path.relative(API, path.dirname(p)));
    }
  };
  recorrer(API);
  return r.sort();
}
const RUTAS = rutasConGet();

function sembrar() {
  const T = "2026-12-01T00:00:00Z";
  const bruto = nuevoId(), clip = nuevoId(), version = nuevoId(), estilo = nuevoId(), trabajo = nuevoId(), cuenta = nuevoId(), publicacion = nuevoId();
  const { marca_id: m, persona_id: p } = ids;
  fs.mkdirSync(path.join(datos, "versiones"), { recursive: true });
  fs.writeFileSync(path.join(datos, `versiones/${version}.mp4`), "video");
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(bruto, m, p, T, T);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 30, ?, ?)").run(clip, m, p, bruto, T, T);
  db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, ruta, limpio, huella_dhash, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'base', ?, 1, 'h', ?, ?)").run(version, m, p, clip, `versiones/${version}.mp4`, T, T);
  db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en) VALUES (?, ?, ?, 'E', ?, 'reelkit', 'borrador', ?, ?)").run(estilo, m, p, `estilos/${estilo}`, T, T);
  db.prepare("INSERT INTO trabajo (id, marca_id, persona_id, tipo, estado, entrada_json, creado_en, actualizado_en) VALUES (?, ?, ?, 'versiones', 'hecho', '{}', ?, ?)").run(trabajo, m, p, T, T);
  db.prepare("INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', 'x', ?, ?)").run(cuenta, m, p, T, T);
  db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'trial', 'publicada', ?, ?)").run(publicacion, m, p, version, cuenta, T, T);
  existentes = {
    "brutos/[id]/clips": { id: bruto },
    "clips/[id]/paginas": { id: clip },
    "clips/[id]/paginas/[pid]/captura": { id: clip, pid: "P1" },
    "clips/[id]/versiones": { id: clip },
    "estilos/[id]/video": { id: estilo },
    "trabajos/[id]": { id: trabajo },
    "trabajos/[id]/eventos": { id: trabajo },
    "versiones/[id]/video": { id: version },
    "carruseles/[id]": { id: "NOEXISTE" },
  };
}

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  sembrar();
});

const filasActividad = () => db.prepare("SELECT * FROM actividad ORDER BY id").all();

/** Llama al GET de la ruta y consume (o corta) su cuerpo, para que un flujo SSE no se quede abierto. */
async function llamarGet(ruta: string, segmentos: Record<string, string>, conCookie: boolean): Promise<number> {
  const mod = (await import(path.join(API, ruta, "route.ts"))) as { GET: (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response> };
  const url = "/api/" + ruta.replace(/\[(\w+)\]/g, (_m, k: string) => segmentos[k] ?? "NOEXISTE");
  const ctrl = new AbortController();
  const req = new Request(`http://127.0.0.1:3000${url}?publicacion=NOEXISTE`, { headers: conCookie ? { cookie } : {}, signal: ctrl.signal });
  const r = await mod.GET(req, params(segmentos));
  if (r.body) {
    const lector = r.body.getReader();
    await Promise.race([lector.read(), new Promise((res) => setTimeout(res, 50))]);
    ctrl.abort();
    await lector.cancel().catch(() => {});
  }
  return r.status;
}

describe("regla 3: los GET no escriben en actividad", () => {
  it("se encuentran las rutas GET del contrato (más de 25)", () => {
    expect(RUTAS.length).toBeGreaterThan(25);
    expect(RUTAS).toEqual(expect.arrayContaining(["actividad", "marca", "publicaciones", "trabajos/[id]/eventos", "versiones/[id]/video"]));
  });

  it("control: la prueba ve los cambios (un PUT sí escribe en actividad) y los GET con datos dan 200", async () => {
    const antes = filasActividad().length;
    const marca = await import("@/app/api/marca/route");
    expect((await marca.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { tono: "Directo" } }))).status).toBe(200);
    expect(filasActividad().length).toBe(antes + 1);
    for (const r of ["marca", "publicaciones", "clips/[id]/versiones", "trabajos/[id]", "versiones/[id]/video"]) expect(await llamarGet(r, existentes[r] ?? {}, true), r).toBe(200);
  });

  it.each(RUTAS)("GET /api/%s (con ids que existen, que no existen y sin sesión) no cambia actividad", async (ruta) => {
    const antes = filasActividad();
    const conIds = existentes[ruta] ?? {};
    const sinIds = Object.fromEntries(Object.keys(conIds).map((k) => [k, "NOEXISTE"]));
    const estados = [await llamarGet(ruta, conIds, true), await llamarGet(ruta, sinIds, true), await llamarGet(ruta, conIds, false)];
    expect(estados.every((s) => s >= 200 && s < 600), String(estados)).toBe(true);
    expect(filasActividad()).toEqual(antes);
  });
});
