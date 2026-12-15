import { Pantalla } from "@/componentes/Pantalla";
import { PantallaClientes } from "@/componentes/EqClientes";

// F2 (oleada 2): pantalla Clientes, solo en modo central (superadmin y admin; la ruta lo comprueba).
export default function PaginaClientes() {
  return (
    <Pantalla titulo="v2.nav.clientes">
      <PantallaClientes />
    </Pantalla>
  );
}
