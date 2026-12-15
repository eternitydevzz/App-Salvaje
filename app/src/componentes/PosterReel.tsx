"use client";
// Póster de un reel (diseño 2026-12-14-poster-reel). Si /api/versiones/:id/poster falla (vídeo borrado, limpieza de
// restos, ffmpeg falló) o no hay versión, queda un icono de película sobre --panel-2: nunca una imagen rota. La imagen
// es transparente hasta que carga, así tampoco parpadea el icono roto del navegador. Decorativo: el gancho ya nombra el
// reel. El tamaño y el redondeo los pone quien lo usa (className).
import { useEffect, useRef, useState } from "react";
import { Film } from "lucide-react";

type Estado = "cargando" | "listo" | "roto";

export function PosterReel({ versionId, className = "" }: { versionId: string | null; className?: string }) {
  // Con key, otra versión empieza de cero (vuelve a intentarlo aunque la anterior hubiera fallado).
  return <Poster key={versionId ?? ""} versionId={versionId} className={className} />;
}

function Poster({ versionId, className }: { versionId: string | null; className: string }) {
  const [estado, setEstado] = useState<Estado>(versionId ? "cargando" : "roto");
  const ref = useRef<HTMLImageElement>(null);
  // Si la imagen terminó antes de hidratar, React no ve su load/error: se mira cómo quedó.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.getAttribute("src")) setEstado(img.naturalWidth > 0 ? "listo" : "roto");
  }, []);
  return (
    <span aria-hidden="true" data-poster-reel={estado} className={`relative grid flex-none place-items-center overflow-hidden border border-[var(--borde)] bg-[var(--panel-2)] text-[var(--texto-3)] ${className}`}>
      {estado === "roto" ? (
        <Film className="i14" />
      ) : (
        <img
          ref={ref}
          src={`/api/versiones/${encodeURIComponent(versionId!)}/poster`}
          alt=""
          loading="lazy"
          onLoad={() => setEstado("listo")}
          onError={() => setEstado("roto")}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 motion-reduce:transition-none ${estado === "listo" ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </span>
  );
}
