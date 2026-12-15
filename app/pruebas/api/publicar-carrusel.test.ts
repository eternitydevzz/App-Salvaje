// C7 (regla 56, «Publicar»): publicar un carrusel cerrado en Instagram por Zernio. Nunca sale a internet: Zernio es
// el modo simulado (grabadas) o un fetch falso.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as cuentas from "@/app/api/cuentas/route";
import * as previa from "@/app/api/publicaciones/vista-previa/route";
import * as publicarRuta from "@/app/api/publicaciones/route";
import { nuevoId } from "@/lib/ulid";
import { olvidarTokens } from "@/lib/confirmacion";
import { reiniciarLimites } from "@/lib/limite";
import { guardarClave } from "@/lib/conexiones";
import { prepararPublicacion, publicar, listarPublicaciones } from "@/lib/publicaciones";
import { carpetaSalidaCarrusel } from "@/lib/publicar-carrusel";
import { fetchFalso } from "@/integraciones/comun/fetch-falso";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let cuenta: string;

const CLAVE = "zk_clave_secreta_de_prueba_1234";
const ZERNIO_CUENTA = "66b2e19d8c3f5a7e9d0b1c2d";
const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

function crearCarrusel(o: { fase?: string; slides?: number; descripcion?: string | null; jpgs?: number; marca_id?: string } = {}): string {
  const id = nuevoId();
  const nombre = `c_${id.toLowerCase()}`;
  const marca = o.marca_id ?? ids.marca_id;
  const slides = o.slides ?? 3;
  const ahora = new Date().toISOString();
  db.prepare(
    "INSERT INTO carrusel (id, marca_id, persona_id, origen, nombre, titulo, slides, fase, descripcion, creado_en, actualizado_en) VALUES (?, ?, ?, 'guion', ?, 'Prueba', ?, ?, ?, ?, ?)",
  ).run(id, marca, ids.persona_id, nombre, slides, o.fase ?? "cerrado", o.descripcion === undefined ? "Descripción del carrusel #uno" : o.descripcion, ahora, ahora);
  const carpeta = carpetaSalidaCarrusel(marca, nombre);
  fs.mkdirSync(carpeta, { recursive: true });
  for (let n = 1; n <= (o.jpgs ?? slides); n++) fs.writeFileSync(path.join(carpeta, `${n}.jpg`), `jpg-${n}`);
  return id;
}

function crearVersion(): string {
  const ahora = new Date().toISOString();
  const [bruto, clip, v] = [nuevoId(), nuevoId(), nuevoId()];
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(bruto, ids.marca_id, ids.persona_id, ahora, ahora);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 30, ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, ahora, ahora);
  fs.mkdirSync(path.join(datos, "versiones"), { recursive: true });
  fs.writeFileSync(path.join(datos, `versiones/${v}.mp4`), "video");
  db.prepare(
    "INSERT INTO version (id, marca_id, persona_id, clip_id, formato, descripcion, huella_dhash, ruta, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'vertical_completo', 'd', ?, ?, 1, ?, ?)",
  ).run(v, ids.marca_id, ids.persona_id, clip, `h-${v}`, `versiones/${v}.mp4`, ahora, ahora);
  return v;
}

function publicacionPrevia(o: { carrusel_id?: string; version_id?: string; creado_en: string; estado?: string }) {
  db.prepare(
    "INSERT INTO publicacion (id, marca_id, persona_id, version_id, carrusel_id, cuenta_social_id, tipo, estado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, 'normal', ?, ?, ?)",
  ).run(nuevoId(), ids.marca_id, ids.persona_id, o.version_id ?? null, o.carrusel_id ?? null, cuenta, o.estado ?? "publicada", o.creado_en, o.creado_en);
}

const pedir = (cuerpo: object) => previa.POST(peticion("POST", "/api/publicaciones/vista-previa", { cookie, cuerpo: { cuenta_social_id: cuenta, ...cuerpo } }));
const confirmar = (token: unknown) => publicarRuta.POST(peticion("POST", "/api/publicaciones", { cookie, cuerpo: { confirmar: true, token_confirmacion: token } }));
const falla = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e as { codigo: string; estado: number; mensaje_en?: string };
  }
  throw new Error("no falló");
};
const INGLES = (e: { mensaje_en?: unknown }) => {
  expect(typeof e.mensaje_en, JSON.stringify(e)).toBe("string");
  expect(e.mensaje_en as string).not.toMatch(/[áéíóúñ¿¡«»]/i);
};

