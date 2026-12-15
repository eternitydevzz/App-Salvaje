// scripts/crear-superadmin.ts (B6): marca superadmin y activa a la persona de un email, solo en el Supabase LOCAL.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { clienteServicio, CONTRASENA_PRUEBA } from './ayuda.ts';
import { crearSuperadmin, entornoLocal } from '../scripts/crear-superadmin.ts';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'crear-superadmin.ts');
const marca = `${Date.now()}`;
const creados: string[] = [];

async function personaNueva(nombre: string): Promise<{ id: string; email: string }> {
  const email = `${nombre}-${marca}@prueba.local`;
  const { data, error } = await clienteServicio().auth.admin.createUser({ email, password: CONTRASENA_PRUEBA, email_confirm: true });
  if (error) throw new Error(error.message);
  creados.push(data.user!.id);
  return { id: data.user!.id, email };
}

async function leer(id: string) {
  const { data } = await clienteServicio().from('persona').select('estado, es_superadmin').eq('id', id).single();
  return data;
}

afterAll(async () => {
  for (const id of creados) await clienteServicio().auth.admin.deleteUser(id);
});

describe('crear-superadmin', () => {
  it('lee la URL y la clave de servicio del local con supabase status', () => {
    const e = entornoLocal();
    expect(e.url).toMatch(/^http:\/\/127\.0\.0\.1:54321/);
    expect(e.servicio.length).toBeGreaterThan(20);
  });

  it('deja superadmin y activa a una persona pendiente (sin importar mayúsculas del email)', async () => {
    const p = await personaNueva('jefa');
    expect(await leer(p.id)).toEqual({ estado: 'pendiente', es_superadmin: false });
    const r = await crearSuperadmin(p.email.toUpperCase());
    expect(r).toEqual({ id: p.id, email: p.email });
    expect(await leer(p.id)).toEqual({ estado: 'activa', es_superadmin: true });
    // Repetirlo no cambia nada ni falla.
    await crearSuperadmin(p.email);
    expect(await leer(p.id)).toEqual({ estado: 'activa', es_superadmin: true });
  });

  it('un email sin persona → error claro', async () => {
    await expect(crearSuperadmin(`nadie-${marca}@prueba.local`)).rejects.toThrow(/No hay ninguna persona con el email/);
  });

  it('se niega a tocar un proyecto que no sea el local', async () => {
    await expect(crearSuperadmin('x@prueba.local', { url: 'https://abc.supabase.co', servicio: 'clave' })).rejects.toThrow(/Solo contra el Supabase local/);
  });

  it('desde la línea de órdenes: node scripts/crear-superadmin.ts <email>', async () => {
    const p = await personaNueva('cli');
    const salida = execFileSync('node', [SCRIPT, p.email], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    expect(salida).toContain(`${p.email} ya es superadmin`);
    expect(await leer(p.id)).toEqual({ estado: 'activa', es_superadmin: true });
  });

  it('sin email → sale con 1 y dice cómo usarlo', () => {
    let codigo = 0;
    let error = '';
    try {
      execFileSync('node', [SCRIPT], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      codigo = (e as { status: number }).status;
      error = String((e as { stderr: string }).stderr);
    }
    expect(codigo).toBe(1);
    expect(error).toMatch(/Uso: node scripts\/crear-superadmin\.ts <email>/);
  });
});
