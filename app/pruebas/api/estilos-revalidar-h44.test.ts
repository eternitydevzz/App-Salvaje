// H44: un estilo ya validado que falla al revalidar NO pierde la validación (sigue «validado»); el trabajo queda fallido y el
// fallo sale en Errores. La primera validación (o la de un estilo ya roto) que falla sigue dejándolo «roto». Excepción: si el
// spec.json de la carpeta cambió después de la última validación buena, ese spec no se ha probado nunca: pasa a «roto».
// Mismo montaje que estilos-validar-prueba.test.ts (kit de reelkit falso y muestra sintética de 3 s).
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as validar from "@/app/api/estilos/[id]/validar/route";
import { colaDeLaApp } from "@/lib/trabajos";
import { listarErrores } from "@/lib/registro";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

vi.setConfig({ testTimeout: 60_000 });

// «render» copia el vídeo de entrada a renders/, o falla si el spec lo pide.
const KIT_FALSO = `
import os, shutil, sys
def detect_speech(src, noise=-35, min_sil=0.2, pad=0.06):
    return [[0.0, 3.0]]
if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "init":
        os.makedirs(os.path.join(a[1], "assets"), exist_ok=True)
        open(os.path.join(a[1], "index.html"), "w").write("<html></html>")
    elif a[0] == "render":
        import json
        if json.load(open("spec.json")).get("romper"):
            sys.exit("check con errores: corrígelos antes de renderizar")
        # Pruebas de la carrera: el dueño edita la carpeta del estilo MIENTRAS se renderiza.
        if os.environ.get("H44_TOCAR"):
            open(os.environ["H44_TOCAR"], "w").write('{"romper": true}')
        if os.environ.get("H44_ESPERA"):
            import time
            time.sleep(float(os.environ["H44_ESPERA"]))
        os.makedirs("renders", exist_ok=True)
        shutil.copy("assets/talk_tight.mp4", "renders/" + a[1] + ".mp4")
        print("OK renders/" + a[1] + ".mp4")
`;

let db: Database.Database;
let datos: string;
let cookie: string;
let muestra: string;
let kit: string;
let ids: { marca_id: string; persona_id: string };
const T = "2026-12-01T00:00:00Z";

beforeAll(() => {
  const c = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-h44-"));
  muestra = path.join(c, "muestra.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=160x288:rate=10", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", muestra]);
  kit = path.join(c, "kit");
  fs.mkdirSync(kit);
  fs.writeFileSync(path.join(kit, "reelkit.py"), KIT_FALSO);
});

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  process.env.MCLIPS_REELKIT = kit;
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
});
afterEach(() => {
  delete process.env.MCLIPS_REELKIT;
  delete process.env.H44_TOCAR;
  delete process.env.H44_ESPERA;
});

const specDe = (id: string) => path.join(datos, "estilos", id, "spec.json");

/** Estilo con su carpeta completa, en el estado que se pida. */
function estilo(spec: unknown, estado: string, validado_en: string | null = null): string {
  const id = nuevoId();
  const rel = `estilos/${id}`;
  fs.mkdirSync(path.join(datos, rel), { recursive: true });
  fs.copyFileSync(muestra, path.join(datos, rel, "muestra.mp4"));
  fs.writeFileSync(path.join(datos, rel, "spec.json"), JSON.stringify(spec));
  fs.writeFileSync(path.join(datos, rel, "transcripcion.json"), JSON.stringify({ palabras: [{ texto: "hola", inicio: 0.5, fin: 1.0 }, { texto: "mundo.", inicio: 1.5, fin: 2.0 }] }));
  db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, validado_en, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'reelkit', ?, ?, ?, ?)").run(
    id, ids.marca_id, ids.persona_id, `Estilo ${id.slice(-4)}`, rel, estado, validado_en, T, T,
  );
  return id;
}

/** Fecha en el formato de la base (segundos), un rato después de ahora: la validación buena fue posterior al spec. */
const despues = (ms: number) => new Date(Date.now() + ms).toISOString().replace(/\.\d{3}Z$/, "Z");

async function validarYEsperar(id: string) {
  const r = await validar.POST(peticion("POST", `/api/estilos/${id}/validar`, { cookie }), params({ id }));
  expect(r.status, await r.clone().text()).toBe(202);
  const trabajo_id = (await r.json()).trabajo_id as string;
  await colaDeLaApp(db).esperarVacia();
  const t = db.prepare("SELECT estado, resultado_json FROM trabajo WHERE id = ?").get(trabajo_id) as { estado: string; resultado_json: string | null };
  const e = db.prepare("SELECT estado, validado_en FROM estilo WHERE id = ?").get(id) as { estado: string; validado_en: string | null };
  return { trabajo: t, estilo: e, trabajo_id };
}

