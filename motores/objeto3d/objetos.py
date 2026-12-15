"""Se ejecuta DENTRO de Blender (sin ventana):

    Blender -b --factory-startup --python objetos.py -- <carpeta_salida> <objeto> <acento #rrggbb> <bueno> <malo> <fotogramas>

Construye por código un objeto 3D (sin archivos de terceros), lo anima (entra saltando y luego gira y flota) y
renderiza PNG con fondo transparente en <carpeta_salida>/f_####.png. ejecutar.py lo pasa a WebM con canal alfa.
"""
import math
import sys

import bpy

args = sys.argv[sys.argv.index("--") + 1:]
SALIDA, OBJETO, ACENTO, BUENO, MALO, FOTOGRAMAS = args[0], args[1], args[2], args[3], args[4], int(args[5])
FPS = 25


def rgb(h):
    h = h.lstrip("#")
    lin = lambda c: (c / 255) / 12.92 if c / 255 <= 0.04045 else ((c / 255 + 0.055) / 1.055) ** 2.4
    return (lin(int(h[0:2], 16)), lin(int(h[2:4], 16)), lin(int(h[4:6], 16)), 1.0)


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in [
    e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE"
try:
    sc.eevee.taa_render_samples = 24
except AttributeError:
    pass
sc.render.resolution_x = sc.render.resolution_y = 480
sc.render.fps = FPS
sc.render.film_transparent = True
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
sc.frame_start, sc.frame_end = 1, FOTOGRAMAS
sc.view_settings.view_transform = "Standard"

raiz = bpy.data.objects.new("raiz", None)
sc.collection.objects.link(raiz)


def material(nombre, color, metal=0.0, rugoso=0.35, emision=0.0):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = color
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rugoso
    if emision:
        p.inputs["Emission Color"].default_value = color
        p.inputs["Emission Strength"].default_value = emision
    return m


ORO = material("oro", rgb("#F2B630"), metal=1.0, rugoso=0.25)
BLANCO = material("blanco", rgb("#F4F5F7"), rugoso=0.5)
ACE = material("acento", rgb(ACENTO), rugoso=0.3)
BUE = material("bueno", rgb(BUENO), rugoso=0.3)
MAL = material("malo", rgb(MALO), rugoso=0.3)
GRIS = material("gris", rgb("#9AA0A6"), metal=0.8, rugoso=0.3)


def pieza(o, mat, bisel=0.0):
    if bisel:
        b = o.modifiers.new("bisel", "BEVEL")
        b.width, b.segments = bisel, 4
    o.data.materials.append(mat)
    o.parent = raiz
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def caja(tam, pos, mat, rot=(0, 0, 0), bisel=0.06):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos, rotation=rot)
    o = bpy.context.object
    o.scale = tam
    bpy.ops.object.transform_apply(scale=True)
    return pieza(o, mat, bisel)


def cilindro(r, alto, pos, mat, rot=(0, 0, 0), lados=48, bisel=0.03):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=alto, location=pos, rotation=rot, vertices=lados)
    return pieza(bpy.context.object, mat, bisel)


def toro(r1, r2, pos, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r1, minor_radius=r2, location=pos, rotation=rot)
    return pieza(bpy.context.object, mat)


def esfera(r, pos, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=pos, segments=48, ring_count=24)
    return pieza(bpy.context.object, mat)


def cono(r, alto, pos, mat, rot=(0, 0, 0), lados=48):
    bpy.ops.mesh.primitive_cone_add(radius1=r, depth=alto, location=pos, rotation=rot, vertices=lados)
    return pieza(bpy.context.object, mat)


