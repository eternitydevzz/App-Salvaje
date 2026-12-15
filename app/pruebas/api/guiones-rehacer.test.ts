// POST /api/guiones/:id/rehacer (contrato, regla 25; FR-015): «otro gancho», «acortar» y «reforzar CTA».
// Siempre con el ejecutor falso (fijarEjecutorIA): nunca `claude -p` de verdad.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as marcaRuta from "@/app/api/marca/route";
import * as rehacer from "@/app/api/guiones/[id]/rehacer/route";
import * as errores from "@/app/api/errores/route";
import { fijarEjecutorIA } from "@/lib/ia";
import type { Ejecutor, ResultadoEjecucion } from "@/integraciones/comun/ejecutor";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let estructura: string;
const T = "2026-12-01T00:00:00Z";
const ORIGINAL = "Casi todos graban mal sin darse cuenta. Aquí tienes tres consejos para grabar mejor: luz, sonido y encuadre. Comenta «mejor» y te lo envío.";

function claudeFalso(opciones: { conectado?: boolean; respuesta?: ResultadoEjecucion | string } = {}) {
  const prompts: string[] = [];
  const llamadas: string[][] = [];
  const ejecutor: Ejecutor = async (_programa, args) => {
    llamadas.push(args);
    if (args.includes("--version")) return { codigo: 0, salida: "2.1.337 (Claude Code)" };
    if (args[0] === "auth") return { codigo: opciones.conectado === false ? 1 : 0, salida: JSON.stringify({ loggedIn: opciones.conectado !== false }) };
    prompts.push(args[args.indexOf("-p") + 1]);
    const r = opciones.respuesta ?? "{}";
    return typeof r === "string" ? { codigo: 0, salida: r } : r;
  };
  return { ejecutor, prompts, llamadas };
}
const texto = (t: string) => JSON.stringify({ texto: t });

beforeEach(async () => {
  ({ db } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { tono: "Cercano y directo", cliente_ideal: "Dueñas de pequeñas tiendas", oferta: "Mentoría de ventas" } }));
  estructura = nuevoId();
  db.prepare("INSERT INTO estructura (id, marca_id, persona_id, nombre, pasos_json, creado_en, actualizado_en) VALUES (?, ?, ?, 'Gancho de error común', '[]', ?, ?)").run(estructura, ids.marca_id, ids.persona_id, T, T);
});
afterEach(() => fijarEjecutorIA(null));

function guion(opciones: { tema?: string; version?: number; eliminado?: boolean; estructura?: string | null; texto?: string } = {}): string {
  const id = nuevoId();
  db.prepare("INSERT INTO guion (id, marca_id, persona_id, estructura_id, tema, texto, version, creado_en, actualizado_en, eliminado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
    id, ids.marca_id, ids.persona_id, opciones.estructura === undefined ? estructura : opciones.estructura, opciones.tema ?? "Grabar mejor", opciones.texto ?? ORIGINAL, opciones.version ?? 1, T, T, opciones.eliminado ? T : null,
  );
  return id;
}

const pedir = (id: string, cuerpo: unknown, conCookie = true) =>
  rehacer.POST(peticion("POST", `/api/guiones/${id}/rehacer`, conCookie ? { cookie, cuerpo } : { cuerpo }), params({ id }));
const cuantos = () => (db.prepare("SELECT COUNT(*) AS n FROM guion").get() as { n: number }).n;

const OTRO_GANCHO = "Tu móvil graba mejor que tú. Aquí tienes tres consejos para grabar mejor: luz, sonido y encuadre. Comenta «mejor» y te lo envío.";
const CORTO = "Casi todos graban mal. Cuida la luz, el sonido y el encuadre. Comenta «mejor».";
const CTA = "Casi todos graban mal sin darse cuenta. Aquí tienes tres consejos para grabar mejor: luz, sonido y encuadre. Comenta «mejor» ahora y te envío la guía gratis hoy mismo.";

