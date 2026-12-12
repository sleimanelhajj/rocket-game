"""
Rebuild + export the Stage 1 models (Tomahawk + launcher). Set P (this folder, forward slashes, trailing /) before exec:
    P = "<repo>/assets-src/blender/"; exec(open(P + "export_glb.py").read())
"""
import os

import bpy

REPO = os.path.normpath(os.path.join(P, "..", ".."))
OUT = os.path.join(REPO, "public", "assets", "models")
SRC = os.path.join(REPO, "assets-src")
os.makedirs(OUT, exist_ok=True)

GLTF_OPTS = dict(
    export_format="GLB",
    use_selection=True,
    use_active_scene=True,  # selection is per scene; never pull in other scenes
    export_apply=True,
    export_yup=True,
    export_cameras=False,
    export_lights=False,
    export_animations=False,
)


def _export(collection_name, glb_name, blend_name):
    bpy.ops.object.select_all(action="DESELECT")
    objs = list(bpy.data.collections[collection_name].all_objects)
    for ob in objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    ops_props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    opts = {k: v for k, v in GLTF_OPTS.items() if k in ops_props}
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, glb_name), **opts)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, blend_name))
    print("exported", glb_name, os.path.getsize(os.path.join(OUT, glb_name)), "bytes")


exec(open(P + "lowpoly_kit.py").read())

# Tomahawk builds into its own "Tomahawk" scene and exports itself (docs/specs/missile-tomahawk.md).
# build_mk1_dart.py is kept for reference only; mk1-dart.glb is no longer loaded by the game.
exec(open(P + "build_tomahawk.py", encoding="utf-8").read())
export_tomahawk(REPO)

clear_scene()
exec(open(P + "build_launcher_01.py").read())
_export("launcher_01", "launcher-01.glb", "launcher-01.blend")