R = math.radians
if OBJETO == "carpeta":
    caja((1.7, 0.12, 1.15), (0, 0.12, 0.08), ACE)
    caja((0.6, 0.12, 0.2), (-0.55, 0.12, 0.72), ACE)
    for i, (x, giro) in enumerate(((-0.42, -8), (0.0, 3), (0.42, 10))):
        caja((0.5, 0.03, 0.72), (x, 0.02, 0.55 + 0.05 * (i % 2)), BLANCO, rot=(0, R(giro), 0), bisel=0.02)
    caja((1.75, 0.12, 0.9), (0, -0.1, -0.06), ACE, rot=(R(-8), 0, 0))
elif OBJETO == "monedas":
    for i in range(4):
        cilindro(0.62, 0.14, (0.04 * (i % 2), 0, -0.55 + i * 0.15), ORO, rot=(0, 0, 0))
    m = cilindro(0.62, 0.14, (0.25, -0.45, 0.1), ORO, rot=(R(90), 0, R(15)))
    cilindro(0.42, 0.16, (0.25, -0.46, 0.1), ACE, rot=(R(90), 0, R(15)), bisel=0.02)
elif OBJETO == "trofeo":
    cilindro(0.55, 0.85, (0, 0, 0.35), ORO, lados=64)
    for x in (-0.6, 0.6):
        toro(0.22, 0.06, (x, 0, 0.4), ORO, rot=(R(90), 0, 0))
    cilindro(0.12, 0.45, (0, 0, -0.3), ORO)
    caja((0.9, 0.55, 0.3), (0, 0, -0.65), ACE)
elif OBJETO == "cohete":
    cilindro(0.33, 1.2, (0, 0, 0), BLANCO, lados=64)
    cono(0.33, 0.55, (0, 0, 0.87), ACE)
    toro(0.13, 0.04, (0, -0.31, 0.2), GRIS, rot=(R(90), 0, 0))
    esfera(0.11, (0, -0.3, 0.2), ACE)
    for a in (0, 120, 240):
        caja((0.08, 0.4, 0.45), (0.38 * math.sin(R(a)), 0.38 * math.cos(R(a)), -0.5), ACE, rot=(0, 0, R(-a)), bisel=0.03)
    cono(0.2, 0.35, (0, 0, -0.75), material("fuego", rgb("#FF8A1F"), emision=4.0), rot=(R(180), 0, 0))
elif OBJETO == "bombilla":
    esfera(0.62, (0, 0, 0.35), material("luz", rgb("#FFD54A"), rugoso=0.1, emision=2.5))
    for i in range(3):
        cilindro(0.3 - 0.02 * i, 0.12, (0, 0, -0.33 - 0.13 * i), GRIS)
    cilindro(0.12, 0.1, (0, 0, -0.75), ACE)
elif OBJETO == "check":
    caja((0.32, 0.32, 0.75), (-0.35, 0, -0.1), BUE, rot=(0, R(-40), 0), bisel=0.1)
    caja((0.32, 0.32, 1.35), (0.25, 0, 0.15), BUE, rot=(0, R(35), 0), bisel=0.1)
elif OBJETO == "cruz":
    caja((0.32, 0.32, 1.45), (0, 0, 0), MAL, rot=(0, R(45), 0), bisel=0.1)
    caja((0.32, 0.32, 1.45), (0, 0, 0), MAL, rot=(0, R(-45), 0), bisel=0.1)
elif OBJETO == "corazon":
    # Dos esferas y un cono girado: la forma clásica de corazón, en el color de «malo» (rojo) para que se lea como amor.
    CORA = material("corazon", rgb(MALO), rugoso=0.25)
    for x in (-0.3, 0.3):
        esfera(0.44, (x, 0, 0.22), CORA)
    cono(0.74, 1.0, (0, 0, -0.33), CORA, rot=(R(180), 0, 0), lados=64)
    esfera(0.4, (0, 0, -0.02), CORA)
