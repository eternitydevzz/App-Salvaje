// Q2-2: una publicación «pendiente» sin id de Zernio (409 de duplicado sin post hallado, o envío sin respuesta) no se
// queda así para siempre. El lector horario la repasa: pasados 10 min busca el post en Zernio (la misma búsqueda que el
// reintento, solo GET). Si lo encuentra guarda el id y la lectura normal la marca publicada; si pasan 24 h y no está,
// pasa a «fallida» con un error claro (en español y, derivado, en inglés).
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prepararApp } from "../ayuda";
import { crearCuenta } from "@/lib/sesion";
import { nuevoId } from "@/lib/ulid";
import { guardarClave } from "@/lib/conexiones";
import { leerMetricasAhora } from "@/lib/metricas";
import { resolverDudosas, publicacionesEnVuelo, ERROR_DUDOSA_NO_APARECE, errorEnDePublicacion, listarPublicaciones } from "@/lib/publicaciones";
import { iniciarLectorHorario, olvidarLector, type LectorHorario } from "@/lib/lector-horario";
import { fetchFalso } from "@/integraciones/comun/fetch-falso";
import type Database from "better-sqlite3";

let db: Database.Database;
let ids: { marca_id: string; persona_id: string };
let cuenta: string;
const AHORA = new Date("2026-12-10T12:00:00Z");
const hace = (min: number) => new Date(AHORA.getTime() - min * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
const TEXTO = "Mi Trial Reel";
const g = (status: number, cuerpo: unknown) => ({ _origen: "prueba", status, cuerpo });

beforeEach(() => {
  ({ db } = prepararApp());
  const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
  ids = { marca_id: c.marca.id, persona_id: c.persona.id };
  cuenta = nuevoId();
  db.prepare("INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, zernio_cuenta_id, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', 'estudio', 'Z1', 'a', 'a')").run(cuenta, ids.marca_id, ids.persona_id);
});

/** Publicación pendiente sin id de Zernio y con su error anotado (lo que deja un 409 sin post hallado). */
/** `texto`: el que se mandó (columna de la 0011); por defecto, la descripción. `enviada_hace_min`: el último envío (actualizado_en). */
function dudosa(o: { creada_hace_min: number; enviada_hace_min?: number; descripcion?: string; texto?: string | null; zernio?: string | null; borrada?: boolean; cuentaSocial?: string }): string {
  const t = "2026-12-01T00:00:00Z";
  const bruto = nuevoId(), clip = nuevoId(), v = nuevoId(), p = nuevoId();
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(bruto, ids.marca_id, ids.persona_id, t, t);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 30, ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, t, t);
  db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, descripcion, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'vertical_completo', ?, 1, ?, ?)").run(v, ids.marca_id, ids.persona_id, clip, o.descripcion ?? TEXTO, t, t);
  const e = nuevoId();
  db.prepare("INSERT INTO error_app (id, marca_id, persona_id, sitio, texto, veces, primero_en, ultimo_en, creado_en, actualizado_en) VALUES (?, ?, ?, 'publicar.zernio', ?, 1, ?, ?, ?, ?)").run(
    e, ids.marca_id, ids.persona_id, `duplicado (409): Zernio dice que ya tenía este contenido en @estudio, pero no encontré su publicación (${p}).`, t, t, t, t,
  );
  const creada = hace(o.creada_hace_min);
  const enviada = hace(o.enviada_hace_min ?? o.creada_hace_min);
  const texto = o.texto === undefined ? (o.descripcion ?? TEXTO) : o.texto;
  db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, zernio_post_id, error_id, texto, creado_en, actualizado_en, eliminado_en) VALUES (?, ?, ?, ?, ?, 'trial', 'pendiente', ?, ?, ?, ?, ?, ?)").run(
    p, ids.marca_id, ids.persona_id, v, o.cuentaSocial ?? cuenta, o.zernio ?? null, e, texto, creada, enviada, o.borrada ? creada : null,
  );
  return p;
}

const fila = (id: string) => db.prepare("SELECT estado, zernio_post_id, error_id, publicada_en FROM publicacion WHERE id = ?").get(id) as { estado: string; zernio_post_id: string | null; error_id: string | null; publicada_en: string | null };
const errorDe = (id: string) => (db.prepare("SELECT e.texto FROM publicacion p JOIN error_app e ON e.id = p.error_id WHERE p.id = ?").get(id) as { texto: string } | undefined)?.texto;

