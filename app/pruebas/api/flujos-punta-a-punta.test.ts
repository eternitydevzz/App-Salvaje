// Flujos de punta a punta por la API, encadenados (noche 11→12 dic, A2): lo que una persona hace seguido en la app,
// paso a paso y usando la salida de cada paso como entrada del siguiente. Simulación (MCLIPS_SIMULAR=1 lo pone vitest):
// Zernio con respuestas grabadas; motores Python y ffmpeg reales salvo Whisper (motor «transcribir» falso con el contrato
// común) y el kit de reelkit (falso, como en editar.test.ts). Vídeos sintéticos; la base y los datos, temporales.
//   1. crear:     subir bruto → transcribir → recortar → clip
//   2. editar:    clip → estilo «Maestria (de serie)» con `palabra` → clip editado → versiones con y sin título → vídeo de cada una
//   3. publicar:  cuenta → vista previa → confirmar (Zernio simulado) → estado → métricas; programada; y el error de Zernio
//   4. estilos:   crear con muestra → validar → ficha y vídeo de prueba → editar con él → borrar
// LENTA (~8 min con la máquina cargada): fuera de la suite normal; se pasa con MCLIPS_PRUEBAS_LENTAS=1
//   cd app && MCLIPS_PRUEBAS_LENTAS=1 MCLIPS_SIMULAR=1 npx vitest run --maxWorkers=2 pruebas/api/flujos-punta-a-punta.test.ts
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as brutos from "@/app/api/brutos/route";
import * as clipsDe from "@/app/api/brutos/[id]/clips/route";
import * as recortar from "@/app/api/brutos/[id]/recortar/route";
import * as transcripciones from "@/app/api/transcripciones/route";
import * as clips from "@/app/api/clips/route";
import * as versiones from "@/app/api/clips/[id]/versiones/route";
import * as versionVideo from "@/app/api/versiones/[id]/video/route";
import * as editar from "@/app/api/clips/[id]/editar/route";
import * as estilos from "@/app/api/estilos/route";
import * as estilo from "@/app/api/estilos/[id]/route";
import * as validar from "@/app/api/estilos/[id]/validar/route";
import * as estiloVideo from "@/app/api/estilos/[id]/video/route";
import * as trabajoDe from "@/app/api/trabajos/[id]/route";
import * as cuentas from "@/app/api/cuentas/route";
import * as previa from "@/app/api/publicaciones/vista-previa/route";
import * as publicar from "@/app/api/publicaciones/route";
import * as leerAhora from "@/app/api/metricas/leer-ahora/route";
import * as metricas from "@/app/api/metricas/route";
import { NOMBRE_DE_SERIE } from "@/lib/estilos";
import { colaDeLaApp } from "@/lib/trabajos";
import { olvidarTokens } from "@/lib/confirmacion";
import { reiniciarLimites } from "@/lib/limite";
import { guardarClave } from "@/lib/conexiones";
import { fetchFalso } from "@/integraciones/comun/fetch-falso";
import type Database from "better-sqlite3";

// Renderizan vídeo de verdad (ffmpeg, motores Python). Cada pasada de versiones (5 vídeos de 1080×1920 y ~30 s) tardó
// ~3 min con la máquina muy cargada (11-dic, carga ~38); el resto, segundos. tuberia.test.ts se pasó de sus 180 s esa noche.
vi.setConfig({ testTimeout: 480_000, hookTimeout: 120_000 });

const MOTORES_REALES = path.resolve(__dirname, "../../../motores");

// El kit de reelkit falso de editar.test.ts: «render» copia el vídeo de entrada a renders/ (o falla si el spec lo pide).
// Única diferencia: aquí todo el clip es habla (allí, 3 s fijos), para que el clip editado dure lo bastante para sus versiones.
const KIT_FALSO = `
import os, shutil, subprocess, sys
def detect_speech(src, noise=-35, min_sil=0.2, pad=0.06):
    d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", src], capture_output=True, text=True).stdout.strip())
    return [[0.0, d]]
if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "init":
        os.makedirs(os.path.join(a[1], "assets"), exist_ok=True)
        open(os.path.join(a[1], "index.html"), "w").write("<html></html>")
    elif a[0] == "render":
        import json
        if json.load(open("spec.json")).get("romper"):
            sys.exit("check con errores: corrígelos antes de renderizar")
        os.makedirs("renders", exist_ok=True)
        shutil.copy("assets/talk_tight.mp4", "renders/" + a[1] + ".mp4")
        print("OK renders/" + a[1] + ".mp4")
`;

