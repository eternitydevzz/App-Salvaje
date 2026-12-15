// @vitest-environment jsdom
// Publicar › «Publicaciones recientes» en móvil (docs/superpowers/specs/2026-12-14-publicar-recientes-movil-design.md).
// La tabla necesita ~760 px y se deslizaba de lado hasta 1024 px: «Marcar como borrada» y «Reintentar» quedaban fuera de la
// vista. Ahora, con su caja ≥ 48rem (@3xl), la tabla; por debajo, una lista con todo visible. Mismo patrón que Inicio.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { traducir } from "@/i18n/textos";

vi.mock("next/navigation", () => {
  const params = new URLSearchParams("");
  const router = { push: () => undefined, replace: () => undefined };
  return { useSearchParams: () => params, usePathname: () => "/publicar", useRouter: () => router };
});

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { CPublicar } = await import("@/componentes/CPublicar");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const ES = (c: Parameters<typeof traducir>[1]) => traducir("es", c);

const BASE = { version_id: "V1", carrusel_id: null, cuenta_social_id: "A1", retirada_en: null, error: null, error_en: null, reintentable: false };
const PUBLICACIONES = [
  { ...BASE, id: "P1", estado: "publicada", tipo: "normal", publicada_en: "2026-11-17T09:52:00Z", creado_en: "2026-11-17T09:50:00Z" },
  { ...BASE, id: "P2", estado: "fallida", tipo: "trial", publicada_en: null, creado_en: "2026-12-12T20:26:00Z", error: "Instagram solo permite Trial Reels en cuentas con 200 seguidores o más.", error_en: "Instagram only allows Trial Reels on accounts with 200 or more followers.", reintentable: true },
  { ...BASE, id: "P3", estado: "pendiente", tipo: "trial", publicada_en: null, creado_en: "2026-12-13T10:00:00Z", reintentable: true },
  { ...BASE, id: "P4", estado: "publicada", tipo: "normal", publicada_en: "2026-12-01T10:00:00Z", creado_en: "2026-12-01T10:00:00Z", retirada_en: "2026-12-12T22:10:00Z" },
  { ...BASE, id: "P5", estado: "publicada", tipo: "normal", carrusel_id: "K1", publicada_en: "2026-12-02T10:00:00Z", creado_en: "2026-12-02T10:00:00Z" },
];

let raiz: Root | null = null;
let caja: HTMLDivElement;
const llamadas: { url: string; metodo: string }[] = [];

afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.unstubAllGlobals();
  llamadas.length = 0;
  localStorage.clear();
});

async function pintar(idioma: "es" | "en" = "es") {
  localStorage.setItem("mclips_idioma", idioma);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = String(entrada);
      llamadas.push({ url, metodo: init?.method ?? "GET" });
      if (url === "/api/cuentas") return json({ cuentas: [{ id: "A1", usuario: "estudiodemo", estado: "activa", zernio_cuenta_id: "z1" }] });
      if (url === "/api/publicaciones") return json({ publicaciones: PUBLICACIONES });
      if (url === "/api/clips") return json({ clips: [] });
      return json({ error: { codigo: "no_encontrado", mensaje: url } }, 404);
    }),
  );
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(CPublicar))));
  for (let i = 0; i < 100 && !caja.querySelector("table"); i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  expect(caja.querySelector("table"), "no llegó la tabla de recientes").not.toBeNull();
}

const clases = (e: Element | null) => (e?.getAttribute("class") ?? "").split(/\s+/);
const lista = () => caja.querySelector("table")!.closest(".\\@container")!.querySelector(":scope > ul")!;