/** Zernio falso: GET /v1/posts (lista, la que usa buscarDuplicado) devuelve `posts`; analíticas vacías. */
function zernio(posts: Record<string, unknown>[], status = 200) {
  return fetchFalso((metodo, url) => {
    if (metodo !== "GET") return g(500, { error: "no previsto: solo GET" });
    if (url.pathname.endsWith("/v1/posts")) return g(status, status === 200 ? { posts, pagination: { page: 1, limit: 50, pages: 1 } } : { error: "x" });
    if (url.pathname.endsWith("/v1/analytics")) return g(200, { posts: [], pagination: { page: 1, limit: 50, pages: 1 } });
    return g(404, { error: "no previsto" });
  });
}
const postDe = (o: { id: string; creado: string; status?: string; texto?: string }) => ({
  _id: o.id,
  content: o.texto ?? TEXTO,
  status: o.status ?? "published",
  createdAt: o.creado,
  publishedAt: o.status === "scheduled" ? undefined : o.creado,
  platforms: [{ platform: "instagram", accountId: "Z1", status: o.status === "scheduled" ? "pending" : "published" }],
});

describe("Q2-2: resolverDudosas (lo que hace el lector horario con las pendientes sin id)", () => {
  beforeEach(() => guardarClave(db, ids, "zernio", "zk_clave_de_prueba_q22"));

  it("con más de 10 min, la busca en Zernio (solo GET); si la encuentra guarda el id y la lectura normal la marca publicada", async () => {
    const p = dudosa({ creada_hace_min: 30 });
    const f = zernio([postDe({ id: "ZP1", creado: hace(29) })]);
    const r = await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA });
    expect(r).toEqual({ halladas: [p], fallidas: [] });
    expect(fila(p)).toMatchObject({ estado: "pendiente", zernio_post_id: "ZP1", error_id: null });
    expect(f.llamadas.every((l) => l.metodo === "GET")).toBe(true);
    // El flujo normal (actualizarPendientes en la lectura) la da por publicada con su hora.
    const l = await leerMetricasAhora(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA });
    expect(l.actualizadas).toBe(1);
    expect(fila(p)).toMatchObject({ estado: "publicada", zernio_post_id: "ZP1", publicada_en: hace(29) });
  });

  it("con menos de 10 min no se toca ni se pregunta a Zernio (puede estar enviándose)", async () => {
    const p = dudosa({ creada_hace_min: 5 });
    const f = zernio([]);
    expect(await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA })).toEqual({ halladas: [], fallidas: [] });
    expect(f.llamadas).toHaveLength(0);
    expect(fila(p).estado).toBe("pendiente");
  });

  it("no aparece y han pasado menos de 24 h: sigue pendiente y dudosa, con su error de antes", async () => {
    const p = dudosa({ creada_hace_min: 3 * 60 });
    const antes = fila(p).error_id;
    const r = await resolverDudosas(db, ids, { fetch: zernio([]).fetch, simular: false, ahora: AHORA });
    expect(r).toEqual({ halladas: [], fallidas: [] });
    expect(fila(p)).toMatchObject({ estado: "pendiente", zernio_post_id: null, error_id: antes });
  });

  it("no aparece y han pasado más de 24 h: pasa a fallida con un error claro en español (y en inglés derivado), reintentable", async () => {
    const p = dudosa({ creada_hace_min: 25 * 60 });
    const r = await resolverDudosas(db, ids, { fetch: zernio([postDe({ id: "OTRO", creado: hace(60), texto: "otro texto" })]).fetch, simular: false, ahora: AHORA });
    expect(r).toEqual({ halladas: [], fallidas: [p] });
    expect(fila(p)).toMatchObject({ estado: "fallida", zernio_post_id: null, publicada_en: null });
    expect(errorDe(p)).toBe(ERROR_DUDOSA_NO_APARECE);
    expect(ERROR_DUDOSA_NO_APARECE).toMatch(/vuelve a publicarla/);
    expect(errorEnDePublicacion(ERROR_DUDOSA_NO_APARECE)).toMatch(/publish it again/);
    const lista = listarPublicaciones(db, ids.marca_id).find((x) => x.id === p)!;
    expect(lista).toMatchObject({ estado: "fallida", error: ERROR_DUDOSA_NO_APARECE });
    const errores = db.prepare("SELECT sitio FROM error_app WHERE id = (SELECT error_id FROM publicacion WHERE id = ?)").get(p) as { sitio: string };
    expect(errores.sitio).toBe("publicar.zernio");
  });

  it("si Zernio no responde, no se da por fallida aunque pasen 24 h: sigue pendiente y el fallo queda en Logs", async () => {
    const p = dudosa({ creada_hace_min: 25 * 60 });
    const r = await resolverDudosas(db, ids, { fetch: zernio([], 500).fetch, simular: false, ahora: AHORA });
    expect(r).toEqual({ halladas: [], fallidas: [] });
    expect(fila(p).estado).toBe("pendiente");
    const logs = db.prepare("SELECT texto FROM error_app WHERE sitio = 'publicar.resolver_dudosas'").all() as { texto: string }[];
    expect(logs).toHaveLength(1);
  });

  it("no toca las borradas, las que ya tienen id ni las de otra cuenta sin id de Zernio", async () => {
    const borrada = dudosa({ creada_hace_min: 25 * 60, borrada: true });
    const conId = dudosa({ creada_hace_min: 25 * 60, zernio: "ZYA" });
    const sinZernio = nuevoId();
    db.prepare("INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, zernio_cuenta_id, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', 'otra', NULL, 'a', 'a')").run(sinZernio, ids.marca_id, ids.persona_id);
    const deOtra = dudosa({ creada_hace_min: 25 * 60, cuentaSocial: sinZernio });
    const f = zernio([]);
    expect(await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA })).toEqual({ halladas: [], fallidas: [] });
    expect(f.llamadas).toHaveLength(0);
    expect(fila(borrada).estado).toBe("pendiente");
    expect(fila(conId).estado).toBe("pendiente");
    expect(fila(deOtra).estado).toBe("pendiente");
  });

  it("sin nada que repasar no pide la clave ni llama a Zernio", async () => {
    db.prepare("DELETE FROM conexion").run();
    const f = zernio([]);
    expect(await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA })).toEqual({ halladas: [], fallidas: [] });
    expect(f.llamadas).toHaveLength(0);
  });

  it("simulado (grabada listar-posts.json): la encuentra por su texto y su cuenta", async () => {
    db.prepare("UPDATE cuenta_social SET zernio_cuenta_id = '66b2e19d8c3f5a7e9d0b1c2d' WHERE id = ?").run(cuenta);
    const momento = new Date("2026-12-08T18:30:00Z");
    const p = dudosa({ creada_hace_min: (AHORA.getTime() - new Date("2026-12-08T17:59:00Z").getTime()) / 60_000, descripcion: "Texto del Trial Reel de prueba" });
    const r = await resolverDudosas(db, ids, { simular: true, ahora: momento });
    expect(r.halladas).toEqual([p]);
    expect(fila(p).zernio_post_id).toBe("65f1c0a9e2b5af0012ab34cd");
  });
});