elif OBJETO == "rayo":
    ORO_R = material("rayo", rgb("#FFC21A"), metal=0.3, rugoso=0.25, emision=0.6)
    caja((0.32, 0.25, 0.9), (0.12, 0, 0.42), ORO_R, rot=(0, R(-25), 0), bisel=0.05)
    caja((0.75, 0.25, 0.22), (0, 0, 0), ORO_R, rot=(0, R(-12), 0), bisel=0.05)
    caja((0.32, 0.25, 0.9), (-0.12, 0, -0.42), ORO_R, rot=(0, R(-25), 0), bisel=0.05)
elif OBJETO == "reloj":
    cilindro(0.78, 0.22, (0, 0, 0), ACE, rot=(R(90), 0, 0), lados=64)
    cilindro(0.68, 0.24, (0, -0.02, 0), BLANCO, rot=(R(90), 0, 0), lados=64)
    caja((0.06, 0.06, 0.5), (0, -0.16, 0.2), material("aguja", rgb("#111111")), bisel=0.02)
    caja((0.06, 0.06, 0.36), (0.13, -0.17, -0.05), material("aguja2", rgb("#111111")), rot=(0, R(115), 0), bisel=0.02)
    for a in range(0, 360, 30):
        esfera(0.04, (0.55 * math.sin(R(a)), -0.15, 0.55 * math.cos(R(a))), ACE)
    cilindro(0.1, 0.18, (0, 0, 0.88), GRIS, lados=24)
elif OBJETO == "maletin":
    caja((1.5, 0.45, 1.0), (0, 0, -0.1), material("cuero", rgb("#5A3A22"), rugoso=0.6))
    caja((1.52, 0.47, 0.08), (0, 0, 0.12), ACE, bisel=0.02)
    toro(0.24, 0.06, (0, 0, 0.5), material("asa", rgb("#3B2616"), rugoso=0.5), rot=(R(90), 0, 0))
    for x in (-0.45, 0.45):
        caja((0.14, 0.05, 0.12), (x, -0.24, 0.12), ORO, bisel=0.02)
elif OBJETO == "estrella":
    import bmesh
    malla = bpy.data.meshes.new("estrella")
    bm = bmesh.new()
    puntos = [(math.sin(R(i * 36)) * (0.85 if i % 2 == 0 else 0.38), 0, math.cos(R(i * 36)) * (0.85 if i % 2 == 0 else 0.38)) for i in range(10)]
    delante = [bm.verts.new((x, -0.15, z)) for x, _y, z in puntos]
    detras = [bm.verts.new((x, 0.15, z)) for x, _y, z in puntos]
    bm.faces.new(delante)
    bm.faces.new(list(reversed(detras)))
    for i in range(10):
        j = (i + 1) % 10
        bm.faces.new((delante[i], delante[j], detras[j], detras[i]))
    bm.to_mesh(malla)
    bm.free()
    o = bpy.data.objects.new("estrella", malla)
    sc.collection.objects.link(o)
    pieza(o, material("estrella", rgb("#FFC21A"), metal=0.6, rugoso=0.25), bisel=0.05)
elif OBJETO == "flecha":
    caja((0.38, 0.38, 1.0), (-0.12, 0, -0.25), BUE, rot=(0, R(35), 0), bisel=0.06)
    cono(0.42, 0.6, (0.22, 0, 0.42), BUE, rot=(0, R(35), 0))
elif OBJETO == "candado":
    caja((1.0, 0.45, 0.8), (0, 0, -0.3), ORO, bisel=0.08)
    toro(0.32, 0.09, (0, 0, 0.2), GRIS, rot=(R(90), 0, 0))
    cilindro(0.09, 0.1, (0, -0.24, -0.2), material("bocallave", rgb("#222222")), rot=(R(90), 0, 0), lados=24)
elif OBJETO == "megafono":
    cono(0.55, 1.1, (0.2, 0, 0.1), ACE, rot=(0, R(-90), 0))
    cilindro(0.2, 0.4, (-0.55, 0, 0.1), BLANCO, rot=(0, R(90), 0))
    caja((0.14, 0.2, 0.45), (-0.45, 0, -0.25), GRIS, bisel=0.04)
