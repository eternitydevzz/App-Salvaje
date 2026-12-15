// Edge Function metricas-hora (F5a, V2-FR-040): pg_cron la llama cada hora (lanzar_metricas_hora → pg_net).
// En el Supabase, SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone la plataforma. Fuera (pruebas), PORT fija el puerto.
import { crearManejador } from './manejador.ts';

const puerto = Number(Deno.env.get('PORT') ?? '') || undefined;
Deno.serve(puerto ? { port: puerto, hostname: Deno.env.get('HOSTNAME_FUNCION') ?? '127.0.0.1' } : {}, crearManejador({ env: Deno.env.toObject() }));
