"""Monta un carrusel hecho con 'prompt: corto': montar.py <ficha> <carpeta del original> <carpeta de salida> <handle>

Lo que antes se hacía a mano en cada carrusel (Fernando, 03-12-2026), sin gastar imágenes:
  - slide 1 con 'portada: codigo': la imagen original, sin su contador, con el titular de la ficha y el pie
  - slides interiores: margen de 85 px arriba, la tarjeta vacía de Codex con el vídeo (n.mp4) o la imagen del original, y el pie
  - el último slide (el CTA): con 'cta_plantilla: si' en la ficha, se escribe sobre marca/cta_plantilla.png; si no, queda como lo hizo Codex
Parte siempre de _sin_pie/n.png (la imagen de Codex): se puede repetir sin que se acumulen cambios.
Solo numpy y ffmpeg, como animar.py (el motor de Mac no tiene Pillow).
"""
import os, re, subprocess, sys, tempfile
import numpy as np

W, H = 1080, 1350
TOP, LIMITE = 85, 1168          # margen de arriba; las pastillas no pasan de aquí (debajo va el pie)
PIE_Y = 1250                    # línea del @ del pie; deja ~80 px para los puntitos de Instagram
TINTA = (17, 17, 17)


def ff(*a):
    r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *map(str, a)], capture_output=True)
    if r.returncode:
        raise SystemExit("FALLO ffmpeg: " + r.stderr.decode("utf-8", "replace")[-400:])
    return r.stdout


def leer(ruta, w=W, h=H, ss=None):
    a = ff(*(["-ss", ss] if ss is not None else []), "-i", ruta, "-frames:v", "1", "-vf", f"scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-")
    return np.frombuffer(a, np.uint8).reshape(h, w, 3).astype(np.float32)


def guardar(arr, ruta):
    a = np.clip(arr, 0, 255).astype(np.uint8); h, w, c = a.shape
    r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba" if c == 4 else "rgb24",
                        "-s", f"{w}x{h}", "-i", "-", ruta], input=a.tobytes(), capture_output=True)
    if r.returncode:
        raise SystemExit("FALLO al guardar " + ruta)


def duracion(ruta):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", ruta], capture_output=True, text=True)
    return float(r.stdout.strip())


def tramo_mas_largo(sel):
    """El tramo seguido de True más largo: (inicio, fin) o None."""
    mejor, ini = None, None
    for i, v in enumerate(list(sel) + [False]):
        if v and ini is None:
            ini = i
        if not v and ini is not None:
            if mejor is None or i - ini > mejor[1] - mejor[0]:
                mejor = (ini, i)
            ini = None
    return mejor


# ---------- dibujo ----------
# Las letras de siempre (las de BUNKER, 03-12-2026). ffmpeg solo abre la primera letra de un .ttc, así que cada
# estilo se saca a un .ttf propio buscándolo por su nombre (el orden dentro del .ttc puede cambiar entre versiones de macOS).
LETRAS = {
    "pie": ("/System/Library/Fonts/HelveticaNeue.ttc", "Helvetica Neue", "Medium"),
    "desliza": ("/System/Library/Fonts/HelveticaNeue.ttc", "Helvetica Neue", "Regular"),
    "pastilla": ("/System/Library/Fonts/HelveticaNeue.ttc", "Helvetica Neue", "Bold"),
    "titular": ("/System/Library/Fonts/Avenir Next Condensed.ttc", "Avenir Next Condensed", "Heavy"),
    "debajo": ("/System/Library/Fonts/Avenir Next.ttc", "Avenir Next", "Bold"),
    "cta": ("/System/Library/Fonts/Avenir Next.ttc", "Avenir Next", "Heavy"),
    "portada_video": ("/System/Library/Fonts/HelveticaNeue.ttc", "Helvetica Neue", "Bold"),  # la del original de Sebastian (texto recto y grueso)        # aprobadas por Fernando el 03-12-2026
    "cta_debajo": ("/System/Library/Fonts/Avenir Next.ttc", "Avenir Next", "Demi Bold"),
    # interiores por código (diseño de Sebastian, 06-12-2026)
    "int_numero": ("/System/Library/Fonts/Supplemental/Bodoni 72.ttc", "Bodoni 72", "Bold"),
    "int_maquina": ("/System/Library/Fonts/Supplemental/Courier New.ttf", "Courier New", "Regular"),
    "int_titular": ("/System/Library/Fonts/HelveticaNeue.ttc", "Helvetica Neue", "Condensed Black"),  # como el de Codex que le gusta a Fernando
    "int_texto": ("/System/Library/Fonts/HelveticaNeue.ttc", "Helvetica Neue", "Regular"),
}


def _nombres(b, off):
    """(familia, estilo) de la letra que empieza en off, leídos de su tabla 'name'."""
    n = int.from_bytes(b[off + 4:off + 6], "big")
    for i in range(n):
        r = off + 12 + 16 * i
        if b[r:r + 4] == b"name":
            o = int.from_bytes(b[r + 8:r + 12], "big"); cnt = int.from_bytes(b[o + 2:o + 4], "big"); so = o + int.from_bytes(b[o + 4:o + 6], "big")
            nom = {}
            for j in range(cnt):
                e = o + 6 + 12 * j; pid, nid = int.from_bytes(b[e:e + 2], "big"), int.from_bytes(b[e + 6:e + 8], "big")
                ln, of = int.from_bytes(b[e + 8:e + 10], "big"), int.from_bytes(b[e + 10:e + 12], "big")
                lid = int.from_bytes(b[e + 4:e + 6], "big")
                if nid in (1, 2, 16, 17) and nid not in nom:  # en inglés: registro de Mac (1, 0) o de Windows (3, 0x0409)
                    if pid == 1 and lid == 0:
                        nom[nid] = b[so + of:so + of + ln].decode("mac_roman", "replace")
                    elif pid == 3 and lid == 0x0409:
                        nom[nid] = b[so + of:so + of + ln].decode("utf-16-be", "replace")
            return nom.get(16, nom.get(1, "")), nom.get(17, nom.get(2, ""))
    return "", ""


def letra(clave):
    """Ruta de un .ttf con el estilo pedido (se guarda una vez en la carpeta temporal)."""
    ttc, familia, estilo = LETRAS[clave]
    dest = os.path.join(tempfile.gettempdir(), "carrusel_letras", f"{familia}-{estilo}.ttf".replace(" ", ""))
    if os.path.isfile(dest):
        return dest
    b = open(ttc, "rb").read()
    offs = [int.from_bytes(b[12 + 4 * i:16 + 4 * i], "big") for i in range(int.from_bytes(b[8:12], "big"))] if b[:4] == b"ttcf" else [0]
    off = next((o for o in offs if _nombres(b, o) == (familia, estilo)), None)
    if off is None:
        raise SystemExit(f"FALTA_LETRA: no está «{familia} {estilo}» en {ttc}")
    n = int.from_bytes(b[off + 4:off + 6], "big")
    tablas = [b[off + 12 + 16 * i:off + 28 + 16 * i] for i in range(n)]
    cab, datos, pos = bytearray(b[off:off + 12]), bytearray(), 12 + 16 * n
    for r in tablas:
        o, ln = int.from_bytes(r[8:12], "big"), int.from_bytes(r[12:16], "big")
        cab += r[:8] + (pos + len(datos)).to_bytes(4, "big") + r[12:16]
        datos += b[o:o + ln] + b"\0" * ((-ln) % 4)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    open(dest, "wb").write(bytes(cab) + bytes(datos))
    return dest


