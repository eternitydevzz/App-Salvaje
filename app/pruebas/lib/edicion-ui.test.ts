import { traducir } from "@/i18n/textos";
import { describe, it, expect } from "vitest";
import { estilosValidados, claveErrorEditar, clipDeEdicion, claveEstadoEstilo, claseEstadoEstilo, faltanDeIncompleto, fechaValidacion, lineaValidacion, problemasEstilo, claveErrorCrearEstilo, formularioEstilo } from "@/lib/edicion-ui";

const E = (id: string, estado: string) => ({ id, nombre: `Estilo ${id}`, motor: "reelkit", estado, validado_en: null, creado_en: "2026-12-09T00:00:00Z" });

describe("edicion-ui · A2 Editor (POST /api/clips/:id/editar desde Versiones)", () => {
  it("el selector solo ofrece los estilos validados", () => {
    const lista = [E("a", "validado"), E("b", "roto"), E("c", "borrador"), E("d", "validado")];
    expect(estilosValidados(lista).map((e) => e.id)).toEqual(["a", "d"]);
    expect(estilosValidados([])).toEqual([]);
  });
  it("traduce los errores 409 de la regla 14 a un texto propio; los demás usan el mensaje de la API", () => {
    expect(claveErrorEditar("estilo_no_validado")).toBe("e.err_no_validado");
    expect(claveErrorEditar("sin_transcripcion")).toBe("e.err_sin_transcripcion");
    expect(claveErrorEditar("estilo_incompleto")).toBe("e.err_incompleto");
    expect(claveErrorEditar("error_red")).toBe("app.error_red");
    expect(claveErrorEditar("no_encontrado")).toBeNull();
  });
  it("al terminar, el clip editado sale de resultado.datos.clip_id", () => {
    expect(clipDeEdicion({ datos: { clip_id: "CLIP2", ruta: "x.mp4" } })).toBe("CLIP2");
    expect(clipDeEdicion({ datos: {} })).toBeNull();
    expect(clipDeEdicion({ error: { mensaje: "falló" } })).toBeNull();
    expect(clipDeEdicion(null)).toBeNull();
  });
});

describe("edicion-ui · A3 pantalla Estilos (GET /api/estilos y POST /api/estilos/:id/validar)", () => {
  it("cada estado tiene su texto y su color de chip; «borrador» se enseña como pendiente de validar", () => {
    expect(claveEstadoEstilo("validado")).toBe("e.est_validado");
    expect(claveEstadoEstilo("roto")).toBe("e.est_roto");
    expect(claveEstadoEstilo("borrador")).toBe("e.est_pendiente");
    expect(claveEstadoEstilo("otro")).toBe("e.est_desconocido");
    expect(claseEstadoEstilo("validado")).toBe("ok");
    expect(claseEstadoEstilo("roto")).toBe("mal");
    expect(claseEstadoEstilo("borrador")).toBe("aviso");
    expect(claseEstadoEstilo("otro")).toBe("gris");
  });
  it("del 409 estilo_incompleto saca la lista de archivos que faltan (regla 15)", () => {
    expect(faltanDeIncompleto("A la carpeta del estilo le falta: muestra.mp4, transcripcion.json.")).toEqual(["muestra.mp4", "transcripcion.json"]);
    expect(faltanDeIncompleto("A la carpeta del estilo le falta: spec.json.")).toEqual(["spec.json"]);
    expect(faltanDeIncompleto("Otra cosa")).toEqual([]);
  });
  it("la fecha de validación se muestra en el idioma de la interfaz; sin fecha o con basura, null", () => {
    expect(fechaValidacion(null, "es")).toBeNull();
    expect(fechaValidacion("basura", "es")).toBeNull();
    const es = fechaValidacion("2026-12-09T09:30:00Z", "es", "UTC");
    expect(es).toContain("2026");
    expect(es).toContain("9:30");
    expect(es).toContain("dic");
    expect(fechaValidacion("2026-12-09T09:30:00Z", "en", "UTC")).toContain("Dec");
  });
  it("un estilo roto que se validó antes no dice «Validado el…», sino cuándo fue la última prueba buena", () => {
    expect(lineaValidacion("validado", "2026-12-09T09:30:00Z", "es", "UTC")).toEqual({ clave: "e.est_validado_en", fecha: expect.stringContaining("2026") });
    expect(lineaValidacion("roto", "2026-12-09T09:30:00Z", "es", "UTC")).toEqual({ clave: "e.est_ultima_buena", fecha: expect.stringContaining("2026") });
    expect(lineaValidacion("roto", null, "es")).toEqual({ clave: "e.est_sin_validar", fecha: "" });
    expect(lineaValidacion("borrador", null, "en")).toEqual({ clave: "e.est_sin_validar", fecha: "" });
  });
});

