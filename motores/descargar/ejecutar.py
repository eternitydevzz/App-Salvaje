"""Motor descargar: baja un vídeo por enlace con yt-dlp a salida/video.<ext>.

    python3 motores/descargar/ejecutar.py --entrada <carpeta>/entrada.json

opciones.url: enlace http(s) a un vídeo público (reel, vídeo suelto…). Es el único motor que abre red (contracts/motores.md,
regla 2). No usa la configuración personal de yt-dlp, no baja listas y pone el enlace tras «--» para que nunca se lea como opción.
Las URL de Instagram caducan: si el enlace ya no vale, el error lo dice en español y deja el detalle técnico.

Simulación (MCLIPS_SIMULAR=1): no sale a internet ni llama a yt-dlp. Copia el vídeo de ejemplo de la carpeta de datos
(MCLIPS_DATOS/simulacion/version-simulada.mp4) si es un vídeo legible o, si no, genera uno corto con ffmpeg (testsrc2), y lo
anota con datos.simulado = true. Los enlaces a la propia máquina (127.0.0.1, localhost, ::1) sí se bajan con yt-dlp: no salen
a internet y el ensayo (cli/ensayo) baja así su reel de prueba.
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from comun import motor  # noqa: E402

PROGRESO = re.compile(r"\[download\]\s+(\d+(?:\.\d+)?)%")
LARGO_MAXIMO = 2048
# Lo que escribe yt-dlp (urllib o requests) cuando el equipo no tiene red: no se resuelve el nombre o no hay ruta.
# Entonces el enlace no tiene la culpa y el error es `sin_conexion` (FR-045; mismo código que api-local.md, regla 22).
SIN_RED = re.compile(r"nodename nor servname provided|Temporary failure in name resolution|Name or service not known"
                     r"|getaddrinfo failed|Network is unreachable|No route to host", re.IGNORECASE)


def url_valida(valor: object) -> str:
    """Devuelve la URL limpia o lanza url_invalida. Solo http(s) con servidor, sin espacios ni forma de opción."""
    mensaje = "El enlace no es válido: tiene que empezar por http:// o https:// y llevar la dirección completa del vídeo."
    if not isinstance(valor, str):
        raise motor.ErrorMotor("url_invalida", mensaje, f"url no es texto: {type(valor).__name__}")
    url = valor.strip()
    try:
        partes = urlsplit(url)
        valida = (partes.scheme in ("http", "https") and bool(partes.hostname) and not re.search(r"\s", url)
                  and not url.startswith("-") and len(url) <= LARGO_MAXIMO)
    except ValueError:
        valida = False
    if not valida:
        raise motor.ErrorMotor("url_invalida", mensaje, f"url rechazada: {url[:200]!r}")
    return url


LOCALES = {"127.0.0.1", "localhost", "::1"}


def simulado(ctx: motor.Contexto, url: str) -> None:
    """Deja salida/video.mp4 sin red: el vídeo de ejemplo de la carpeta de datos o uno de prueba de 5 s."""
    video = ctx.salida / "video.mp4"
    ejemplo = Path(os.environ.get("MCLIPS_DATOS") or "datos") / "simulacion" / "version-simulada.mp4"
    duracion = None
    if ejemplo.is_file():
        shutil.copyfile(ejemplo, video)
        try:
            duracion = motor.duracion_s(video)
        except motor.ErrorMotor:  # la semilla deja un texto si nadie puso un mp4 de verdad
            duracion = None
    if duracion is None:
        motor.correr(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=360x640:rate=30", "-t", "5",
                      "-c:v", "libx264", "-pix_fmt", "yuv420p", str(video)],
                     "video_ilegible", "No se pudo preparar el vídeo de ejemplo de la simulación.")
        duracion = motor.duracion_s(video)
    ctx.progreso(0.92, "descargando")
    ctx.anadir_archivo(video, "video")
    ctx.datos.update({"url": url, "duracion_s": duracion, "simulado": True})


def borrar_restos(ctx: motor.Contexto) -> None:
    """Borra los video.* que dejó otra ejecución en la salida de ESTE trabajo: yt-dlp daría por bueno un video.mp4
    viejo, y un video.mkv viejo iría antes que el nuevo al elegir el archivo. Nunca borra fuera de la carpeta del
    trabajo."""
    salida = ctx.salida.resolve()
    if not salida.is_relative_to(ctx.carpeta.resolve()):
        return
    for viejo in salida.glob("video.*"):
        if viejo.is_symlink() or viejo.is_file():  # de un enlace se borra el enlace, nunca su destino
            viejo.unlink()


def trabajo(ctx: motor.Contexto) -> None:
    url = url_valida(ctx.opciones.get("url"))
    if os.environ.get("MCLIPS_SIMULAR") == "1" and urlsplit(url).hostname not in LOCALES:
        simulado(ctx, url)
        return
    motor.exigir_programa("yt-dlp")
    borrar_restos(ctx)
    inicio = time.monotonic()
    ctx.progreso(0.02, "descargando")
    proc = subprocess.Popen(
        ["yt-dlp", "--ignore-config", "--no-playlist", "--newline", "--socket-timeout", "30", "--retries", "3",
         "--force-overwrites",
         "-f", "b[ext=mp4]/bv*+ba/b", "--merge-output-format", "mp4",
         "-o", str(ctx.salida / "video.%(ext)s"), "--", url],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace")
    assert proc.stdout is not None
    cola: list[str] = []  # salida y errores juntos (así ninguna tubería se llena); solo se guarda el final
    for linea in proc.stdout:
        cola = (cola + [linea])[-40:]
        m = PROGRESO.search(linea)
        if m:
            ctx.progreso(0.02 + 0.9 * float(m.group(1)) / 100, "descargando")
    proc.wait()
    archivos = sorted(p for p in ctx.salida.glob("video.*") if p.suffix not in (".part", ".ytdl", ".temp"))
    if proc.returncode != 0 and SIN_RED.search("".join(cola)):
        raise motor.ErrorMotor("sin_conexion", "Sin conexión a internet: no se pudo descargar el vídeo. "
                               "Revisa la conexión y vuelve a intentarlo.",
                               f"yt-dlp salió con {proc.returncode}: {''.join(cola).strip()[-2000:]}")
    if proc.returncode != 0 or not archivos:
        raise motor.fallo_externo("descarga_fallida",
                                  "No se pudo descargar el vídeo. El enlace puede haber caducado, no ser público o no ser de un vídeo.",
                                  f"yt-dlp salió con {proc.returncode}: {''.join(cola).strip()[-2000:]}", "".join(cola))
    ctx.medir("descargar", inicio)
    video = archivos[0]
    duracion = motor.duracion_s(video)  # si no es un vídeo (p. ej. una página de «inicia sesión») lanza video_ilegible
    ctx.anadir_archivo(video, "video")
    ctx.datos.update({"url": url, "duracion_s": duracion})


if __name__ == "__main__":
    sys.exit(motor.ejecutar("descargar", trabajo))
