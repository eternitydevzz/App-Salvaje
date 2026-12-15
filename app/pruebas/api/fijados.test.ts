// F8 · Fijados estilo YouTube (V2-FR-063): generar desde una foto o un fotograma de un bruto, listar, servir la imagen y
// publicar en simulación (Zernio grabado). En modo central la publicación va a la bandeja como `tipo: 'fijado'` y llega
// al central (doble, sin Supabase). El motor `fijado_youtube` se sustituye por un doble que deja JPG de mentira
// (el motor de verdad tiene sus pruebas en motores/fijado_youtube).
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import { crearCuenta } from "../central-fixtura";
import { DobleCentral, MATEO, ANA, ID_HUGO, activarModoCentral, desactivarModoCentral } from "../doble-central";
import * as sesion from "@/app/api/sesion/route";
import * as fijados from "@/app/api/fijados/route";
import * as imagen from "@/app/api/fijados/[id]/imagen/route";
import * as publicar from "@/app/api/fijados/publicar/route";
import { ejecutarMotor, ErrorMotorApp, type PedidoMotor } from "@/lib/motores";
import { vaciarBandeja } from "@/lib/central/bandeja";
import { tokenCentralDe } from "@/lib/central/sesion-central";
import { crearClaveCli } from "@/lib/claves-cli";

vi.mock("@/lib/motores", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/motores")>();
  return { ...o, ejecutarMotor: vi.fn() };
});

const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("jpg-de-prueba")]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("png")]);

let db: Database.Database;
let datos: string;
let cookie: string;
let marca_id: string;
let persona_id: string;
let pedidos: PedidoMotor[];

/** Doble del motor: una imagen por frase, como el de verdad (salida/fijado-NN.jpg y datos.fijados). */
function motorFalso() {
  vi.mocked(ejecutarMotor).mockImplementation(async (p: PedidoMotor) => {
    pedidos.push(p);
    const carpeta = path.join(datos, "trabajos", p.trabajo_id);
    fs.mkdirSync(path.join(carpeta, "salida"), { recursive: true });
    const frases = p.opciones!.frases as string[];
    const archivos = frases.map((f, i) => {
      const ruta = `salida/fijado-${String(i + 1).padStart(2, "0")}.jpg`;
      fs.writeFileSync(path.join(carpeta, ruta), Buffer.concat([JPG, Buffer.from(f)]));
      return { ruta, ruta_absoluta: path.join(carpeta, ruta), tipo: "imagen", bytes: 10 };
    });
    return {
      estado: "ok",
      archivos,
      datos: { fijados: frases.map((frase, i) => ({ n: i + 1, frase, ruta: archivos[i].ruta })), canal: p.opciones!.canal },
      avisos: [],
      tiempos_s: {},
      carpeta,
    };
  });
}

function formulario(campos: Record<string, string | Blob>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.append(k, v);
  return f;
}

function peticionForm(ruta: string, form: FormData, c = cookie): Request {
  return new Request(`http://127.0.0.1:3000${ruta}`, { method: "POST", headers: { cookie: c }, body: form });
}

const foto = () => new File([PNG], "frame.png", { type: "image/png" });

async function generar(frases: string, extra: Record<string, string | Blob> = {}, c = cookie) {
  return fijados.POST(peticionForm("/api/fijados", formulario({ frases, archivo: foto(), ...extra }), c));
}

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  pedidos = [];
  vi.mocked(ejecutarMotor).mockReset();
  motorFalso();
});