describe("edicion-ui · B6 Añadir estilo (POST /api/estilos, regla 26)", () => {
  const f = (nombre: string, bytes: number, tipo = "application/octet-stream") => ({ name: nombre, size: bytes, type: tipo });
  const ok = { nombre: "Mi estilo", spec: f("spec.json", 100), muestra: f("m.mp4", 1000), transcripcion: null, capturas: [] };

  it("un formulario completo no tiene problemas", () => {
    expect(problemasEstilo(ok)).toEqual([]);
  });
  it("avisa antes de enviar de lo que la API rechazaría", () => {
    expect(problemasEstilo({ ...ok, nombre: "  " })).toEqual(["e.add_err_nombre"]);
    expect(problemasEstilo({ ...ok, nombre: "x".repeat(61) })).toEqual(["e.add_err_nombre"]);
    expect(problemasEstilo({ ...ok, spec: null })).toEqual(["e.add_err_spec"]);
    expect(problemasEstilo({ ...ok, spec: f("spec.json", 1024 * 1024 + 1) })).toEqual(["e.add_err_spec_grande"]);
    expect(problemasEstilo({ ...ok, muestra: null })).toEqual(["e.add_err_muestra"]);
    expect(problemasEstilo({ ...ok, muestra: f("m.mp4", 200 * 1024 * 1024 + 1) })).toEqual(["e.add_err_larga"]);
    expect(problemasEstilo({ ...ok, capturas: Array.from({ length: 11 }, () => f("a.png", 10)) })).toEqual(["e.add_err_capturas"]);
    expect(problemasEstilo({ ...ok, capturas: [f("a.png", 5 * 1024 * 1024 + 1)] })).toEqual(["e.add_err_captura_grande"]);
    expect(problemasEstilo({ nombre: "", spec: null, muestra: null, transcripcion: null, capturas: [] })).toEqual(["e.add_err_nombre", "e.add_err_spec", "e.add_err_muestra"]);
  });
  it("R3-11: la muestra que dura más de 15 s se avisa al elegirla, sin subirla", () => {
    expect(problemasEstilo({ ...ok, duracionMuestra: 15 })).toEqual([]);
    expect(problemasEstilo({ ...ok, duracionMuestra: 15.4 })).toEqual(["e.add_err_dura"]);
    expect(problemasEstilo({ ...ok, duracionMuestra: null })).toEqual([]); // no se pudo medir: lo comprueba la API
    expect(traducir("es", "e.add_err_dura")).toBe("La muestra dura más de 15 s. Recórtala a 15 s o menos y elígela de nuevo.");
    expect(traducir("en", "e.add_err_dura")).toBe("The sample is longer than 15 s. Trim it to 15 s or less and choose it again.");
  });
  it("Q8 (13-dic): el error de recortar dice que hacen falta 15 s hablando (antes 30)", () => {
    expect(traducir("es", "trab_err.sin_candidatos")).toBe("No hay ningún tramo de al menos 15 s hablando para hacer un clip. Sube un vídeo en el que hables 15 s o más.");
    expect(traducir("en", "trab_err.sin_candidatos")).toBe("There is no stretch of at least 15 s of talking to make a clip. Upload a video where you talk for 15 s or more.");
  });
  it("traduce los errores de la API a un texto propio; los 400 usan el mensaje de la API", () => {
    expect(claveErrorCrearEstilo("nombre_repetido")).toBe("e.add_err_repetido");
    expect(claveErrorCrearEstilo("muestra_larga")).toBe("e.add_err_larga");
    expect(claveErrorCrearEstilo("error_red")).toBe("app.error_red");
    expect(claveErrorCrearEstilo("datos_invalidos")).toBeNull();
  });
  it("el formulario multipart lleva solo los campos del contrato (sin transcripción si no la hay)", () => {
    const spec = new File(["{}"], "spec.json");
    const muestra = new File(["x"], "m.mp4");
    const cap = new File(["y"], "c.png");
    const sin = formularioEstilo({ nombre: "  Mi estilo ", spec, muestra, transcripcion: null, capturas: [cap, cap] });
    expect([...sin.keys()]).toEqual(["nombre", "spec", "muestra", "capturas", "capturas"]);
    expect(sin.get("nombre")).toBe("Mi estilo");
    const con = formularioEstilo({ nombre: "a", spec, muestra, transcripcion: new File(["{}"], "t.json"), capturas: [] });
    expect([...con.keys()]).toEqual(["nombre", "spec", "muestra", "transcripcion"]);
  });
});