elif OBJETO == "diana":
    for i, (r, mat) in enumerate(((0.82, MAL), (0.62, BLANCO), (0.42, MAL), (0.22, BLANCO))):
        cilindro(r, 0.12 + i * 0.02, (0, -0.01 * i, 0), mat, rot=(R(90), 0, 0), lados=64)
    cilindro(0.04, 1.0, (0.3, -0.5, 0.3), GRIS, rot=(R(70), 0, R(35)), lados=16)
    cono(0.08, 0.2, (0.05, -0.12, 0.05), ACE, rot=(R(-110), 0, R(35)))
elif OBJETO == "casa":
    caja((1.1, 0.9, 0.8), (0, 0, -0.3), BLANCO)
    cono(0.88, 0.62, (0, 0, 0.41), ACE, rot=(0, 0, R(45)), lados=4)
    caja((0.3, 0.05, 0.5), (0, -0.46, -0.45), material("puerta", rgb("#5A3A22")), bisel=0.02)
    caja((0.24, 0.05, 0.24), (0.32, -0.46, -0.2), material("ventana", rgb("#9FD3FF"), emision=0.5), bisel=0.02)
else:  # regalo
    caja((1.1, 1.1, 0.9), (0, 0, -0.2), ACE)
    caja((1.14, 0.18, 0.94), (0, 0, -0.2), BLANCO, bisel=0.02)
    caja((0.18, 1.14, 0.94), (0, 0, -0.2), BLANCO, bisel=0.02)
    caja((1.2, 1.2, 0.22), (0, 0, 0.34), ACE)
    for a in (35, -35):
        toro(0.2, 0.06, (0.18 * (1 if a > 0 else -1), 0, 0.6), BLANCO, rot=(R(90), R(a), 0))

# Animación: entra saltando (0 → 1,15 → 1), gira de −25° a 25° y flota.
def clave(f, escala, giro, z):
    raiz.scale = (escala,) * 3
    raiz.rotation_euler = (R(12), 0, R(giro))
    raiz.location = (0, 0, z)
    raiz.keyframe_insert("scale", frame=f)
    raiz.keyframe_insert("rotation_euler", frame=f)
    raiz.keyframe_insert("location", frame=f)


clave(1, 0.01, -40, -0.2)
clave(9, 1.15, -20, 0.05)
clave(14, 1.0, -15, 0.0)
pasos = max(2, (FOTOGRAMAS - 14) // 25)
for i in range(1, pasos + 1):
    f = 14 + i * (FOTOGRAMAS - 14) // pasos
    clave(f, 1.0, -15 + 40 * i / pasos, 0.08 if i % 2 else -0.02)

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.type = "ORTHO"
cam.data.ortho_scale = 2.65  # 14-dic: el dueño los quiso más grandes (antes 3.0); el cohete, el más alto, aún cabe
cam.location = (0, -6, 0.9)
cam.rotation_euler = (R(82), 0, 0)
sc.collection.objects.link(cam)
sc.camera = cam
for nombre, energia, pos in (("clave", 900, (2.5, -3, 4)), ("relleno", 300, (-3, -2, 1)), ("borde", 600, (0, 3, 3))):
    luz = bpy.data.objects.new(nombre, bpy.data.lights.new(nombre, "AREA"))
    luz.data.energy, luz.data.size = energia, 3
    luz.location = pos
    mira = luz.constraints.new("TRACK_TO")
    mira.target, mira.track_axis, mira.up_axis = raiz, "TRACK_NEGATIVE_Z", "UP_Y"
    sc.collection.objects.link(luz)
mundo = bpy.data.worlds.new("mundo")
sc.world = mundo
mundo.use_nodes = True
mundo.node_tree.nodes["Background"].inputs[1].default_value = 0.7
sc.render.filepath = f"{SALIDA}/f_"
bpy.ops.render.render(animation=True)
