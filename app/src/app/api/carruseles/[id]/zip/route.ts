// GET /api/carruseles/:id/zip (regla 56): ZIP con 1.jpg…N.jpg, descripcion.txt y variaciones.txt (solo cerrado;
// 409 no_cerrado). Se arma al vuelo con el `zip` del sistema en una carpeta temporal que se borra al terminar.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { conSesion } from "@/lib/api";
import { archivosZip } from "@/lib/carruseles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ejecutar = promisify(execFile);

function nombreArchivo(titulo: string, id: string): string {
  const limpio = titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `carrusel-${limpio || id.toLowerCase()}.zip`;
}

export const GET = conSesion<{ id: string }>("carrusel.ver", async (_req, ctx, { id }) => {
  const a = archivosZip(ctx.db, ctx.marca_id, id);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-carrusel-zip-"));
  try {
    const nombres: string[] = [];
    for (const j of a.jpgs) {
      fs.copyFileSync(j.ruta, path.join(tmp, j.nombre));
      nombres.push(j.nombre);
    }
    fs.writeFileSync(path.join(tmp, "descripcion.txt"), a.descripcion ? `${a.descripcion}\n` : "");
    fs.writeFileSync(path.join(tmp, "variaciones.txt"), a.variaciones.map((v, i) => `${i + 1}. ${v}`).join("\n\n") + (a.variaciones.length ? "\n" : ""));
    nombres.push("descripcion.txt", "variaciones.txt");
    await ejecutar("zip", ["-q", "-X", "carrusel.zip", ...nombres], { cwd: tmp });
    const bytes = fs.readFileSync(path.join(tmp, "carrusel.zip"));
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "content-type": "application/zip",
        "content-length": String(bytes.length),
        "content-disposition": `attachment; filename="${nombreArchivo(a.titulo, id)}"`,
        "cache-control": "no-store",
      },
    });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
