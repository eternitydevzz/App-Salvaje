import { Pantalla } from "@/componentes/Pantalla";
import { ContenidoPublicado } from "./ContenidoPublicado";

// F5a: Contenido publicado (solo en el menú del usuario, modo central). Solo lectura.
export default function PaginaPublicado() {
  return (
    <Pantalla titulo="v2.nav.publicado">
      <ContenidoPublicado />
    </Pantalla>
  );
}