describe("modo local", () => {
  beforeEach(async () => {
    cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
    marca_id = (db.prepare("SELECT id FROM marca LIMIT 1").get() as { id: string }).id;
    persona_id = (db.prepare("SELECT id FROM persona LIMIT 1").get() as { id: string }).id;
  });

  it("una foto y 3 frases: lanza el motor fijado_youtube y devuelve 3 fijados con su imagen", async () => {
    const r = await generar("Cómo monté una agencia\n\n  Dejé mi trabajo por esto \nPor qué el 90 % falla", { canal: "Hugo" });
    expect(r.status).toBe(201);
    const { tanda } = await r.json();
    expect(tanda.fijados.map((f: { frase: string }) => f.frase)).toEqual(["Cómo monté una agencia", "Dejé mi trabajo por esto", "Por qué el 90 % falla"]);
    expect(tanda.fijados.every((f: { estado: string }) => f.estado === "generado")).toBe(true);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].motor).toBe("fijado_youtube");
    expect(pedidos[0].opciones).toMatchObject({ frases: ["Cómo monté una agencia", "Dejé mi trabajo por esto", "Por qué el 90 % falla"], canal: "Hugo" });
    expect(Object.keys(pedidos[0].entradas)).toEqual(["frame"]);
    // La imagen se sirve desde datos/fijados/ (no desde la carpeta del trabajo, que se puede limpiar).
    const img = await imagen.GET(peticion("GET", tanda.fijados[1].url, { cookie }), params({ id: tanda.fijados[1].id }));
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await img.arrayBuffer()).toString()).toContain("Dejé mi trabajo por esto");
    const lista = await (await fijados.GET(peticion("GET", "/api/fijados", { cookie }))).json();
    expect(lista.fijados).toHaveLength(3);
  });

  it("sin canal usa el nombre de la marca", async () => {
    expect((await generar("Una")).status).toBe(201);
    const nombre = (db.prepare("SELECT nombre FROM marca WHERE id = ?").get(marca_id) as { nombre: string }).nombre;
    expect(pedidos[0].opciones!.canal).toBe(nombre);
  });

  it("acepta 100 líneas y rechaza 101 sin lanzar el motor", async () => {
    const cien = Array.from({ length: 100 }, (_, i) => `Frase ${i + 1}`).join("\n");
    expect((await generar(cien)).status).toBe(201);
    const r = await generar(`${cien}\nUna más`);
    expect(r.status).toBe(400);
    const { error } = await r.json();
    expect(error.codigo).toBe("demasiadas_frases");
    expect(error.mensaje).toContain("100");
    expect(error.mensaje_en).toContain("100");
    expect(pedidos).toHaveLength(1);
  });

  it("sin frases, con una frase de más de 150 caracteres o sin frame: 400 claro", async () => {
    expect((await (await generar(" \n ")).json()).error.codigo).toBe("sin_frases");
    expect((await (await generar("x".repeat(151))).json()).error.codigo).toBe("frase_larga");
    const sinFrame = await fijados.POST(peticionForm("/api/fijados", formulario({ frases: "Hola" })));
    expect(sinFrame.status).toBe(400);
    expect((await sinFrame.json()).error.codigo).toBe("sin_frame");
    const noImagen = await fijados.POST(peticionForm("/api/fijados", formulario({ frases: "Hola", archivo: new File(["<svg/>"], "a.svg") })));
    expect((await noImagen.json()).error.campo).toBe("archivo");
    expect(pedidos).toHaveLength(0);
  });

  it("un fotograma de un bruto: pasa el vídeo y el segundo al motor", async () => {
    fs.mkdirSync(path.join(datos, "brutos"), { recursive: true });
    fs.writeFileSync(path.join(datos, "brutos", "b.mp4"), "video");
    const ahora = new Date().toISOString();
    db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, ruta, creado_en, actualizado_en) VALUES ('01BRUTO', ?, ?, 'archivo', 'brutos/b.mp4', ?, ?)").run(marca_id, persona_id, ahora, ahora);
    const r = await fijados.POST(peticionForm("/api/fijados", formulario({ frases: "Hola", bruto_id: "01BRUTO", segundo: "12.5" })));
    expect(r.status).toBe(201);
    expect(pedidos[0].entradas).toEqual({ video: path.join(datos, "brutos", "b.mp4") });
    expect(pedidos[0].opciones!.segundo).toBe(12.5);
    const otro = await fijados.POST(peticionForm("/api/fijados", formulario({ frases: "Hola", bruto_id: "01NOESTA", segundo: "1" })));
    expect(otro.status).toBe(404);
  });

  it("si el motor falla, el error llega tal cual (sin fijados a medias)", async () => {
    vi.mocked(ejecutarMotor).mockRejectedValueOnce(new ErrorMotorApp("segundo_fuera", "El vídeo dura 4 s: elige un segundo entre 0 y 3.9."));
    const r = await generar("Hola");
    expect(r.status).toBe(422);
    expect((await r.json()).error.codigo).toBe("segundo_fuera");
    expect(db.prepare("SELECT COUNT(*) AS n FROM fijado").get()).toEqual({ n: 0 });
  });

  it("publica en simulación: una imagen suelta por fijado, guarda el post y avisa de que fijarlo es a mano", async () => {
    const cuenta = crearCuenta(db, { marca_id, persona_id }, "hugo_ig");
    const { tanda } = await (await generar("Uno\nDos")).json();
    const ids = tanda.fijados.map((f: { id: string }) => f.id);
    const sinConfirmar = await publicar.POST(peticion("POST", "/api/fijados/publicar", { cookie, cuerpo: { ids, cuenta_social_id: cuenta } }));
    expect(sinConfirmar.status).toBe(400);
    const r = await publicar.POST(peticion("POST", "/api/fijados/publicar", { cookie, cuerpo: { ids, cuenta_social_id: cuenta, confirmar: true } }));
    expect(r.status).toBe(200);
    const cuerpo = await r.json();
    expect(cuerpo.fijados.map((f: { estado: string }) => f.estado)).toEqual(["publicada", "publicada"]);
    expect(cuerpo.fijados.every((f: { zernio_post_id: string | null }) => !!f.zernio_post_id)).toBe(true);
    expect(cuerpo.aviso_fijar).toMatch(/a mano/);
    expect(cuerpo.aviso_fijar_en).toMatch(/by hand/);
    // Publicar otra vez no duplica: lo ya publicado se queda como está.
    const otra = await (await publicar.POST(peticion("POST", "/api/fijados/publicar", { cookie, cuerpo: { ids, cuenta_social_id: cuenta, confirmar: true } }))).json();
    expect(otra.fijados.map((f: { zernio_post_id: string }) => f.zernio_post_id)).toEqual(cuerpo.fijados.map((f: { zernio_post_id: string }) => f.zernio_post_id));
    // Modo local: nada va a la bandeja del central.
    expect(db.prepare("SELECT COUNT(*) AS n FROM bandeja_central").get()).toEqual({ n: 0 });
  });

  it("publicar con una cuenta de otra marca o ids de otra marca: 404", async () => {
    const { tanda } = await (await generar("Uno")).json();
    const r = await publicar.POST(peticion("POST", "/api/fijados/publicar", { cookie, cuerpo: { ids: [tanda.fijados[0].id], cuenta_social_id: "01NOEXISTE", confirmar: true } }));
    expect(r.status).toBe(404);
    const cuenta = crearCuenta(db, { marca_id, persona_id }, "hugo_ig");
    const r2 = await publicar.POST(peticion("POST", "/api/fijados/publicar", { cookie, cuerpo: { ids: ["01NOEXISTE"], cuenta_social_id: cuenta, confirmar: true } }));
    expect(r2.status).toBe(404);
  });

  it("sin sesión: 401", async () => {
    const r = await fijados.GET(peticion("GET", "/api/fijados"));
    expect(r.status).toBe(401);
  });
});

