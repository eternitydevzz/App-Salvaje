// Regla 50 (elegido por el dueño el 2026-12-11, «Dibujo del estilo»): GET /api/estilos da la `apariencia` de cada estilo, sacada
// de su spec, para dibujar su ficha: siempre se distingue, aunque no tenga vídeo de prueba (el de serie nunca lo tiene).
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as estilos from "@/app/api/estilos/route";
import { aparienciaDeSpec } from "@/lib/apariencia";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

const T = "2026-12-01T00:00:00Z";
let db: Database.Database;
let datos: string;
let cookie: string;
beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});

// Como «prueba reel» del ensayo R3-11: una escena de factura, música y el cierre con SALVAJE.
const CON_FACTURA = {
  brand: { accent: "#1F7AF5" },
  captions: { max_words: 3, highlight: ["gratis", "PRODUCTO"] },
  scenes: [{ layers: [{ type: "invoice" }] }, { layers: [{ type: "text" }, { type: "window", img: "producto" }] }],
  music: { src: "assets/music.mp3" },
  cta: { keyword: "SALVAJE", label: "Comenta:" },
};

describe("aparienciaDeSpec", () => {
  it("saca color, escenas (su primera capa conocida), música, subtítulos y cierre", () => {
    expect(aparienciaDeSpec(CON_FACTURA)).toEqual({
      acento: "#1F7AF5",
      escenas: ["invoice", "window"],
      musica: true,
      subtitulos: { palabras: 3, resaltadas: ["gratis", "PRODUCTO"] },
      cierre: { texto: "Comenta:", palabra: "SALVAJE" },
    });
  });

  it("el estilo de serie: sin escenas ni música, y la palabra se elige al editar (null)", () => {
    const serie = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../motores/reelkit/estilos/maestria/spec.json"), "utf8"));
    expect(aparienciaDeSpec(serie)).toEqual({ acento: "#1F7AF5", escenas: [], musica: false, subtitulos: { palabras: 3, resaltadas: [] }, cierre: { texto: "Comenta:", palabra: null } });
  });

  it("con datos raros no falla: color que no es #rrggbb, tipos desconocidos, sin cierre, spec que no es objeto", () => {
    expect(aparienciaDeSpec({ brand: { accent: "red;x" }, scenes: [{ layers: [{ type: "otro" }] }, "x"], cta: { keyword: 3 } })).toEqual({
      acento: null, escenas: [], musica: false, subtitulos: { palabras: null, resaltadas: [] }, cierre: null,
    });
    expect(aparienciaDeSpec(null)).toEqual({ acento: null, escenas: [], musica: false, subtitulos: { palabras: null, resaltadas: [] }, cierre: null });
    expect(aparienciaDeSpec({ captions: { highlight: ["a", "b", "c", "d", 5] } }).subtitulos.resaltadas).toEqual(["a", "b", "c"]);
  });
});

describe("GET /api/estilos con apariencia", () => {
  it("cada estilo trae `apariencia`; sin spec, la vacía", async () => {
    const m = (db.prepare("SELECT id FROM marca").get() as { id: string }).id;
    const p = (db.prepare("SELECT id FROM persona").get() as { id: string }).id;
    const id = nuevoId();
    fs.mkdirSync(path.join(datos, "estilos", id), { recursive: true });
    fs.writeFileSync(path.join(datos, "estilos", id, "spec.json"), JSON.stringify(CON_FACTURA));
    const sinSpec = nuevoId();
    for (const [e, nombre] of [[id, "prueba reel"], [sinSpec, "vacío"]]) {
      db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'reelkit', 'validado', ?, ?)").run(e, m, p, nombre, `estilos/${e}`, T, T);
    }
    const lista = (await (await estilos.GET(peticion("GET", "/api/estilos", { cookie }))).json()).estilos as { id: string; apariencia: unknown }[];
    expect(lista.find((e) => e.id === id)!.apariencia).toEqual(aparienciaDeSpec(CON_FACTURA));
    expect(lista.find((e) => e.id === sinSpec)!.apariencia).toEqual(aparienciaDeSpec(null));
  });
});
