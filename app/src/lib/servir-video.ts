// Servir un mp4 de la carpeta de datos con Range (206), para que el navegador pueda avanzar en el vídeo o leer solo su
// principio (un fotograma). Lo usan GET /api/versiones/:id/video (regla 18) y GET /api/estilos/:id/video (regla 49).
// También sirve audio (GET /api/marca/musica/:id/audio, regla 55) con su propio `tipo`.
import fs from "node:fs";

const TROZO = 64 * 1024;

/** Bytes [inicio, fin] del archivo, leídos solo cuando el navegador pide más (pull). No se usa Readable.toWeb: si el
 *  navegador corta a medias (pausa y salto en el vídeo), emitía un trozo sobre un controlador ya cerrado y dejaba una
 *  excepción sin capturar en el servidor (ERR_INVALID_STATE, pasada b) del 2026-12-11). */
function flujoDelArchivo(archivo: string, inicio: number, fin: number): ReadableStream<Uint8Array> {
  let abierto: Promise<fs.promises.FileHandle> | null = null;
  let posicion = inicio;
  let cortado = false;
  const cerrar = async () => {
    const f = abierto;
    abierto = null;
    if (f) await (await f).close().catch(() => {});
  };
  return new ReadableStream<Uint8Array>({
    async pull(controlador) {
      abierto ??= fs.promises.open(archivo, "r");
      const f = await abierto;
      const buf = Buffer.alloc(Math.min(TROZO, fin - posicion + 1));
      const { bytesRead } = buf.length > 0 ? await f.read(buf, 0, buf.length, posicion) : { bytesRead: 0 };
      if (cortado) return;
      posicion += bytesRead;
      if (bytesRead > 0) controlador.enqueue(new Uint8Array(buf.buffer, buf.byteOffset, bytesRead));
      if (bytesRead === 0 || posicion > fin) {
        await cerrar();
        controlador.close();
      }
    },
    async cancel() {
      cortado = true;
      await cerrar();
    },
  });
}

/** La ruta si es un archivo que existe; si no, null. */
export function archivoQueExiste(ruta: string | null): string | null {
  return ruta && fs.existsSync(ruta) && fs.statSync(ruta).isFile() ? ruta : null;
}

/** Respuesta con `archivo` (ruta absoluta que existe; por defecto un mp4): entero (200) o el rango pedido (206, o 416 si no vale). */
export function responderVideo(req: Request, archivo: string, tipo = "video/mp4"): Response {
  const tam = fs.statSync(archivo).size;
  const base = { "content-type": tipo, "accept-ranges": "bytes" };
  const rango = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!rango || (rango[1] === "" && rango[2] === "")) {
    return new Response(flujoDelArchivo(archivo, 0, tam - 1), { status: 200, headers: { ...base, "content-length": String(tam) } });
  }
  // «bytes=-N» son los N últimos bytes.
  const inicio = rango[1] === "" ? Math.max(0, tam - Number(rango[2])) : Number(rango[1]);
  const fin = rango[1] === "" || rango[2] === "" ? tam - 1 : Math.min(Number(rango[2]), tam - 1);
  if (inicio >= tam || inicio > fin) return new Response(null, { status: 416, headers: { ...base, "content-range": `bytes */${tam}` } });
  return new Response(flujoDelArchivo(archivo, inicio, fin), {
    status: 206,
    headers: { ...base, "content-length": String(fin - inicio + 1), "content-range": `bytes ${inicio}-${fin}/${tam}` },
  });
}
