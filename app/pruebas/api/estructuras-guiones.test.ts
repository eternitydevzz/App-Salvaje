import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as marcaRuta from "@/app/api/marca/route";
import * as estructuras from "@/app/api/estructuras/route";
import * as guiones from "@/app/api/guiones/route";
import * as errores from "@/app/api/errores/route";
import { fijarEjecutorIA } from "@/lib/ia";
import type { Ejecutor, ResultadoEjecucion } from "@/integraciones/comun/ejecutor";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let video: string;

const ESTRUCTURA = {
  nombre: "Gancho de error común",
  pasos: [
    { tipo: "gancho", resumen: "Afirma que casi todos cometen un error." },
    { tipo: "desarrollo", resumen: "Explica el error con un ejemplo." },
    { tipo: "prueba", resumen: "Muestra un resultado real." },
    { tipo: "cta", resumen: "Invita a comentar una palabra." },
  ],
};

/** Ejecutor de mentira: contesta el estado de la sesión y, a las llamadas `-p`, lo que se le diga. */
function claudeFalso(opciones: { conectado?: boolean; respuesta?: ResultadoEjecucion | string } = {}) {
  const prompts: string[] = [];
  const llamadas: string[][] = [];
  const ejecutor: Ejecutor = async (_programa, args) => {
    llamadas.push(args);
    if (args.includes("--version")) return { codigo: 0, salida: "2.1.337 (Claude Code)" };
    if (args[0] === "auth") return { codigo: opciones.conectado === false ? 1 : 0, salida: JSON.stringify({ loggedIn: opciones.conectado !== false }) };
    const i = args.indexOf("-p");
    prompts.push(args[i + 1]);
    const r = opciones.respuesta ?? JSON.stringify(ESTRUCTURA);
    return typeof r === "string" ? { codigo: 0, salida: r } : r;
  };
  return { ejecutor, prompts, llamadas };
}

beforeEach(async () => {
  ({ db } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { tono: "Cercano y directo", cliente_ideal: "Dueñas de pequeñas tiendas", oferta: "Mentoría de ventas" } }));
  video = videoCompetencia("Hola, el error que casi todos cometen al vender es no preguntar. Mira este caso real.");
});

afterEach(() => fijarEjecutorIA(null));

