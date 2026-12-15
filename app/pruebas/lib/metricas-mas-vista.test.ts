// Métricas: las gráficas de Arko que faltaban (diseño 2026-12-14-metricas-todas-las-graficas). Vistas.
import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { Composicion, DetalleReel, GraficosMas, InteraccionesPorDia, MejorDia, SinMeta, TendenciaReels } from "@/componentes/CGraficosMas";
import { ReelsVista } from "@/componentes/CReels";
import { traducir } from "@/i18n/textos";
import type { LecturaGrafico } from "@/lib/metricas-graficos";
import type { ReelLista } from "@/lib/reels-calculos";

const pintar = (el: ReactElement) => renderToStaticMarkup(createElement(ProveedorIdioma, null, el));
const dia = (iso: string) => iso.slice(0, 10);
const l = (id: string, pub: string, leida_en: string, o: Partial<LecturaGrafico>): LecturaGrafico => ({
  id, publicacion_id: pub, leida_en, vistas: null, likes: null, comentarios: null, compartidos: null, guardados: null, ...o,
});
const lecturas = [
  l("1", "A", "2026-12-10T10:00:00Z", { vistas: 1000, likes: 50, comentarios: 5, guardados: 10 }),
  l("2", "A", "2026-12-11T10:00:00Z", { vistas: 1600, likes: 80, comentarios: 7, guardados: 20 }),
  l("3", "B", "2026-12-11T09:00:00Z", { vistas: 400, likes: 20, compartidos: 4 }),
];
const pubs = [{ id: "A", publicada_en: "2026-12-07T10:00:00Z" }, { id: "B", publicada_en: "2026-12-12T10:00:00Z" }];
const nombre = (id: string) => `Reel ${id}`;

describe("gráficas nuevas de Métricas", () => {
  it("Interacciones por día: título, total de 30 días y leyenda con los 4 tipos", () => {
    const html = pintar(createElement(InteraccionesPorDia, { lecturas, hoy: "2026-12-12", diaDe: dia }));
    expect(html).toContain(traducir("es", "f5.mas_inter_titulo"));
    expect(html).toContain(traducir("es", "f5.mas_inter_aria", { total: "131", dias: 30 }));
    for (const k of ["c.met_col_likes", "c.met_col_comentarios", "c.met_col_compartidos", "c.met_col_guardados"] as const) expect(html).toContain(traducir("es", k));
  });

  it("Interacciones por día sin lecturas en el periodo: aviso, sin gráfica", () => {
    const html = pintar(createElement(InteraccionesPorDia, { lecturas, hoy: "2027-03-01", diaDe: dia }));
    expect(html).toContain(traducir("es", "f5.dia_vacio"));
    expect(html).not.toContain('role="img"');
  });

  it("Composición: cada tipo con su cifra y su %, de mayor a menor", () => {
    const html = pintar(createElement(Composicion, { lecturas }));
    expect(html).toContain(traducir("es", "f5.mas_comp_titulo"));
    expect(html.indexOf(traducir("es", "c.met_col_likes"))).toBeLessThan(html.indexOf(traducir("es", "c.met_col_compartidos")));
    expect(html).toContain("76,3 %"); // 100 / 131
  });

  it("Mejor día: con reels en un solo día de la semana, pide más; con dos, dice el mejor", () => {
    const utc = (iso: string) => ({ dia: (new Date(iso).getUTCDay() + 6) % 7, hora: 0 });
    expect(pintar(createElement(MejorDia, { lecturas, pubs: [pubs[0]], local: utc }))).toContain(traducir("es", "f5.mas_dia_pocos"));
    const html = pintar(createElement(MejorDia, { lecturas, pubs, local: utc }));
    expect(html).toContain(traducir("es", "f5.mas_dia_mejor", { dia: traducir("es", "f5.mas_lun"), n: "1.600" }));
  });

  it("auditoría · Mejor día: los días sin reels no se dibujan como 0; se nombran aparte y con 2 días no hay radar", () => {
    const utc = (iso: string) => ({ dia: (new Date(iso).getUTCDay() + 6) % 7, hora: 0 });
    const html = pintar(createElement(MejorDia, { lecturas, pubs, local: utc }));
    expect(html).toContain(traducir("es", "f5.mas_dia_sin", { dias: "Mar, Mié, Jue, Vie, Dom" }));
    expect(html).not.toContain('role="img"');
  });

  it("Tendencia: resumen con el primero y el último en orden de publicación", () => {
    const html = pintar(createElement(TendenciaReels, { lecturas, pubs, nombre, corto: nombre }));
    expect(html).toContain(traducir("es", "f5.mas_tend_aria", { n: 2, primero: "1.600", ultimo: "400" }));
  });

  it("Un reel en detalle: selector con los reels, día a día y frente a tu media", () => {
    const html = pintar(createElement(DetalleReel, { lecturas, nombre, diaDe: dia }));
    expect(html).toContain("<select");
    expect(html).toContain("Reel A");
    expect(html).toContain(traducir("es", "f5.mas_reel_dia_aria", { video: "Reel A", n: 2 }));
    expect(html).toContain(traducir("es", "f5.mas_reel_vs_vistas", { reel: "1.600", media: "1.000" }));
  });

  it("Lo que pide Meta sale con candado y sin cifras", () => {
    const html = pintar(createElement(SinMeta));
    for (const k of ["f5.mas_meta_alcance", "f5.mas_meta_seguidores", "f5.mas_meta_historias", "f5.mas_meta_audiencia"] as const) expect(html).toContain(traducir("es", k));
    expect(html.replace(/<[^>]+>/g, "")).not.toMatch(/\d/); // solo el texto: los iconos SVG llevan números
  });

  it("GraficosMas junta todas; sin lecturas solo queda la tarjeta de Meta", () => {
    const html = pintar(createElement(GraficosMas, { lecturas, pubs, hoy: "2026-12-12", nombre, corto: nombre }));
    for (const id of ["titulo-mas-inter", "titulo-mas-comp", "titulo-mas-dia", "titulo-mas-tend", "titulo-mas-reel", "titulo-mas-meta"]) expect(html).toContain(`aria-labelledby="${id}"`);
    const vacio = pintar(createElement(GraficosMas, { lecturas: [], pubs, hoy: "2026-12-12", nombre, corto: nombre }));
    expect(vacio).toContain('aria-labelledby="titulo-mas-meta"');
    expect(vacio).not.toContain('aria-labelledby="titulo-mas-inter"');
  });
});

describe("mini gráfica en las tarjetas de Reels", () => {
  const reel = (id: string): ReelLista => ({
    id, version_id: `V${id}`, tipo: "trial", publicada_en: "2026-12-07T10:00:00Z", retirada_en: null, gancho: "Gancho", formato: "vertical_completo", estilo: null,
    duracion_s: 30, cuenta: "maestria", leida_en: "2026-12-11T10:00:00Z", vistas: 1600, likes: 80, comentarios: 7, compartidos: null, guardados: 20, vistas_hace_24h: null,
  });
  it("sale con 2 o más días de lecturas y no sale sin lecturas", () => {
    const con = pintar(createElement(ReelsVista, { reels: [reel("A")], ahora: new Date("2026-12-12T00:00:00Z"), lecturas }));
    expect(con).toContain("data-mini-grafica");
    const sin = pintar(createElement(ReelsVista, { reels: [reel("A")], ahora: new Date("2026-12-12T00:00:00Z") }));
    expect(sin).not.toContain("data-mini-grafica");
  });
});