describe("modo central (doble del central)", () => {
  let doble: DobleCentral;

  beforeEach(() => {
    activarModoCentral();
    doble = new DobleCentral().instalar();
    doble.usuario(MATEO);
    doble.usuario(ANA);
    doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
    doble.membresia(MATEO.id, ID_HUGO, "director");
    doble.membresia(ANA.id, ID_HUGO, "usuario");
  });

  afterEach(() => {
    doble.quitar();
    desactivarModoCentral();
  });

  async function entrar(u: { email: string; contrasena: string }) {
    const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: u.email, contrasena: u.contrasena } }));
    expect(r.status).toBe(200);
    return cookieDe(r);
  }

  it("la publicación simulada va a la bandeja como tipo «fijado» y llega al central", async () => {
    const c = await entrar(MATEO);
    const cuenta = crearCuenta(db, { marca_id: ID_HUGO, persona_id: MATEO.id }, "mateo_hugo");
    const { tanda } = await (await generar("Uno", { canal: "Hugo" }, c)).json();
    const id = tanda.fijados[0].id;
    const r = await publicar.POST(peticion("POST", "/api/fijados/publicar", { cookie: c, cuerpo: { ids: [id], cuenta_social_id: cuenta, confirmar: true } }));
    expect(r.status).toBe(200);
    const pub = (await r.json()).fijados[0];
    const v = await vaciarBandeja(db, (await tokenCentralDe(c.split("=")[1]))!);
    expect(v.fallidas).toBe(0); // además de la publicación van las filas de actividad (Logs)
    expect(db.prepare("SELECT COUNT(*) AS n FROM bandeja_central").get()).toEqual({ n: 0 });
    expect(doble.filas("publicacion")).toEqual([
      expect.objectContaining({ id, cliente_id: ID_HUGO, persona_id: MATEO.id, cuenta_social_id: cuenta, version_id: id, tipo: "fijado", estado: "publicada", zernio_post_id: pub.zernio_post_id }),
    ]);
  });

  it("un usuario (rol de solo ver) no genera ni publica: 403", async () => {
    const c = await entrar(ANA);
    const r = await generar("Uno", {}, c);
    expect(r.status).toBe(403);
    expect((await r.json()).error.codigo).toBe("sin_permiso");
    const p = await publicar.POST(peticion("POST", "/api/fijados/publicar", { cookie: c, cuerpo: { ids: ["x"], cuenta_social_id: "y", confirmar: true } }));
    expect(p.status).toBe(403);
    expect(pedidos).toHaveLength(0);
  });

  // B7: un clipper publica solo «tras el check» (plan oleada 2 §5), también los fijados y también con su clave de CLI.
  const LUCIA = { id: "6b1d2a3c-0000-4000-8000-00000000000e", email: "lucia@prueba.local", contrasena: "prueba-1234" };
  const estados = () => (db.prepare("SELECT estado FROM fijado").all() as { estado: string }[]).map((f) => f.estado);

  async function tandaDeLucia(): Promise<{ c: string; cuenta: string; id: string }> {
    doble.usuario(LUCIA);
    doble.membresia(LUCIA.id, ID_HUGO, "clipper"); // en_prueba: true
    const c = await entrar(LUCIA);
    const cuenta = crearCuenta(db, { marca_id: ID_HUGO, persona_id: LUCIA.id }, "lucia_hugo");
    const g = await generar("Uno", {}, c);
    expect(g.status).toBe(201); // editar sí puede
    return { c, cuenta, id: (await g.json()).tanda.fijados[0].id };
  }

  it("un clipper en prueba no publica fijados: 403 en_prueba «Envíalo a revisión»; con el check, sí", async () => {
    const { c, cuenta, id } = await tandaDeLucia();
    const pedir = () => publicar.POST(peticion("POST", "/api/fijados/publicar", { cookie: c, cuerpo: { ids: [id], cuenta_social_id: cuenta, confirmar: true } }));
    const r = await pedir();
    expect(r.status).toBe(403);
    const j = await r.json();
    expect(j.error.codigo).toBe("en_prueba");
    expect(j.error.mensaje).toMatch(/Envíalo a revisión/);
    expect(estados()).toEqual(["generado"]);
    doble.tabla("membresia").get(`m-${LUCIA.id}-${ID_HUGO}`)!.en_prueba = false;
    const ok = await pedir();
    expect(ok.status).toBe(200);
    expect(estados()).toEqual(["publicada"]);
  });

  it("con el central caído vale el en_prueba guardado en la sesión", async () => {
    const { c, cuenta, id } = await tandaDeLucia();
    doble.caido = true;
    const pedir = () => publicar.POST(peticion("POST", "/api/fijados/publicar", { cookie: c, cuerpo: { ids: [id], cuenta_social_id: cuenta, confirmar: true } }));
    db.prepare("UPDATE sesion_central SET en_prueba = 1 WHERE persona_id = ?").run(LUCIA.id);
    expect((await pedir()).status).toBe(403);
    db.prepare("UPDATE sesion_central SET en_prueba = 0 WHERE persona_id = ?").run(LUCIA.id);
    expect((await pedir()).status).toBe(200);
  });

  it("la clave de CLI de un clipper en prueba tampoco publica fijados: 403 en_prueba", async () => {
    const { cuenta, id } = await tandaDeLucia();
    const { clave } = crearClaveCli(db, { marca_id: ID_HUGO, persona_id: LUCIA.id }, "Claude de Lucía");
    const r = await publicar.POST(
      new Request("http://127.0.0.1:4317/api/fijados/publicar", {
        method: "POST",
        headers: { authorization: `Bearer ${clave}`, "x-mclips-quien": "claude_cli", "content-type": "application/json" },
        body: JSON.stringify({ ids: [id], cuenta_social_id: cuenta, confirmar: true }),
      }),
    );
    expect(r.status).toBe(403);
    expect((await r.json()).error.codigo).toBe("en_prueba");
    expect(estados()).toEqual(["generado"]);
  });
});
