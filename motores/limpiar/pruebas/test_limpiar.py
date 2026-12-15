"""Motor limpiar: quita metadatos del vídeo con exiftool sin tocar la imagen ni el sonido."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

import jsonschema
import pytest

from comun import huella
from conftest import ejecutar_motor, esquema, hace_falta

AQUI = Path(__file__).resolve().parent
DELATORES = ("Title", "Comment", "Artist", "Location", "GPS", "CreationTime", "Encoder")


def etiquetas(ruta: Path) -> dict:
    proc = subprocess.run(["exiftool", "-j", "-G1", str(ruta)], capture_output=True, text=True, check=True)
    return json.loads(proc.stdout)[0]


@pytest.fixture()
def resultado_limpiar(crear_trabajo, clip_sintetico):
    hace_falta("exiftool", "ffmpeg")
    ejemplo = json.loads((AQUI / "entrada.json").read_text(encoding="utf-8"))
    entrada = crear_trabajo("limpiar", {"video": clip_sintetico}, ejemplo["opciones"])
    proc, res = ejecutar_motor("limpiar", entrada)
    return entrada.parent, proc, res


def test_el_clip_de_prueba_lleva_metadatos_delatores(clip_sintetico):
    hace_falta("exiftool")
    claves = " ".join(etiquetas(clip_sintetico))
    assert "Title" in claves and "GPS" in claves


def test_limpiar_con_su_entrada_de_ejemplo(resultado_limpiar):
    carpeta, proc, res = resultado_limpiar
    assert proc.returncode == 0, proc.stderr
    jsonschema.validate(res, esquema("resultado.schema.json"))
    esperado = json.loads((AQUI / "resultado.esperado.json").read_text(encoding="utf-8"))
    assert res["estado"] == esperado["estado"]
    assert [a["ruta"] for a in res["archivos"]] == [a["ruta"] for a in esperado["archivos"]]
    assert res["archivos"][0]["tipo"] == "video" and res["archivos"][0]["bytes"] > 0


def test_limpiar_quita_metadatos_y_fechas(resultado_limpiar):
    carpeta, _, res = resultado_limpiar
    limpio = carpeta / res["archivos"][0]["ruta"]
    tags = etiquetas(limpio)
    for clave in tags:
        assert not any(d in clave for d in DELATORES), clave
    fechas = {k: v for k, v in tags.items() if k.endswith("Date") and not k.startswith("System:")}
    assert fechas and all(v == "0000:00:00 00:00:00" for v in fechas.values()), fechas


def test_limpiar_no_cambia_la_imagen(resultado_limpiar, clip_sintetico):
    carpeta, _, res = resultado_limpiar
    limpio = carpeta / res["archivos"][0]["ruta"]
    assert huella.huella_video(limpio) == huella.huella_video(clip_sintetico)
    subprocess.run(["ffmpeg", "-v", "error", "-i", str(limpio), "-f", "null", "-"], check=True)


def test_limpiar_no_toca_el_original(resultado_limpiar):
    carpeta, _, _ = resultado_limpiar
    assert "Title" in " ".join(etiquetas(carpeta / "entrada" / "clip.mp4"))


def test_limpiar_dos_veces_sobrescribe_la_salida(resultado_limpiar):
    carpeta, _, _ = resultado_limpiar
    proc, res = ejecutar_motor("limpiar", carpeta / "entrada.json")
    assert proc.returncode == 0 and res["estado"] == "ok"


def test_limpiar_formato_que_exiftool_no_escribe(crear_trabajo, tmp_path):
    hace_falta("exiftool", "ffmpeg")
    webm = tmp_path / "clip.webm"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=90x160:duration=1",
                    "-c:v", "libvpx-vp9", str(webm)], check=True)
    proc, res = ejecutar_motor("limpiar", crear_trabajo("limpiar", {"video": webm}))
    assert proc.returncode == 1 and res["error"]["codigo"] == "formato_no_admitido"


# B2 · regla 20: con `opciones.ubicacion`, después de quitar los metadatos se escribe esa ubicación (y solo esa).
def gps(ruta: Path) -> dict:
    proc = subprocess.run(["exiftool", "-j", "-n", "-G1", "-GPSCoordinates", str(ruta)], capture_output=True, text=True, check=True)
    return {k: v for k, v in json.loads(proc.stdout)[0].items() if k != "SourceFile"}


def test_limpiar_escribe_la_ubicacion_pedida(crear_trabajo, clip_sintetico):
    hace_falta("exiftool", "ffmpeg")
    entrada = crear_trabajo("limpiar", {"video": clip_sintetico}, {"ubicacion": {"latitud": 20.6597, "longitud": -105.2253}})
    proc, res = ejecutar_motor("limpiar", entrada)
    assert proc.returncode == 0, proc.stderr
    limpio = entrada.parent / res["archivos"][0]["ruta"]
    leidas = gps(limpio)
    assert leidas, "no hay GPSCoordinates"
    for valor in leidas.values():
        lat, lon = [float(x) for x in str(valor).replace(",", " ").split()[:2]]
        assert abs(lat - 20.6597) < 1e-3 and abs(lon + 105.2253) < 1e-3, valor
    otras = [k for k in etiquetas(limpio) if any(d in k for d in ("Title", "Comment", "Artist", "Encoder"))]
    assert not otras, otras
    assert huella.huella_video(limpio) == huella.huella_video(clip_sintetico)


@pytest.mark.parametrize("ubicacion", [{"latitud": 91, "longitud": 0}, {"latitud": 0, "longitud": -181}, {"latitud": "x", "longitud": 0}, {"latitud": 1}])
def test_limpiar_rechaza_una_ubicacion_invalida(crear_trabajo, clip_sintetico, ubicacion):
    hace_falta("exiftool", "ffmpeg")
    proc, res = ejecutar_motor("limpiar", crear_trabajo("limpiar", {"video": clip_sintetico}, {"ubicacion": ubicacion}))
    assert proc.returncode == 1 and res["error"]["codigo"] == "ubicacion_invalida"


@pytest.mark.parametrize("contenido", ["texto", "truncado"])
def test_un_video_danado_o_que_no_es_video_da_video_ilegible(crear_trabajo, clip_sintetico, tmp_path, contenido):
    """Antes: «No se pudieron quitar los metadatos del vídeo.» sin decir por qué ni qué hacer."""
    hace_falta("exiftool")
    malo = tmp_path / "malo.mp4"
    malo.write_bytes(b"esto no es un video\n" if contenido == "texto" else clip_sintetico.read_bytes()[:20000])
    entrada = crear_trabajo("limpiar", {"video": malo})
    proc, res = ejecutar_motor("limpiar", entrada)
    assert proc.returncode == 1
    assert res["error"]["codigo"] == "video_ilegible", res["error"]
    assert "Prueba con otro archivo" in res["error"]["mensaje"]
    assert not list((entrada.parent / "salida").iterdir())


def test_limpiar_quita_las_etiquetas_de_un_mov_de_iphone(crear_trabajo, tmp_path):
    """H30 (FR-023): un .mov como los del iPhone (claves com.apple.quicktime.*: marca, modelo, versión del sistema,
    lugar y fecha) sale sin ninguna de ellas; con opciones.ubicacion solo quedan esas coordenadas."""
    hace_falta("exiftool", "ffmpeg")
    mov = tmp_path / "IMG_0001.mov"
    apple = {"make": "Apple", "model": "iPhone 15 Pro", "software": "17.4",
             "location.ISO6709": "+40.4168-003.7038+650.000/", "creationdate": "2026-01-02T03:04:05+0100"}
    metadatos = [a for k, v in apple.items() for a in ("-metadata", f"com.apple.quicktime.{k}={v}")]
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=180x320:rate=15:duration=1",
                    "-f", "lavfi", "-i", "sine=duration=1", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
                    *metadatos, "-movflags", "+use_metadata_tags", str(mov)], check=True)
    antes = etiquetas(mov)
    assert antes.get("Keys:Make") == "Apple" and "Keys:GPSCoordinates" in antes, antes
    for opciones, gps in (({}, False), ({"ubicacion": {"latitud": 19.4326, "longitud": -99.1332}}, True)):
        entrada = crear_trabajo("limpiar", {"video": mov}, opciones)
        proc, res = ejecutar_motor("limpiar", entrada)
        assert proc.returncode == 0, res
        tags = etiquetas(entrada.parent / res["archivos"][0]["ruta"])
        texto = json.dumps(tags, ensure_ascii=False)
        for delator in ('"Apple"', "iPhone", "17.4", "40 deg", "2026:01:02"):
            assert delator not in texto, (delator, opciones)
        assert not any(k.endswith((":Make", ":Model", ":Software", ":CreationDate")) for k in tags), tags
        assert ("19 deg" in texto) == gps, tags
