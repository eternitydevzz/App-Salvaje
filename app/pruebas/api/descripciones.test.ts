// POST /api/clips/:id/descripciones (contrato, regla 24; FR-024): gancho y descripción con 5 hashtags por versión,
// escritos por Claude. Siempre con el ejecutor falso (fijarEjecutorIA): nunca `claude -p` de verdad.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as marcaRuta from "@/app/api/marca/route";
import * as descripciones from "@/app/api/clips/[id]/descripciones/route";
import * as errores from "@/app/api/errores/route";
import { fijarEjecutorIA } from "@/lib/ia";
import type { Ejecutor, ResultadoEjecucion } from "@/integraciones/comun/ejecutor";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
const T = "2026-12-01T00:00:00Z";

const PALABRAS = [
  { texto: "zanahoria", inicio: 9.0, fin: 9.4 }, // fuera del clip (10–16)
  { texto: "Nadie", inicio: 10.5, fin: 11.0 },
  { texto: "pregunta", inicio: 11.1, fin: 11.6 },
  { texto: "nunca.", inicio: 12.0, fin: 12.5 },
  { texto: "berenjena", inicio: 15.8, fin: 16.2 }, // acaba después del final del clip: fuera
  { texto: "calabaza", inicio: 17.0, fin: 17.4 },
];
const FORMATOS = ["base", "vertical_completo", "franjas_titulo", "titulo_subrayado", "titulo_desaparece"];
const HASHTAGS = ["#ventas", "#emprender", "#tiendas", "#negocio_local", "#mentoria2026"];

/** Ejecutor de mentira: contesta el estado de la sesión y, a las llamadas `-p`, lo que se le diga. */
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

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { nombre: "Tiendas Vivas", tono: "Cercano y directo", cliente_ideal: "Dueñas de pequeñas tiendas", oferta: "Mentoría de ventas" } }));
});
afterEach(() => fijarEjecutorIA(null));

/** Bruto (con o sin transcripción) y un clip de 10 a 16 s. */
function clipConBruto(conTranscripcion = true): string {
  const bruto = nuevoId(), clip = nuevoId();
  let tr: string | null = null;
  if (conTranscripcion) {
    tr = `brutos/${bruto}/transcripcion.json`;
    fs.mkdirSync(path.join(datos, `brutos/${bruto}`), { recursive: true });
    fs.writeFileSync(path.join(datos, tr), JSON.stringify({ idioma: "es", palabras: PALABRAS }));
  }
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, transcripcion_ruta, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?, ?)").run(bruto, ids.marca_id, ids.persona_id, tr, T, T);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 10, 16, 'clips/x.mp4', ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, T, T);
  return clip;
}

function version(clip: string, formato: string, i: number, eliminada = false): string {
  const id = nuevoId(), creado = `2026-12-01T00:00:0${i}Z`;
  db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, ruta, limpio, creado_en, actualizado_en, eliminado_en) VALUES (?, ?, ?, ?, ?, 'v.mp4', 1, ?, ?, ?)").run(
    id, ids.marca_id, ids.persona_id, clip, formato, creado, creado, eliminada ? creado : null,
  );
  return id;
}

/** Un clip transcrito con sus 5 versiones. */
function clipConVersiones(): { clip: string; versiones: string[] } {
  const clip = clipConBruto();
  return { clip, versiones: FORMATOS.map((f, i) => version(clip, f, i + 1)) };
}

/** Respuesta válida de Claude para esas versiones; `cambiar` la estropea a propósito. */
function respuesta(versiones: string[], cambiar: (j: { hashtags: unknown[]; versiones: Record<string, unknown>[] }) => void = () => {}): string {
  const j = {
    hashtags: [...HASHTAGS] as unknown[],
    versiones: versiones.map((id, i) => ({ id, gancho: `El error que te cuesta ventas ${i + 1}`, descripcion: `Por qué nadie te compra (versión ${i + 1}). Comenta «vender».` })) as Record<string, unknown>[],
  };
  cambiar(j);
  return JSON.stringify(j);
}

