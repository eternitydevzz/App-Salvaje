// Marca superadmin (y activa) a la persona de un email en el Supabase LOCAL. Nunca contra un proyecto real.
//   cd central && supabase start && node scripts/crear-superadmin.ts persona@ejemplo.com
// La persona tiene que existir ya en Auth (se registró o la creó la semilla). Usa la clave de servicio del local,
// que sale de `supabase status -o env`.
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

export interface EntornoLocal {
  url: string;
  servicio: string;
}

const CENTRAL = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/;

/** URL y clave de servicio del Supabase local (supabase status). Lanza si no está arrancado. */
export function entornoLocal(): EntornoLocal {
  const salida = execFileSync('supabase', ['status', '-o', 'env', '--workdir', CENTRAL], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const valores: Record<string, string> = {};
  for (const linea of salida.split('\n')) {
    const m = /^([A-Z_]+)="?(.*?)"?$/.exec(linea.trim());
    if (m) valores[m[1]] = m[2];
  }
  const url = valores.API_URL;
  const servicio = valores.SERVICE_ROLE_KEY ?? valores.SECRET_KEY;
  if (!url || !servicio) throw new Error('supabase status no da API_URL ni SERVICE_ROLE_KEY: ¿está arrancado el local?');
  return { url, servicio };
}

/** Deja a la persona de `email` con es_superadmin = true y estado = 'activa'. Repetirlo no cambia nada. */
export async function crearSuperadmin(email: string, entorno: EntornoLocal = entornoLocal()): Promise<{ id: string; email: string }> {
  if (!LOCAL.test(entorno.url)) throw new Error(`Solo contra el Supabase local, no contra ${entorno.url}`);
  const correo = email.trim().toLowerCase();
  if (!correo) throw new Error('Falta el email.');
  const sb = createClient(entorno.url, entorno.servicio, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb
    .from('persona')
    .update({ es_superadmin: true, estado: 'activa' })
    .ilike('email', correo.replace(/[\\%_]/g, (c) => `\\${c}`))
    .select('id, email');
  if (error) throw new Error(`No pude actualizar la persona: ${error.message}`);
  const fila = (data ?? [])[0] as { id: string; email: string } | undefined;
  if (!fila) throw new Error(`No hay ninguna persona con el email ${correo} (tiene que existir en Auth).`);
  return { id: fila.id, email: fila.email };
}

const esPrincipal = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esPrincipal) {
  const email = process.argv[2];
  if (!email) {
    console.error('Uso: node scripts/crear-superadmin.ts <email>');
    process.exit(1);
  }
  crearSuperadmin(email).then(
    (p) => console.log(`${p.email} ya es superadmin (y está activa).`),
    (e: unknown) => {
      console.error((e as Error).message);
      process.exit(1);
    },
  );
}
