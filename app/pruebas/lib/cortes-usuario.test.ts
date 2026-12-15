// @vitest-environment jsdom
// Usuario de Instagram que se parte por sitios naturales (docs/superpowers/specs/2026-12-14-cuentas-usuario-largo-design.md).
// Los usuarios solo tienen letras, números, «.» y «_»: la línea puede bajar después de cada «.» y «_» (<wbr>), y solo un
// tramo largo sin separadores se parte en cualquier sitio, como último recurso. El texto sigue siendo el usuario exacto.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TRAMO_LARGO, UsuarioPartible, tramosUsuario } from "@/lib/cortes-usuario";

function pintar(usuario: string): HTMLElement {
  const html = renderToStaticMarkup(createElement("b", null, createElement(UsuarioPartible, { usuario })));
  return new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body.querySelector("b")!;
}

describe("tramosUsuario", () => {
  it("corta después de cada «.» y «_», sin perder ni añadir nada", () => {
    expect(tramosUsuario("estudio.fotografia.vallarta_mx")).toEqual(["estudio.", "fotografia.", "vallarta_", "mx"]);
    expect(tramosUsuario("estudiodemo")).toEqual(["estudiodemo"]);
    expect(tramosUsuario("a..b__c")).toEqual(["a.", ".", "b_", "_", "c"]);
    expect(tramosUsuario("_ana.")).toEqual(["_", "ana."]);
    expect(tramosUsuario("")).toEqual([]);
    for (const u of ["estudio.fotografia.vallarta_mx", "a..b__c", "_ana.", "fotografiaprofesionalvallarta1"]) {
      expect(tramosUsuario(u).join("")).toBe(u);
    }
  });
});

describe("UsuarioPartible", () => {
  it("pone un <wbr> después de cada «.» y «_» (no al final) y el texto es el usuario exacto", () => {
    const b = pintar("estudio.fotografia.vallarta_mx");
    expect(b.innerHTML).toBe("estudio.<wbr>fotografia.<wbr>vallarta_<wbr>mx");
    expect(b.textContent).toBe("estudio.fotografia.vallarta_mx");
    expect(pintar("ana.").innerHTML).toBe("ana.");
  });

  it("los tramos cortos no se parten en mitad de palabra", () => {
    const b = pintar("estudio.fotografia.vallarta_mx");
    expect(b.querySelectorAll("span")).toHaveLength(0);
    expect(pintar("estudiodemo").innerHTML).toBe("estudiodemo");
    expect(pintar("a".repeat(TRAMO_LARGO)).querySelectorAll("span")).toHaveLength(0);
  });

  it("solo un tramo de más de TRAMO_LARGO caracteres puede partirse en cualquier sitio (último recurso)", () => {
    const sinSeparadores = pintar("fotografiaprofesionalvallarta1");
    const largo = sinSeparadores.querySelector("span")!;
    expect(largo.textContent).toBe("fotografiaprofesionalvallarta1");
    expect(largo.getAttribute("class")).toBe("[overflow-wrap:anywhere]");
    expect(sinSeparadores.textContent).toBe("fotografiaprofesionalvallarta1");

    const mixto = pintar("mx.fotografiaprofesional_gdl");
    expect([...mixto.querySelectorAll("span")].map((s) => s.textContent)).toEqual(["fotografiaprofesional_"]);
    expect(mixto.textContent).toBe("mx.fotografiaprofesional_gdl");
    expect(mixto.querySelectorAll("wbr")).toHaveLength(2);
  });
});
