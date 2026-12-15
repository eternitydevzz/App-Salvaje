import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as marca from "@/app/api/marca/route";
import * as archivos from "@/app/api/marca/archivos/route";
import type Database from "better-sqlite3";

let db: Database.Database;
let datosDir: string;
let cookie: string;
beforeEach(async () => {
  ({ db, datos: datosDir } = prepararApp());
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
  cookie = cookieDe(r);
});

describe("GET /api/marca", () => {
  it("sin sesión responde 401 con error en español", async () => {
    const r = await marca.GET(peticion("GET", "/api/marca"));
    expect(r.status).toBe(401);
    const c = await r.json();
    expect(c.error.codigo).toBe("sin_sesion");
    expect(c.error.mensaje).toMatch(/Entra/);
  });

  it("devuelve la marca con los campos del contrato", async () => {
    const r = await marca.GET(peticion("GET", "/api/marca", { cookie }));
    const m = await r.json();
    expect(m.nombre).toBe("Maestria");
    expect(m.idioma_textos).toBe("neutro");
    for (const campo of ["id", "logo_ruta", "tono", "cliente_ideal", "oferta", "competencia", "ubicacion_defecto_id", "tope_creditos_mes", "creado_en", "actualizado_en", "eliminado_en"]) {
      expect(m).toHaveProperty(campo);
    }
  });
});

describe("PUT /api/marca", () => {
  it("guarda los campos permitidos y deja el resto igual", async () => {
    const r = await marca.PUT(
      peticion("PUT", "/api/marca", { cookie, cuerpo: { nombre: "Mi marca", tono: "cercano", idioma_textos: "latino", tope_creditos_mes: 500 } }),
    );
    expect(r.status).toBe(200);
    const m = await r.json();
    expect(m.nombre).toBe("Mi marca");
    expect(m.tono).toBe("cercano");
    expect(m.idioma_textos).toBe("latino");
    expect(m.tope_creditos_mes).toBe(500);
    expect(m.oferta).toBeNull();
  });

  it("rechaza valores inválidos y campos que no se pueden tocar", async () => {
    const casos = [{ idioma_textos: "fr" }, { nombre: "  " }, { tope_creditos_mes: -1 }, { id: "otro" }, { ubicacion_defecto_id: "NOEXISTE" }];
    for (const cuerpo of casos) {
      const r = await marca.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo }));
      expect(r.status, JSON.stringify(cuerpo)).toBe(400);
      expect((await r.json()).error.codigo).toBe("datos_invalidos");
    }
  });

  it("acepta JSON roto con un error claro", async () => {
    const req = new Request("http://127.0.0.1:3000/api/marca", { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: "{roto" });
    const r = await marca.PUT(req);
    expect(r.status).toBe(400);
  });
});

describe("POST /api/marca/archivos", () => {
  function subida(tipo: string, nombre: string, contenido: string) {
    const form = new FormData();
    form.set("tipo", tipo);
    form.set("archivo", new File([contenido], nombre));
    return new Request("http://127.0.0.1:3000/api/marca/archivos", { method: "POST", headers: { cookie }, body: form });
  }

  it("guarda un TXT dentro de la carpeta de datos y extrae su texto", async () => {
    const r = await archivos.POST(subida("oferta", "oferta.txt", "Curso de 8 semanas"));
    expect(r.status).toBe(201);
    const a = await r.json();
    expect(a.tipo).toBe("oferta");
    expect(a.texto_extraido).toBe("Curso de 8 semanas");
    const ruta = path.join(datosDir, a.ruta);
    expect(fs.readFileSync(ruta, "utf8")).toBe("Curso de 8 semanas");
    const n = db.prepare("SELECT COUNT(*) n FROM archivo_marca").get() as { n: number };
    expect(n.n).toBe(1);
  });

  it("guarda un PDF que no se puede leer sin inventar su texto", async () => {
    const r = await archivos.POST(subida("cliente_ideal", "perfil.pdf", "%PDF-1.4 falso"));
    expect(r.status).toBe(201);
    expect((await r.json()).texto_extraido).toBeNull();
    // Un .pdf que ni siquiera empieza por «%PDF-» no se le pasa a PDFKit.
    expect((await (await archivos.POST(subida("oferta", "otro.pdf", "no soy un pdf"))).json()).texto_extraido).toBeNull();
  });

  it("FR-007: extrae el texto de un PDF con texto (PDFKit de macOS, sin dependencias)", async () => {
    const form = new FormData();
    form.set("tipo", "cliente_ideal");
    form.set("archivo", new File([pdfConTexto("Cliente ideal: tiendas pequenas")], "perfil.pdf"));
    const r = await archivos.POST(new Request("http://127.0.0.1:3000/api/marca/archivos", { method: "POST", headers: { cookie }, body: form }));
    expect(r.status).toBe(201);
    expect((await r.json()).texto_extraido).toBe("Cliente ideal: tiendas pequenas");
  });

  it("rechaza tipos y extensiones no admitidos", async () => {
    expect((await archivos.POST(subida("otra", "a.txt", "x"))).status).toBe(400);
    expect((await archivos.POST(subida("oferta", "a.exe", "x"))).status).toBe(400);
  });
});

/** Un PDF mínimo de una página con `texto` en Helvetica (solo ASCII), con su tabla xref bien calculada. */
function pdfConTexto(texto: string): string {
  const flujo = `BT /F1 18 Tf 20 80 Td (${texto}) Tj ET`;
  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${flujo.length} >>\nstream\n${flujo}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const desplazamientos: number[] = [];
  objetos.forEach((o, i) => {
    desplazamientos.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${desplazamientos.map((d) => `${String(d).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf; // solo ASCII: File lo guarda byte a byte
}