describe("POST /api/guiones/:id/rehacer", () => {
  it("otro_gancho válido → 201 con un guion nuevo (versión 2, misma estructura y tema); el original no cambia", async () => {
    const original = guion();
    const f = claudeFalso({ respuesta: texto(OTRO_GANCHO) });
    fijarEjecutorIA(f.ejecutor);
    const r = await pedir(original, { accion: "otro_gancho" });
    expect(r.status, await r.clone().text()).toBe(201);
    const { guion: nuevo } = await r.json();
    expect(nuevo).toMatchObject({ estructura_id: estructura, tema: "Grabar mejor", texto: OTRO_GANCHO, idioma: "neutro", version: 2 });
    expect(nuevo.id).not.toBe(original);
    expect(nuevo.creado_en).toBeTruthy();
    expect(Object.keys(nuevo).sort()).toEqual(["creado_en", "estructura_id", "id", "idioma", "tema", "texto", "version"]);
    expect(db.prepare("SELECT texto, version FROM guion WHERE id = ?").get(original)).toEqual({ texto: ORIGINAL, version: 1 });
    expect(db.prepare("SELECT estructura_id, tema, texto, version FROM guion WHERE id = ?").get(nuevo.id)).toEqual({ estructura_id: estructura, tema: "Grabar mejor", texto: OTRO_GANCHO, version: 2 });
    // El prompt lleva el texto actual, la marca y la instrucción de la acción.
    const p = f.prompts[0];
    for (const trozo of [ORIGINAL, "Cercano y directo", "Dueñas de pequeñas tiendas", "Mentoría de ventas", "gancho"]) expect(p).toContain(trozo);
    const act = db.prepare("SELECT tipo, resultado FROM actividad WHERE tipo = 'guion.rehacer'").all();
    expect(act).toEqual([{ tipo: "guion.rehacer", resultado: "ok" }]);
  });

  it("la versión es la mayor de los guiones no borrados con la misma estructura y tema, más 1", async () => {
    const original = guion();
    guion({ version: 3 });
    guion({ version: 7, eliminado: true }); // borrado: no cuenta
    guion({ version: 9, tema: "Otro tema" }); // otro tema: no cuenta
    const otra = nuevoId();
    db.prepare("INSERT INTO estructura (id, marca_id, persona_id, nombre, pasos_json, creado_en, actualizado_en) VALUES (?, ?, ?, 'Otra', '[]', ?, ?)").run(otra, ids.marca_id, ids.persona_id, T, T);
    guion({ version: 11, estructura: otra }); // otra estructura: no cuenta
    fijarEjecutorIA(claudeFalso({ respuesta: texto(CTA) }).ejecutor);
    const r = await pedir(original, { accion: "reforzar_cta" });
    expect(r.status).toBe(201);
    const nuevo = (await r.json()).guion;
    expect(nuevo.version).toBe(4);
    // Rehacer el rehecho sigue numerando.
    fijarEjecutorIA(claudeFalso({ respuesta: texto(CORTO) }).ejecutor);
    expect((await (await pedir(nuevo.id, { accion: "acortar" })).json()).guion.version).toBe(5);
  });

  it("un guion sin estructura cuenta solo los que tampoco la tienen", async () => {
    const original = guion({ estructura: null });
    guion({ version: 6 }); // con estructura: no cuenta
    fijarEjecutorIA(claudeFalso({ respuesta: texto(CTA) }).ejecutor);
    const r = await pedir(original, { accion: "reforzar_cta" });
    expect(r.status).toBe(201);
    expect((await r.json()).guion).toMatchObject({ estructura_id: null, version: 2 });
  });

  it("acortar con menos palabras → 201; reforzar_cta con otro texto → 201", async () => {
    const original = guion();
    fijarEjecutorIA(claudeFalso({ respuesta: texto(CORTO) }).ejecutor);
    expect((await pedir(original, { accion: "acortar" })).status).toBe(201);
    fijarEjecutorIA(claudeFalso({ respuesta: texto(CTA) }).ejecutor);
    expect((await pedir(original, { accion: "reforzar_cta" })).status).toBe(201);
  });

  it.each([
    ["acortar", "con las mismas palabras", ORIGINAL.replace("Casi", "Muchos")],
    ["acortar", "con más palabras", CTA],
    ["otro_gancho", "con la misma primera frase", ORIGINAL.replace("Comenta", "Escribe")],
    ["otro_gancho", "con una primera frase de 3 palabras", "Grabas muy mal. Aquí tienes tres consejos para grabar mejor."],
    ["otro_gancho", "con una primera frase de 10 palabras", "Uno dos tres cuatro cinco seis siete ocho nueve diez. Aquí tienes tres consejos."],
    ["reforzar_cta", "con el mismo texto", ORIGINAL],
    ["reforzar_cta", "con el mismo texto y otros espacios", `  ${ORIGINAL}  `],
  ])("%s %s → 502 respuesta_invalida sin guardar y error en Logs", async (accion, _caso, nuevoTexto) => {
    const original = guion();
    fijarEjecutorIA(claudeFalso({ respuesta: texto(nuevoTexto) }).ejecutor);
    const r = await pedir(original, { accion });
    expect(r.status).toBe(502);
    expect((await r.json()).error.codigo).toBe("respuesta_invalida");
    expect(cuantos()).toBe(1);
    const lista = (await (await errores.GET(peticion("GET", "/api/errores", { cookie }))).json()).errores;
    expect(lista.some((e: { sitio: string }) => e.sitio.includes("/rehacer"))).toBe(true);
  });

  it("salida que no es JSON o JSON sin texto → 502 sin guardar", async () => {
    const original = guion();
    fijarEjecutorIA(claudeFalso({ respuesta: "Aquí tienes el guion más corto…" }).ejecutor);
    expect((await pedir(original, { accion: "acortar" })).status).toBe(502);
    fijarEjecutorIA(claudeFalso({ respuesta: JSON.stringify({ guion: CORTO }) }).ejecutor);
    expect((await pedir(original, { accion: "acortar" })).status).toBe(502);
    expect(cuantos()).toBe(1);
  });

  it.each([
    ["neutro", "español neutro"],
    ["latino", "español latino"],
    ["es-ES", "español de España"],
    ["en", "inglés"],
  ])("el idioma pedido (%s) llega al prompt y a la respuesta", async (idioma, frase) => {
    const f = claudeFalso({ respuesta: texto(CTA) });
    fijarEjecutorIA(f.ejecutor);
    const r = await pedir(guion(), { accion: "reforzar_cta", idioma });
    expect(r.status).toBe(201);
    expect((await r.json()).guion.idioma).toBe(idioma);
    expect(f.prompts[0]).toContain(frase);
  });

  it("sin idioma usa el de la marca", async () => {
    await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { idioma_textos: "es-ES" } }));
    const f = claudeFalso({ respuesta: texto(CTA) });
    fijarEjecutorIA(f.ejecutor);
    const r = await pedir(guion(), { accion: "reforzar_cta" });
    expect((await r.json()).guion.idioma).toBe("es-ES");
    expect(f.prompts[0]).toContain("español de España");
  });

  it("cada acción manda su propia instrucción", async () => {
    const vistos: string[] = [];
    for (const [accion, respuesta] of [["otro_gancho", OTRO_GANCHO], ["acortar", CORTO], ["reforzar_cta", CTA]] as const) {
      const f = claudeFalso({ respuesta: texto(respuesta) });
      fijarEjecutorIA(f.ejecutor);
      expect((await pedir(guion(), { accion })).status).toBe(201);
      vistos.push(f.prompts[0]);
    }
    expect(new Set(vistos).size).toBe(3);
  });

  it("Claude no conectado → 409 claude_no_conectado sin llamar al modelo", async () => {
    const f = claudeFalso({ conectado: false });
    fijarEjecutorIA(f.ejecutor);
    const r = await pedir(guion(), { accion: "acortar" });
    expect(r.status).toBe(409);
    const e = (await r.json()).error;
    expect(e.codigo).toBe("claude_no_conectado");
    expect(e.mensaje).toContain("claude auth login");
    expect(f.prompts).toHaveLength(0);
  });

  it("acción o idioma no válidos → 400; guion inexistente o borrado → 404; sin sesión → 401", async () => {
    const f = claudeFalso();
    fijarEjecutorIA(f.ejecutor);
    const g = guion();
    expect((await pedir(g, {})).status).toBe(400);
    expect((await pedir(g, { accion: "alargar" })).status).toBe(400);
    expect((await pedir(g, { accion: "acortar", idioma: "klingon" })).status).toBe(400);
    const r = await pedir("NO-EXISTE", { accion: "acortar" });
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe("no_encontrado");
    expect((await pedir(guion({ eliminado: true }), { accion: "acortar" })).status).toBe(404);
    expect((await pedir(g, { accion: "acortar" }, false)).status).toBe(401);
    expect(f.llamadas).toHaveLength(0);
  });

  it("en modo simulación sin ejecutor inyectado no llama a Claude: responde la simulación (201 con menos palabras)", async () => {
    const r = await pedir(guion(), { accion: "acortar" });
    expect(r.status).toBe(201);
    expect((await r.json()).guion.texto.split(/\s+/).length).toBeLessThan(ORIGINAL.split(/\s+/).length);
  });
});
