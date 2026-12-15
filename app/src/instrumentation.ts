// Next.js llama a register() una vez al arrancar el servidor. Aquí se enciende la lectura horaria de métricas (solo en Node,
// no en el runtime edge).
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { iniciarLectorHorario } = await import("./lib/lector-horario");
  const { obtenerBase } = await import("./lib/base");
  iniciarLectorHorario({ db: obtenerBase });
  console.log("[mclips] Lector horario de métricas activo (al arrancar y cada 60 min).");
  // v2: en modo central (MCLIPS_CENTRAL_URL y MCLIPS_CENTRAL_ANON), la bandeja hacia el central y los encargos.
  const { iniciarCentral } = await import("./lib/central/fondo");
  if (iniciarCentral({ db: obtenerBase })) console.log("[mclips] Modo central: bandeja hacia el central cada 60 s y encargos cada 30 s.");
}
