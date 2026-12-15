// GET /api/trabajos/:id/eventos: progreso en vivo (Server-Sent Events). Cierra al terminar el trabajo.
import { fallo, conSesion } from "@/lib/api";
import { colaDeLaApp, leerTrabajo } from "@/lib/trabajos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FINALES = new Set(["hecho", "fallido"]);

export const GET = conSesion<{ id: string }>("trabajo.eventos", async (req, ctx, { id }) => {
  const inicial = leerTrabajo(ctx.db, ctx.marca_id, id);
  if (!inicial) return fallo("no_encontrado", "No existe ese trabajo.", 404);
  const cola = colaDeLaApp(ctx.db);
  const codificador = new TextEncoder();
  let cerrar: () => void = () => {};
  const flujo = new ReadableStream<Uint8Array>({
    start(controlador) {
      let cerrado = false;
      let darDeBaja: () => void = () => {};
      cerrar = () => {
        if (cerrado) return;
        cerrado = true;
        darDeBaja();
        try {
          controlador.close();
        } catch {
          /* ya cerrado por el cliente */
        }
      };
      const enviar = (estado: string, progreso: number, paso: string) => {
        if (cerrado) return;
        controlador.enqueue(codificador.encode(`data: ${JSON.stringify({ estado, progreso, paso })}\n\n`));
        if (FINALES.has(estado)) cerrar();
      };
      // Primero se escucha y luego se lee el estado: así no se pierde un evento entre una cosa y otra.
      darDeBaja = cola.escuchar(id, (e) => {
        const t = leerTrabajo(ctx.db, ctx.marca_id, id);
        enviar(t?.estado ?? "en_curso", Math.max(e.progreso, 0), e.paso);
      });
      const ahora = leerTrabajo(ctx.db, ctx.marca_id, id) ?? inicial;
      enviar(ahora.estado, ahora.progreso, ahora.estado === "en_cola" ? "en cola" : ahora.estado === "en_curso" ? "en curso" : ahora.estado);
      req.signal.addEventListener("abort", cerrar);
    },
    cancel() {
      cerrar();
    },
  });
  return new Response(flujo, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", connection: "keep-alive" },
  });
});
