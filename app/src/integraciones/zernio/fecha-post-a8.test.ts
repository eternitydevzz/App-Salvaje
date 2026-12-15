// A8 · fechaDePost con entradas raras (FR-028b: buscarDuplicado falla cerrado si no sabe la fecha). Leer una fecha
// ANTERIOR a la real hace que un post que sí es el nuestro parezca de otra publicación, y se publicaría dos veces.
import { describe, expect, it } from 'vitest';
import { fechaDePost } from './cliente';

// La hora del dueño (UTC+1): ahí es donde una ISO sin zona leída en local sale una hora antes.
process.env.TZ = 'Europe/Madrid';

const ISO_Z = Date.parse('2026-12-11T23:00:00Z');

describe('fechaDePost · entradas raras', () => {
  it('una ISO sin zona horaria se lee en UTC (como las APIs), no en la hora local del equipo', () => {
    expect(fechaDePost({ _id: 'a', createdAt: '2026-12-11T23:00:00' })).toBe(ISO_Z);
    expect(fechaDePost({ _id: 'a', createdAt: '2026-12-11T23:00:00.000' })).toBe(ISO_Z);
    expect(fechaDePost({ _id: 'a', createdAt: '2026-12-11 23:00:00' })).toBe(ISO_Z);
  });

  it('una ISO con zona se respeta', () => {
    expect(fechaDePost({ _id: 'a', createdAt: '2026-12-12T00:00:00+01:00' })).toBe(ISO_Z);
    expect(fechaDePost({ _id: 'a', createdAt: '2026-12-11T23:00:00Z' })).toBe(ISO_Z);
  });

  it('un texto que no es una fecha no se convierte en una (Date.parse("-5") da el año 2001): null', () => {
    for (const raro of ['-5', 'ayer', '0x10', 'Infinity', 'NaN', '1e3']) {
      expect(fechaDePost({ _id: 'a', createdAt: raro }), raro).toBeNull();
    }
  });

  it('un epoch en microsegundos o nanosegundos no se lee como milisegundos: null (falla cerrado)', () => {
    expect(fechaDePost({ _id: 'a', createdAt: ISO_Z * 1000 })).toBeNull();
    expect(fechaDePost({ _id: 'a', createdAt: String(ISO_Z * 1_000_000) })).toBeNull();
  });

  it('epoch en segundos y en milisegundos siguen valiendo', () => {
    expect(fechaDePost({ _id: 'a', createdAt: ISO_Z / 1000 })).toBe(ISO_Z);
    expect(fechaDePost({ _id: 'a', created_at: String(ISO_Z) })).toBe(ISO_Z);
  });
});