const pedir = (clip: string, cuerpo: unknown = {}, conCookie = true) =>
  descripciones.POST(peticion("POST", `/api/clips/${clip}/descripciones`, conCookie ? { cookie, cuerpo } : { cuerpo }), params({ id: clip }));
const guardadas = (clip: string) =>
  db.prepare("SELECT id, gancho, descripcion FROM version WHERE clip_id = ? ORDER BY creado_en").all(clip) as { id: string; gancho: string | null; descripcion: string | null }[];

describe("POST /api/clips/:id/descripciones", () => {
  it("respuesta válida → 200, guarda gancho y descripción + línea en blanco + los 5 hashtags en cada versión", async () => {
    const { clip, versiones } = clipConVersiones();
    const f = claudeFalso({ respuesta: respuesta(versiones) });
    fijarEjecutorIA(f.ejecutor);
    const r = await pedir(clip, { tema: "Cómo cerrar más ventas" });
    expect(r.status, await r.clone().text()).toBe(200);
    const cuerpo = await r.json();
    expect(cuerpo.hashtags).toEqual(HASHTAGS);
    expect(cuerpo.versiones).toHaveLength(5);
    const finales = versiones.map((id, i) => ({
      id,
      formato: FORMATOS[i],
      gancho: `El error que te cuesta ventas ${i + 1}`,
      descripcion: `Por qué nadie te compra (versión ${i + 1}). Comenta «vender».\n\n${HASHTAGS.join(" ")}`,
    }));
    expect(cuerpo.versiones).toEqual(finales);
    expect(guardadas(clip)).toEqual(finales.map(({ id, gancho, descripcion }) => ({ id, gancho, descripcion })));

    // El prompt lleva solo las palabras del tramo del clip, la marca, el tema y las versiones (id y formato).
    expect(f.prompts).toHaveLength(1);
    const p = f.prompts[0];
    expect(p).toContain("Nadie pregunta nunca.");
    for (const fuera of ["zanahoria", "berenjena", "calabaza"]) expect(p).not.toContain(fuera);
    for (const trozo of ["Tiendas Vivas", "Cercano y directo", "Dueñas de pequeñas tiendas", "Mentoría de ventas", "Cómo cerrar más ventas", ...versiones, ...FORMATOS]) {
      expect(p).toContain(trozo);
    }
    // Queda en actividad como clip.descripciones.
    const act = db.prepare("SELECT tipo, resultado FROM actividad WHERE tipo = 'clip.descripciones'").all() as { resultado: string }[];
    expect(act).toEqual([{ tipo: "clip.descripciones", resultado: "ok" }]);
  });

  it("acepta la lista de versiones en otro orden y sin tema", async () => {
    const { clip, versiones } = clipConVersiones();
    fijarEjecutorIA(claudeFalso({ respuesta: respuesta(versiones, (j) => j.versiones.reverse()) }).ejecutor);
    const r = await pedir(clip);
    expect(r.status).toBe(200);
    expect((await r.json()).versiones.map((v: { id: string }) => v.id)).toEqual(versiones);
  });

  it("solo cuenta las versiones no borradas", async () => {
    const clip = clipConBruto();
    const vivas = [version(clip, "base", 1), version(clip, "franjas_titulo", 2)];
    const borrada = version(clip, "titulo_subrayado", 3, true);
    const f = claudeFalso({ respuesta: respuesta(vivas) });
    fijarEjecutorIA(f.ejecutor);
    expect((await pedir(clip)).status).toBe(200);
    expect(f.prompts[0]).not.toContain(borrada);
    expect(guardadas(clip).find((v) => v.id === borrada)?.descripcion).toBeNull();
  });

  it.each([
    ["neutro", "español neutro"],
    ["latino", "español latino"],
    ["es-ES", "español de España"],
    ["en", "inglés"],
  ])("el idioma pedido (%s) llega al prompt", async (idioma, frase) => {
    const { clip, versiones } = clipConVersiones();
    const f = claudeFalso({ respuesta: respuesta(versiones) });
    fijarEjecutorIA(f.ejecutor);
    expect((await pedir(clip, { idioma })).status).toBe(200);
    expect(f.prompts[0]).toContain(frase);
  });

  it("sin idioma usa el de la marca", async () => {
    await marcaRuta.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { idioma_textos: "latino" } }));
    const { clip, versiones } = clipConVersiones();
    const f = claudeFalso({ respuesta: respuesta(versiones) });
    fijarEjecutorIA(f.ejecutor);
    expect((await pedir(clip)).status).toBe(200);
    expect(f.prompts[0]).toContain("español latino");
  });

  const MALAS: [string, (j: { hashtags: unknown[]; versiones: Record<string, unknown>[] }) => void][] = [
    ["4 hashtags", (j) => j.hashtags.pop()],
    ["6 hashtags", (j) => j.hashtags.push("#extra")],
    ["hashtags repetidos", (j) => (j.hashtags[4] = "#ventas")],
    ["hashtag sin #", (j) => (j.hashtags[0] = "ventas")],
    ["hashtag con espacio", (j) => (j.hashtags[0] = "#mis ventas")],
    ["hashtag con guion", (j) => (j.hashtags[0] = "#mis-ventas")],
    ["hashtag solo #", (j) => (j.hashtags[0] = "#")],
    ["hashtag que no es texto", (j) => (j.hashtags[0] = 7)],
    ["falta una versión", (j) => j.versiones.pop()],
    ["sobra una versión", (j) => j.versiones.push({ id: "OTRA", gancho: "Uno dos tres cuatro", descripcion: "x" })],
    ["versión repetida", (j) => (j.versiones[4] = { ...j.versiones[0] })],
    ["gancho de 3 palabras", (j) => (j.versiones[0].gancho = "Uno dos tres")],
    ["gancho de 10 palabras", (j) => (j.versiones[0].gancho = "uno dos tres cuatro cinco seis siete ocho nueve diez")],
    ["gancho con emoji", (j) => (j.versiones[0].gancho = "El error que te cuesta 🔥")],
    ["gancho que no es texto", (j) => (j.versiones[0].gancho = null)],
    ["descripción vacía", (j) => (j.versiones[0].descripcion = "  ")],
    ["descripción final de más de 2.200 caracteres", (j) => (j.versiones[0].descripcion = "a".repeat(2200 - 2 - HASHTAGS.join(" ").length + 1))],
  ];

  it.each(MALAS)("%s → 502 respuesta_invalida, nada guardado y error en Logs", async (_nombre, estropear) => {
    const { clip, versiones } = clipConVersiones();
    fijarEjecutorIA(claudeFalso({ respuesta: respuesta(versiones, estropear) }).ejecutor);
    const r = await pedir(clip);
    expect(r.status).toBe(502);
    expect((await r.json()).error.codigo).toBe("respuesta_invalida");
    expect(guardadas(clip).every((v) => v.gancho === null && v.descripcion === null)).toBe(true);
    const lista = (await (await errores.GET(peticion("GET", "/api/errores", { cookie }))).json()).errores;
    expect(lista.some((e: { sitio: string }) => e.sitio.includes("/descripciones"))).toBe(true);
  });

  it("la descripción final de 2.200 caracteres justos sí vale", async () => {
    const { clip, versiones } = clipConVersiones();
    fijarEjecutorIA(claudeFalso({ respuesta: respuesta(versiones, (j) => (j.versiones[0].descripcion = "a".repeat(2200 - 2 - HASHTAGS.join(" ").length))) }).ejecutor);
    const r = await pedir(clip);
    expect(r.status).toBe(200);
    expect((await r.json()).versiones[0].descripcion).toHaveLength(2200);
  });

  it("salida que no es JSON → 502 y nada guardado", async () => {
    const { clip } = clipConVersiones();
    fijarEjecutorIA(claudeFalso({ respuesta: "Claro, aquí tienes las descripciones…" }).ejecutor);
    const r = await pedir(clip);
    expect(r.status).toBe(502);
    expect((await r.json()).error.codigo).toBe("respuesta_invalida");
    expect(guardadas(clip).every((v) => v.descripcion === null)).toBe(true);
  });

  it("Claude no conectado → 409 claude_no_conectado sin llamar al modelo", async () => {
    const { clip } = clipConVersiones();
    const f = claudeFalso({ conectado: false });
    fijarEjecutorIA(f.ejecutor);
    const r = await pedir(clip);
    expect(r.status).toBe(409);
    const e = (await r.json()).error;
    expect(e.codigo).toBe("claude_no_conectado");
    expect(e.mensaje).toContain("claude auth login");
    expect(f.prompts).toHaveLength(0);
  });

  it("clip sin versiones (o solo borradas) → 409 sin_versiones sin llamar a Claude", async () => {
    const f = claudeFalso();
    fijarEjecutorIA(f.ejecutor);
    const clip = clipConBruto();
    version(clip, "base", 1, true);
    const r = await pedir(clip);
    expect(r.status).toBe(409);
    expect((await r.json()).error.codigo).toBe("sin_versiones");
    expect(f.llamadas).toHaveLength(0);
  });

  it("bruto sin transcribir → 409 sin_transcripcion sin llamar a Claude", async () => {
    const f = claudeFalso();
    fijarEjecutorIA(f.ejecutor);
    const clip = clipConBruto(false);
    version(clip, "base", 1);
    const r = await pedir(clip);
    expect(r.status).toBe(409);
    expect((await r.json()).error.codigo).toBe("sin_transcripcion");
    expect(f.llamadas).toHaveLength(0);
  });

  it("datos inválidos → 400; clip inexistente → 404; sin sesión → 401", async () => {
    const { clip } = clipConVersiones();
    const f = claudeFalso();
    fijarEjecutorIA(f.ejecutor);
    expect((await pedir(clip, { tema: 7 })).status).toBe(400);
    expect((await pedir(clip, { idioma: "klingon" })).status).toBe(400);
    const r = await pedir("NO-EXISTE");
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe("no_encontrado");
    expect((await pedir(clip, {}, false)).status).toBe(401);
    expect(f.llamadas).toHaveLength(0);
  });

  it("en modo simulación sin ejecutor inyectado no llama a Claude: responde la simulación (200, una entrada por versión)", async () => {
    const { clip, versiones } = clipConVersiones();
    const r = await pedir(clip);
    expect(r.status).toBe(200);
    expect((await r.json()).versiones.map((v: { id: string }) => v.id)).toEqual(versiones);
  });
});