describe("Publicar · publicaciones recientes en móvil", () => {
  it("la tabla solo se ve cuando su caja mide 48rem o más (@3xl), con sus 5 columnas", async () => {
    await pintar();
    const tabla = caja.querySelector("table")!;
    expect(clases(tabla)).toEqual(expect.arrayContaining(["hidden", "@3xl:table"]));
    expect(tabla.closest(".\\@container"), "la tabla y la lista van dentro de un @container").not.toBeNull();
    expect(tabla.querySelectorAll('th[scope="col"]')).toHaveLength(5);
    expect(tabla.querySelectorAll("tbody > tr")).toHaveLength(5);
  });

  it("por debajo, una lista con un elemento por publicación y todo visible: cuenta, tipo, cuándo, estado, error y dudosa", async () => {
    await pintar();
    const ul = lista();
    expect(clases(ul)).toContain("@3xl:hidden");
    const items = [...ul.querySelectorAll(":scope > li")];
    expect(items).toHaveLength(5);
    const [p1, p2, p3, p4, p5] = items;
    for (const li of items) expect(li.textContent).toContain("@estudiodemo");
    expect(p1.querySelector(".chip.ok")?.textContent).toBe(ES("c.pub_estado_publicada"));
    expect(p1.querySelector(".chip.gris")?.textContent).toBe(ES("c.pub_tipo_normal"));
    expect(p1.querySelector("time")?.getAttribute("datetime")).toBe("2026-11-17T09:52:00Z");
    expect(p2.querySelector(".chip.mal")?.textContent).toBe(ES("c.pub_estado_fallida"));
    expect(p2.querySelector(".chip.gris")?.textContent).toBe(ES("c.pub_tipo_trial_corto"));
    expect(p2.textContent).toContain("200 seguidores");
    // Sin publicada_en se muestra la fecha de creación (como en la tabla), nunca un hueco ni un 0.
    expect(p2.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-12T20:26:00Z");
    expect(p3.querySelector(".chip.aviso")?.textContent).toBe(ES("c.pub_estado_pendiente"));
    expect(p3.textContent).toContain(ES("c.pub_dudosa"));
    expect(p4.textContent).toContain(ES("c.pub_estado_retirada"));
    expect(p4.querySelector("button")).toBeNull();
    expect(p5.textContent).toContain(ES("c7.pub_tipo_carrusel"));
  });

  it("no se pierde ninguna acción: las mismas en la lista que en la tabla, con 40 px de alto en la lista", async () => {
    await pintar();
    const deTabla = [...caja.querySelectorAll("table tbody button")].map((b) => b.textContent?.trim());
    const deLista = [...lista().querySelectorAll("button")];
    expect(deLista.map((b) => b.textContent?.trim())).toEqual(deTabla);
    expect(deTabla).toEqual([ES("c.pub_marcar_borrada"), ES("pub3.reintentar"), ES("pub3.reintentar"), ES("c.pub_marcar_borrada")]);
    for (const b of deLista) expect(clases(b)).toContain("!min-h-10");
    // En la tabla, las acciones a la derecha: con «!», porque th/td de globals.css van fuera de capa.
    for (const td of caja.querySelectorAll("table tbody td:last-child")) expect(clases(td)).toContain("!text-right");
  });

  it("cada botón dice a qué publicación se refiere (empieza por el texto visible), en tabla y lista, en español y en inglés", async () => {
    await pintar("es");
    const nombres = (raizSel: Element) => [...raizSel.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") ?? "");
    const tabla = nombres(caja.querySelector("table tbody")!);
    expect(nombres(lista())).toEqual(tabla);
    expect(tabla).toHaveLength(4);
    for (const n of tabla) expect(n).toMatch(/^(Marcar como borrada|Reintentar) \(@estudiodemo, \d/);
    expect(new Set(tabla).size).toBe(4);
    await act(async () => raiz!.unmount());
    raiz = null;
    caja.remove();
    await pintar("en");
    const en = nombres(lista());
    expect(en[0]).toMatch(/^Mark as deleted \(@estudiodemo, \d/);
    expect(en[1]).toMatch(/^Retry \(@estudiodemo, \d/);
  });

  it("«Marcar como borrada» en la lista abre su confirmación en esa fila, con 40 px y sin llamar a nada", async () => {
    await pintar();
    const ul = lista();
    await act(async () => (ul.querySelector("li button") as HTMLButtonElement).click());
    const grupo = lista().querySelector("li [role=group]")!;
    expect(grupo).not.toBeNull();
    expect(grupo.getAttribute("aria-label")).toMatch(/^Marcar como borrada \(@estudiodemo, \d/);
    const botones = [...grupo.querySelectorAll("button")];
    expect(botones.map((b) => b.textContent)).toEqual([ES("c.pub_marcar_borrada_no"), ES("c.pub_marcar_borrada_si")]);
    for (const b of botones) expect(clases(b)).toContain("!min-h-10");
    expect(llamadas.filter((l) => l.metodo !== "GET")).toEqual([]);
  });
});