describe("Q2-2: el lector horario repasa las dudosas antes de leer", () => {
  let lector: LectorHorario | null = null;
  beforeEach(() => {
    vi.useFakeTimers();
    olvidarLector();
  });
  afterEach(() => {
    lector?.parar();
    lector = null;
    olvidarLector();
    vi.useRealTimers();
  });
  const resultado = { lecturas: 0, sin_datos: [] as string[], actualizadas: 0, retiradas: [] as string[], a_cero: [] as string[] };

  it("llama a resolver con la marca y la persona antes de la lectura, al arrancar y cada hora", async () => {
    const orden: string[] = [];
    const resolver = vi.fn(async () => (orden.push("resolver"), { halladas: [], fallidas: [] }));
    const leer = vi.fn(async () => (orden.push("leer"), resultado));
    lector = iniciarLectorHorario({ db: () => db, leer, resolver });
    await vi.advanceTimersByTimeAsync(0);
    expect(resolver).toHaveBeenCalledWith(db, ids);
    expect(orden).toEqual(["resolver", "leer"]);
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(orden).toEqual(["resolver", "leer", "resolver", "leer"]);
  });

  it("si resolver falla, se anota en Logs y la lectura de métricas se hace igual", async () => {
    const resolver = vi.fn(async () => {
      throw new Error("Zernio no responde");
    });
    const leer = vi.fn(async () => resultado);
    lector = iniciarLectorHorario({ db: () => db, leer, resolver });
    await vi.advanceTimersByTimeAsync(0);
    expect(leer).toHaveBeenCalledTimes(1);
    const errores = db.prepare("SELECT sitio, texto FROM error_app WHERE sitio = 'publicar.resolver_dudosas'").all() as { texto: string }[];
    expect(errores).toHaveLength(1);
    expect(errores[0].texto).toContain("Zernio no responde");
  });

  it("lo que resuelve queda en la actividad del sistema", async () => {
    const resolver = vi.fn(async () => ({ halladas: ["P1"], fallidas: ["P2", "P3"] }));
    lector = iniciarLectorHorario({ db: () => db, leer: vi.fn(async () => resultado), resolver });
    await vi.advanceTimersByTimeAsync(0);
    const r = (db.prepare("SELECT resultado FROM actividad WHERE tipo = 'metricas.leer_horaria'").get() as { resultado: string }).resultado;
    expect(r).toContain("1 dudosas halladas en Zernio");
    expect(r).toContain("2 dudosas pasadas a fallidas");
  });
});

