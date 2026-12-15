import { describe, it, expect } from "vitest";
import { VELOCIDAD, limitarVelocidad, desplazamiento, siguientePosicion, accionTecla, saltoPagina, claveErrorClaude, partirDescripcion, ACCIONES_REHACER_UI } from "@/lib/contenido-ui";

describe("teleprompter (A8, FR-016)", () => {
  it("la velocidad se queda entre el mínimo y el máximo, con un valor por defecto dentro", () => {
    expect(VELOCIDAD.min).toBeLessThan(VELOCIDAD.porDefecto);
    expect(VELOCIDAD.porDefecto).toBeLessThan(VELOCIDAD.max);
    expect(limitarVelocidad(VELOCIDAD.max + 500)).toBe(VELOCIDAD.max);
    expect(limitarVelocidad(-3)).toBe(VELOCIDAD.min);
    expect(limitarVelocidad(Number.NaN)).toBe(VELOCIDAD.porDefecto);
    expect(limitarVelocidad(40)).toBe(40);
  });
  it("el desplazamiento automático avanza según la velocidad y el tiempo, y nunca hacia atrás", () => {
    expect(desplazamiento(60, 200)).toBe(12);
    expect(desplazamiento(60, 100)).toBe(6);
    expect(desplazamiento(60, -100)).toBe(0);
    expect(desplazamiento(60, 5000)).toBe(60 * 0.25); // un salto de pestaña dormida no se come el guion: máx. 250 ms por paso
  });
  it("la posición no se sale del texto", () => {
    expect(siguientePosicion(100, 50, 400)).toBe(150);
    expect(siguientePosicion(380, 50, 400)).toBe(400);
    expect(siguientePosicion(20, -50, 400)).toBe(0);
  });
  it("teclas: Escape sale, espacio pausa, flechas cambian velocidad o avanzan", () => {
    expect(accionTecla("Escape")).toBe("salir");
    expect(accionTecla(" ")).toBe("pausa");
    expect(accionTecla("ArrowUp")).toBe("mas_rapido");
    expect(accionTecla("ArrowDown")).toBe("mas_lento");
    expect(accionTecla("PageDown")).toBe("avanzar");
    expect(accionTecla("PageUp")).toBe("retroceder");
    expect(accionTecla("a")).toBeNull();
  });
  it("con «reducir movimiento», cada botón avanza casi una pantalla (deja una línea de contexto)", () => {
    expect(saltoPagina(1000)).toBe(800);
    expect(saltoPagina(0)).toBe(0);
  });
});

describe("descripciones (B4, regla 24)", () => {
  it("cada error conocido tiene su texto; los demás usan el mensaje de la API", () => {
    expect(claveErrorClaude("sin_versiones")).toBe("p.desc_err_sin_versiones");
    expect(claveErrorClaude("sin_transcripcion")).toBe("p.desc_err_sin_transcripcion");
    expect(claveErrorClaude("claude_no_conectado")).toBe("p.ia_err_claude");
    expect(claveErrorClaude("respuesta_invalida")).toBe("p.ia_err_invalida");
    expect(claveErrorClaude("datos_invalidos")).toBeNull();
    expect(claveErrorClaude("error_red")).toBeNull();
  });
  it("separa la descripción de su línea de hashtags para pintarlas aparte", () => {
    expect(partirDescripcion("Hola.\nAdiós.\n\n#a #b #c #d #e")).toEqual({ texto: "Hola.\nAdiós.", hashtags: "#a #b #c #d #e" });
    expect(partirDescripcion("Sin hashtags")).toEqual({ texto: "Sin hashtags", hashtags: "" });
  });
});

describe("rehacer guion (B5, regla 25)", () => {
  it("las tres acciones del contrato, en orden, con su texto y su texto de «haciendo»", () => {
    expect(ACCIONES_REHACER_UI.map((a) => a.accion)).toEqual(["otro_gancho", "acortar", "reforzar_cta"]);
    expect(ACCIONES_REHACER_UI.map((a) => a.clave)).toEqual(["p.reh_otro_gancho", "p.reh_acortar", "p.reh_reforzar_cta"]);
    expect(ACCIONES_REHACER_UI.every((a) => a.claveOcupado === `${a.clave}_ocupado`)).toBe(true);
  });
  it("los errores de rehacer usan los mismos textos que las otras acciones con Claude", () => {
    expect(claveErrorClaude("claude_no_conectado")).toBe("p.ia_err_claude");
    expect(claveErrorClaude("respuesta_invalida")).toBe("p.ia_err_invalida");
  });
});
