import { Suspense } from "react";
import { Logs } from "@/componentes/Logs";

export default function PaginaLogs() {
  // useSearchParams (la pestaña llega por ?pestana=errores, P4) pide Suspense.
  return (
    <Suspense>
      <Logs />
    </Suspense>
  );
}
