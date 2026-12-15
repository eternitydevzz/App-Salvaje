import { describe, it, expect, beforeEach } from "vitest";
import { cuerpoMarca, revisarArchivoMarca, formularioArchivo, TIPOS_ARCHIVO_MARCA, LIMITES_MARCA } from "@/lib/configuracion-ui";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import { TEXTOS } from "@/i18n/textos";
import * as sesion from "@/app/api/sesion/route";
import * as marca from "@/app/api/marca/route";
import * as archivos from "@/app/api/marca/archivos/route";

const vacia = { nombre: "Mi marca", tono: "", cliente_ideal: "", oferta: "", competencia: "" };

describe("configuracion-ui · A5 Mi marca", () => {
  it("arma el cuerpo de PUT /api/marca: nombre recortado y textos tal cual (vacío = borrar)", () => {
    expect(cuerpoMarca({ ...vacia, nombre: "  Ana Coach ", tono: "cercano" })).toEqual({
      ok: true,
      cuerpo: { nombre: "Ana Coach", tono: "cercano", cliente_ideal: "", oferta: "", competencia: "" },
    });
  });
  it("respeta los límites de lib/marca.ts sin llamar a la API", () => {
    expect(LIMITES_MARCA).toEqual({ nombre: 120, texto: 50000 });
    expect(cuerpoMarca({ ...vacia, nombre: "   " })).toEqual({ ok: false, error: "nombre_vacio" });
    expect(cuerpoMarca({ ...vacia, nombre: "x".repeat(121) })).toEqual({ ok: false, error: "nombre_largo" });
    expect(cuerpoMarca({ ...vacia, oferta: "x".repeat(50001) })).toEqual({ ok: false, error: "texto_largo", campo: "oferta" });
    expect(cuerpoMarca({ ...vacia, oferta: "x".repeat(50000) }).ok).toBe(true);
  });
  it("los archivos se suben para cliente ideal, oferta, competencia o tono (lo que admite la API, regla 43)", () => {
    expect(TIPOS_ARCHIVO_MARCA).toEqual(["cliente_ideal", "oferta", "competencia", "tono"]);
  });
  it("admite PDF, DOCX, TXT y MD y de todos se extrae el texto (DOCX con textutil y PDF con PDFKit)", () => {
    expect(revisarArchivoMarca("Oferta.TXT")).toEqual({ ok: true, extraeTexto: true });
    expect(revisarArchivoMarca("notas.md")).toEqual({ ok: true, extraeTexto: true });
    expect(revisarArchivoMarca("perfil.pdf")).toEqual({ ok: true, extraeTexto: true });
    expect(revisarArchivoMarca("perfil.docx")).toEqual({ ok: true, extraeTexto: true });
    expect(revisarArchivoMarca("Perfil.DOCX")).toEqual({ ok: true, extraeTexto: true });
    for (const malo of ["foto.jpg", "a.doc", "sin_extension", "a.pdf.exe"]) expect(revisarArchivoMarca(malo)).toEqual({ ok: false });
  });
  it("los textos de Mi marca ya no dicen que de DOCX no se saca el texto (solo de PDF)", () => {
    for (const clave of ["g.mar_archivos_sub", "g.mar_subido_sin_texto"] as const) {
      expect(TEXTOS.es[clave], clave).not.toMatch(/PDF y DOCX/);
      expect(TEXTOS.en[clave], clave).not.toMatch(/PDF and DOCX/);
    }
    expect(TEXTOS.es["g.mar_archivos_sub"]).toMatch(/DOCX/);
    expect(TEXTOS.en["g.mar_archivos_sub"]).toMatch(/DOCX/);
  });
  it("FR-007: los textos de Mi marca ya no dicen que de PDF no se extrae el texto", () => {
    for (const clave of ["g.mar_archivos_sub", "g.mar_subido_sin_texto"] as const) {
      expect(TEXTOS.es[clave], clave).not.toMatch(/PDF todavía no/);
      expect(TEXTOS.en[clave], clave).not.toMatch(/not extracted from PDF/);
    }
  });
});

describe("configuracion-ui · A5 contra la API real", () => {
  let cookie: string;
  beforeEach(async () => {
    prepararApp();
    cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  });

  it("PUT /api/marca acepta el cuerpo de la pantalla y un texto vacío queda en null", async () => {
    const c = cuerpoMarca({ ...vacia, nombre: " Ana ", tono: "cercano" });
    if (!c.ok) throw new Error("debería valer");
    const r = await marca.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: c.cuerpo }));
    expect(r.status).toBe(200);
    const m = await r.json();
    expect(m.nombre).toBe("Ana");
    expect(m.tono).toBe("cercano");
    expect(m.oferta).toBeNull();
  });

  it("POST /api/marca/archivos acepta el formulario de la pantalla", async () => {
    const form = formularioArchivo("competencia", new File(["Rival A y rival B"], "rivales.md"));
    const r = await archivos.POST(new Request("http://127.0.0.1:3000/api/marca/archivos", { method: "POST", headers: { cookie }, body: form }));
    expect(r.status).toBe(201);
    const a = await r.json();
    expect(a.tipo).toBe("competencia");
    expect(a.texto_extraido).toBe("Rival A y rival B");
  });
});
