"""Motor versiones: casos límite (vídeos sintéticos cortos, generados en la prueba)."""
from __future__ import annotations

import subprocess
from pathlib import Path

from conftest import ejecutar_motor, hace_falta


def video(tmp_path: Path, nombre: str, imagen_s: float, audio_s: float | None = None, medida: str = "180x320") -> Path:
    hace_falta("ffmpeg", "ffprobe")
    ruta = tmp_path / nombre
    args = ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"testsrc=size={medida}:rate=15:duration={imagen_s}"]
    if audio_s:
        args += ["-f", "lavfi", "-i", f"sine=frequency=440:duration={audio_s}", "-c:a", "aac"]
    subprocess.run(args + ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", str(ruta)], check=True)
    return ruta


def test_imagen_mas_corta_que_el_audio_da_video_corto(crear_trabajo, tmp_path):
    """H14: la duración que cuenta es la de la imagen. Con 7 s de imagen y 13 s de audio salía un video_ilegible
    engañoso («no se pudo leer un fotograma…») tras crear ya la versión 1."""
    v = video(tmp_path, "imagen_corta.mp4", imagen_s=7, audio_s=13)
    entrada = crear_trabajo("versiones", {"video": v})
    proc, res = ejecutar_motor("versiones", entrada)
    assert proc.returncode == 1
    assert res["error"]["codigo"] == "video_corto", res["error"]
    assert "7.0 s" in res["error"]["mensaje"]
    assert not list((entrada.parent / "salida").glob("version_*.mp4"))


def test_un_clip_que_no_es_9_16_avisa_y_sale_con_su_forma(crear_trabajo, tmp_path):
    """H32: las versiones son para un clip vertical 9:16. Uno horizontal no se rechaza (no se cambia el flujo), pero
    se avisa de que las versiones salen con esa misma forma."""
    v = video(tmp_path, "horizontal.mp4", imagen_s=12, audio_s=12, medida="320x180")
    entrada = crear_trabajo("versiones", {"video": v})
    proc, res = ejecutar_motor("versiones", entrada)
    assert res["estado"] == "ok", res["error"]
    assert any("9:16" in a and "320x180" in a for a in res["avisos"]), res["avisos"]


def test_un_clip_9_16_no_avisa_de_la_forma(crear_trabajo, tmp_path):
    v = video(tmp_path, "vertical.mp4", imagen_s=12, audio_s=12, medida="180x320")
    entrada = crear_trabajo("versiones", {"video": v})
    proc, res = ejecutar_motor("versiones", entrada)
    assert res["estado"] == "ok", res["error"]
    assert not any("9:16" in a for a in res["avisos"]), res["avisos"]


def test_un_archivo_solo_de_sonido_da_sin_imagen_como_los_demas_motores(crear_trabajo, tmp_path):
    """P3-2: antes `sondear` daba video_ilegible (StopIteration al no encontrar pista de vídeo); huella, recortar y
    reelkit dan sin_imagen con este mensaje."""
    hace_falta("ffmpeg", "ffprobe")
    audio = tmp_path / "voz.m4a"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=8", "-c:a", "aac",
                    str(audio)], check=True)
    proc, res = ejecutar_motor("versiones", crear_trabajo("versiones", {"video": audio}))
    assert proc.returncode == 1
    assert res["error"]["codigo"] == "sin_imagen", res["error"]
    assert res["error"]["mensaje"] == "El archivo no tiene imagen (es solo sonido). Sube un vídeo."


def test_sondear_y_duracion_imagen_s_dan_la_misma_duracion(tmp_path):
    """P3-2: los dos sitios miden la imagen con el mismo criterio (imagen más corta que el audio)."""
    from comun import motor
    from versiones import ejecutar
    v = video(tmp_path, "imagen_corta.mp4", imagen_s=7, audio_s=13)
    assert ejecutar.sondear(v)[0] == motor.duracion_imagen_s(v)
    assert 6.9 <= motor.duracion_imagen_s(v) <= 7.1

