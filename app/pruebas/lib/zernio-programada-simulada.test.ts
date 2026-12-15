// H43 / P3-4 de la cuarta auditoría: en simulación, la regla de la hora de una programada vive en UN solo sitio, el
// cliente de Zernio simulado. buscarPublicaciones da «scheduled» mientras no llega su hora y «published» (con
// publishedAt = su hora) cuando ya llegó; cada programada simulada tiene su propio id. Fuera de simulación no cambia nada.
import { describe, it, expect } from "vitest";
import { crearClienteZernio } from "@/integraciones/zernio/cliente";
import { fetchFalso } from "@/integraciones/comun/fetch-falso";

const pedido = { cuentaId: "66b2e19d8c3f5a7e9d0b1c2d", texto: "Programada", videoUrl: "https://media.zernio.com/v.mp4", trial: "MANUAL" as const, claveIdempotencia: "k1" };
const enHoras = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

describe("Zernio simulado: programadas según su hora (un solo sitio)", () => {
  it("antes de su hora, buscarPublicaciones NO la da por publicada", async () => {
    const c = crearClienteZernio({ simular: true });
    const r = await c.crearPublicacion({ ...pedido, programadaPara: enHoras(24) });
    expect(r.estado).toBe("pendiente");
    const [post] = await c.buscarPublicaciones({ ids: [r.postId!] });
    expect(post?._id).toBe(r.postId);
    expect(post.status).not.toBe("published");
  });

  it("cuando ya llegó su hora, sale publicada con publishedAt = su hora", async () => {
    const c = crearClienteZernio({ simular: true });
    const hora = enHoras(-1);
    const r = await c.crearPublicacion({ ...pedido, programadaPara: hora });
    const [post] = await c.buscarPublicaciones({ ids: [r.postId!] });
    expect(post).toMatchObject({ _id: r.postId, status: "published" });
    expect(Date.parse(post.publishedAt!)).toBe(Date.parse(hora));
  });

  it("dos programadas con horas distintas tienen ids distintos y cada una sale a la suya", async () => {
    const c = crearClienteZernio({ simular: true });
    const a = await c.crearPublicacion({ ...pedido, claveIdempotencia: "a", programadaPara: enHoras(-2) });
    const b = await c.crearPublicacion({ ...pedido, claveIdempotencia: "b", programadaPara: enHoras(5) });
    expect(a.postId).not.toBe(b.postId);
    const posts = await c.buscarPublicaciones({ ids: [a.postId!, b.postId!] });
    expect(posts.find((p) => p._id === a.postId)?.status).toBe("published");
    expect(posts.find((p) => p._id === b.postId)?.status).not.toBe("published");
  });

  it("fuera de simulación no se inventa nada: un id que Zernio no trae no se devuelve", async () => {
    const sim = crearClienteZernio({ simular: true });
    const id = (await sim.crearPublicacion({ ...pedido, programadaPara: enHoras(-1) })).postId!;
    const f = fetchFalso(() => ({ _origen: "prueba", status: 200, cuerpo: { posts: [], pagination: { page: 1, pages: 1 } } }));
    const real = crearClienteZernio({ simular: false, clave: () => "zk_clave_de_prueba_1234", fetch: f.fetch });
    expect(await real.buscarPublicaciones({ ids: [id] })).toEqual([]);
  });
});