function videoCompetencia(transcripcion: string | null): string {
  const cuenta = nuevoId(), v = nuevoId(), t = "2026-12-01T00:00:00Z";
  db.prepare("INSERT INTO cuenta_competencia (id, marca_id, persona_id, red, usuario, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', ?, ?, ?)").run(cuenta, ids.marca_id, ids.persona_id, `rival_${cuenta}`, t, t);
  db.prepare("INSERT INTO video_competencia (id, marca_id, persona_id, cuenta_competencia_id, url, transcripcion, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(v, ids.marca_id, ids.persona_id, cuenta, `https://instagram.com/reel/${v}`, transcripcion, t, t);
  return v;
}

const pedirEstructura = (cuerpo: unknown) => estructuras.POST(peticion("POST", "/api/estructuras", { cookie, cuerpo }));
const pedirGuion = (cuerpo: unknown) => guiones.POST(peticion("POST", "/api/guiones", { cookie, cuerpo }));
const cuenta = (tabla: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get() as { n: number }).n;

describe("POST /api/estructuras", () => {
  it("respuesta válida de Claude → 201 y se guarda", async () => {
    const f = claudeFalso();
    fijarEjecutorIA(f.ejecutor);
    const r = await pedirEstructura({ video_competencia_id: video });
    expect(r.status).toBe(201);
    const { estructura } = await r.json();
    expect(estructura).toMatchObject({ video_competencia_id: video, nombre: "Gancho de error común", pasos: ESTRUCTURA.pasos });
    expect(estructura.id).toBeTruthy();
    expect(estructura.creado_en).toBeTruthy();
    const fila = db.prepare("SELECT nombre, pasos_json FROM estructura WHERE id = ?").get(estructura.id) as { nombre: string; pasos_json: string };
    expect(fila.nombre).toBe("Gancho de error común");
    expect(JSON.parse(fila.pasos_json)).toEqual(ESTRUCTURA.pasos);
    // El prompt lleva la transcripción del vídeo.
    expect(f.prompts).toHaveLength(1);
    expect(f.prompts[0]).toContain("no preguntar");
  });

  it("FR-008/FR-009: el nombre y los resúmenes se piden en el idioma de los textos de la marca", async () => {
    await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { idioma_textos: "en" } }));
    const f = claudeFalso();
    fijarEjecutorIA(f.ejecutor);
    expect((await pedirEstructura({ video_competencia_id: video })).status).toBe(201);
    expect(f.prompts[0]).toContain("Escribe el nombre y los resúmenes en inglés.");
    expect(f.prompts[0]).not.toMatch(/resúmenes en español/);
  });

  it("en español latino, la estructura también pide «AI» y no «IA»", async () => {
    await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { idioma_textos: "latino" } }));
    const f = claudeFalso();
    fijarEjecutorIA(f.ejecutor);
    expect((await pedirEstructura({ video_competencia_id: video })).status).toBe(201);
    expect(f.prompts[0]).toContain("Escribe el nombre y los resúmenes en español latino.");
    expect(f.prompts[0]).toContain("escribe «AI» y nunca «IA»");
  });

  it("acepta el JSON dentro de un bloque de código", async () => {
    fijarEjecutorIA(claudeFalso({ respuesta: "Aquí tienes:\n```json\n" + JSON.stringify(ESTRUCTURA) + "\n```" }).ejecutor);
    expect((await pedirEstructura({ video_competencia_id: video })).status).toBe(201);
  });

  it("salida que no es JSON → 502 respuesta_invalida, nada guardado y error en Logs", async () => {
    fijarEjecutorIA(claudeFalso({ respuesta: "Lo siento, no puedo hacer eso." }).ejecutor);
    const r = await pedirEstructura({ video_competencia_id: video });
    expect(r.status).toBe(502);
    expect((await r.json()).error.codigo).toBe("respuesta_invalida");
    expect(cuenta("estructura")).toBe(0);
    const lista = (await (await errores.GET(peticion("GET", "/api/errores", { cookie }))).json()).errores;
    expect(lista.some((e: { sitio: string }) => e.sitio.includes("/api/estructuras"))).toBe(true);
  });

  it("JSON con otra forma (sin pasos o con un tipo raro) también es respuesta_invalida", async () => {
    fijarEjecutorIA(claudeFalso({ respuesta: JSON.stringify({ nombre: "X", pasos: [{ tipo: "chiste", resumen: "a" }] }) }).ejecutor);
    expect((await pedirEstructura({ video_competencia_id: video })).status).toBe(502);
    fijarEjecutorIA(claudeFalso({ respuesta: JSON.stringify({ nombre: "X" }) }).ejecutor);
    expect((await pedirEstructura({ video_competencia_id: video })).status).toBe(502);
    expect(cuenta("estructura")).toBe(0);
  });

  it("Claude falla al ejecutarse (código ≠ 0) → 502 y nada guardado", async () => {
    fijarEjecutorIA(claudeFalso({ respuesta: { codigo: 1, salida: "error interno" } }).ejecutor);
    expect((await pedirEstructura({ video_competencia_id: video })).status).toBe(502);
    expect(cuenta("estructura")).toBe(0);
  });

  it("Claude no conectado → 409 claude_no_conectado con instrucciones y sin llamar al modelo", async () => {
    const f = claudeFalso({ conectado: false });
    fijarEjecutorIA(f.ejecutor);
    const r = await pedirEstructura({ video_competencia_id: video });
    expect(r.status).toBe(409);
    const e = (await r.json()).error;
    expect(e.codigo).toBe("claude_no_conectado");
    expect(e.mensaje).toContain("claude auth login");
    expect(f.prompts).toHaveLength(0);
    expect(cuenta("estructura")).toBe(0);
  });

  it("Claude no instalado → 409 claude_no_conectado", async () => {
    fijarEjecutorIA(async () => ({ codigo: null, salida: "", fallo: "no_instalado" }));
    const r = await pedirEstructura({ video_competencia_id: video });
    expect(r.status).toBe(409);
    expect((await r.json()).error.codigo).toBe("claude_no_conectado");
  });

  it("vídeo sin transcripción → 409 sin_transcripcion y no llama a Claude", async () => {
    const f = claudeFalso();
    fijarEjecutorIA(f.ejecutor);
    const r = await pedirEstructura({ video_competencia_id: videoCompetencia(null) });
    expect(r.status).toBe(409);
    expect((await r.json()).error.codigo).toBe("sin_transcripcion");
    expect(f.llamadas).toHaveLength(0);
  });

  it("datos_invalidos si falta el id y no_encontrado si no existe", async () => {
    fijarEjecutorIA(claudeFalso().ejecutor);
    expect((await pedirEstructura({})).status).toBe(400);
    const r = await pedirEstructura({ video_competencia_id: "NO-EXISTE" });
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe("no_encontrado");
  });

  it("sin sesión → 401", async () => {
    const r = await estructuras.POST(peticion("POST", "/api/estructuras", { cuerpo: { video_competencia_id: video } }));
    expect(r.status).toBe(401);
  });

  it("no llama al modelo con -p cuando solo se comprueba la sesión, y el modelo se llama sin herramientas", async () => {
    const f = claudeFalso();
    fijarEjecutorIA(f.ejecutor);
    await pedirEstructura({ video_competencia_id: video });
    const llamadaModelo = f.llamadas.find((a) => a.includes("-p"))!;
    expect(llamadaModelo).toContain("--tools");
    expect(llamadaModelo[llamadaModelo.indexOf("--tools") + 1]).toBe("");
  });
});