/** Zernio falso: cada presign da una URL pública distinta (1.jpg, 2.jpg…) y el POST responde lo que se le diga. */
function zernioFalso(crear: { status: number; cuerpo: unknown }, lista: { status: number; cuerpo: unknown } = { status: 200, cuerpo: { posts: [], pagination: { page: 1, pages: 1 } } }) {
  let n = 0;
  return fetchFalso((metodo, url) => {
    if (url.pathname.endsWith("/media/presign")) {
      n++;
      return { _origen: "prueba", status: 200, cuerpo: { uploadUrl: `https://almacen.invalid/s?f=${n}`, publicUrl: `https://media.zernio.com/temp/${n}.jpg`, expiresIn: 3600 } };
    }
    if (metodo === "PUT") return { _origen: "prueba", status: 200, cuerpo: null };
    if (url.pathname.endsWith("/v1/posts") && metodo === "GET") return { _origen: "prueba", ...lista };
    if (url.pathname.endsWith("/v1/posts") && metodo === "POST") return { _origen: "prueba", ...crear };
    return { _origen: "prueba", status: 404, cuerpo: {} };
  });
}
const PUBLICADO = { status: 201, cuerpo: { post: { _id: "PC1", status: "published", platforms: [{ platform: "instagram", accountId: ZERNIO_CUENTA, status: "published", platformPostUrl: "https://www.instagram.com/p/C1/" }] } } };

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  olvidarTokens();
  reiniciarLimites();
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = {
    marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id,
    persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id,
  };
  const r = await cuentas.POST(peticion("POST", "/api/cuentas", { cookie, cuerpo: { red: "instagram", usuario: "@Prueba_Maestria", zernio_cuenta_id: ZERNIO_CUENTA } }));
  cuenta = (await r.json()).cuenta.id;
});

describe("C7 · vista previa de un carrusel", () => {
  it("los JPG cerrados están en <datos>/carruseles/perfiles/m_<marca en minúsculas>/salida/<nombre>/", () => {
    expect(carpetaSalidaCarrusel("01ABC", "c_01xyz")).toBe(path.join(datos, "carruseles", "perfiles", "m_01abc", "salida", "c_01xyz"));
  });

  it("dice qué pasará (carrusel de N imágenes, Reel normal, texto = descripción) y da token sin crear nada", async () => {
    const r = await pedir({ carrusel_id: crearCarrusel() });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    const v = await r.json();
    expect(v.token_confirmacion).toMatch(/^conf_/);
    expect(v.que_pasara).toContain("un carrusel de 3 imágenes en @prueba_maestria");
    expect(v.que_pasara).toContain("«Descripción del carrusel #uno»");
    expect(v.que_pasara).not.toMatch(/Trial|vídeo/);
    expect(v.que_pasara_en).toContain("a carousel of 3 images on @prueba_maestria");
    expect(v.avisos).toEqual([]);
    expect(v.avisos_en).toEqual([]);
    expect((db.prepare("SELECT COUNT(*) n FROM publicacion").get() as { n: number }).n).toBe(0);
  });

  it("errores nuevos, todos con mensaje_en: los dos a la vez, no cerrado, Trial, no existe (u otra marca o borrado), faltan JPG, más de 20", () => {
    const cerrado = crearCarrusel();
    const casos: [string, number, () => unknown][] = [
      ["datos_invalidos", 400, () => prepararPublicacion(db, ids.marca_id, { version_id: crearVersion(), carrusel_id: cerrado, cuenta_social_id: cuenta })],
      ["no_cerrado", 409, () => prepararPublicacion(db, ids.marca_id, { carrusel_id: crearCarrusel({ fase: "revision" }), cuenta_social_id: cuenta })],
      ["trial_no_carrusel", 400, () => prepararPublicacion(db, ids.marca_id, { carrusel_id: cerrado, cuenta_social_id: cuenta, tipo: "trial" })],
      ["no_encontrado", 404, () => prepararPublicacion(db, ids.marca_id, { carrusel_id: "NOEXISTE", cuenta_social_id: cuenta })],
      ["archivo_falta", 404, () => prepararPublicacion(db, ids.marca_id, { carrusel_id: crearCarrusel({ slides: 3, jpgs: 2 }), cuenta_social_id: cuenta })],
      ["archivo_falta", 404, () => prepararPublicacion(db, ids.marca_id, { carrusel_id: crearCarrusel({ slides: 0, jpgs: 0 }), cuenta_social_id: cuenta })],
      ["datos_invalidos", 400, () => prepararPublicacion(db, ids.marca_id, { carrusel_id: crearCarrusel({ slides: 21 }), cuenta_social_id: cuenta })],
    ];
    for (const [codigo, estado, f] of casos) {
      const e = falla(f);
      expect(e.codigo, JSON.stringify(e)).toBe(codigo);
      expect(e.estado).toBe(estado);
      INGLES(e);
    }
    // De otra marca o borrado: no existe.
    const borrado = crearCarrusel();
    db.prepare("UPDATE carrusel SET eliminado_en = ? WHERE id = ?").run(new Date().toISOString(), borrado);
    expect(falla(() => prepararPublicacion(db, ids.marca_id, { carrusel_id: borrado, cuenta_social_id: cuenta })).codigo).toBe("no_encontrado");
    const otraMarca = nuevoId();
    const t = new Date().toISOString();
    db.prepare("INSERT INTO marca (id, nombre, creado_en, actualizado_en) VALUES (?, 'Otra', ?, ?)").run(otraMarca, t, t);
    const ajeno = crearCarrusel({ marca_id: otraMarca });
    expect(falla(() => prepararPublicacion(db, ids.marca_id, { carrusel_id: ajeno, cuenta_social_id: cuenta })).codigo).toBe("no_encontrado");
  });

  it("tipo normal explícito vale; sin tipo, un carrusel es normal (no Trial)", () => {
    const c = crearCarrusel();
    expect(prepararPublicacion(db, ids.marca_id, { carrusel_id: c, cuenta_social_id: cuenta, tipo: "normal" }).pedido.tipo).toBe("normal");
    const p = prepararPublicacion(db, ids.marca_id, { carrusel_id: c, cuenta_social_id: cuenta });
    expect(p.pedido).toMatchObject({ tipo: "normal", carrusel_id: c, version_id: null });
  });

  it("sin descripción: avisa (es/en) pero deja; con texto escrito, ese texto", async () => {
    const v = await (await pedir({ carrusel_id: crearCarrusel({ descripcion: null }) })).json();
    expect(v.token_confirmacion).toMatch(/^conf_/);
    expect(v.avisos).toEqual(["Este carrusel no tiene descripción: se publicará sin texto. Escríbela en Carruseles o pon un texto arriba."]);
    expect(v.avisos_en).toEqual(["This carousel has no description: it will be published without text. Write it in Carousels or enter a text above."]);
    const p = prepararPublicacion(db, ids.marca_id, { carrusel_id: crearCarrusel(), cuenta_social_id: cuenta, texto: "Otro texto" });
    expect(p.pedido.texto).toBe("Otro texto");
  });

  it("una imagen de más de 8 MB avisa (Zernio admite 8 MB por imagen), sin bloquear", async () => {
    const c = crearCarrusel();
    const nombre = `c_${c.toLowerCase()}`;
    fs.writeFileSync(path.join(carpetaSalidaCarrusel(ids.marca_id, nombre), "2.jpg"), Buffer.alloc(9 * 1024 * 1024));
    const v = await (await pedir({ carrusel_id: c })).json();
    expect(v.token_confirmacion).toMatch(/^conf_/);
    expect(v.avisos).toEqual(["La imagen 2 pesa 9 MB y Zernio admite como máximo 8 MB por imagen: es probable que la rechace."]);
    expect(v.avisos_en).toEqual(["Image 2 is 9 MB and Zernio accepts at most 8 MB per image: it will probably reject it."]);
  });
});

