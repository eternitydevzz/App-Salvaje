// POST /api/sistema/actualizar: todavía no disponible desde la app (FR-005 fuera de la v1). En la v1 se actualiza con
// doble clic en «Actualizar Maestria Clips.command» (spec.md, historia 8), que conserva datos/ y las claves.
import { fallo, conSesion } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("sistema.actualizar", async () =>
  fallo(
    "no_disponible",
    "Actualizar desde la app todavía no está disponible. Cierra la app y, en la carpeta mac de Maestria Clips, haz doble clic en «Actualizar Maestria Clips.command» (si te han enviado un archivo .bundle, déjalo antes en esa carpeta): conserva tus datos y tus claves.",
    501,
    {},
    {
      mensaje_en:
        "Updating from the app is not available yet. Close the app and, in the mac folder of Maestria Clips, double-click «Actualizar Maestria Clips.command» (if you were sent a .bundle file, put it in that folder first): it keeps your data and your keys.",
    },
  ),
);