describe("POST /api/guiones", () => {
  let estructura: string;
  beforeEach(async () => {
    fijarEjecutorIA(claudeFalso().ejecutor);
    estructura = (await (await pedirEstructura({ video_competencia_id: video })).json()).estructura.id;
  });

  it("respuesta válida → 201 y se guarda con el idioma de la marca por defecto", async () => {
    const f = claudeFalso({ respuesta: JSON.stringify({ texto: "¿Sabes por qué no vendes? Porque no preguntas." }) });
    fijarEjecutorIA(f.ejecutor);
    const r = await pedirGuion({ estructura_id: estructura, tema: "Cómo cerrar más ventas" });
    expect(r.status).toBe(201);
    const { guion } = await r.json();
    expect(guion).toMatchObject({ estructura_id: estructura, tema: "Cómo cerrar más ventas", texto: "¿Sabes por qué no vendes? Porque no preguntas.", idioma: "neutro", version: 1 });
    const fila = db.prepare("SELECT tema, texto, version, estructura_id FROM guion WHERE id = ?").get(guion.id) as Record<string, unknown>;
    expect(fila).toMatchObject({ tema: "Cómo cerrar más ventas", version: 1, estructura_id: estructura });
    // El prompt lleva el tono, el cliente ideal, la oferta, el tema y la estructura.
    const p = f.prompts[0];
    for (const trozo of ["Cercano y directo", "Dueñas de pequeñas tiendas", "Mentoría de ventas", "Cómo cerrar más ventas", "Afirma que casi todos cometen un error."]) {
      expect(p).toContain(trozo);
    }
  });

  it.each([
    ["neutro", "español neutro"],
    ["latino", "español latino"],
    ["es-ES", "español de España"],
    ["en", "inglés"],
  ])("el idioma pedido (%s) llega al prompt", async (idioma, frase) => {
    const f = claudeFalso({ respuesta: JSON.stringify({ texto: "Texto." }) });
    fijarEjecutorIA(f.ejecutor);
    const r = await pedirGuion({ estructura_id: estructura, tema: "Tema", idioma });
    expect(r.status).toBe(201);
    expect((await r.json()).guion.idioma).toBe(idioma);
    expect(f.prompts[0]).toContain(frase);
  });

  it("sin idioma usa el de la marca", async () => {
    await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { idioma_textos: "es-ES" } }));
    const f = claudeFalso({ respuesta: JSON.stringify({ texto: "Texto." }) });
    fijarEjecutorIA(f.ejecutor);
    const r = await pedirGuion({ estructura_id: estructura, tema: "Tema" });
    expect((await r.json()).guion.idioma).toBe("es-ES");
    expect(f.prompts[0]).toContain("español de España");
  });

  it("salida que no es JSON → 502 respuesta_invalida, nada guardado, error en Logs", async () => {
    fijarEjecutorIA(claudeFalso({ respuesta: "Claro, aquí está tu guion: ..." }).ejecutor);
    const r = await pedirGuion({ estructura_id: estructura, tema: "Tema" });
    expect(r.status).toBe(502);
    expect((await r.json()).error.codigo).toBe("respuesta_invalida");
    expect(cuenta("guion")).toBe(0);
    const lista = (await (await errores.GET(peticion("GET", "/api/errores", { cookie }))).json()).errores;
    expect(lista.some((e: { sitio: string }) => e.sitio.includes("/api/guiones"))).toBe(true);
  });

  it("JSON sin texto → 502", async () => {
    fijarEjecutorIA(claudeFalso({ respuesta: JSON.stringify({ guion: "x" }) }).ejecutor);
    expect((await pedirGuion({ estructura_id: estructura, tema: "Tema" })).status).toBe(502);
    expect(cuenta("guion")).toBe(0);
  });

  it("Claude no conectado → 409 claude_no_conectado con instrucciones", async () => {
    fijarEjecutorIA(claudeFalso({ conectado: false }).ejecutor);
    const r = await pedirGuion({ estructura_id: estructura, tema: "Tema" });
    expect(r.status).toBe(409);
    const e = (await r.json()).error;
    expect(e.codigo).toBe("claude_no_conectado");
    expect(e.mensaje).toContain("claude auth login");
  });

  it("datos inválidos (sin tema, idioma raro) → 400; estructura inexistente → 404", async () => {
    fijarEjecutorIA(claudeFalso().ejecutor);
    expect((await pedirGuion({ estructura_id: estructura })).status).toBe(400);
    expect((await pedirGuion({ estructura_id: estructura, tema: "  " })).status).toBe(400);
    expect((await pedirGuion({ estructura_id: estructura, tema: "T", idioma: "klingon" })).status).toBe(400);
    expect((await pedirGuion({ tema: "T" })).status).toBe(400);
    const r = await pedirGuion({ estructura_id: "NO-EXISTE", tema: "T" });
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe("no_encontrado");
  });
});

