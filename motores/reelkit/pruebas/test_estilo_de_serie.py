"""Estilo de serie «Maestria» (R3-11): viene con la app y se da por validado, así que esta prueba es su validación:
el spec no trae texto de relleno ni escenas que pidan capturas, y se renderiza de verdad (HyperFrames con `check`)."""
from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

import pytest

from conftest import MOTORES, ejecutar_motor, hace_falta

ESTILO = MOTORES / "reelkit" / "estilos" / "maestria" / "spec.json"


def test_el_estilo_de_serie_no_trae_relleno_ni_escenas():
    spec = json.loads(ESTILO.read_text(encoding="utf-8"))
    assert spec["scenes"] == [] and "teaser" not in spec
    assert spec["cta"]["keyword"] == "PALABRA"            # la pone la persona al editar (regla 48)
    assert spec["cta"]["desde_el_final"] > 0
    texto = json.dumps(spec, ensure_ascii=False)
    for relleno in ("producto", "PRODUCTO", "gratis", "PalabraMalTranscrita", "Concepto", "music"):
        assert relleno not in texto, relleno


def test_el_estilo_de_serie_se_renderiza_de_verdad(crear_trabajo, tmp_path):
    hace_falta("ffmpeg", "npx", "say", "whisper-cli")
    modelo = Path(os.environ.get("MCLIPS_WHISPER_MODELO") or MOTORES.parent / "datos" / "modelos" / "ggml-small.bin")
    if not modelo.is_file():
        pytest.skip("falta el modelo de Whisper (ggml-small.bin)")
    if not list((Path.home() / ".cache" / "hyperframes" / "chrome").glob("*/*")):
        pytest.skip("HyperFrames no tiene su Chromium en ~/.cache/hyperframes/chrome")
    voz = tmp_path / "voz.aiff"
    subprocess.run(["say", "-v", "Paulina", "-o", str(voz), "Ok, ¿listo? Hoy te cuento tres cosas para vender más. "
                    "La primera es escuchar. La segunda, preguntar bien. La tercera, cerrar sin miedo."], check=True)
    clip = tmp_path / "clip.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1080x1920:rate=30", "-i", str(voz),
                    "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", str(clip)], check=True)
    wav = tmp_path / "voz.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(clip), "-ar", "16000", "-ac", "1", str(wav)], check=True)
    subprocess.run(["whisper-cli", "-m", str(modelo), "-l", "es", "-ml", "1", "-ojf", "-of", str(tmp_path / "w"), "-f", str(wav)],
                   check=True, capture_output=True)
    import importlib.util  # noqa: PLC0415
    sp_tr = importlib.util.spec_from_file_location("motor_transcribir_serie", MOTORES / "transcribir" / "ejecutar.py")
    tr_mod = importlib.util.module_from_spec(sp_tr)
    sp_tr.loader.exec_module(tr_mod)
    palabras = tr_mod.traducir(json.loads((tmp_path / "w.json").read_text(encoding="utf-8")))["palabras"]
    tr = tmp_path / "transcripcion.json"
    tr.write_text(json.dumps({"palabras": palabras}, ensure_ascii=False), encoding="utf-8")
    spec = json.loads(ESTILO.read_text(encoding="utf-8"))
    spec["cta"]["keyword"] = "SALVAJE"
    sp = tmp_path / "spec.json"
    sp.write_text(json.dumps(spec, ensure_ascii=False), encoding="utf-8")
    entrada = crear_trabajo("reelkit", {"video": clip, "transcripcion": tr, "spec": sp}, {})
    proc, res = ejecutar_motor("reelkit", entrada)
    assert proc.returncode == 0 and res["estado"] == "ok", json.dumps(res.get("error"), ensure_ascii=False)[-1500:]