/** Transcripción con habla continua (frases de 6 palabras) como la de tuberia.test.ts. */
function transcripcionDe(segundos: number) {
  const palabras: { texto: string; inicio: number; fin: number }[] = [];
  let t = 0;
  let n = 0;
  while (t < segundos - 4) {
    for (let i = 0; i < 6; i++) {
      palabras.push({ texto: `palabra${n++}${i === 5 ? "." : ""}`, inicio: +t.toFixed(3), fin: +(t + 0.4).toFixed(3) });
      t += 0.5;
    }
    t += 0.6;
  }
  return { idioma: "es", modelo: "prueba", duracion_s: segundos, texto: palabras.map((p) => p.texto).join(" "), segmentos: [], palabras };
}

describe.skipIf(!process.env.MCLIPS_PRUEBAS_LENTAS)("flujos de punta a punta (MCLIPS_PRUEBAS_LENTAS=1)", () => {
let carpeta: string;
let largo: string; // bruto de 40 s (da un clip de algo más de 30 s, el mínimo: así las versiones tardan menos)
let corta: string; // muestra de estilo de 4 s, vertical
let kit: string;
let raizFalsa: string;

beforeAll(() => {
  carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-flujos-"));
  largo = path.join(carpeta, "largo.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "mandelbrot=size=320x180:rate=15", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "40", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", largo]);
  corta = path.join(carpeta, "corta.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=180x320:rate=10", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "4", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", corta]);
  kit = path.join(carpeta, "kit");
  fs.mkdirSync(kit);
  fs.writeFileSync(path.join(kit, "reelkit.py"), KIT_FALSO);
  // Raíz de motores: todos los reales (enlaces) salvo «transcribir», que escribe una transcripción fija sin Whisper.
  raizFalsa = path.join(carpeta, "raiz");
  fs.mkdirSync(path.join(raizFalsa, "motores", "transcribir"), { recursive: true });
  for (const m of fs.readdirSync(MOTORES_REALES)) {
    if (m === "transcribir" || m.startsWith(".")) continue;
    fs.symlinkSync(path.join(MOTORES_REALES, m), path.join(raizFalsa, "motores", m));
  }
  fs.writeFileSync(
    path.join(raizFalsa, "motores", "transcribir", "ejecutar.py"),
    `import json, sys
sys.path.insert(0, ${JSON.stringify(MOTORES_REALES)})
from comun import motor
def trabajo(ctx):
    ctx.ruta_entrada("video")
    d = ctx.salida / "transcripcion.json"
    d.write_text(${JSON.stringify(JSON.stringify(transcripcionDe(40)))})
    ctx.anadir_archivo(d, "json")
sys.exit(motor.ejecutar("transcribir", trabajo))
`,
  );
  process.env.MCLIPS_RAIZ = raizFalsa;
  process.env.MCLIPS_REELKIT = kit;
}, 120_000);

afterAll(() => {
  delete process.env.MCLIPS_RAIZ;
  delete process.env.MCLIPS_REELKIT;
});

/** Una app limpia con sesión iniciada. Es UNA para todo el archivo: los flujos van en orden y cada uno usa lo que dejó el anterior. */
async function appNueva() {
  const { db, datos } = prepararApp();
  olvidarTokens();
  reiniciarLimites();
  const cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  const ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  return { db, datos, cookie, ids };
}

/** 202 con trabajo_id → espera la cola → lo lee por GET /api/trabajos/:id, como la pantalla. */
async function trabajoTerminado(db: Database.Database, cookie: string, r: Response) {
  expect(r.status, await r.clone().text()).toBe(202);
  const { trabajo_id } = await r.json();
  await colaDeLaApp(db).esperarVacia();
  const t = await trabajoDe.GET(peticion("GET", `/api/trabajos/${trabajo_id}`, { cookie }), params({ id: trabajo_id }));
  expect(t.status).toBe(200);
  return (await t.json()) as { id: string; estado: string; resultado: { datos?: Record<string, unknown> } | null; error?: unknown } & Record<string, unknown>;
}

// Estado compartido entre flujos (una sola app para todo el archivo).
let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let clip: string; // del flujo 1
let vers: string[] = []; // versiones sin título del flujo 2

beforeAll(async () => {
  ({ db, datos, cookie, ids } = await appNueva());
});

async function videoDeVersion(cookie: string, id: string) {
  return versionVideo.GET(peticion("GET", `/api/versiones/${id}/video`, { cookie }), params({ id }));
}

/** Cabecera de un mp4 (ftyp en los bytes 4–8): lo servido es un vídeo de verdad, no un texto de error. */
async function esMp4(r: Response) {
  expect(r.status).toBe(200);
  expect(r.headers.get("content-type")).toBe("video/mp4");
  const b = Buffer.from(await r.arrayBuffer());
  expect(b.subarray(4, 8).toString("latin1")).toBe("ftyp");
}

describe("flujos 1–2: crear (bruto → clip), editar con el estilo de serie y versiones con y sin título", () => {
  let bruto: string;
  let clipEditado: string;
  let conTitulo: string[] = [];

  it("sube el bruto por su ruta y aparece en la lista", async () => {
    const r = await brutos.POST(peticion("POST", "/api/brutos", { cookie, cuerpo: { archivo: largo } }));
    expect(r.status, await r.clone().text()).toBe(201);
    bruto = (await r.json()).bruto.id;
    const lista = (await (await brutos.GET(peticion("GET", "/api/brutos", { cookie }))).json()).brutos;
    expect(lista.map((b: { id: string }) => b.id)).toEqual([bruto]);
  });

  it("lo transcribe (trabajo en la cola) y el bruto queda con su transcripción", async () => {
    const t = await trabajoTerminado(db, cookie, await transcripciones.POST(peticion("POST", "/api/transcripciones", { cookie, cuerpo: { video: bruto } })));
    expect(t.estado, JSON.stringify(t)).toBe("hecho");
    const b = (await (await brutos.GET(peticion("GET", "/api/brutos", { cookie }))).json()).brutos[0];
    expect(b.transcripcion_ruta).toBeTruthy();
    expect(fs.existsSync(path.join(datos, b.transcripcion_ruta))).toBe(true);
  });

  it("recorta y deja clips con vídeo, que salen en /api/brutos/:id/clips y en /api/clips", async () => {
    const t = await trabajoTerminado(db, cookie, await recortar.POST(peticion("POST", `/api/brutos/${bruto}/recortar`, { cookie, cuerpo: { max_clips: 1 } }), params({ id: bruto })));
    expect(t.estado, JSON.stringify(t)).toBe("hecho");
    const delBruto = (await (await clipsDe.GET(peticion("GET", `/api/brutos/${bruto}/clips`, { cookie }), params({ id: bruto }))).json()).clips;
    expect(delBruto).toHaveLength(1);
    clip = delBruto[0].id;
    expect(fs.existsSync(path.join(datos, delBruto[0].ruta))).toBe(true);
    const todos = (await (await clips.GET(peticion("GET", "/api/clips", { cookie }))).json()).clips;
    expect(todos.map((c: { id: string }) => c.id)).toContain(clip);
  });

  it("el estilo de serie está validado; sin `palabra` no deja editar (su cierre lleva el relleno PALABRA)", async () => {
    const lista = (await (await estilos.GET(peticion("GET", "/api/estilos", { cookie }))).json()).estilos;
    const serie = lista.find((e: { nombre: string }) => e.nombre === NOMBRE_DE_SERIE);
    expect(serie).toMatchObject({ estado: "validado" });
    const r = await editar.POST(peticion("POST", `/api/clips/${clip}/editar`, { cookie, cuerpo: { estilo_id: serie.id } }), params({ id: clip }));
    expect(r.status).toBe(400);
    expect((await r.json()).error).toMatchObject({ codigo: "datos_invalidos", campo: "palabra" });
  });

  it("edita el clip con el estilo de serie y `palabra`: sale un clip nuevo con su vídeo y la palabra en el cierre", async () => {
    const serie = (await (await estilos.GET(peticion("GET", "/api/estilos", { cookie }))).json()).estilos.find((e: { nombre: string }) => e.nombre === NOMBRE_DE_SERIE);
    const t = await trabajoTerminado(db, cookie, await editar.POST(peticion("POST", `/api/clips/${clip}/editar`, { cookie, cuerpo: { estilo_id: serie.id, palabra: "GUIA" } }), params({ id: clip })));
    expect(t.estado, JSON.stringify(t)).toBe("hecho");
    clipEditado = String(t.resultado?.datos?.clip_id ?? "");
    expect(clipEditado).toMatch(/^[0-9A-Z]{26}$/);
    expect(clipEditado).not.toBe(clip);
    const todos = (await (await clips.GET(peticion("GET", "/api/clips", { cookie }))).json()).clips as { id: string; ruta: string }[];
    const nuevo = todos.find((c) => c.id === clipEditado);
    expect(nuevo).toBeTruthy();
    expect(fs.existsSync(path.join(datos, nuevo!.ruta))).toBe(true);
    // la palabra va en el spec de esta edición; el spec del estilo de serie sigue con el relleno
    const specs = fs.readdirSync(path.join(datos, "ediciones")).map((d) => JSON.parse(fs.readFileSync(path.join(datos, "ediciones", d, "spec.json"), "utf8")));
    expect(specs.map((s) => s.cta?.keyword)).toEqual(["GUIA"]);
    // el clip original no se toca
    expect(todos.map((c) => c.id)).toContain(clip);
  });

  it("crea versiones CON título del clip editado: se listan y cada una sirve su vídeo (vista previa)", async () => {
    const t = await trabajoTerminado(db, cookie, await versiones.POST(peticion("POST", `/api/clips/${clipEditado}/versiones`, { cookie, cuerpo: { titulo: "  Tres errores al grabar  " } }), params({ id: clipEditado })));
    expect(t.estado, JSON.stringify(t)).toBe("hecho");
    const lista = (await (await versiones.GET(peticion("GET", `/api/clips/${clipEditado}/versiones`, { cookie }), params({ id: clipEditado }))).json()).versiones as { id: string; limpio: boolean | number }[];
    expect(lista.length).toBeGreaterThan(0);
    for (const v of lista) await esMp4(await videoDeVersion(cookie, v.id));
    conTitulo = lista.map((v) => v.id);
  });

  it("crea versiones SIN título: sustituyen a las anteriores, que dejan de servirse (404)", async () => {
    const t = await trabajoTerminado(db, cookie, await versiones.POST(peticion("POST", `/api/clips/${clipEditado}/versiones`, { cookie }), params({ id: clipEditado })));
    expect(t.estado, JSON.stringify(t)).toBe("hecho");
    const lista = (await (await versiones.GET(peticion("GET", `/api/clips/${clipEditado}/versiones`, { cookie }), params({ id: clipEditado }))).json()).versiones as { id: string; formato: string }[];
    expect(lista).toHaveLength(5);
    expect(lista.map((v) => v.formato).sort()).toEqual(["base", "franjas_titulo", "titulo_desaparece", "titulo_subrayado", "vertical_completo"]);
    for (const v of lista) {
      expect(conTitulo).not.toContain(v.id);
      await esMp4(await videoDeVersion(cookie, v.id));
    }
    for (const viejo of conTitulo) expect((await videoDeVersion(cookie, viejo)).status).toBe(404);
    vers = lista.map((v) => v.id);
  });
});

describe("flujo 3: publicar en simulado las versiones del flujo 2 (Zernio grabado → estado → métricas) y el error de Zernio", () => {
  let cuenta: string;
  let publicada: string;

  it("da de alta la cuenta de Instagram con su id de Zernio", async () => {
    const r = await cuentas.POST(peticion("POST", "/api/cuentas", { cookie, cuerpo: { red: "instagram", usuario: "@Prueba_Maestria", zernio_cuenta_id: "66b2e19d8c3f5a7e9d0b1c2d" } }));
    expect(r.status, await r.clone().text()).toBe(201);
    cuenta = (await r.json()).cuenta.id;
  });

  it("vista previa → confirmar: queda publicada (Zernio simulado) y GET /api/publicaciones la da como publicada", async () => {
    const p = await previa.POST(peticion("POST", "/api/publicaciones/vista-previa", { cookie, cuerpo: { version_id: vers[0], cuenta_social_id: cuenta, tipo: "trial", texto: "Gancho de prueba #uno" } }));
    expect(p.status, await p.clone().text()).toBe(200);
    const { token_confirmacion, que_pasara } = await p.json();
    expect(que_pasara).toBeTruthy();
    expect((db.prepare("SELECT COUNT(*) n FROM publicacion").get() as { n: number }).n).toBe(0); // la vista previa no publica
    const r = await publicar.POST(peticion("POST", "/api/publicaciones", { cookie, cuerpo: { confirmar: true, token_confirmacion } }));
    expect(r.status, await r.clone().text()).toBe(201);
    publicada = (await r.json()).publicacion.id;
    const lista = (await (await publicar.GET(peticion("GET", "/api/publicaciones", { cookie }))).json()).publicaciones;
    expect(lista.find((x: { id: string }) => x.id === publicada)).toMatchObject({ estado: "publicada", version_id: vers[0], cuenta_social_id: cuenta });
  });

  // FALLO-NOCHE (arreglado por A4): en simulación, una programada usa la grabada crear-post-programada.json («scheduled»).
  it("programar otra versión para mañana: queda pendiente con su fecha (y la regla de 30 min no la frena por ser futura)", async () => {
    const manana = new Date(Date.now() + 26 * 3_600_000).toISOString().replace(/\.\d+Z$/, "Z");
    const p = await previa.POST(peticion("POST", "/api/publicaciones/vista-previa", { cookie, cuerpo: { version_id: vers[1], cuenta_social_id: cuenta, tipo: "trial", texto: "Programada", programada_para: manana } }));
    expect(p.status, await p.clone().text()).toBe(200);
    const r = await publicar.POST(peticion("POST", "/api/publicaciones", { cookie, cuerpo: { confirmar: true, token_confirmacion: (await p.json()).token_confirmacion } }));
    expect(r.status, await r.clone().text()).toBe(201);
    const pub = (await r.json()).publicacion;
    // La app guarda la fecha normalizada con toISOString() (con milisegundos): se compara el instante, no el texto.
    expect(pub, JSON.stringify(pub)).toMatchObject({ estado: "pendiente" });
    expect(Date.parse(pub.publicada_en)).toBe(Date.parse(manana));
  });

  it("leer métricas ahora: la publicada se mide con las analíticas grabadas y GET /api/metricas la devuelve", async () => {
    const r = await leerAhora.POST(peticion("POST", "/api/metricas/leer-ahora", { cookie }));
    expect(r.status, await r.clone().text()).toBe(200);
    expect((await r.json()).lecturas).toBeGreaterThanOrEqual(1);
    const l = (await (await metricas.GET(peticion("GET", `/api/metricas?publicacion=${publicada}`, { cookie }))).json()).metricas;
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ publicacion_id: publicada, vistas: 14800, retencion: null });
  });

  it("error de Zernio (sin simulación, Zernio falso que rechaza con 400): por la API queda fallida, reintentable y en Errores", async () => {
    guardarClave(db, ids, "zernio", "zk_clave_de_prueba_flujos_1234");
    const f = fetchFalso((metodo, url) => {
      if (url.pathname.endsWith("/media/presign")) return { _origen: "prueba", status: 200, cuerpo: { uploadUrl: "https://almacen.invalid/s", publicUrl: "https://media.zernio.com/v.mp4", expiresIn: 3600 } };
      if (metodo === "PUT") return { _origen: "prueba", status: 200, cuerpo: null };
      return { _origen: "prueba", status: 400, cuerpo: { error: "contenido no válido" } };
    });
    // La vista previa se pide aún en simulación; la confirmación va sin ella, con el fetch global cambiado por el falso.
    const otraCuenta = (await (await cuentas.POST(peticion("POST", "/api/cuentas", { cookie, cuerpo: { red: "instagram", usuario: "otra_cuenta", zernio_cuenta_id: "77c3f2ae9d4a6b8f0e1c2d3e" } }))).json()).cuenta.id;
    const p = await previa.POST(peticion("POST", "/api/publicaciones/vista-previa", { cookie, cuerpo: { version_id: vers[2], cuenta_social_id: otraCuenta, tipo: "trial", texto: "Fallará" } }));
    expect(p.status, await p.clone().text()).toBe(200);
    const token = (await p.json()).token_confirmacion;
    const antes = process.env.MCLIPS_SIMULAR;
    process.env.MCLIPS_SIMULAR = "0";
    vi.stubGlobal("fetch", f.fetch);
    let r: Response;
    try {
      r = await publicar.POST(peticion("POST", "/api/publicaciones", { cookie, cuerpo: { confirmar: true, token_confirmacion: token } }));
    } finally {
      process.env.MCLIPS_SIMULAR = antes;
      vi.unstubAllGlobals();
    }
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect((await r.json()).error.codigo).toBe("publicacion_fallida");
    expect(f.llamadas.filter((l) => l.url.pathname.endsWith("/v1/posts"))).toHaveLength(1); // no reintenta sola
    const lista = (await (await publicar.GET(peticion("GET", "/api/publicaciones", { cookie }))).json()).publicaciones;
    const fallida = lista.find((x: { version_id: string; cuenta_social_id: string }) => x.version_id === vers[2] && x.cuenta_social_id === otraCuenta);
    expect(fallida).toMatchObject({ estado: "fallida", reintentable: true });
    expect(String(fallida.error)).toBeTruthy();
    expect(JSON.stringify(db.prepare("SELECT * FROM error_app").all())).not.toContain("zk_clave_de_prueba_flujos_1234");
  });
});

