import { Inicio } from "@/componentes/Inicio";
import { InicioEquipo } from "@/componentes/InicioEquipo";
import { hayCentral } from "@/lib/central/config";

// Se decide en cada petición (MCLIPS_CENTRAL_URL puede cambiar sin recompilar).
export const dynamic = "force-dynamic";

// F6: con sesión, Inicio; sin sesión, Inicio manda a la entrada (/bienvenida).
// F5a (v2): en modo central, el Inicio por rol con los KPIs del central; en modo local, el de la v1 sin cambios.
export default function PaginaInicio() {
  return hayCentral() ? <InicioEquipo /> : <Inicio />;
}
