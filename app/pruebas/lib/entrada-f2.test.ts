// F2 · Entrada y onboarding como la maqueta v1: caja de vidrio centrada (.entrar > .caja.vidrio) y capa «Bienvenida» al entrar.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { CapaBienvenida, Onboarding } from "@/componentes/Onboarding";

afterEach(() => vi.unstubAllGlobals());

const pintar = (hijo: ReactElement) => {
  vi.stubGlobal("localStorage", { getItem: () => null });
  return renderToStaticMarkup(createElement(ProveedorIdioma, null, hijo));
};

describe("F2 · la entrada", () => {
  it("va en la caja de vidrio centrada de la maqueta", () => {
    const h = pintar(createElement(Onboarding));
    expect(h).toMatch(/<section class="entrar[^"]*"/);
    expect(h).toMatch(/class="caja vidrio[^"]*"/);
  });

  it("el título se ve (no es solo para lectores de pantalla) y el logo mide 64 px con radio 18 px", () => {
    const h = pintar(createElement(Onboarding));
    const titulo = h.match(/<h1 class="([^"]*)">([^<]*)<\/h1>/);
    expect(titulo?.[2]).toBe("Bienvenida a Maestria Clips");
    expect(titulo?.[1]).not.toContain("sr-only");
    expect(titulo?.[1]).toContain("text-[23px]");
    expect(h).toMatch(/class="logo-maestria [^"]*h-16 w-16 !rounded-\[18px\]/);
  });

  it("«Entrar» es el botón primario a todo el ancho con la flecha", () => {
    const h = pintar(createElement(Onboarding));
    const boton = h.match(/<button class="([^"]*btn-primario[^"]*)"[^>]*>(.*?)<\/button>/);
    expect(boton?.[1]).toContain("w-full");
    expect(boton?.[2]).toContain("Entrar");
    expect(boton?.[2]).toContain("lucide-arrow-right");
  });
});

describe("F2 · capa «Bienvenida» al entrar", () => {
  it("logo, título con el nombre en negrita, pista y aviso para lectores de pantalla", () => {
    const h = pintar(createElement(CapaBienvenida, { marca: { nombre: "Estudio Ana", tiene_logo: false }, saliendo: false }));
    expect(h).toMatch(/<div class="capa-bienvenida" role="status"/);
    expect(h).toContain("<h1>Bienvenida a <b>Estudio Ana</b></h1>");
    expect(h).toContain('class="capa-pista"');
    expect(h).toContain("logo-maestria");
    expect(h).toContain("Preparando tu espacio…");
  });

  it("sin marca: «Maestria Clips»; al salir lleva la clase saliendo", () => {
    const h = pintar(createElement(CapaBienvenida, { marca: null, saliendo: true }));
    expect(h).toContain("<b>Maestria Clips</b>");
    expect(h).toMatch(/<div class="capa-bienvenida saliendo"/);
  });
});
