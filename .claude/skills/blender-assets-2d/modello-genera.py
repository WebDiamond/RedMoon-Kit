"""Modello di genera.py per un asset 2D renderizzato con Blender.

Copialo in assets-src/<categoria>/<nome>/genera.py e cambia solo le parti
segnate con "DA ADATTARE". Lo stesso file serve in due modi:

1. Da Claude, con Blender aperto e il server MCP attivo (strumento
   execute_blender_code):
       exec(compile(open(r"<percorso assoluto>/genera.py", encoding="utf-8").read(),
                    "genera.py", "exec"), {"__file__": r"<percorso assoluto>/genera.py",
                    "__name__": "__main__"})
2. Senza finestra, per rigenerare tutto da terminale:
       blender --background --factory-startup --python assets-src/<categoria>/<nome>/genera.py

Lavora in una scena dedicata con il nome dell'asset: non tocca le altre
scene aperte nel Blender dell'utente. Scrive solo nella sua cartella:
<nome>.blend e render/*.png (render/ è esclusa da git).
"""
import json
import math
from pathlib import Path

import bpy

QUI = Path(__file__).resolve().parent
NOME = QUI.name
SPEC = json.loads((QUI / "asset.json").read_text(encoding="utf-8"))
RENDER = QUI / "render"

# --- DA ADATTARE: stile comune (tienilo uguale a assets-src/STILE.md) -------
VISTA = SPEC.get("vista", "laterale")        # laterale | isometrica | dall-alto
PIXEL_ART = bool(SPEC.get("pixelArt", False))
SCALA_ORTO = SPEC.get("scalaOrtogonale", 2.2)  # quanta scena entra nel fotogramma (metri)
# ---------------------------------------------------------------------------


def motore_eevee():
    voci = bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items.keys()
    return "BLENDER_EEVEE" if "BLENDER_EEVEE" in voci else "BLENDER_EEVEE_NEXT"


def nuova_scena():
    vecchia = bpy.data.scenes.get(NOME)
    if vecchia is not None:
        for o in list(vecchia.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        if len(bpy.data.scenes) > 1:
            bpy.data.scenes.remove(vecchia)
        else:
            vecchia.name = NOME + "-vecchia"
    scena = bpy.data.scenes.new(NOME)
    if bpy.context.window is not None:
        bpy.context.window.scene = scena
    r = scena.render
    r.engine = motore_eevee()
    w, h = SPEC.get("dimensioneFotogramma", [256, 256])
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.film_transparent = SPEC.get("tipo") != "immagine" or SPEC.get("trasparente", False)
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA" if r.film_transparent else "RGB"
    r.image_settings.color_depth = "8"
    r.fps = 24
    scena.view_settings.view_transform = "Standard"  # colori piatti, fedeli alla palette
    if PIXEL_ART:
        r.filter_size = 0.0  # niente sfumature ai bordi
    mondo = bpy.data.worlds.new(NOME)
    mondo.use_nodes = True
    fondo = mondo.node_tree.nodes.get("Background")
    if fondo is not None:
        fondo.inputs[0].default_value = (1, 1, 1, 1)
        fondo.inputs[1].default_value = 0.4
    scena.world = mondo
    return scena


def collega(scena, oggetto):
    scena.collection.objects.link(oggetto)
    return oggetto


def camera_ortogonale(scena):
    dati = bpy.data.cameras.new(NOME + "-camera")
    dati.type = "ORTHO"
    dati.ortho_scale = SCALA_ORTO
    cam = collega(scena, bpy.data.objects.new(NOME + "-camera", dati))
    if VISTA == "isometrica":
        cam.rotation_euler = (math.radians(60), 0, math.radians(45))
        cam.location = (10, -10, 10 * math.tan(math.radians(30)) * math.sqrt(2) + 0.5)
    elif VISTA == "dall-alto":
        cam.rotation_euler = (0, 0, 0)
        cam.location = (0, 0, 10)
    else:  # laterale
        cam.rotation_euler = (math.radians(90), 0, 0)
        cam.location = (0, -10, SCALA_ORTO / 2 - 0.1)
    scena.camera = cam
    return cam


def luci(scena):
    sole = bpy.data.lights.new(NOME + "-sole", type="SUN")
    sole.energy = 3.0
    o = collega(scena, bpy.data.objects.new(NOME + "-sole", sole))
    o.rotation_euler = (math.radians(50), math.radians(10), math.radians(-30))


def materiale(nome, colore_hex):
    c = colore_hex.lstrip("#")
    rgb = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in rgb]
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = (*lin, 1)
        bsdf.inputs["Roughness"].default_value = 0.8
    return m


# --- DA ADATTARE: modello e animazioni --------------------------------------
def costruisci_modello(scena):
    """Esempio: una gelatina. Sostituiscilo con il modello dell'asset."""
    mesh = bpy.data.meshes.new(NOME)
    oggetto = collega(scena, bpy.data.objects.new(NOME, mesh))
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=0.7)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    oggetto.location = (0, 0, 0.7)
    mesh.materials.append(materiale(NOME + "-corpo", "#5bbf6a"))
    return oggetto


def posa(oggetto, animazione, t):
    """Mette il modello nella posa dell'animazione al tempo t (0..1, ciclico)."""
    onda = math.sin(t * 2 * math.pi)
    if animazione.startswith("cammina"):
        oggetto.scale = (1 + 0.12 * onda, 1, 1 - 0.12 * onda)
        oggetto.location.z = 0.7 * (1 - 0.12 * onda)
    else:  # fermo e simili: respiro leggero
        oggetto.scale = (1 + 0.04 * onda, 1, 1 - 0.04 * onda)
        oggetto.location.z = 0.7 * (1 - 0.04 * onda)
# ---------------------------------------------------------------------------


def renderizza(scena, oggetto):
    RENDER.mkdir(exist_ok=True)
    for vecchio in RENDER.glob("*.png"):
        vecchio.unlink()
    if SPEC["tipo"] == "immagine":
        posa(oggetto, "fermo", 0)
        scena.render.filepath = str(RENDER / f"{NOME}.png")
        bpy.ops.render.render(write_still=True, scene=scena.name)
        return
    for animazione, a in SPEC["animazioni"].items():
        n = a["fotogrammi"]
        for i in range(n):
            posa(oggetto, animazione, i / n)
            scena.render.filepath = str(RENDER / f"{animazione}_{i + 1:04d}.png")
            bpy.ops.render.render(write_still=True, scene=scena.name)


def salva(scena):
    bpy.data.libraries.write(str(QUI / f"{NOME}.blend"), {scena}, fake_user=True, compress=True)


def principale():
    scena = nuova_scena()
    camera_ortogonale(scena)
    luci(scena)
    oggetto = costruisci_modello(scena)
    salva(scena)
    renderizza(scena, oggetto)
    print(f"[genera] {NOME}: render in {RENDER}")


if __name__ == "__main__":
    principale()