describe("en modo simulación sin ejecutor inyectado", () => {
  // Las pruebas corren con MCLIPS_SIMULAR=1 y aquí no se inyecta nada: se usan las respuestas grabadas por sitio.
  it("estructura: devuelve una estructura grabada y no llama a Claude de verdad", async () => {
    const r = await pedirEstructura({ video_competencia_id: video });
    expect(r.status).toBe(201);
    const { estructura } = await r.json();
    expect(estructura.nombre).toBeTruthy();
    expect(estructura.pasos.length).toBeGreaterThan(0);
  });

  it("guion: devuelve un guion grabado a partir de la estructura", async () => {
    const e = (await (await pedirEstructura({ video_competencia_id: video })).json()).estructura;
    const r = await pedirGuion({ estructura_id: e.id, tema: "Tres consejos para grabar mejor" });
    expect(r.status).toBe(201);
    expect((await r.json()).guion.texto).toBeTruthy();
  });
});

// R3-11 (pasada real): la estructura guardó los hechos de la competencia («pasó de cajero en una gasolinera a un
// millón en seis meses», su masterclass y su palabra «clase») y el guion los contó en primera persona como si fueran de
// la marca. La estructura tiene que ser un molde sin esos datos y el guion no puede atribuirse logros ni ofertas ajenas.
describe("R3-11 · el guion no copia la historia ni la oferta de la competencia", () => {
  it("la estructura pide resúmenes genéricos, sin cifras, nombres, historia personal ni oferta del vídeo", async () => {
    const f = claudeFalso();
    fijarEjecutorIA(f.ejecutor);
    expect((await pedirEstructura({ video_competencia_id: video })).status).toBe(201);
    const p = f.prompts.at(-1)!;
    expect(p).toMatch(/molde/i);
    expect(p).toMatch(/sin (las )?cifras/i);
    expect(p).toMatch(/historia personal/i);
    expect(p).toMatch(/oferta/i);
  });

  it("el guion usa la estructura solo como molde y no se atribuye logros, cifras ni ofertas que no estén en la marca", async () => {
    const f = claudeFalso({ respuesta: JSON.stringify(ESTRUCTURA) });
    fijarEjecutorIA(f.ejecutor);
    const e = (await (await pedirEstructura({ video_competencia_id: video })).json()).estructura as { id: string };
    const g = claudeFalso({ respuesta: JSON.stringify({ texto: "Guion." }) });
    fijarEjecutorIA(g.ejecutor);
    expect((await pedirGuion({ estructura_id: e.id, tema: "Vender sin miedo" })).status).toBe(201);
    const p = g.prompts.at(-1)!;
    expect(p).toMatch(/solo como molde/i);
    expect(p).toMatch(/no (te )?atribuyas|nunca atribuyas/i);
    expect(p).toMatch(/\[.+\]/); // hueco entre corchetes para lo que la marca no da
  });
});
