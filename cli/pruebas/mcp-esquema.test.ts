// La comprobación de argumentos del MCP contra su esquema no rechaza lo que la herramienta ya sabía tratar (nits de A9).
import { describe, expect, it } from 'vitest';
import { erroresDeEsquema } from '../src/servidor-mcp.ts';
import { HERRAMIENTAS, type Herramienta } from '../src/herramientas.ts';

const h = (n: string) => HERRAMIENTAS.find((x) => x.nombre === n)!;

describe('erroresDeEsquema', () => {
  it('un opcional enviado como null no se rechaza aquí (lo trata la herramienta, como antes)', () => {
    expect(erroresDeEsquema(h('editar_clip'), { clip_id: 'C1', estilo_id: 'S1', palabra: null })).toBeNull();
    expect(erroresDeEsquema(h('escribir_guion'), { estructura_id: 'E1', tema: 'T', idioma: null })).toBeNull();
  });

  it('números y sí/no en texto pasan: numero(), maxClips() y siNo() ya los convertían', () => {
    expect(erroresDeEsquema(h('recortar_largo'), { bruto_id: 'B1', max_clips: '3' })).toBeNull();
    expect(erroresDeEsquema(h('crear_ubicacion'), { ciudad: 'X', pais: 'Y', latitud: '19.4', longitud: '-99.1' })).toBeNull();
    expect(erroresDeEsquema(h('subir_bruto'), { archivo: '/v/a.mp4', aceptar_grande: 'si' })).toBeNull();
    expect(erroresDeEsquema(h('buscar_competencia'), { usuario: 'r', token_confirmacion: 't', confirmar_tope: 'sí' })).toBeNull();
  });

  it('sigue rechazando lo que nunca valió: argumento que no existe, texto como número/objeto, valor fuera del enum', () => {
    expect(erroresDeEsquema(h('editar_clip'), { clip_id: 'C1', estilo_id: 'S1', palabras: 'X' })).toMatch(/palabras/);
    expect(erroresDeEsquema(h('editar_clip'), { clip_id: 'C1', estilo_id: 'S1', palabra: 7 })).toMatch(/palabra/);
    expect(erroresDeEsquema(h('editar_clip'), { clip_id: 'C1', estilo_id: 'S1', spec: 'spec.json' })).toMatch(/spec/);
    expect(erroresDeEsquema(h('escribir_guion'), { estructura_id: 'E1', tema: 'T', idioma: 'klingon' })).toMatch(/idioma/);
  });

  it('una propiedad sin type o con un tipo que no conoce (array) no lanza: acepta el valor sin comprobar el tipo', () => {
    const rara = {
      ...h('ver_marca'),
      nombre: 'rara',
      esquema: { type: 'object', properties: { lista: { type: 'array', description: 'x' }, libre: { description: 'y' } }, additionalProperties: false },
    } as unknown as Herramienta;
    expect(() => erroresDeEsquema(rara, { lista: [1, 2], libre: 5 })).not.toThrow();
    expect(erroresDeEsquema(rara, { lista: [1, 2], libre: 5 })).toBeNull();
  });
});