// Revisión del orquestador: la búsqueda usa la descripción de la versión; si se publicó con otro texto, el post puede estar
// en Instagram aunque no aparezca. El aviso no debe empujar a publicarlo dos veces sin mirar antes.
describe("Q2-2 · el aviso de 24 h pide mirar Instagram antes de volver a publicar", () => {
  it("en español y en inglés", async () => {
    const { ERROR_DUDOSA_NO_APARECE, errorEnDePublicacion } = await import("@/lib/publicaciones");
    expect(ERROR_DUDOSA_NO_APARECE).toMatch(/Instagram/);
    expect(ERROR_DUDOSA_NO_APARECE).not.toMatch(/no llegó a publicarse/);
    expect(errorEnDePublicacion(ERROR_DUDOSA_NO_APARECE)).toMatch(/Instagram/);
  });
});

// Revisión independiente de Q2-2 (13-dic): texto enviado, plazos desde el último envío, enVuelo compartido, id ya usado y
// errores repetidos.
describe("Q2-2 · revisión: lo que se busca y cuándo", () => {
  beforeEach(() => guardarClave(db, ids, "zernio", "zk_clave_de_prueba_q22"));

  it("busca con el texto que se mandó (publicacion.texto), no con la descripción de la versión", async () => {
    const p = dudosa({ creada_hace_min: 30, descripcion: "Descripción reescrita después", texto: "Texto propio de la pantalla" });
    const f = zernio([postDe({ id: "ZPT", creado: hace(29), texto: "Texto propio de la pantalla" })]);
    expect(await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA })).toEqual({ halladas: [p], fallidas: [] });
    expect(fila(p).zernio_post_id).toBe("ZPT");
  });

  it("con el texto guardado no pasa a fallida aunque haya un post con la descripción (es otro)", async () => {
    const p = dudosa({ creada_hace_min: 25 * 60, descripcion: "Descripción", texto: "Texto propio" });
    const f = zernio([postDe({ id: "ZD", creado: hace(25 * 60 - 1), texto: "Descripción" })]);
    expect(await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA })).toEqual({ halladas: [], fallidas: [p] });
  });

  it("sin texto guardado (publicación de antes): busca con la descripción y, si la encuentra, la enlaza", async () => {
    const p = dudosa({ creada_hace_min: 30, texto: null });
    const f = zernio([postDe({ id: "ZV", creado: hace(29) })]);
    expect(await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA })).toEqual({ halladas: [p], fallidas: [] });
  });

  it("sin texto guardado NUNCA pasa sola a fallida: si no aparece, se queda como está", async () => {
    const p = dudosa({ creada_hace_min: 30 * 60, texto: null });
    const antes = fila(p);
    expect(await resolverDudosas(db, ids, { fetch: zernio([]).fetch, simular: false, ahora: AHORA })).toEqual({ halladas: [], fallidas: [] });
    expect(fila(p)).toEqual(antes);
  });

  it("los plazos cuentan desde el último envío: una dudosa vieja reintentada hace 5 min no se toca", async () => {
    const p = dudosa({ creada_hace_min: 3 * 24 * 60, enviada_hace_min: 5 });
    const f = zernio([]);
    expect(await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA })).toEqual({ halladas: [], fallidas: [] });
    expect(f.llamadas).toHaveLength(0);
    expect(fila(p).estado).toBe("pendiente");
  });

  it("reintentada hace 3 h y sin aparecer: aún no pasa a fallida (faltan 24 h desde el reintento)", async () => {
    const p = dudosa({ creada_hace_min: 3 * 24 * 60, enviada_hace_min: 3 * 60 });
    expect(await resolverDudosas(db, ids, { fetch: zernio([]).fetch, simular: false, ahora: AHORA })).toEqual({ halladas: [], fallidas: [] });
    expect(fila(p).estado).toBe("pendiente");
  });

  it("la búsqueda sigue contando desde que se creó (el post puede ser del primer envío)", async () => {
    const p = dudosa({ creada_hace_min: 3 * 24 * 60, enviada_hace_min: 60 });
    const f = zernio([postDe({ id: "ZPRIMERO", creado: hace(3 * 24 * 60 - 1) })]);
    expect((await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA })).halladas).toEqual([p]);
  });

  it("enVuelo vive en globalThis (lo comparten la ruta y el lector, empaquetados aparte)", async () => {
    const g = (globalThis as Record<symbol, unknown>)[Symbol.for("mclips.publicacionesEnVuelo")];
    expect(g).toBeInstanceOf(Set);
    expect(publicacionesEnVuelo()).toBe(g);
    const p = dudosa({ creada_hace_min: 25 * 60 });
    (g as Set<string>).add(p);
    try {
      const f = zernio([]);
      expect(await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA })).toEqual({ halladas: [], fallidas: [] });
      expect(f.llamadas).toHaveLength(0);
    } finally {
      (g as Set<string>).delete(p);
    }
  });

  it("descarta un post cuyo id ya es de otra publicación y sigue buscando", async () => {
    const otra = dudosa({ creada_hace_min: 60 * 60, zernio: "ZUSADO" });
    db.prepare("UPDATE publicacion SET estado = 'publicada' WHERE id = ?").run(otra);
    const p = dudosa({ creada_hace_min: 30 });
    const f = zernio([postDe({ id: "ZUSADO", creado: hace(29) }), postDe({ id: "ZLIBRE", creado: hace(28) })]);
    expect((await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA })).halladas).toEqual([p]);
    expect(fila(p).zernio_post_id).toBe("ZLIBRE");
  });

  it("si el único post igual ya es de otra publicación, no se enlaza (y a las 24 h pasa a fallida)", async () => {
    const otra = dudosa({ creada_hace_min: 60 * 60, zernio: "ZUSADO" });
    db.prepare("UPDATE publicacion SET estado = 'publicada' WHERE id = ?").run(otra);
    const p = dudosa({ creada_hace_min: 25 * 60 });
    const f = zernio([postDe({ id: "ZUSADO", creado: hace(25 * 60 - 1) })]);
    expect(await resolverDudosas(db, ids, { fetch: f.fetch, simular: false, ahora: AHORA })).toEqual({ halladas: [], fallidas: [p] });
    expect(fila(p).zernio_post_id).toBeNull();
  });

  it("un mismo fallo del repaso cada hora queda en Errores una sola vez (registrarError ya agrupa y cuenta veces)", async () => {
    dudosa({ creada_hace_min: 25 * 60 });
    for (let i = 0; i < 3; i++) await resolverDudosas(db, ids, { fetch: zernio([], 500).fetch, simular: false, ahora: AHORA });
    const logs = db.prepare("SELECT veces FROM error_app WHERE sitio = 'publicar.resolver_dudosas'").all() as { veces: number }[];
    expect(logs).toEqual([{ veces: 3 }]);
  });
});
