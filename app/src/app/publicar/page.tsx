import { Suspense } from "react";
import { CPublicar } from "@/componentes/CPublicar";

export default function Pagina() {
  // useSearchParams (la versión llega por ?version=) pide Suspense.
  return (
    <Suspense>
      <CPublicar />
    </Suspense>
  );
}
