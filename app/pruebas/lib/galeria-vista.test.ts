// F4 (Versiones v2, carril C): la lógica pura de la galería y de la vista de un clip. Sin red ni React.
// Contrato de GET /api/galeria en docs/superpowers/specs/2026-12-13-versiones-chat-design.md §9; mientras no exista, la
// pantalla adapta GET /api/clips + GET /api/brutos (galeriaDesdeClips).
import { describe, expect, it } from "vitest";
import {
  fechaCorta,
  textoDeEdicion,
  leerGaleria,
  galeriaDesdeClips,
  filtrarGaleria,
  pasaFiltro,
  siguienteVivo,
  leerVista,
  urlVista,
  debeSaltarAlClipNuevo,
  textoClip,
  chipEstado,
  leerEdiciones,
  buscarClip,
  nombreBruto,
  type BrutoGaleria,
  type ClipGaleria,
} from "@/lib/galeria-vista";

const clip = (o: Partial<ClipGaleria> & { id: string }): ClipGaleria => ({
  bruto_id: "B1",
  inicio_s: 0,
  fin_s: 30,
  duracion_s: 30,
  estado: "sin_editar",
  estilo: null,
  primera_frase: null,
  gancho_pt: null,
  ediciones: 0,
  edicion_id: null,
  clip_origen_id: null,
  poster: null,
  video: null,
  ...o,
});

const GALERIA: BrutoGaleria[] = [
  {
    id: "B2",
    nombre: "Directo martes",
    duracion_s: 1120,
    creado_en: "2026-12-11T10:00:00Z",
    clips: [
      clip({ id: "c3", bruto_id: "B2", estado: "publicado", gancho_pt: 82, duracion_s: 36, primera_frase: "El error que cometen todos al grabar" }),
      clip({ id: "c4", bruto_id: "B2", estado: "editando", gancho_pt: 58, duracion_s: 41, primera_frase: "Lo que nadie te cuenta del algoritmo" }),
    ],
  },
  {
    id: "B1",
    nombre: "Grabación oficina",
    duracion_s: 82,
    creado_en: "2026-12-13T10:00:00Z",
    clips: [
      clip({ id: "c1", estado: "versiones", gancho_pt: 77, duracion_s: 49, primera_frase: "Ya no tienes que pagar 100 dólares en claves de API", estilo: { id: "S1", nombre: "Maestria" } }),
      clip({ id: "c2", estado: "sin_editar", gancho_pt: null, duracion_s: 29, primera_frase: "Si quieres el enlace, comenta API" }),
      clip({ id: "c5", estado: "editado", gancho_pt: 64, duracion_s: 20, primera_frase: "Cómo saber si un Reel va a funcionar" }),
    ],
  },
];

