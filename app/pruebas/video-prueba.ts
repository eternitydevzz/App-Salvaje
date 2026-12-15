// Vídeos (y audios) de prueba fabricados con ffmpeg una sola vez y reutilizados entre archivos y entre pasadas.
// Codificar 60 s de vídeo en cada beforeAll, con el Mac cargado, pasaba de los 10 s del hook. La clave es el hash de los
// argumentos de ffmpeg: el mismo pedido da el mismo archivo. Se escribe en un temporal y se renombra (atómico), así dos
// workers que piden lo mismo a la vez nunca ven un archivo a medias. Los archivos son de solo lectura: quien los use, los copia.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";

const CARPETA = path.join(os.tmpdir(), "mclips-videos-prueba");

/** `args`: lo que va entre `ffmpeg -v error -y` y la ruta de salida. Devuelve la ruta del archivo (ya hecho o recién hecho). */
export function videoDePrueba(args: readonly string[], o: { carpeta?: string; extension?: string } = {}): string {
  const carpeta = o.carpeta ?? CARPETA;
  const extension = o.extension ?? "mp4";
  const clave = createHash("sha256").update(JSON.stringify([extension, ...args])).digest("hex").slice(0, 24);
  const ruta = path.join(carpeta, `${clave}.${extension}`);
  if (fs.existsSync(ruta)) return ruta;
  fs.mkdirSync(carpeta, { recursive: true });
  const temporal = path.join(carpeta, `.${clave}-${process.pid}-${randomBytes(4).toString("hex")}.${extension}`);
  try {
    execFileSync("ffmpeg", ["-v", "error", "-y", ...args, temporal]);
    fs.renameSync(temporal, ruta);
  } finally {
    fs.rmSync(temporal, { force: true });
  }
  return ruta;
}
