// Regla 49 (P1 de la matriz de A1): validar un estilo deja su render de prueba en `<carpeta del estilo>/prueba.mp4` y
// GET /api/estilos/:id/video lo sirve (200, el mismo archivo). Rápida: kit de reelkit falso (el de editar.test.ts) y una
// muestra sintética de 3 s; hasta ahora solo lo cubría la suite lenta (flujos-punta-a-punta, MCLIPS_PRUEBAS_LENTAS=1).
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as estilos from "@/app/api/estilos/route";
import * as validar from "@/app/api/estilos/[id]/validar/route";
import * as video from "@/app/api/estilos/[id]/video/route";
import { colaDeLaApp } from "@/lib/trabajos";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

vi.setConfig({ testTimeout: 60_000 });

// El kit falso de editar.test.ts: «render» copia el vídeo de entrada a renders/ (o falla si el spec lo pide).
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
  const c = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-r49-"));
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
afterEach(() => delete process.env.MCLIPS_REELKIT);

/** Estilo en borrador con su carpeta completa (spec, muestra y transcripción). */
function estiloEnBorrador(spec: unknown = { scenes: [] }): string {
  const id = nuevoId();
  const rel = `estilos/${id}`;
  fs.mkdirSync(path.join(datos, rel), { recursive: true });
  fs.copyFileSync(muestra, path.join(datos, rel, "muestra.mp4"));
  fs.writeFileSync(path.join(datos, rel, "spec.json"), JSON.stringify(spec));
  fs.writeFileSync(path.join(datos, rel, "transcripcion.json"), JSON.stringify({ palabras: [{ texto: "hola", inicio: 0.5, fin: 1.0 }, { texto: "mundo.", inicio: 1.5, fin: 2.0 }] }));
  db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'reelkit', 'borrador', ?, ?)").run(id, ids.marca_id, ids.persona_id, `Estilo ${id.slice(-4)}`, rel, T, T);
  return id;
}

async function validarYEsperar(id: string) {
  const r = await validar.POST(peticion("POST", `/api/estilos/${id}/validar`, { cookie }), params({ id }));
  expect(r.status, await r.clone().text()).toBe(202);
  await colaDeLaApp(db).esperarVacia();
  return (db.prepare("SELECT estado FROM trabajo WHERE id = ?").get((await r.json()).trabajo_id) as { estado: string }).estado;
}
const pedirVideo = (id: string, cabeceras: Record<string, string> = {}) =>
  video.GET(new Request(`http://127.0.0.1:3000/api/estilos/${id}/video`, { headers: { cookie, ...cabeceras } }), params({ id }));

describe("regla 49: validar deja prueba.mp4 y la ficha lo sirve", () => {
  it("antes de validar, 404 archivo_falta; tras validar con el kit falso existe prueba.mp4 y GET …/video da 200 con ese archivo", async () => {
    const id = estiloEnBorrador();
    const antes = await pedirVideo(id);
    expect(antes.status).toBe(404);
    expect((await antes.json()).error.codigo).toBe("archivo_falta");

    expect(await validarYEsperar(id)).toBe("hecho");
    const prueba = path.join(datos, "estilos", id, "prueba.mp4");
    expect(fs.existsSync(prueba)).toBe(true);
    const r = await pedirVideo(id);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("video/mp4");
    expect(Buffer.from(await r.arrayBuffer()).equals(fs.readFileSync(prueba))).toBe(true);
    // y en la lista sale validado
    const e = (await (await estilos.GET(peticion("GET", "/api/estilos", { cookie }))).json()).estilos.find((x: { id: string }) => x.id === id);
    expect(e.estado).toBe("validado");
  });

  it("admite Range: 206 con el trozo pedido", async () => {
    const id = estiloEnBorrador();
    expect(await validarYEsperar(id)).toBe("hecho");
    const r = await pedirVideo(id, { range: "bytes=0-99" });
    expect(r.status).toBe(206);
    expect((await r.arrayBuffer()).byteLength).toBe(100);
  });

  it("si la validación falla (render roto), no queda prueba.mp4 y el vídeo sigue en 404", async () => {
    const id = estiloEnBorrador({ romper: true });
    expect(await validarYEsperar(id)).toBe("fallido");
    expect(fs.existsSync(path.join(datos, "estilos", id, "prueba.mp4"))).toBe(false);
    expect((await pedirVideo(id)).status).toBe(404);
  });
});
