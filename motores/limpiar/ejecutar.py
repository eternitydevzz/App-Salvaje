"""Motor limpiar: copia el vídeo a salida/ sin metadatos (exiftool).

    python3 motores/limpiar/ejecutar.py --entrada <carpeta>/entrada.json

Quita todas las etiquetas que exiftool puede borrar (título, comentario, autor, GPS, codificador…)
y pone a cero las fechas de cabecera QuickTime, que no se pueden borrar. No recomprime:
la imagen y el sonido quedan iguales. El original no se toca.

Con `opciones.ubicacion` ({"latitud", "longitud"}, regla 20 de api-local.md) escribe además esas
coordenadas (QuickTime Keys y UserData GPSCoordinates) después de borrar todo lo demás.
"""
from __future__ import annotations

import os
import re
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from comun import motor  # noqa: E402

CERO = "0000:00:00 00:00:00"
# Lo que dice exiftool de un archivo que no es un vídeo («Not a valid MP4 (looks more like a TXT)») o que está cortado
# («Truncated mdat atom»).
DANADO = re.compile(r"Not a valid|Truncated|File format error|File is empty", re.IGNORECASE)
FECHAS = ("CreateDate", "ModifyDate", "TrackCreateDate", "TrackModifyDate", "MediaCreateDate", "MediaModifyDate")


def coordenadas(ubicacion: object) -> tuple[float, float]:
    """Valida {"latitud", "longitud"}: números en [-90, 90] y [-180, 180]."""
    if not isinstance(ubicacion, dict):
        raise motor.ErrorMotor("ubicacion_invalida", "La ubicación no es válida.", repr(ubicacion))
    lat, lon = ubicacion.get("latitud"), ubicacion.get("longitud")
    numero = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)  # noqa: E731
    if not (numero(lat) and numero(lon) and -90 <= lat <= 90 and -180 <= lon <= 180):
        raise motor.ErrorMotor("ubicacion_invalida", "La ubicación no es válida: revisa la latitud y la longitud.", repr(ubicacion))
    return float(lat), float(lon)


def trabajo(ctx: motor.Contexto) -> None:
    video = ctx.ruta_entrada("video")
    ubicacion = ctx.opciones.get("ubicacion")
    gps = coordenadas(ubicacion) if ubicacion is not None else None
    motor.exigir_programa("exiftool")
    destino = ctx.salida / video.name
    temporal = ctx.salida / f"{video.stem}.limpiando{video.suffix}"
    if temporal.exists():  # resto de una ejecución anterior cortada; exiftool no sobrescribe
        temporal.unlink()
    inicio = time.monotonic()
    ctx.progreso(0.2, "quitando metadatos")
    args = ["exiftool", "-q", "-m", "-all="]
    args += [f"-QuickTime:{f}={CERO}" for f in FECHAS]
    if gps:
        valor = f"{gps[0]:.6f}, {gps[1]:.6f}, 0"
        args += [f"-Keys:GPSCoordinates={valor}", f"-UserData:GPSCoordinates={valor}"]
    args += ["-o", str(temporal), str(video)]
    proc = subprocess.run(args, capture_output=True, text=True)
    if proc.returncode != 0 or not temporal.exists():
        err = (proc.stderr or proc.stdout).strip()
        if "not yet supported" in err or "Can't write" in err or "not supported" in err:
            raise motor.ErrorMotor("formato_no_admitido",
                                   f"No se pueden quitar los metadatos de archivos {video.suffix or 'sin extensión'}. "
                                   "Usa un MP4 o MOV.", err[-2000:])
        if DANADO.search(err):
            raise motor.ErrorMotor("video_ilegible", "El vídeo está dañado o no es un vídeo: no se le pueden quitar los "
                                   "metadatos. Prueba con otro archivo o expórtalo de nuevo.", err[-2000:])
        raise motor.fallo_externo("limpieza_fallida", "No se pudieron quitar los metadatos del vídeo.", err[-2000:], err)
    os.replace(temporal, destino)
    ctx.medir("limpiar", inicio)
    ctx.anadir_archivo(destino, "video")


if __name__ == "__main__":
    sys.exit(motor.ejecutar("limpiar", trabajo))
