import { KCarrusel } from "@/componentes/KCarrusel";

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <KCarrusel id={id} />;
}
