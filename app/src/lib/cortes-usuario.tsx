import { Fragment } from "react";

/**
 * Un tramo de más caracteres que este puede partirse en cualquier sitio (último recurso). Los demás no se parten: miden
 * como mucho lo que «@estudiodemo», así que no ensanchan la columna del usuario más que un nombre corto.
 */
export const TRAMO_LARGO = 12;

/** Un usuario de Instagram (letras, números, «.» y «_») en tramos que acaban en «.» o «_»; unidos dan el usuario exacto. */
export function tramosUsuario(usuario: string): string[] {
  return usuario.match(/[^._]*[._]|[^._]+/g) ?? [];
}

/**
 * El usuario con un <wbr> después de cada «.» y «_» para que la línea baje por sitios naturales. Solo el tramo de más de
 * TRAMO_LARGO caracteres lleva `overflow-wrap:anywhere`: puesto en todo el nombre, la tabla automática estrechaba la
 * columna hasta partir «@corali|alabs». <wbr> no añade texto: lo copiado y lo leído es el usuario tal cual.
 */
export function UsuarioPartible({ usuario }: { usuario: string }) {
  return tramosUsuario(usuario).map((tramo, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {tramo.length > TRAMO_LARGO ? <span className="[overflow-wrap:anywhere]">{tramo}</span> : tramo}
    </Fragment>
  ));
}