// Hallazgo 1 del informe 32 §9: la descripción pide comentar la MISMA palabra que dice el cierre del clip editado
// (regla 48: cta.keyword del spec de la edición). El clip editado sale de un trabajo `reelkit` hecho cuyo
// resultado lleva datos.clip_id; su entrada lleva la ruta del spec.json de la edición.
describe("POST /api/clips/:id/descripciones · la palabra del cierre del clip editado", () => {
  /** Simula una edición hecha: datos/ediciones/<id>/spec.json con esa palabra y el trabajo reelkit que dejó `clip`. */
  function edicionHecha(clip: string, keyword: unknown, opciones: { estado?: string; rutaSpec?: (carpeta: string) => string } = {}) {
    const ed = nuevoId();
    const carpeta = path.join(datos, "ediciones", ed);
    fs.mkdirSync(carpeta, { recursive: true });
    fs.writeFileSync(path.join(carpeta, "spec.json"), JSON.stringify({ escenas: [], cta: { keyword, texto: "Comenta" } }));
    const spec = opciones.rutaSpec ? opciones.rutaSpec(carpeta) : path.join(carpeta, "spec.json");
    db.prepare("INSERT INTO trabajo (id, marca_id, persona_id, tipo, pesado, estado, entrada_json, resultado_json, creado_en, actualizado_en) VALUES (?, ?, ?, 'reelkit', 1, ?, ?, ?, ?, ?)").run(
      nuevoId(), ids.marca_id, ids.persona_id, opciones.estado ?? "hecho",
      JSON.stringify({ entradas: { video: "/x/clip.mp4", spec }, opciones: {}, dominio: { clip_id: "ORIGINAL", estilo_id: "E" } }),
      JSON.stringify({ archivos: [], datos: { clip_id: clip } }), T, T,
    );
  }
  const conPalabra = (palabra: string) => (j: { versiones: Record<string, unknown>[] }) => {
    for (const [i, v] of j.versiones.entries()) v.descripcion = `Por qué nadie te compra (versión ${i + 1}). Comenta ${palabra} y te la envío.`;
  };

  it("el prompt pide comentar exactamente la palabra del cierre; respuesta que la usa → 200", async () => {
    const { clip, versiones } = clipConVersiones();
    edicionHecha(clip, "GUÍA");
    const f = claudeFalso({ respuesta: respuesta(versiones, conPalabra("«guía»")) });
    fijarEjecutorIA(f.ejecutor);
    const r = await pedir(clip);
    expect(r.status, await r.clone().text()).toBe(200);
    expect(f.prompts[0]).toContain("«GUÍA»");
  });

  it("alguna descripción no pide esa palabra → 502 respuesta_invalida y nada guardado", async () => {
    const { clip, versiones } = clipConVersiones();
    edicionHecha(clip, "GUÍA");
    fijarEjecutorIA(claudeFalso({ respuesta: respuesta(versiones, (j) => { conPalabra("GUÍA")(j); j.versiones[3].descripcion = "Comenta «quiero» y te la envío."; }) }).ejecutor);
    const r = await pedir(clip);
    expect(r.status).toBe(502);
    expect((await r.json()).error.codigo).toBe("respuesta_invalida");
    expect(guardadas(clip).every((v) => v.descripcion === null)).toBe(true);
  });

  it("la carpeta de datos se movió (ruta vieja en el trabajo) → la busca en la carpeta de datos actual", async () => {
    const { clip, versiones } = clipConVersiones();
    edicionHecha(clip, "GUÍA", { rutaSpec: (c) => `/Volumes/Disco-viejo/MaestriaClips/ediciones/${path.basename(c)}/spec.json` });
    const f = claudeFalso({ respuesta: respuesta(versiones, conPalabra("GUÍA")) });
    fijarEjecutorIA(f.ejecutor);
    expect((await pedir(clip)).status).toBe(200);
    expect(f.prompts[0]).toContain("«GUÍA»");
  });

  it.each([
    ["clip sin edición", null],
    ["edición sin terminar (fallida)", "fallido"],
    ["spec con el relleno «PALABRA»", "PALABRA"],
    ["spec sin palabra", ""],
  ])("%s → el prompt no impone palabra y cualquier llamada a la acción vale", async (_n, caso) => {
    const { clip, versiones } = clipConVersiones();
    if (caso === "fallido") edicionHecha(clip, "GUÍA", { estado: "fallido" });
    else if (caso !== null) edicionHecha(clip, caso);
    const f = claudeFalso({ respuesta: respuesta(versiones) });
    fijarEjecutorIA(f.ejecutor);
    expect((await pedir(clip)).status).toBe(200);
    expect(f.prompts[0]).not.toContain("palabra exacta");
  });

  it("la palabra de un clip editado de OTRA marca no cuenta", async () => {
    const { clip, versiones } = clipConVersiones();
    edicionHecha(clip, "GUÍA");
    db.pragma("foreign_keys = OFF"); // solo para fingir el trabajo de otra marca sin crearla entera
    db.prepare("UPDATE trabajo SET marca_id = 'OTRA'").run();
    db.pragma("foreign_keys = ON");
    const f = claudeFalso({ respuesta: respuesta(versiones) });
    fijarEjecutorIA(f.ejecutor);
    expect((await pedir(clip)).status).toBe(200);
    expect(f.prompts[0]).not.toContain("GUÍA");
  });

  it("en modo simulación, las descripciones simuladas piden la palabra del cierre (200)", async () => {
    const { clip } = clipConVersiones();
    edicionHecha(clip, "GUÍA");
    const r = await pedir(clip);
    expect(r.status, await r.clone().text()).toBe(200);
    for (const v of (await r.json()).versiones) expect(v.descripcion).toContain("GUÍA");
  });
});