describe("H44: revalidar un estilo validado que falla", () => {
  it("validado + revalidación falla (spec sin tocar) → sigue validado, trabajo fallido con motivo y error en Errores", async () => {
    // El kit «se rompe» con este spec, pero el spec es el mismo que pasó la última validación (validado_en posterior al archivo).
    const validado_en = despues(5_000);
    const id = estilo({ romper: true }, "validado", validado_en);
    const { trabajo, estilo: e } = await validarYEsperar(id);
    expect(trabajo.estado).toBe("fallido");
    expect(trabajo.resultado_json).toContain("render_fallido");
    expect(e.estado).toBe("validado");
    expect(e.validado_en).toBe(validado_en);
    const errores = listarErrores(db, ids.marca_id, {});
    expect(errores.some((x) => x.sitio === "trabajo.reelkit")).toBe(true);
  });

  it("primera validación (borrador) que falla → roto, como hasta ahora", async () => {
    const id = estilo({ romper: true }, "borrador");
    const { trabajo, estilo: e } = await validarYEsperar(id);
    expect(trabajo.estado).toBe("fallido");
    expect(e.estado).toBe("roto");
  });

  it("un estilo ya roto que vuelve a fallar sigue roto", async () => {
    const id = estilo({ romper: true }, "roto", "2026-11-01T00:00:00Z");
    const { estilo: e } = await validarYEsperar(id);
    expect(e.estado).toBe("roto");
  });

  it("validado, pero su spec.json cambió después de la última validación buena y el nuevo falla → roto", async () => {
    const id = estilo({ scenes: [] }, "validado", "2026-11-01T00:00:00Z");
    fs.writeFileSync(specDe(id), JSON.stringify({ romper: true })); // editado a mano en la carpeta tras validarlo
    const { trabajo, estilo: e } = await validarYEsperar(id);
    expect(trabajo.estado).toBe("fallido");
    expect(e.estado).toBe("roto");
  });

  it("validado + revalidación buena → validado con la fecha nueva", async () => {
    const id = estilo({ scenes: [] }, "validado", "2026-11-01T00:00:00Z");
    const { trabajo, estilo: e } = await validarYEsperar(id);
    expect(trabajo.estado).toBe("hecho");
    expect(e.estado).toBe("validado");
    expect(e.validado_en).not.toBe("2026-11-01T00:00:00Z");
  });
});

describe("H44: «cambiado» mira toda la carpeta del estilo y la hora en que EMPEZÓ la validación buena", () => {
  const carpetaDe = (id: string) => path.join(datos, "estilos", id);
  /** Pone la fecha de un archivo un rato después de ahora. */
  const enElFuturo = (ruta: string, ms = 10_000) => {
    const t = new Date(Date.now() + ms);
    fs.utimesSync(ruta, t, t);
  };

  it("una validación buena guarda como validado_en la hora en que se creó su trabajo, no la de fin", async () => {
    process.env.H44_ESPERA = "1.2"; // el render dura más de un segundo: la hora de fin ya no coincide con la de inicio
    const id = estilo({ scenes: [] }, "borrador");
    const { trabajo, estilo: e, trabajo_id } = await validarYEsperar(id);
    expect(trabajo.estado).toBe("hecho");
    const creado = (db.prepare("SELECT creado_en FROM trabajo WHERE id = ?").get(trabajo_id) as { creado_en: string }).creado_en;
    expect(e.validado_en).toBe(creado);
  });

  it("carrera: el spec se edita mientras la validación renderiza; luego ese spec falla → roto (nunca se probó)", async () => {
    const id = estilo({ scenes: [] }, "borrador");
    process.env.H44_TOCAR = specDe(id); // el render lee el spec bueno y, a mitad, el dueño guarda uno nuevo que rompe
    process.env.H44_ESPERA = "1.2";
    const primera = await validarYEsperar(id);
    expect(primera.trabajo.estado).toBe("hecho");
    expect(primera.estilo.estado).toBe("validado");
    delete process.env.H44_TOCAR;
    delete process.env.H44_ESPERA;
    const segunda = await validarYEsperar(id);
    expect(segunda.trabajo.estado).toBe("fallido");
    expect(segunda.estilo.estado).toBe("roto");
  });

  for (const archivo of ["muestra.mp4", "transcripcion.json"]) {
    it(`cambiar ${archivo} después de la validación buena cuenta como cambio → el fallo lo deja roto`, async () => {
      const id = estilo({ romper: true }, "validado", despues(5_000));
      enElFuturo(path.join(carpetaDe(id), archivo));
      const { trabajo, estilo: e } = await validarYEsperar(id);
      expect(trabajo.estado).toBe("fallido");
      expect(e.estado).toBe("roto");
    });
  }

  it("una captura nueva o cambiada (subcarpeta capturas/) cuenta como cambio → roto", async () => {
    const id = estilo({ romper: true }, "validado", despues(5_000));
    fs.mkdirSync(path.join(carpetaDe(id), "capturas"));
    const captura = path.join(carpetaDe(id), "capturas", "producto.png");
    fs.writeFileSync(captura, "png");
    enElFuturo(captura);
    const { estilo: e } = await validarYEsperar(id);
    expect(e.estado).toBe("roto");
  });

  it("prueba.mp4 (lo escribe la propia validación) no cuenta como cambio → sigue validado", async () => {
    const id = estilo({ romper: true }, "validado", despues(5_000));
    const prueba = path.join(carpetaDe(id), "prueba.mp4");
    fs.writeFileSync(prueba, "mp4");
    enElFuturo(prueba);
    const { estilo: e } = await validarYEsperar(id);
    expect(e.estado).toBe("validado");
  });

  it("un enlace simbólico de la carpeta no se sigue: su destino reciente no cuenta → sigue validado", async () => {
    const id = estilo({ romper: true }, "validado", despues(5_000));
    const fuera = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mclips-h44-fuera-")), "otro.txt");
    fs.writeFileSync(fuera, "x");
    enElFuturo(fuera);
    fs.symlinkSync(fuera, path.join(carpetaDe(id), "enlace.txt"));
    const { estilo: e } = await validarYEsperar(id);
    expect(e.estado).toBe("validado");
  });
});