describe("leerGaleria (contrato §9, defensivo)", () => {
  it("acepta la respuesta del contrato y descarta lo que no encaja", () => {
    const g = leerGaleria({
      brutos: [
        {
          id: "B1",
          nombre: "Oficina",
          duracion_s: 82,
          creado_en: "2026-12-13T10:00:00Z",
          clips: [
            { id: "c1", bruto_id: "B1", inicio_s: 25, fin_s: 80, duracion_s: 55, estado: "versiones", estilo: { id: "S1", nombre: "Maestria" }, primera_frase: "Hola", gancho_pt: 77, ediciones: 3, edicion_id: "E3", clip_origen_id: null, poster: "/api/clips/c1/poster", video: "/api/clips/c1/video" },
            { id: "c2", estado: "raro" },
            "basura",
          ],
        },
        null,
      ],
    });
    expect(g).not.toBeNull();
    expect(g!.length).toBe(1);
    expect(g![0].clips.map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(g![0].clips[0].estilo).toEqual({ id: "S1", nombre: "Maestria" });
    // Un estado desconocido no se inventa «editado»: queda «sin editar».
    expect(g![0].clips[1].estado).toBe("sin_editar");
    expect(g![0].clips[1].bruto_id).toBe("B1");
  });
  it("sin la lista de brutos, null (la pantalla cae a /api/clips)", () => {
    expect(leerGaleria({})).toBeNull();
    expect(leerGaleria(null)).toBeNull();
  });
});

describe("galeriaDesdeClips (sin /api/galeria) · M1", () => {
  const CLIPS = [
    // Editado del tramo 25–80 (más nuevo, sin puntuación)
    { id: "C9", bruto_id: "B1", inicio_s: 25, fin_s: 80, puntuacion: null, creado_en: "2026-12-13T12:00:00Z", estado: "con_versiones" },
    { id: "C1", bruto_id: "B1", inicio_s: 25, fin_s: 80, puntuacion: 0.77, creado_en: "2026-12-13T10:00:00Z", estado: "sin_versiones" },
    // El clip de la semilla: sin puntuación y sin original. NO está editado.
    { id: "C2", bruto_id: "B1", inicio_s: 0, fin_s: 30, puntuacion: null, creado_en: "2026-12-13T09:00:00Z", estado: "sin_versiones" },
    { id: "C3", bruto_id: "B2", inicio_s: 10, fin_s: 40, puntuacion: 0.5, creado_en: "2026-12-12T09:00:00Z", estado: "publicado" },
  ];
  const BRUTOS = [
    { id: "B1", nombre: "oficina.mp4", duracion_s: 82, creado_en: "2026-12-13T08:00:00Z" },
    { id: "B2", nombre: null, duracion_s: 1200, creado_en: "2026-12-12T08:00:00Z" },
  ];
  const g = galeriaDesdeClips(CLIPS, BRUTOS);

  it("agrupa por bruto, el bruto más nuevo primero, y nombra el bruto", () => {
    expect(g.map((b) => b.id)).toEqual(["B1", "B2"]);
    expect(g[0].nombre).toBe("oficina.mp4");
    expect(g[1].nombre).toBeNull();
  });
  it("una tarjeta por tramo: el original y su edición van juntos, con la edición más nueva para abrir", () => {
    const ids = g[0].clips.map((c) => c.id);
    expect(ids).toEqual(["C2", "C9"]); // por su inicio dentro del bruto; C1 queda dentro de la pila de C9
    const ed = g[0].clips.find((c) => c.id === "C9")!;
    expect(ed.clip_origen_id).toBe("C1");
    expect(ed.ediciones).toBe(1);
    expect(ed.estado).toBe("versiones");
    expect(ed.gancho_pt).toBe(77); // la puntuación del original, en /100
  });
  it("el clip de la semilla sin puntuación NO sale como editado", () => {
    const semilla = g[0].clips.find((c) => c.id === "C2")!;
    expect(semilla.estado).toBe("sin_editar");
    expect(semilla.ediciones).toBe(0);
    expect(semilla.gancho_pt).toBeNull();
  });
  it("publicado se respeta; vídeo del clip por su ruta; duración = fin − inicio", () => {
    const c3 = g[1].clips[0];
    expect(c3.estado).toBe("publicado");
    expect(c3.video).toBe("/api/clips/C3/video");
    expect(c3.poster).toBeNull();
    expect(c3.duracion_s).toBe(30);
    expect(c3.gancho_pt).toBe(50);
  });
  it("buscarClip encuentra también los clips que van dentro de una pila (el original de una edición)", () => {
    expect(buscarClip(g, "C1")?.tarjeta.id).toBe("C9");
    expect(buscarClip(g, "C9")?.bruto.id).toBe("B1");
    expect(buscarClip(g, "nada")).toBeNull();
  });
});

describe("filtros, orden y búsqueda", () => {
  it("cada filtro deja pasar sus estados (Editados incluye «editando»)", () => {
    expect(pasaFiltro("editando", "editados")).toBe(true);
    expect(pasaFiltro("editado", "editados")).toBe(true);
    expect(pasaFiltro("versiones", "editados")).toBe(false);
    expect(pasaFiltro("versiones", "con_versiones")).toBe(true);
    expect(pasaFiltro("publicado", "publicados")).toBe(true);
    expect(pasaFiltro("sin_editar", "sin_editar")).toBe(true);
    for (const e of ["sin_editar", "editando", "editado", "versiones", "publicado"] as const) expect(pasaFiltro(e, "todos")).toBe(true);
  });
  it("quita los grupos que se quedan vacíos", () => {
    const r = filtrarGaleria(GALERIA, { filtro: "publicados", orden: "recientes", q: "" });
    expect(r.map((b) => b.id)).toEqual(["B2"]);
    expect(r[0].clips.map((c) => c.id)).toEqual(["c3"]);
  });
  it("recientes: el bruto más nuevo primero; los clips en su orden", () => {
    const r = filtrarGaleria(GALERIA, { filtro: "todos", orden: "recientes", q: "" });
    expect(r.map((b) => b.id)).toEqual(["B1", "B2"]);
    expect(r[0].clips.map((c) => c.id)).toEqual(["c1", "c2", "c5"]);
  });
  it("mejor gancho: de mayor a menor dentro del bruto, los que no tienen al final", () => {
    const r = filtrarGaleria(GALERIA, { filtro: "todos", orden: "gancho", q: "" });
    expect(r.find((b) => b.id === "B1")!.clips.map((c) => c.id)).toEqual(["c1", "c5", "c2"]);
  });
  it("más cortos: por duración", () => {
    const r = filtrarGaleria(GALERIA, { filtro: "todos", orden: "cortos", q: "" });
    expect(r.find((b) => b.id === "B1")!.clips.map((c) => c.id)).toEqual(["c5", "c2", "c1"]);
  });
  it("busca por lo que se dice, sin mayúsculas ni tildes; también por el nombre del bruto y del estilo", () => {
    expect(filtrarGaleria(GALERIA, { filtro: "todos", orden: "recientes", q: "DOLARES" }).flatMap((b) => b.clips.map((c) => c.id))).toEqual(["c1"]);
    expect(filtrarGaleria(GALERIA, { filtro: "todos", orden: "recientes", q: "martes" }).flatMap((b) => b.clips.map((c) => c.id))).toEqual(["c3", "c4"]);
    expect(filtrarGaleria(GALERIA, { filtro: "todos", orden: "recientes", q: "maestria" }).flatMap((b) => b.clips.map((c) => c.id))).toEqual(["c1"]);
    expect(filtrarGaleria(GALERIA, { filtro: "todos", orden: "recientes", q: "   " }).length).toBe(2);
  });
  it("no cambia la lista de entrada", () => {
    const antes = JSON.stringify(GALERIA);
    filtrarGaleria(GALERIA, { filtro: "todos", orden: "cortos", q: "a" });
    expect(JSON.stringify(GALERIA)).toBe(antes);
  });
});

describe("vídeo al pasar el ratón o al pulsar: uno a la vez", () => {
  it("con el ratón: entrar reproduce ese y para el anterior; salir lo para; pulsar abre", () => {
    expect(siguienteVivo(null, "a", "entrar")).toEqual({ vivo: "a", abrir: false });
    expect(siguienteVivo("a", "b", "entrar")).toEqual({ vivo: "b", abrir: false });
    expect(siguienteVivo("b", "b", "salir")).toEqual({ vivo: null, abrir: false });
    expect(siguienteVivo("b", "a", "salir")).toEqual({ vivo: "b", abrir: false }); // salir de otro no para el vivo
    expect(siguienteVivo("a", "a", "pulsar")).toEqual({ vivo: "a", abrir: true });
  });
  it("en táctil: el primer toque reproduce; el segundo abre", () => {
    expect(siguienteVivo(null, "a", "tocar")).toEqual({ vivo: "a", abrir: false });
    expect(siguienteVivo("b", "a", "tocar")).toEqual({ vivo: "a", abrir: false });
    expect(siguienteVivo("a", "a", "tocar")).toEqual({ vivo: "a", abrir: true });
  });
  it("con movimiento reducido, pasar el ratón no reproduce nada", () => {
    expect(siguienteVivo(null, "a", "entrar", true)).toEqual({ vivo: null, abrir: false });
    expect(siguienteVivo(null, "a", "tocar", true)).toEqual({ vivo: "a", abrir: false }); // tocar es una orden de la persona
  });
});

describe("la vista va en la dirección (?clip= y &estudio=1)", () => {
  it("lee la vista", () => {
    expect(leerVista("")).toEqual({ clip: null, estudio: false });
    expect(leerVista("?clip=C1")).toEqual({ clip: "C1", estudio: false });
    expect(leerVista("?clip=C1&estudio=1")).toEqual({ clip: "C1", estudio: true });
    expect(leerVista("?estudio=1")).toEqual({ clip: null, estudio: false }); // el estudio sin clip no existe
  });
  it("escribe la dirección", () => {
    expect(urlVista({ clip: null, estudio: false })).toBe("/versiones");
    expect(urlVista({ clip: "C 1", estudio: false })).toBe("/versiones?clip=C%201");
    expect(urlVista({ clip: "C1", estudio: true })).toBe("/versiones?clip=C1&estudio=1");
  });
});

describe("M6: al terminar una edición, saltar al clip nuevo solo si la persona sigue en el mismo", () => {
  it("salta si sigue en el clip donde empezó", () => expect(debeSaltarAlClipNuevo("C1", "C1")).toBe(true));
  it("no salta si se fue a otro clip o a la galería", () => {
    expect(debeSaltarAlClipNuevo("C1", "C7")).toBe(false);
    expect(debeSaltarAlClipNuevo("C1", null)).toBe(false);
  });
});

describe("M1: el texto de un clip dice lo que es de verdad", () => {
  const P = { clip: "Clip", gancho: "gancho {n}/100", edicion: "edición {n}", sinNombre: "Vídeo del {fecha}" };
  it("nombra el bruto, el tramo y el gancho rotulado; nunca un «editado» falso", () => {
    const s = textoClip({ indice: 0, inicio_s: 25, fin_s: 80, gancho_pt: 77, estado: "sin_editar", numeroEdicion: null }, "Oficina", P);
    expect(s).toBe("Oficina · Clip 1 · 0:25–1:20 · gancho 77/100");
    expect(s).not.toMatch(/editad/);
  });
  it("una edición lleva su número", () => {
    expect(textoClip({ indice: 1, inicio_s: 0, fin_s: 30, gancho_pt: null, estado: "editado", numeroEdicion: 2 }, "Oficina", P)).toBe("Oficina · Clip 2 · 0:00–0:30 · edición 2");
  });
  it("nombre del bruto: el suyo, o «Vídeo del …» con la fecha", () => {
    expect(nombreBruto({ nombre: "oficina.mp4", creado_en: "2026-12-13T08:00:00Z" }, "es", P.sinNombre)).toBe("oficina.mp4");
    expect(nombreBruto({ nombre: null, creado_en: "2026-12-13T08:00:00Z" }, "es", P.sinNombre)).toBe("Vídeo del 13 dic");
    expect(nombreBruto({ nombre: "  ", creado_en: "2026-12-13T08:00:00Z" }, "en", "Video from {fecha}")).toBe("Video from Dec 13");
  });
});

describe("chips de estado", () => {
  it("cada estado tiene su clave de texto y su color", () => {
    expect(chipEstado("sin_editar")).toEqual({ clave: "v2.estado.sin_editar", clase: "gris" });
    expect(chipEstado("editando")).toEqual({ clave: "v2.estado.editando", clase: "aviso" });
    expect(chipEstado("editado")).toEqual({ clave: "v2.estado.editado", clase: "" });
    expect(chipEstado("versiones")).toEqual({ clave: "v2.estado.versiones", clase: "morado" });
    expect(chipEstado("publicado")).toEqual({ clave: "v2.estado.publicado", clase: "ok" });
  });
});

describe("leerEdiciones (GET /api/clips/:id/ediciones)", () => {
  it("ordena la más nueva primero y descarta lo que no encaja", () => {
    const r = leerEdiciones({
      clip_origen_id: "C1",
      ediciones: [
        { id: "E1", numero: 1, padre_id: null, origen: "estilo", pedido: null, estado: "hecha", clip_id: "C5", estilo: { id: "S1", nombre: "Maestria" }, creado_en: "2026-12-13T10:00:00Z" },
        { id: "E2", numero: 2, padre_id: "E1", origen: "chat", pedido: "Quita el silencio", estado: "hecha", clip_id: "C6", estilo: null, creado_en: "2026-12-13T11:00:00Z" },
        { id: 3 },
      ],
    });
    expect(r?.map((e) => e.id)).toEqual(["E2", "E1"]);
    expect(r?.[0].pedido).toBe("Quita el silencio");
  });
  it("sin la lista, null (se oculta el historial)", () => {
    expect(leerEdiciones(undefined)).toBeNull();
    expect(leerEdiciones({ ediciones: "x" })).toBeNull();
  });
});

describe("revisión v2: fechaCorta en hora local", () => {
  it("pinta el día de la hora local, no el de UTC (00:30 y 23:30 locales)", () => {
    expect(fechaCorta(new Date(2026, 11, 13, 0, 30).toISOString(), "es")).toBe("13 dic");
    expect(fechaCorta(new Date(2026, 11, 13, 23, 30).toISOString(), "en")).toBe("Dec 13");
    expect(fechaCorta(new Date(2026, 0, 1, 0, 10).toISOString(), "es")).toBe("1 ene");
  });
});

describe("textoDeEdicion (historial de ediciones)", () => {
  it("el pedido; si no, «Con el estilo X» solo con origen estilo; cambio directo; si no, sin pedido", () => {
    const S = { id: "S1", nombre: "Maestria" };
    expect(textoDeEdicion({ pedido: "Quita el silencio", origen: "chat", estilo: S })).toEqual({ texto: "Quita el silencio" });
    expect(textoDeEdicion({ pedido: null, origen: "estilo", estilo: S })).toEqual({ clave: "v2.historial_estilo", vars: { estilo: "Maestria" } });
    expect(textoDeEdicion({ pedido: null, origen: "cambio_directo", estilo: S })).toEqual({ clave: "v2.est.directo" });
    expect(textoDeEdicion({ pedido: null, origen: "chat", estilo: S })).toEqual({ clave: "v2.historial_sin_pedido" });
    expect(textoDeEdicion({ pedido: null, origen: "estilo", estilo: null })).toEqual({ clave: "v2.historial_sin_pedido" });
  });
});
