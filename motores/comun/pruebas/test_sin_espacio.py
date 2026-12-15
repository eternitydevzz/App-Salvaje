"""Regla 38 del contrato: un motor que falla con «No space left on device» termina con `sin_espacio`.

Los motores que lanzan programas por su cuenta (sin `motor.correr`) también deben dar ese código. Cada prueba pone un
programa falso en el PATH que escribe el error de disco lleno y sale con 1; nunca se llena un disco de verdad.
"""
from __future__ import annotations

import errno
import os
import stat
import sys
from pathlib import Path

import pytest

from comun import huella, motor, titulo
from conftest import ejecutar_motor, hace_falta

DISCO_LLENO = "Error: write failed: No space left on device\n"


def programa_falso(carpeta: Path, nombre: str, *, cuerpo: str = "") -> Path:
    """Crea carpeta/bin/<nombre> que escribe el error de disco lleno en stderr y sale con 1. Devuelve carpeta/bin."""
    bin_ = carpeta / "bin"
    bin_.mkdir(parents=True, exist_ok=True)
    script = bin_ / nombre
    script.write_text(f"#!{sys.executable}\nimport sys\n{cuerpo}\nsys.stderr.write({DISCO_LLENO!r})\nsys.exit(1)\n",
                      encoding="utf-8")
    script.chmod(script.stat().st_mode | stat.S_IEXEC)
    return bin_


def con_path(bin_: Path) -> str:
    return f"{bin_}{os.pathsep}{os.environ['PATH']}"


def comprobar(res: dict) -> None:
    assert res["estado"] == "error"
    assert res["error"]["codigo"] == "sin_espacio", res["error"]
    assert res["error"]["mensaje"] == motor.SIN_ESPACIO
    assert "No space left on device" in res["error"]["detalle"]


# --- la pieza común ------------------------------------------------------------------------

def test_fallo_externo_con_disco_lleno_da_sin_espacio():
    e = motor.fallo_externo("x_fallido", "Falló x.", "x salió con 1", "algo\nNo space left on device\n")
    assert (e.codigo, e.mensaje) == ("sin_espacio", motor.SIN_ESPACIO)
    assert "x salió con 1" in e.detalle


def test_fallo_externo_sin_disco_lleno_conserva_su_codigo():
    e = motor.fallo_externo("x_fallido", "Falló x.", "x salió con 1", "otro error")
    assert (e.codigo, e.mensaje, e.detalle) == ("x_fallido", "Falló x.", "x salió con 1")


def test_fallo_externo_reconoce_un_oserror_enospc():
    e = motor.fallo_externo("x_fallido", "Falló x.", "x", OSError(errno.ENOSPC, "sin sitio"))
    assert e.codigo == "sin_espacio"


# --- un motor por caso -----------------------------------------------------------------------

def test_reelkit_con_disco_lleno(crear_trabajo, clip_sintetico, tmp_path):
    hace_falta("ffmpeg")
    kit = tmp_path / "kit"
    kit.mkdir()
    (kit / "reelkit.py").write_text(
        "import sys\n"
        "def detect_speech(src, **kw):\n    return [[0.0, 4.0]]\n"
        f"if __name__ == '__main__':\n    sys.stderr.write({DISCO_LLENO!r})\n    sys.exit(1)\n", encoding="utf-8")
    spec = tmp_path / "spec.json"
    spec.write_text('{"scenes": []}', encoding="utf-8")
    tr = tmp_path / "transcripcion.json"
    tr.write_text('{"palabras": []}', encoding="utf-8")
    entrada = crear_trabajo("reelkit", {"video": clip_sintetico, "transcripcion": tr, "spec": spec})
    _, res = ejecutar_motor("reelkit", entrada, {"MCLIPS_REELKIT": str(kit)})
    comprobar(res)


def test_limpiar_con_disco_lleno(crear_trabajo, clip_sintetico, tmp_path):
    bin_ = programa_falso(tmp_path, "exiftool")
    entrada = crear_trabajo("limpiar", {"video": clip_sintetico})
    _, res = ejecutar_motor("limpiar", entrada, {"PATH": con_path(bin_)})
    comprobar(res)


def test_transcribir_con_disco_lleno(crear_trabajo, clip_sintetico, tmp_path):
    hace_falta("ffmpeg", "ffprobe")
    bin_ = programa_falso(tmp_path, "whisper-cli")
    modelo = tmp_path / "ggml-small.bin"
    modelo.write_bytes(b"modelo falso")
    entrada = crear_trabajo("transcribir", {"video": clip_sintetico})
    _, res = ejecutar_motor("transcribir", entrada, {"PATH": con_path(bin_), "MCLIPS_WHISPER_MODELO": str(modelo)})
    comprobar(res)


def test_descargar_con_disco_lleno(crear_trabajo, tmp_path):
    bin_ = programa_falso(tmp_path, "yt-dlp")
    entrada = crear_trabajo("descargar", {}, {"url": "https://www.instagram.com/reel/abc/"})
    _, res = ejecutar_motor("descargar", entrada, {"PATH": con_path(bin_), "MCLIPS_SIMULAR": "0"})
    comprobar(res)


def test_titulo_con_disco_lleno_en_hyperframes(tmp_path, monkeypatch):
    hace_falta("ffmpeg")
    bin_ = programa_falso(tmp_path, "hyperframes-falso")
    monkeypatch.setenv("MCLIPS_HYPERFRAMES", str(bin_ / "hyperframes-falso"))
    with pytest.raises(motor.ErrorMotor) as e:
        titulo.dibujar("Hola", 400, tmp_path / "titulo", tmp_path / "titulo.png")
    assert (e.value.codigo, e.value.mensaje) == ("sin_espacio", motor.SIN_ESPACIO)


def test_titulo_con_disco_lleno_en_cropdetect(tmp_path, monkeypatch):
    bin_ = programa_falso(tmp_path, "ffmpeg")
    monkeypatch.setenv("PATH", con_path(bin_))
    png = tmp_path / "a.png"
    png.write_bytes(b"png")
    with pytest.raises(motor.ErrorMotor) as e:
        titulo._caja_del_texto(png)
    assert e.value.codigo == "sin_espacio"


def test_huella_con_disco_lleno(tmp_path, monkeypatch):
    bin_ = programa_falso(tmp_path, "ffmpeg")
    monkeypatch.setenv("PATH", con_path(bin_))
    with pytest.raises(motor.ErrorMotor) as e:
        huella.dhash_fotograma(tmp_path / "video.mp4", 3)
    assert (e.value.codigo, e.value.mensaje) == ("sin_espacio", motor.SIN_ESPACIO)
