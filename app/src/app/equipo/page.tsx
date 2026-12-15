import { Pantalla } from "@/componentes/Pantalla";
import { PantallaEquipo } from "@/componentes/EqEquipo";

// F2 (oleada 2): Equipo y roles, solo en modo central (quien puede invitar; la ruta lo comprueba).
export default function PaginaEquipo() {
  return (
    <Pantalla titulo="v2.nav.equipo">
      <PantallaEquipo />
    </Pantalla>
  );
}