describe("C7 · reglas FR-031 con carruseles", () => {
  it("no aplican los 4 días ni la huella: el mismo carrusel se puede volver a publicar a las pocas horas", () => {
    const c = crearCarrusel();
    publicacionPrevia({ carrusel_id: c, creado_en: hace(120) });
    expect(() => prepararPublicacion(db, ids.marca_id, { carrusel_id: c, cuenta_social_id: cuenta })).not.toThrow();
  });

  it("sí aplica la separación de 30 minutos en la cuenta, en los dos sentidos (carrusel ↔ vídeo)", () => {
    const c = crearCarrusel();
    publicacionPrevia({ version_id: crearVersion(), creado_en: hace(10) });
    expect(falla(() => prepararPublicacion(db, ids.marca_id, { carrusel_id: c, cuenta_social_id: cuenta })).codigo).toBe("regla_30_minutos");
    db.prepare("DELETE FROM publicacion").run();
    publicacionPrevia({ carrusel_id: c, creado_en: hace(10) });
    expect(falla(() => prepararPublicacion(db, ids.marca_id, { version_id: crearVersion(), cuenta_social_id: cuenta, tipo: "trial" })).codigo).toBe("regla_30_minutos");
  });
});

describe("C7 · publicar un carrusel", () => {
  it("con el token (simulado): 201, guarda carrusel_id y version_id null, tipo normal, publicada", async () => {
    const c = crearCarrusel();
    const v = await (await pedir({ carrusel_id: c })).json();
    const r = await confirmar(v.token_confirmacion);
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const { publicacion } = await r.json();
    expect(publicacion).toMatchObject({ estado: "publicada", tipo: "normal", carrusel_id: c, version_id: null });
    expect(db.prepare("SELECT carrusel_id, version_id, tipo, texto FROM publicacion").get()).toEqual({ carrusel_id: c, version_id: null, tipo: "normal", texto: "Descripción del carrusel #uno" });
  });

  it("sin simulación: sube cada JPG (presign + PUT image/jpeg, en orden) y manda mediaItems de imágenes en ese orden", async () => {
    guardarClave(db, ids, "zernio", CLAVE);
    const c = crearCarrusel({ slides: 3 });
    const f = zernioFalso(PUBLICADO);
    const r = await publicar(db, ids, prepararPublicacion(db, ids.marca_id, { carrusel_id: c, cuenta_social_id: cuenta }), { fetch: f.fetch, simular: false });
    expect(r).toMatchObject({ estado: "publicada", zernio_post_id: "PC1", url: "https://www.instagram.com/p/C1/", carrusel_id: c, version_id: null });
    const presigns = f.llamadas.filter((l) => l.url.pathname.endsWith("/media/presign"));
    expect(presigns.map((l) => l.cuerpo)).toEqual([1, 2, 3].map((n) => ({ filename: `${r.id}-${n}.jpg`, contentType: "image/jpeg" })));
    const puts = f.llamadas.filter((l) => l.metodo === "PUT");
    expect(puts.map((l) => l.cabeceras["content-type"])).toEqual(["image/jpeg", "image/jpeg", "image/jpeg"]);
    expect(puts.map((l) => Buffer.from(l.cuerpo as Uint8Array).toString())).toEqual(["jpg-1", "jpg-2", "jpg-3"]);
    expect(puts.every((l) => l.cabeceras.authorization === undefined)).toBe(true);
    const post = f.llamadas.find((l) => l.metodo === "POST" && l.url.pathname.endsWith("/v1/posts"))!;
    expect(post.cabeceras["idempotency-key"]).toBe(r.id);
    expect(post.cuerpo).toMatchObject({
      content: "Descripción del carrusel #uno",
      mediaItems: [1, 2, 3].map((n) => ({ type: "image", url: `https://media.zernio.com/temp/${n}.jpg` })),
      platforms: [{ platform: "instagram", accountId: ZERNIO_CUENTA }],
    });
    expect(JSON.stringify(post.cuerpo)).not.toContain("trialParams");
  });

  it("si Zernio la rechaza queda fallida; el reintento (FR-028b) comprueba antes, repite el carrusel con la misma clave y no crea otra fila", async () => {
    guardarClave(db, ids, "zernio", CLAVE);
    const c = crearCarrusel({ slides: 2 });
    const e = await publicar(db, ids, prepararPublicacion(db, ids.marca_id, { carrusel_id: c, cuenta_social_id: cuenta }), { fetch: zernioFalso({ status: 400, cuerpo: {} }).fetch, simular: false }).catch((x) => x);
    expect(e.codigo).toBe("publicacion_fallida");
    const fila = db.prepare("SELECT id, estado, carrusel_id FROM publicacion").get() as { id: string; estado: string; carrusel_id: string };
    expect(fila).toMatchObject({ estado: "fallida", carrusel_id: c });
    expect(listarPublicaciones(db, ids.marca_id)[0]).toMatchObject({ id: fila.id, carrusel_id: c, version_id: null, reintentable: true });
    // El reintento pasa por la vista previa con token, como siempre.
    const v = await (await pedir({ reintentar_id: fila.id })).json();
    expect(v.que_pasara).toMatch(/^Reintento: .*un carrusel de 2 imágenes/);
    const f = zernioFalso(PUBLICADO);
    const r = await publicar(db, ids, prepararPublicacion(db, ids.marca_id, { reintentar_id: fila.id }), { fetch: f.fetch, simular: false });
    expect(r).toMatchObject({ id: fila.id, estado: "publicada", carrusel_id: c, version_id: null });
    expect(f.llamadas.some((l) => l.metodo === "GET" && l.url.pathname.endsWith("/v1/posts"))).toBe(true); // comprobó antes
    expect(f.llamadas.find((l) => l.metodo === "POST" && l.url.pathname.endsWith("/v1/posts"))!.cabeceras["idempotency-key"]).toBe(fila.id);
    expect((db.prepare("SELECT COUNT(*) n FROM publicacion").get() as { n: number }).n).toBe(1);
  });

  it("si un JPG desaparece entre la vista previa y confirmar: 404 archivo_falta y no se envía nada", async () => {
    const c = crearCarrusel({ slides: 2 });
    const v = await (await pedir({ carrusel_id: c })).json();
    fs.rmSync(path.join(carpetaSalidaCarrusel(ids.marca_id, `c_${c.toLowerCase()}`), "2.jpg"));
    const r = await confirmar(v.token_confirmacion);
    expect(r.status).toBe(404);
    expect((await r.json()).error).toMatchObject({ codigo: "archivo_falta", mensaje_en: expect.any(String) });
    expect((db.prepare("SELECT COUNT(*) n FROM publicacion").get() as { n: number }).n).toBe(0);
  });
});