def texto(t, clave, tam, color, alto=False):
    """El texto como capa RGBA recortada a su caja, con una de las LETRAS.
    alto=True devuelve también dónde empieza la caja respecto a la línea: con tildes (Í, Á) empieza más arriba."""
    t = t.replace("\\", "\\\\").replace("'", "\u2019").replace(":", "\\\\:").replace(",", "\\,")  # el % va tal cual: expansion=none (con el escape fallaba ffmpeg: PUNCH, 06-12-2026)
    a = ff("-f", "lavfi", "-i", f"color=c=black@0.0:s=2400x{int(tam*2)},format=rgba",
           "-vf", f"drawtext=fontfile={letra(clave)}:expansion=none:text={t}:fontsize={tam}:fontcolor=white:x=20:"
                  + (f"y_align=baseline:y={int(tam * 1.4)}" if alto else f"y={int(tam*0.3)}"),  # alto: por el renglón (por defecto, por arriba del texto)
           "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "-")
    al = np.frombuffer(a, np.uint8).reshape(int(tam * 2), 2400, 4)[..., 3].astype(np.float32)
    ys, xs = np.where(al > 8)
    if not len(ys):
        raise SystemExit(f"FALLO: no se pudo escribir «{t}» con la letra {clave}")
    al = al[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    capa = np.zeros(al.shape + (4,), np.float32); capa[..., :3] = color; capa[..., 3] = al
    return (capa, int(ys.min()) - int(tam * 1.4)) if alto else capa


def apretado(t, clave, tam, color, hueco=0.03):
    """Como texto(..., alto=True) pero letra a letra y con poco espacio entre ellas: drawtext no deja apretar las letras
    y el texto de las portadas de Sebastian va muy apretado (ig_Df93VSmDn5-). shortcut: sin kerning; vale para palabras sueltas."""
    piezas, x = [], 0
    for ch in t:
        c, d = texto(ch, clave, tam, color, alto=True)
        piezas.append((c, d, x)); x += c.shape[1] + int(tam * hueco)
    arriba = min(d for _, d, _ in piezas)
    capa = np.zeros((max(d + c.shape[0] for c, d, _ in piezas) - arriba, x - int(tam * hueco), 4), np.float32)
    for c, d, xx in piezas:
        poner(capa, c, xx, d - arriba)
    return capa, arriba


def poner(fondo, capa, x, y):
    """Pega una capa RGBA sobre la imagen (RGB o RGBA) en x, y."""
    h, w = capa.shape[:2]
    x0, y0, x1, y1 = max(0, x), max(0, y), min(fondo.shape[1], x + w), min(fondo.shape[0], y + h)
    if x1 <= x0 or y1 <= y0:
        return
    c = capa[y0 - y:y1 - y, x0 - x:x1 - x]; al = c[..., 3:4] / 255
    zona = fondo[y0:y1, x0:x1]
    zona[..., :3] = zona[..., :3] * (1 - al) + c[..., :3] * al
    if fondo.shape[2] == 4:
        zona[..., 3:4] = np.maximum(zona[..., 3:4], c[..., 3:4])


def forma(w, h, dentro, ss=4):
    """Máscara 0..255 con bordes suaves: dentro(x, y) dice qué puntos (en px, con decimales) están dentro."""
    ys, xs = np.mgrid[0:h * ss, 0:w * ss].astype(np.float32) / ss
    m = dentro(xs, ys).astype(np.float32)
    return m.reshape(h, ss, w, ss).mean((1, 3)) * 255


def esquinas(w, h, r):
    def dentro(x, y):
        cx = np.clip(x, r, w - r); cy = np.clip(y, r, h - r)
        return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
    return forma(w, h, dentro, ss=2)


def estrella(r1, r2):
    t = np.linspace(-np.pi / 2, 3 * np.pi / 2, 11)[:-1]
    pts = [(r1 + (r1 if i % 2 == 0 else r2) * np.cos(a), r1 + (r1 if i % 2 == 0 else r2) * np.sin(a)) for i, a in enumerate(t)]
    def dentro(x, y):  # regla par-impar
        d = np.zeros(x.shape, bool)
        for (xa, ya), (xb, yb) in zip(pts, pts[1:] + pts[:1]):
            cruza = ((ya > y) != (yb > y)) & (x < (xb - xa) * (y - ya) / (yb - ya + 1e-9) + xa)
            d ^= cruza
        return d
    return forma(int(2 * r1) + 1, int(2 * r1) + 1, dentro)


def segmento(capa, x0, y0, x1, y1, grosor, color):
    w, h = capa.shape[1], capa.shape[0]
    def dentro(x, y):
        dx, dy = x1 - x0, y1 - y0; t = np.clip(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0, 1)
        return (x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2 <= (grosor / 2) ** 2
    bx0, by0 = int(min(x0, x1) - grosor), int(min(y0, y1) - grosor); bx1, by1 = int(max(x0, x1) + grosor) + 1, int(max(y0, y1) + grosor) + 1
    m = forma(bx1 - bx0, by1 - by0, lambda x, y: dentro(x + bx0, y + by0))
    c = np.zeros((by1 - by0, bx1 - bx0, 4), np.float32); c[..., :3] = color; c[..., 3] = m
    poner(capa, c, bx0, by0)


def pie(handle, color, desliza=True):
    """Capa RGBA del pie: línea · estrella · línea, el @ centrado y «desliza →» a la derecha (Fernando, 03-12-2026)."""
    capa = np.zeros((H, W, 4), np.float32); cx, ys = W // 2, PIE_Y - 46
    for xa, xb in ((cx - 138, cx - 28), (cx + 28, cx + 138)):
        segmento(capa, xa, ys, xb, ys, 2, color)
    e = estrella(13, 5.5); c = np.zeros(e.shape + (4,), np.float32); c[..., :3] = color; c[..., 3] = e
    poner(capa, c, cx - 13, ys - 13)
    t = texto(handle, "pie", 36, color); poner(capa, t, cx - t.shape[1] // 2, PIE_Y - t.shape[0] // 2)
    if desliza:
        d = texto("desliza", "desliza", 32, color); x0 = 1036 - d.shape[1] - 44
        poner(capa, d, x0, PIE_Y - d.shape[0] // 2)
        ax = x0 + d.shape[1] + 12  # la flecha se dibuja: Helvetica Neue no trae el carácter →
        for a in ((ax, PIE_Y + 1, ax + 30, PIE_Y + 1), (ax + 20, PIE_Y - 8, ax + 31, PIE_Y + 1), (ax + 20, PIE_Y + 10, ax + 31, PIE_Y + 1)):
            segmento(capa, *a, 3, color)
    return capa


def pie_original(handle, color=(255, 255, 255)):
    """Pie de la portada de Sebastian: @ a la izquierda y GUÁRDALO a la derecha, en mayúsculas espaciadas
    ('pie: original', Fernando 05-12-2026: los interiores sin pie, como el original)."""
    capa = np.zeros((H, W, 4), np.float32); y = 1270
    for t, alinea in ((handle.upper(), "izq"), ("GUÁRDALO", "der")):
        c, d = apretado(t, "pastilla", 30, color, hueco=0.22)
        x = 75 if alinea == "izq" else 1005 - c.shape[1]
        poner(capa, c, x, y + d - 12)
    return capa


PASTILLA_AZUL = False  # con 'interiores: codigo' la pastilla de la portada también va azul (06-12-2026)


def pastilla(img, handle, x=60, y=80):
    t = texto(handle, "pastilla", 30, (255, 255, 255)); w, h = t.shape[1] + 44, 52
    c = np.zeros((h, w, 4), np.float32); c[..., :3] = AZUL if PASTILLA_AZUL else TINTA; c[..., 3] = esquinas(w, h, 26)
    poner(img, c, x, y); poner(img, t, x + 22, y + (h - t.shape[0]) // 2)


# ---------- interiores por código ('interiores: codigo', 06-12-2026) ----------
# Medidas del interior de Sebastian (original de 720x900 por 1,5). Codex no respetaba tamaños ni colores; aquí van fijos.
AZUL = (26, 121, 251)


def linea(t, clave, tam, color, hueco=0.04, espacio=0.28):
    """Una línea letra a letra y apretada (los espacios, a 'espacio' del tamaño). Devuelve (capa, arriba) como apretado()."""
    piezas, x, esp = [], 0, int(tam * espacio)
    for p in t.split(" "):
        if p:
            c, d = apretado(p, clave, tam, color, hueco); piezas.append((c, d, x)); x += c.shape[1]
        x += esp
    arriba = min(d for _, d, _ in piezas)
    capa = np.zeros((max(d + c.shape[0] for c, d, _ in piezas) - arriba, x - esp, 4), np.float32)
    for c, d, xx in piezas:
        poner(capa, c, xx, d - arriba)
    return capa, arriba


def en_lineas(t, clave, tam, ancho):
    """Reparte el texto en líneas que quepan en 'ancho' px."""
    filas, cur = [], ""
    for p in t.split():
        prueba = (cur + " " + p).strip()
        if cur and texto(prueba, clave, tam, (0, 0, 0)).shape[1] > ancho:
            filas.append(cur); cur = p
        else:
            cur = prueba
    return filas + ([cur] if cur else [])


def base_interior(s, handle, fondo_rgb):
    """El interior entero por código, con la tarjeta negra vacía donde montar() pone el vídeo o la imagen del original."""
    q = lambda v: v.strip().strip('"').strip("“”")
    escena = [q(x) for x in re.findall(r'"[^"]*"', s.get("texto_escena", ""))]
    num = next((x for x in escena if re.fullmatch(r"\d{2}", x)), "")
    resto = [x for x in escena if x not in (handle, num)]
    pares = list(zip(resto[0::2], resto[1::2]))[:2]  # (etiqueta, dato) de cada pastilla
    bg = np.array(fondo_rgb, np.float32)
    a = np.empty((H, W, 3), np.float32); a[:] = bg
    raya = bg - (9, 6, 3)  # la cuadrícula suave, cada 33,6 px como la del CTA
    for k in range(41):
        p = int(11.5 + k * 33.6)
        if p < W: a[:, p] = raya
        if p < H: a[p, :] = raya
    # cabecera como la hacía Codex y le gusta a Fernando (06-12-2026): pastilla azul, número enorme con línea, titular condensado
    tp = texto(handle, "pastilla", 30, (255, 255, 255)); wp = tp.shape[1] + 44
    cp = np.zeros((50, wp, 4), np.float32); cp[..., :3] = AZUL; cp[..., 3] = esquinas(wp, 50, 25)
    poner(a, cp, 72, 44); poner(a, tp, 94, 44 + (50 - tp.shape[0]) // 2)
    a[133:141, 78:166] = AZUL
    xt = 360 if num else 82  # sin número (noticias), el titular va a la izquierda
    if num:
        c, d = apretado(num, "int_numero", 290, AZUL, -0.02); poner(a, c, 62, 402 + d)
        xl = 62 + c.shape[1] + 24; a[180:418, xl:xl + 4] = AZUL; xt = xl + 34
    if s.get("arriba"):
        c, d = texto(q(s["arriba"]), "pastilla", 30, AZUL, alto=True)
        if c.shape[1] > 1010 - xt: c, d = texto(q(s["arriba"]), "pastilla", int(30 * (1010 - xt) / c.shape[1]), AZUL, alto=True)
        poner(a, c, xt, 158 + d)
    lineas = [q(x) for x in s.get("titular", "").split(" / ") if q(x)]
    azul = q(s.get("azul", ""))
    tam = 150
    caps = [linea(l, "int_titular", tam, AZUL if azul and azul in l else TINTA, 0.0, 0.18) for l in lineas]
    k = min(1.0, min((1010 - xt) / c.shape[1] for c, _ in caps))
    if k < 1:
        tam = int(tam * k); caps = [linea(l, "int_titular", tam, AZUL if azul and azul in l else TINTA, 0.0, 0.18) for l in lineas]
    paso = int(tam * 0.88)  # con menos, las letras que bajan (g, p) pisaban la línea siguiente
    for i, (c, d) in enumerate(caps):
        poner(a, c, xt, 297 + i * paso + d)
    deb = q(s.get("debajo", "")); fin = 0
    if deb and deb != "ninguno":
        y0 = 297 + (len(caps) - 1) * paso + 66
        for i, f in enumerate(en_lineas(deb, "pie", 31, 1010 - xt)[:3]):
            c, d = texto(f, "pie", 31, (25, 25, 25), alto=True); poner(a, c, xt, y0 + i * 35 + d); fin = y0 + i * 35 + 10
    top = max(560, fin + 45)  # la tarjeta, siempre 45 px por debajo del texto; acaba donde en el original
    card = np.zeros((1172 - top, 952, 4), np.float32); card[..., 3] = esquinas(952, 1172 - top, 10)
    poner(a, card, 64, top)
    x = 82
    for et, dato in pares:  # pastilla: caja un poco más oscura que el fondo, etiqueta pequeña azul y dato en negrita
        e = texto(et, "int_maquina", 19, AZUL); v = texto(dato, "pastilla", 33, TINTA)
        w = 24 + e.shape[1] + 16 + v.shape[1] + 24
        caja = np.zeros((70, w, 4), np.float32); caja[..., :3] = bg - (14, 10, 5); caja[..., 3] = esquinas(w, 70, 12)
        poner(a, caja, x, 1226); poner(a, e, x + 24, 1261 - e.shape[0] // 2); poner(a, v, x + 40 + e.shape[1], 1261 - v.shape[0] // 2)
        x += w + 21
    return a


# ---------- medidas ----------
def primera_fila_oscura(a):
    return next((y for y in range(H) if (a[y, 20:W - 20].max(1) < 60).sum() > 15), TOP)


def fin_pastillas(a):
    filas = [y for y in range(800, H) if (a[y, 100:1000].min(1) > 246).mean() > 0.25]
    return max(filas) if filas else None


def tarjeta(a, tipo):
    """Caja de la tarjeta vacía de Codex: (x0, y0, x1, y1) o None."""
    zona = a[350:1180]
    if tipo.startswith("negr"):
        m = zona.max(2) < 40
    elif tipo.startswith("blanc") or not tipo:
        m = zona.min(2) > 246
    else:  # de color: el de la fila más lisa del centro
        y = 250 + int(np.argmin(zona[250:650, 200:880].std((1, 2))))
        m = np.abs(zona - zona[y, 540]).sum(2) < 14
    filas = tramo_mas_largo(m.mean(1) > 0.35)  # 0.35: las tarjetas casi cuadradas (~600 px) no llegaban al 0.6 (OUTLAW slide 2)
    if not filas or filas[1] - filas[0] < 120:
        return None
    cols = tramo_mas_largo(m[filas[0]:filas[1]].mean(0) > 0.8)
    if not cols or cols[1] - cols[0] < 400:
        return None
    return cols[0], filas[0] + 350, cols[1], filas[1] + 350


def contenido_original(ruta, es_video):
    """Caja de la captura o el vídeo dentro del slide original (lo que cambia respecto al fondo)."""
    if es_video:
        d = duracion(ruta); F = np.stack([leer(ruta, ss=f"{d * k:.2f}") for k in (0.15, 0.5, 0.85)])
    else:
        F = leer(ruta)[None]
    fondo = np.median(F[:, 700:1100, 0:20].reshape(-1, 3), 0)
    m = (np.abs(F - fondo).sum(3) > 20).mean(0) > 0.3  # 20: con 40 una tarjeta blanca sobre beige no se veía y el vídeo salía con zoom (OUTLAW 3 y 4)
    m[:560] = False; m[1205:] = False  # hasta 1205: con 1160 se cortaba el final de las capturas altas (PUNCH 10); las pastillas empiezan en ~1226
    filas = tramo_mas_largo(m.mean(1) > 0.15)
    if not filas:
        return None
    cols = tramo_mas_largo(m[filas[0]:filas[1]].mean(0) > 0.15)
    x0, y0, x1, y1 = cols[0], filas[0], cols[1], filas[1]
    # fuera los bordes que son sombra o fondo del original (salían franjas beige a los lados del vídeo: WANTED, 06-12-2026)
    dif = np.abs(F.mean(0) - fondo).sum(2)
    while x1 - x0 > 100 and np.median(dif[y0:y1, x0]) < 38: x0 += 1
    while x1 - x0 > 100 and np.median(dif[y0:y1, x1 - 1]) < 38: x1 -= 1
    while y1 - y0 > 100 and np.median(dif[y0, x0:x1]) < 38: y0 += 1
    while y1 - y0 > 100 and np.median(dif[y1 - 1, x0:x1]) < 38: y1 -= 1
    return x0, y0, x1, y1


# ---------- slides ----------
def interior(n, s, out, viral, capa_pie, mover=True, hay_pie=True, ref=None, forma=False):
    a = leer(f"{out}/_sin_pie/{n}.png")
    caja = tarjeta(a, (s.get("tarjeta") or "blanca").strip().lower())  # antes de igualar: con 'fondo:' la tarjeta blanca se teñía y no se encontraba
    a = igualar_fondo(a, ref)[0]  # mismo azul de fondo en todos los interiores (Codex los varía)
    top, fin = primera_fila_oscura(a), fin_pastillas(a)
    shift = TOP - top if mover else 0  # con el prompt largo Codex ya copia el margen del original: no se mueve nada (BINGE duplicaba filas)
    aviso = ""
    # el pie va debajo de LIMITE: si las pastillas bajan más, se acorta la tarjeta (va a tapar el vídeo); sin pie no hace falta
    if (mover or hay_pie) and fin is not None and fin + shift > LIMITE:
        sobra = fin + shift - LIMITE
        if caja and caja[3] - caja[1] - 80 > sobra:  # la tarjeta es lisa: se le quitan filas del centro
            c = caja[1] + 40
            # abajo se repite la última fila (fondo): copiar las últimas filas repetía el final de las pastillas
            a = np.concatenate([a[:c], a[c + sobra:], np.repeat(a[-1:], sobra, 0)], 0)
            caja = (caja[0], caja[1], caja[2], caja[3] - sobra)
        elif mover:
            shift -= sobra
        else:  # subir la imagen cortaría la pastilla de arriba: se deja y se avisa
            aviso = f" · AVISO: el contenido baja hasta y={fin} y el pie lo puede tocar"
    if shift > 0:
        a = np.concatenate([a[:shift], a[:H - shift]], 0)
    elif shift < 0:
        a = np.concatenate([a[-shift:], a[shift:]], 0)
    if caja:
        caja = (caja[0], caja[1] + shift, caja[2], caja[3] + shift)
    vid, jpg = f"{viral}/slide_{n:02d}.mp4", f"{viral}/slide_{n:02d}.jpg"
    es_video = os.path.isfile(vid)
    fuente = vid if es_video else jpg
    if os.path.isfile(f"{out}/{n}.mp4"):
        os.remove(f"{out}/{n}.mp4")
    if not caja or not os.path.isfile(fuente):
        b = a.copy(); poner(b, capa_pie, 0, 0); guardar(b, f"{out}/{n}.png")
        return f"slide {n}: sin tarjeta o sin original; solo margen y pie{aviso}"
    # 'zona: x0,y0,x1,y1' en la ficha: originales a pantalla completa (noticias), donde no hay fondo liso para detectar la caja
    orig = tuple(int(v) for v in s["zona"].split(",")) if (s.get("zona") or "").strip() else contenido_original(fuente, es_video)
    x0, y0, x1, y1 = caja[0] - 1, caja[1] - 1, caja[2] + 1, caja[3] + 1
    w, h = (x1 - x0) // 2 * 2, (y1 - y0) // 2 * 2
    v0, w0, v1, w1 = orig
    recorte = f"scale={W}:{H},crop={v1 - v0}:{w1 - w0}:{v0}:{w0}"
    # vídeo vertical en una tarjeta ancha (BINGE 3-5): la tarjeta pasa a tener la forma del vídeo, como en el original
    # (Fernando, 03-12-2026: «si es vertical, debe ser vertical»); la tarjeta ancha se tapa con el fondo
    vertical = es_video and (v1 - v0) < (w1 - w0) and w > h  # el vídeo es más alto que ancho y la tarjeta, más ancha que alta (antes bastaba con que fuera menos ancho: ig_Df93VSmDn5-)
    # también un vídeo casi cuadrado en una tarjeta muy ancha (WANTED 7): salían franjas negras a los lados
    vertical = vertical or (es_video and w > h and (v1 - v0) / (w1 - w0) < 0.6 * w / h)
    if forma:  # interiores por código: la tarjeta toma la forma del vídeo o la imagen del original, centrada en su hueco
        r, c = (v1 - v0) / (w1 - w0), w / h
        vertical = False
        a = tapar(a, x0, y0, x0 + w, y0 + h)  # siempre: si no, quedaba un borde negro fino alrededor (PUNCH 10)
        if abs(r / c - 1) > 0.03:
            if r < c:
                wv = int(h * r) // 2 * 2; x0, w = x0 + (w - wv) // 2, wv
            else:
                hv = int(w / r) // 2 * 2; y0, h = y0 + (h - hv) // 2, hv
    if vertical:
        a = tapar(a, x0, y0, x0 + w, y0 + h)
        wv = int(h * (v1 - v0) / (w1 - w0)) // 2 * 2
        x0, w = x0 + (w - wv) // 2, wv
    # vídeo mucho más alto que la tarjeta (dos vídeos lado a lado, PRIME 4 y 8): llenarla dejaba solo una franja; se ve entero
    alto = es_video and not vertical and (v1 - v0) / (w1 - w0) < 0.6 * w / h
    if es_video and not alto:  # los vídeos llenan la tarjeta; si son más altos, se coge el tercio de arriba (ahí suelen estar las caras; el centro las cortaba en TOON)
        filtro = f"{recorte},scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}:(iw-ow)/2:(ih-oh)*0.25,setsar=1"
    else:  # las capturas se ven enteras: lo que sobra, del color de la tarjeta (antes se perdía la parte de abajo)
        c = np.median(a[caja[1] + 10:caja[3] - 10, caja[0] + 10:caja[2] - 10].reshape(-1, 3), 0).astype(int)
        filtro = f"{recorte},scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=0x{c[0]:02x}{c[1]:02x}{c[2]:02x},setsar=1"
    tmp = tempfile.mkdtemp()
    mask = esquinas(w, h, 26)
    guardar(np.dstack([mask] * 3), f"{tmp}/m.png"); guardar(a, f"{tmp}/b.png"); guardar(capa_pie, f"{tmp}/p.png")
    if es_video:
        d = duracion(vid)
        ff("-loop", 1, "-t", d, "-i", f"{tmp}/b.png", "-i", vid, "-loop", 1, "-t", d, "-i", f"{tmp}/m.png", "-loop", 1, "-t", d, "-i", f"{tmp}/p.png",
           "-filter_complex", f"[1:v]{filtro}[v];[2:v]format=gray[m];[v][m]alphamerge[vm];[0:v][vm]overlay={x0}:{y0}:shortest=1[c];[c][3:v]overlay=0:0:shortest=1,format=yuv420p[o]",
           "-map", "[o]", "-an", "-r", 30, "-c:v", "libx264", "-crf", 18, "-preset", "veryfast", "-movflags", "+faststart", f"{out}/{n}.mp4")
        ff("-ss", f"{min(5, d / 2):.2f}", "-i", f"{out}/{n}.mp4", "-frames:v", 1, f"{out}/{n}.png")
        return f"slide {n}: vídeo de {d:.1f} s en la tarjeta{aviso}"
    fr = np.frombuffer(ff("-i", jpg, "-frames:v", 1, "-vf", filtro, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"), np.uint8).reshape(h, w, 3).astype(np.float32)
    al = mask[..., None] / 255
    a[y0:y0 + h, x0:x0 + w] = a[y0:y0 + h, x0:x0 + w] * (1 - al) + fr * al
    poner(a, capa_pie, 0, 0); guardar(a, f"{out}/{n}.png")
    return f"slide {n}: imagen del original en la tarjeta{aviso}"


def tapar(a, x0, y0, x1, y1, m=6):
    """Tapa un rectángulo con el fondo de alrededor: cada fila, el de los márgenes de esa fila (rayas horizontales y degradado);
    cada columna, sus rayas verticales, sacadas de las franjas limpias justo encima y debajo del rectángulo."""
    x0, y0, x1, y1 = max(0, x0 - m), max(0, y0 - m), min(W, x1 + m), min(H, y1 + m)
    izq, der = a[y0:y1, max(0, x0 - 60):x0 - 10], a[y0:y1, x1 + 10:min(W, x1 + 60)]
    bi, bd = np.median(izq, 1), np.median(der, 1)                      # fondo de cada fila a cada lado
    t = np.linspace(0, 1, x1 - x0)[None, :, None]
    base = bi[:, None] * (1 - t) + bd[:, None] * t
    franjas = np.concatenate([a[max(0, y0 - 30):y0 - 4], a[y1 + 4:min(H, y1 + 30)]], 0)[:, x0:x1]
    fb = np.median(franjas, 1, keepdims=True)                          # fondo de cada fila de las franjas
    col = np.median(franjas - fb, 0)                                    # lo que cada columna se aparta: las rayas verticales
    a = a.copy(); a[y0:y1, x0:x1] = base + col[None]
    return a


def portada(s, out, viral, handle, capa_pie):
    a = leer(f"{viral}/slide_01.jpg")
    # el contador del original («01 / 08 →»): se tapa con el fondo de justo debajo
    # (solo letras blancas puras: con un umbral más bajo se tapaba también el pelo del muñeco)
    # shortcut: zona fija del diseño de Sebastian; buscarlo en toda la esquina se probó el 03-12-2026 y fallaba en 5 de 43 portadas
    z = a[55:130, 830:1050]
    blanco = z.min(2) > 200
    if blanco.sum() > 40:
        ys, xs = np.where(blanco); y0, y1, x0, x1 = 55 + ys.min() - 6, 55 + ys.max() + 7, 830 + xs.min() - 6, 830 + xs.max() + 7
        par = a[y1 + 6:y1 + 6 + (y1 - y0), x0:x1].copy()
        aro = np.concatenate([a[y0 - 4:y0, x0:x1].reshape(-1, 3), a[y1:y1 + 4, x0:x1].reshape(-1, 3), a[y0:y1, x0 - 4:x0].reshape(-1, 3), a[y0:y1, x1:x1 + 4].reshape(-1, 3)])
        par += aro.mean(0) - np.concatenate([par[:4].reshape(-1, 3), par[-4:].reshape(-1, 3)]).mean(0)  # mismo tono que alrededor
        yy, xx = np.mgrid[0:y1 - y0, 0:x1 - x0]
        f = np.clip(np.minimum.reduce([yy, xx, y1 - y0 - 1 - yy, x1 - x0 - 1 - xx]) / 6, 0, 1)[..., None]
        a[y0:y1, x0:x1] = par * f + a[y0:y1, x0:x1] * (1 - f)
    lineas = [l.strip().strip('"').strip() for l in s.get("titular", "").split(" / ") if l.strip()]
    azul = s.get("azul", "").strip().strip('"')
    capas = []
    for l in lineas:
        color = (26, 121, 251) if azul and (l in azul or azul in l) else (255, 255, 255)
        t = texto(l, "titular", 100, color)
        k = min(1.0, 920 / t.shape[1]); t = texto(l, "titular", int(100 * k), color) if k < 1 else t
        capas.append(t)
    debajo = s.get("debajo", "").strip().strip('"')
    if debajo and debajo != "ninguno":
        t = texto(debajo, "debajo", 40, (255, 255, 255))
        if t.shape[1] > 960:
            t = texto(debajo, "debajo", int(40 * 960 / t.shape[1]), (255, 255, 255))
        capas.append(t)
    alto = sum(c.shape[0] for c in capas) + 18 * (len(capas) - 1)
    y = 1085 - alto
    fondo = np.array([2, 2, 4], np.float32)
    yy = np.arange(H, dtype=np.float32)[:, None, None]
    al = np.clip((yy - (y - 110)) / 110, 0, 1)
    a = a * (1 - al) + fondo * al
    for c in capas:
        poner(a, c, (W - c.shape[1]) // 2, y); y += c.shape[0] + 18
    pastilla(a, handle)
    poner(a, capa_pie, 0, 0)
    guardar(a, f"{out}/1.png"); guardar(a, f"{out}/_sin_pie/1.png")
    return "slide 1: portada sobre la imagen original"


def cierre(n, out):
    """El cierre de Codex suele cortar la foto en línea recta con una franja lisa debajo (BUNKER, TOON):
    la cuadrícula del fondo sigue hasta abajo y la foto se funde con ella; el texto oscuro de la franja (GUÁRDALO) se queda."""
    a = leer(f"{out}/_sin_pie/{n}.png")
    zona = a[900:1340, 260:640].mean((1, 2))           # bajo la persona: foto oscura arriba, fondo claro debajo
    claro = np.where(zona > 200)[0]
    if not len(claro) or claro[0] < 20:
        guardar(a, f"{out}/{n}.png"); return f"slide {n}: cierre, tal cual lo hizo Codex"
    borde = 900 + int(claro[0])
    # baldosa de la cuadrícula, sacada de la franja limpia de la izquierda, encima del borde
    blk = a[borde - 300:borde - 20, 0:200].mean(2)
    def periodo(v):
        d = v - v.mean(); c = [(p, np.corrcoef(d[:-p], d[p:])[0, 1]) for p in range(20, 120)]; return max(c, key=lambda x: x[1])
    (px, cx), (py, cy) = periodo(blk.mean(0)), periodo(blk.mean(1))
    if min(cx, cy) > 0.5:
        y0 = borde - 20 - ((borde - 20) % py)
        tile = a[y0 - 2 * py:y0, 0:4 * px]
        fondo = np.stack([np.tile(tile[(y - (y0 - 2 * py)) % (2 * py)], ((W // (4 * px)) + 2, 1))[:W] for y in range(H)])
    else:
        fondo = np.broadcast_to(np.median(a[borde + 10:H - 10, 0:200].reshape(-1, 3), 0), (H, W, 3))
    b = a.copy(); L = 110
    for y in range(borde - L, H):
        tt = np.clip((y - (borde - L)) / L, 0, 1); tt = tt * tt * (3 - 2 * tt)
        b[y] = a[y] * (1 - tt) + fondo[y] * tt if y < borde else fondo[y]
    texto_osc = (a[borde:].max(2) < 120)[..., None]
    b[borde:] = np.where(texto_osc, a[borde:], b[borde:])
    guardar(b, f"{out}/{n}.png")
    return f"slide {n}: cierre, foto fundida con el fondo desde y={borde}"


def portada_video(s, out, viral, handle, capa_pie):
    """'portada: video' (05-12-2026): la portada es el vídeo del original, como en el original. Se borra su contador fotograma
    a fotograma (delogo), su texto se tapa con su misma franja oscura y encima va el titular de la ficha con su estilo:
    centrado, letra recta y gruesa, tal cual lo escribe la ficha (el original va en minúsculas), blanco y la parte de 'azul' en el azul de la marca."""
    vid = f"{viral}/slide_01.mp4"
    if not os.path.isfile(vid):
        raise SystemExit("FALTA el vídeo de la portada (slide_01.mp4): usa 'portada: codigo'")
    a = leer(f"{viral}/slide_01.jpg", W, 1440)  # el original es 3:4: se escala a 1080 de ancho y se quita lo de abajo
    franja = np.median(a[1310:1335, 300:800].reshape(-1, 3), 0)
    cerca = (np.abs(a[:, 40:W - 40] - franja).max(2) < 14).mean(1)
    y_franja = next((y for y in range(600, 1440) if cerca[y] > 0.9), None)
    if y_franja is None or y_franja > 1000:
        raise SystemExit("FALLO: no encuentro la franja oscura del texto en la portada original; usa 'portada: codigo'")
    pill = a[20:140, 760:1070].max(2) < 70  # el contador: una pastilla oscura arriba a la derecha
    capa = np.zeros((H, W, 4), np.float32)
    capa[y_franja - 60:, :, :3] = franja
    capa[y_franja - 60:, :, 3] = np.clip((np.arange(y_franja - 60, H) - (y_franja - 60)) / 60, 0, 1)[:, None] * 255  # degradado, como el original
    # el texto se reparte en líneas de hasta 920 px, como el original (las ' / ' de la ficha no cortan línea aquí)
    palabras = " ".join(l.strip().strip('"') for l in s.get("titular", "").split(" / ") if l.strip()).split()
    azul = s.get("azul", "").strip().strip('"').split()
    inicios = [i for i in range(len(palabras)) if azul and palabras[i:i + len(azul)] == azul]  # dónde empieza la parte en azul
    en_azul = {i + k for i in inicios for k in range(len(azul))}
    tam = 84
    while True:
        esp = int(tam * 0.22)
        anchos = [apretado(p_, "portada_video", tam, (0, 0, 0))[0].shape[1] for p_ in palabras]
        lineas, cur, w = [], [], 0
        for i_, a_ in enumerate(anchos):
            if cur and w + esp + a_ > 900:
                lineas.append(cur); cur, w = [], 0
            w += (esp if cur else 0) + a_; cur.append(i_)
        lineas.append(cur)
        paso = int(tam * 1.17); alto_bloque = paso * (len(lineas) - 1) + int(tam * 0.75)
        if alto_bloque <= LIMITE - 25 - (y_franja + 40) or tam <= 50:
            break
        tam -= 4
    h0 = texto("H", "portada_video", tam, (0, 0, 0), alto=True)[1]
    y = (y_franja + 40 + LIMITE - 25 - alto_bloque) // 2 - h0   # centrado entre el principio de la franja y el pie
    for ln in lineas:
        caps = [apretado(palabras[i_], "portada_video", tam, (26, 121, 251) if i_ in en_azul else (255, 255, 255)) for i_ in ln]
        x = (W - (sum(c.shape[1] for c, _ in caps) + esp * (len(caps) - 1))) // 2
        for c, desde in caps:
            poner(capa, c, x, y + desde); x += c.shape[1] + esp
        y += paso
    # la pastilla en el mismo sitio que en los interiores de Codex (si no, la de siempre en 60, 80)
    cab = cabecera(leer(f"{out}/_sin_pie/2.png"), 120) if os.path.isfile(f"{out}/_sin_pie/2.png") else None
    pastilla(capa, handle, *(cab[0][:2] if cab else (60, 80)))
    poner(capa, capa_pie, 0, 0)
    tmp = tempfile.mkdtemp(); guardar(capa, f"{tmp}/capa.png")
    ys, xs = np.where(pill)
    sx = 720 / W  # el vídeo original es 720 de ancho
    dl = f"delogo=x={int((760 + xs.min()) * sx) - 3}:y={int((20 + ys.min()) * sx) - 3}:w={int((xs.max() - xs.min()) * sx) + 7}:h={int((ys.max() - ys.min()) * sx) + 7}," if len(ys) > 200 else ""
    d = duracion(vid)
    ff("-i", vid, "-loop", 1, "-t", d, "-i", f"{tmp}/capa.png",
       "-filter_complex", f"[0:v]{dl}crop=iw-16:ih-16:8:8,scale={W}:1440,crop={W}:{H}:0:0,setsar=1[v];[v][1:v]overlay=0:0:shortest=1,format=yuv420p[o]",
       "-map", "[o]", "-an", "-r", 30, "-c:v", "libx264", "-crf", 18, "-preset", "veryfast", "-movflags", "+faststart", f"{out}/1.mp4")
    ff("-ss", f"{min(1.0, d / 2):.2f}", "-i", f"{out}/1.mp4", "-frames:v", 1, f"{out}/1.png")
    return f"slide 1: portada con el vídeo del original ({d:.1f} s), titular a {tam} px"


def portada_de_codex(out, claro, oscuro):
    """El pie también en la portada que hizo Codex (Fernando: pie en todos los slides menos el último; 05-12-2026).
    Si su contenido baja de LIMITE, se quitan filas de la franja lisa más grande de encima (el titular sube), como la tarjeta
    en los interiores; si no hay franja lisa suficiente, se deja sin pie y se avisa."""
    a = leer(f"{out}/_sin_pie/1.png")
    fondo = a[-6:, 20:W - 20].mean((0, 1))
    lisa = (a[:, 20:W - 20].std(1).max(1) < 4) & (np.abs(a[:, 20:W - 20].mean(1) - fondo).max(1) < 10)
    fin = max((y for y in range(H) if not lisa[y]), default=0)
    if fin > LIMITE:
        sobra, franja = fin - LIMITE, tramo_mas_largo(lisa[:fin])  # la franja lisa más larga por encima del final del contenido
        if not franja or franja[1] - franja[0] < sobra + 6:
            guardar(a, f"{out}/1.png")
            return f"slide 1: portada de Codex SIN pie · AVISO: el contenido baja hasta y={fin} y no hay franja lisa para subirlo"
        c = franja[0] + 3
        a = np.concatenate([a[:c], a[c + sobra:], np.repeat(a[-1:], sobra, 0)], 0)
    capa = oscuro if fondo.mean() < 128 else claro
    poner(a, capa, 0, 0); guardar(a, f"{out}/1.png")
    return f"slide 1: portada de Codex con pie{' (el titular sube ' + str(fin - LIMITE) + ' px)' if fin > LIMITE else ''}"


def fondo(b):
    """Color del fondo: arriba a la derecha (junto a la pastilla) y la franja de abajo, que en los slides claros van lisas."""
    # abajo, solo la izquierda: en la plantilla del CTA sin degradado (05-12-2026) el sofá llega al borde por la derecha
    return np.median(np.concatenate([b[8:40, 700:1070].reshape(-1, 3), b[1300:1345, 20:240].reshape(-1, 3)]), 0)


FONDO_FICHA = None  # 'fondo: #EDF6FE' en la ficha: ese color manda sobre el de Codex (Fernando, 05-12-2026: todo en azul)


def fondo_comun(out, n):
    """El fondo medio de los interiores de Codex (slides 2..n-1), o None si no hay."""
    if FONDO_FICHA is not None:
        return FONDO_FICHA
    f = [fondo(leer(f"{out}/_sin_pie/{k}.png")) for k in range(2, n) if os.path.isfile(f"{out}/_sin_pie/{k}.png")]
    return np.median(f, 0) if f else None


def igualar_fondo(a, ref):
    """Lleva el fondo (y su cuadrícula) al color ref sin tocar lo demás: solo cambian los píxeles parecidos al fondo.
    Solo entre fondos claros parecidos (diferencia de 30 como mucho); si no, no se toca. Devuelve (imagen, si se igualó)."""
    if ref is None:
        return a, False
    pb = fondo(a); d = ref - pb
    if np.abs(d).max() > 30:
        return a, False
    peso = np.clip(1 - (np.abs(a - pb).max(2) - 25) / 25, 0, 1)[..., None]
    return np.clip(a + d * peso, 0, 255), True  # sin clip, el blanco pasaba de 255 y el relleno de la tarjeta salía rojo


def cabecera(a, y_pastilla):
    """Cajas (x0, y0, x1, y1) de la pastilla oscura del @ (buscada en y < y_pastilla) y de la raya azul de debajo, o None.
    shortcut: ventanas fijas del diseño de Sebastian / TOON (arriba a la izquierda); para otro diseño, medirlas de nuevo."""
    z = a[0:y_pastilla, 0:650]; ys, xs = np.where(z.max(2) < 70)
    if len(ys) < 200:
        return None
    pil = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    # una pastilla de verdad es un bloque oscuro; si solo hay letras oscuras sobre el fondo (HORDE), no hay pastilla que copiar
    if len(ys) < 0.5 * (pil[2] - pil[0]) * (pil[3] - pil[1]):
        return None
    z = a[pil[3]:pil[3] + 140, 0:650]; az = (z[..., 2] > 200) & (z[..., 0] < 90) & (z[..., 1] < 170)
    fil = [y for y in range(z.shape[0]) if az[y].sum() > 100]
    if not fil or max(fil) - min(fil) > 20:  # la raya es fina; más alto es texto azul (el «arriba» de HORDE)
        return None
    xs2 = np.where(az[fil].any(0))[0]
    return pil, (xs2.min(), pil[3] + min(fil), xs2.max() + 1, pil[3] + max(fil) + 1)


def igualar_cabecera(a, out, n):
    """La pastilla del @ y la raya azul del CTA, en el mismo sitio y tamaño que en los interiores (la plantilla de TOON
    las tenía más grandes y 73 px más abajo: ig_Df93VSmDn5-). Se borran las de la plantilla y se copian las de un interior."""
    k = next((k for k in range(2, n) if os.path.isfile(f"{out}/_sin_pie/{k}.png")), None)
    if k is None:
        return a, False
    b = igualar_fondo(leer(f"{out}/_sin_pie/{k}.png"), fondo(a))[0]
    mia, suya = cabecera(a, 175), cabecera(b, 120)
    if not mia or not suya:
        return a, False
    for x0, y0, x1, y1 in mia:
        a = tapar(a, x0, y0, x1, y1)
    fb = fondo(b)
    for x0, y0, x1, y1 in suya:  # solo los píxeles de la pastilla y la raya (lo que se aparta del fondo), no la cuadrícula
        x0, y0, x1, y1 = max(0, x0 - 4), max(0, y0 - 4), x1 + 4, y1 + 4
        al = np.clip((np.abs(b[y0:y1, x0:x1] - fb).max(2) - 12) / 30, 0, 1)[..., None]
        a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - al) + b[y0:y1, x0:x1] * al
    return a, True


def plantilla_cta(out):
    """marca/cta_plantilla.png del cliente: el CTA de TOON sin letras (Fernando, 03-12-2026). Vacío si no hay."""
    p = os.path.normpath(os.path.join(out, "..", "..", "marca", "cta_plantilla.png"))
    return p if os.path.isfile(p) else ""


def cta(n, s, out, plantilla, pastilla_azul=False):
    """El CTA por código: la plantilla (siempre la misma cara) con el titular y el texto de la ficha a la izquierda.
    Las medidas son las de la plantilla de TOON: texto desde x=58, y=305; el dedo empieza en x≈560 y el sofá en y≈860."""
    a = leer(plantilla)
    lineas = [l.strip().strip('"').strip() for l in s.get("titular", "").split(" / ") if l.strip()]
    if not lineas:
        raise SystemExit(f"FALTA el titular del slide {n} (el CTA)")
    # el fondo de la plantilla se iguala al de los interiores de este carrusel (ig_Df93VSmDn5-: el CTA salía más claro)
    ref = fondo_comun(out, n)
    a, igual = igualar_fondo(a, ref)
    a, cab_igual = igualar_cabecera(a, out, n)
    if pastilla_azul:  # con los interiores por código la pastilla va azul; se tiñe la oscura de la plantilla (blanco y fondo se quedan)
        cajas = cabecera(a, 175)
        if cajas:
            x0, y0, x1, y1 = cajas[0]; z = a[y0 - 2:y1 + 2, x0 - 2:x1 + 2]
            lf, lt = fondo(a).mean(), np.mean(TINTA)  # solo lo más oscuro que el fondo, en proporción (el fondo y el blanco no se tocan)
            w = np.clip((lf - z.mean(2, keepdims=True)) / (lf - lt), 0, 1)
            a[y0 - 2:y1 + 2, x0 - 2:x1 + 2] = z + (np.array(AZUL, np.float32) - np.array(TINTA, np.float32)) * w
    color = "" if ref is None else (f", fondo igualado a los interiores ({', '.join(str(int(v)) for v in ref)})" if igual
                                    else " · AVISO: el fondo de los interiores es muy distinto del de la plantilla; no se iguala")
    azul = s.get("azul", "").strip().strip('"')
    colores = [(26, 121, 251) if azul and (l in azul or azul in l) else (10, 10, 10) for l in lineas]
    tam = 92
    caps = [texto(l, "cta", tam, c, alto=True) for l, c in zip(lineas, colores)]
    k = min(1.0, min((505 if i < 2 else 490) / c.shape[1] for i, (c, _) in enumerate(caps)))  # que no llegue al dedo
    if k < 1:
        tam = int(tam * k); caps = [texto(l, "cta", tam, c, alto=True) for l, c in zip(lineas, colores)]
    # cada línea se coloca por su renglón, no por su caja: una tilde en mayúscula bajaba la línea y pisaba la siguiente (ig_Df93VSmDn5-)
    h0 = texto("H", "cta", tam, (0, 0, 0), alto=True)[1]  # dónde empieza una mayúscula sin tilde: arriba de las letras en y=305
    y = 305 - h0
    for c, desde in caps:
        poner(a, c, 58, y + desde); y += int(tam * 0.95)
    y += h0  # como antes: y es el borde de arriba de la línea siguiente
    debajo = s.get("debajo", "").strip().strip('"')
    for t in range(34, 23, -2):  # el texto de debajo, en líneas de 400 px; se encoge si llegaría al sofá
        filas, cur = [], ""
        for p in debajo.split():
            prueba = (cur + " " + p).strip()
            if cur and texto(prueba, "cta_debajo", t, (10, 10, 10)).shape[1] > 400:
                filas.append(cur); cur = p
            else:
                cur = prueba
        if cur:
            filas.append(cur)
        if y + 30 + len(filas) * int(t * 1.3) <= 860:
            break
    else:
        raise SystemExit(f"FALLO: el texto de debajo del slide {n} no cabe en el CTA; acórtalo en la ficha")
    y += 30
    for f in filas:
        poner(a, texto(f, "cta_debajo", t, (10, 10, 10)), 58, y); y += int(t * 1.3)
    # la imagen de Codex que hubiera en _sin_pie se guarda antes de sustituirla (no se pierde nada)
    sp, cop = f"{out}/_sin_pie/{n}.png", f"{out}/_versiones/{n}_codex.png"
    if os.path.isfile(sp) and not os.path.isfile(cop):
        os.makedirs(f"{out}/_versiones", exist_ok=True); os.replace(sp, cop)
    os.makedirs(f"{out}/_sin_pie", exist_ok=True)
    guardar(a, f"{out}/{n}.png"); guardar(a, sp)
    if os.path.isfile(f"{out}/{n}.mp4"):
        os.remove(f"{out}/{n}.mp4")
    return f"slide {n}: CTA por código sobre la plantilla (titular a {tam} px, debajo a {t} px){color}{', pastilla como los interiores' if cab_igual else ''}"


def leer_ficha(path):
    cab, slides, actual = {}, {}, None
    for l in open(path, encoding="utf-8"):
        l = l.rstrip("\n")
        if not l.strip():
            continue
        m = re.match(r"^##\s*(\d+)\s*$", l)
        if m:
            actual = int(m.group(1)); slides[actual] = {}; continue
        if ":" in l:
            k, v = l.split(":", 1); (cab if actual is None else slides[actual])[k.strip()] = v.strip()
    return cab, slides


def main(ficha, viral, out, handle):
    cab, slides = leer_ficha(ficha)
    n = int(cab["slides"])
    os.makedirs(f"{out}/_sin_pie", exist_ok=True)  # sin «generar» (todo por código) la carpeta aún no existe
    global FONDO_FICHA, PASTILLA_AZUL
    PASTILLA_AZUL = cab.get("interiores", "").strip().lower() == "codigo"
    h = cab.get("fondo", "").strip().lstrip("#")
    FONDO_FICHA = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) if re.fullmatch(r"[0-9a-fA-F]{6}", h) else None
    claro, oscuro = pie(handle, TINTA), pie(handle, (255, 255, 255))
    modo_pie = cab.get("pie", "").strip().lower()
    if modo_pie in ("no", "original"):  # 'pie: no' (Fernando, 03-12-2026): solo vídeos y margen, sin pie
        claro = oscuro = np.zeros_like(claro)
    hay_pie = modo_pie not in ("no", "original")
    hechos, corto = [], cab.get("prompt", "").strip().lower() == "corto"
    if cab.get("portada", "").strip().lower() == "codigo":
        hechos.append(portada(slides.get(1, {}), out, viral, handle, pie_original(handle) if modo_pie == "original" else oscuro))
    elif cab.get("portada", "").strip().lower() == "video":
        hechos.append(portada_video(slides.get(1, {}), out, viral, handle, oscuro))
    elif hay_pie and os.path.isfile(f"{out}/_sin_pie/1.png"):
        hechos.append(portada_de_codex(out, claro, oscuro))
    if cab.get("interiores", "").strip().lower() == "codigo":  # los interiores los dibuja el código, no Codex (06-12-2026)
        os.makedirs(f"{out}/_sin_pie", exist_ok=True); os.makedirs(f"{out}/_versiones", exist_ok=True)
        for k in range(2, n):
            if slides.get(k, {}).get("personaje", "").strip().lower() in ("si", "sí"):
                continue
            sp, cop = f"{out}/_sin_pie/{k}.png", f"{out}/_versiones/{k}_codex.png"
            if os.path.isfile(sp) and not os.path.isfile(cop):
                os.replace(sp, cop)
            slides.setdefault(k, {})["tarjeta"] = "negra"  # la tarjeta dibujada es negra, diga lo que diga la ficha
            guardar(base_interior(slides.get(k, {}), handle, FONDO_FICHA if FONDO_FICHA is not None else (237, 246, 254)), sp)
    pl = plantilla_cta(out)
    ref = fondo_comun(out, n)
    for k in range(2, n + 1):
        s = slides.get(k, {})
        if s.get("personaje", "").strip().lower() in ("si", "sí"):
            if k == n and pl and cab.get("cta_plantilla", "").strip().lower() in ("si", "sí"):  # solo si la ficha lo pide (04-12-2026)
                hechos.append(cta(k, s, out, pl, cab.get("interiores", "").strip().lower() == "codigo"))
            elif corto:  # con el prompt largo el cierre de Codex se queda tal cual (fundirlo dejaba rayas en BINGE)
                hechos.append(cierre(k, out))
            continue
        if not os.path.isfile(f"{out}/_sin_pie/{k}.png"):
            raise SystemExit(f"FALTA el slide {k} de Codex ({out}/_sin_pie/{k}.png): genera antes el carrusel")
        hechos.append(interior(k, s, out, viral, claro, corto, hay_pie, ref, cab.get("interiores", "").strip().lower() == "codigo"))
    print("\n".join(hechos))
    print(f"MONTADO: {n} slides en {out}")


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "cta":  # montar.py cta <ficha> <carpeta de salida>: solo el CTA (lo llama «generar»)
        cab, sl = leer_ficha(sys.argv[2]); n = int(cab["slides"]); pl = plantilla_cta(sys.argv[3])
        if not pl:
            raise SystemExit("FALTA la plantilla del CTA (marca/cta_plantilla.png)")
        print(cta(n, sl.get(n, {}), sys.argv[3], pl)); sys.exit(0)
    if len(sys.argv) != 5:
        print(__doc__); sys.exit(64)
    main(*sys.argv[1:])