describe("flujo 4: estilos (crear con muestra → validar → ficha y vídeo de prueba → editar el clip del flujo 1 → borrar)", () => {
  let id: string;

  function crear(nombre: string) {
    const f = new FormData();
    f.append("nombre", nombre);
    f.append("spec", new File([JSON.stringify({ scenes: [], cta: { keyword: "PALABRA" }, subtitles: { color: "#ff3366" } })], "spec.json", { type: "application/json" }));
    f.append("muestra", new File([new Uint8Array(fs.readFileSync(corta))], "muestra.mp4", { type: "video/mp4" }));
    f.append("transcripcion", new File([JSON.stringify({ idioma: "es", palabras: [{ texto: "hola", inicio: 0.2, fin: 0.6 }, { texto: "mundo.", inicio: 0.8, fin: 1.2 }] })], "transcripcion.json", { type: "application/json" }));
    return estilos.POST(new Request("http://127.0.0.1:3000/api/estilos", { method: "POST", headers: { cookie }, body: f }));
  }
  const ficha = async () => ((await (await estilos.GET(peticion("GET", "/api/estilos", { cookie }))).json()).estilos as { id: string; estado: string; apariencia?: unknown }[]).find((e) => e.id === id);

  it("lo crea con su muestra: queda pendiente de validar y aún no tiene vídeo de prueba", async () => {
    const r = await crear("Mi estilo de noche");
    expect(r.status, await r.clone().text()).toBe(201);
    id = (await r.json()).estilo.id;
    expect((await ficha())?.estado).toBe("borrador");
    expect((await estiloVideo.GET(peticion("GET", `/api/estilos/${id}/video`, { cookie }), params({ id }))).status).toBe(404);
  });

  it("validar: queda validado y su ficha sirve el vídeo de la prueba", async () => {
    const t = await trabajoTerminado(db, cookie, await validar.POST(peticion("POST", `/api/estilos/${id}/validar`, { cookie }), params({ id })));
    expect(t.estado, JSON.stringify(t)).toBe("hecho");
    const e = await ficha();
    expect(e?.estado).toBe("validado");
    expect(e?.apariencia).toBeTruthy();
    await esMp4(await estiloVideo.GET(peticion("GET", `/api/estilos/${id}/video`, { cookie }), params({ id })));
  });

  it("se puede usar para editar un clip (con su palabra) nada más validarlo", async () => {
    const c = clip;
    const t = await trabajoTerminado(db, cookie, await editar.POST(peticion("POST", `/api/clips/${c}/editar`, { cookie, cuerpo: { estilo_id: id, palabra: "NOCHE" } }), params({ id: c })));
    expect(t.estado, JSON.stringify(t)).toBe("hecho");
    expect(t.resultado?.datos?.clip_id).toBeTruthy();
  });

  it("borrar: sale de la lista, su vídeo deja de servirse, ya no se valida ni se usa, y su carpeta queda", async () => {
    const r = await estilo.DELETE(peticion("DELETE", `/api/estilos/${id}`, { cookie }), params({ id }));
    expect(r.status, await r.clone().text()).toBe(200);
    expect(await ficha()).toBeUndefined();
    expect((await estiloVideo.GET(peticion("GET", `/api/estilos/${id}/video`, { cookie }), params({ id }))).status).toBe(404);
    expect((await validar.POST(peticion("POST", `/api/estilos/${id}/validar`, { cookie }), params({ id }))).status).toBe(404);
    const c = clip;
    expect((await editar.POST(peticion("POST", `/api/clips/${c}/editar`, { cookie, cuerpo: { estilo_id: id, palabra: "X" } }), params({ id: c }))).status).toBe(404);
    const carpetaEstilo = (db.prepare("SELECT carpeta FROM estilo WHERE id = ?").get(id) as { carpeta: string }).carpeta;
    expect(fs.existsSync(path.join(datos, carpetaEstilo, "prueba.mp4"))).toBe(true);
    // y el nombre queda libre
    expect((await crear("Mi estilo de noche")).status).toBe(201);
  });
});
});
