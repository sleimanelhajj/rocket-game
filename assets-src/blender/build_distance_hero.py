"""Build the editable WX-17 and game GLB from a fresh Blender 5.3 process.

blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_distance_hero.py
"""
from math import tau, cos, sin, sqrt
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent
MODEL = SOURCE.parent / "public/assets/models/tomahawk.glb"
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from hero_materials import make_material
from hero_mesh import Surface, link, FRONT, REAR, END, TOP, SIDE, DARK, DEEP, COLD, WARM, LIGHT, GOLD
from hero_trim import boss, closures, cladding, fluting, rim, cuff, upgrades


def nose(parent, mat):
    tip = link("nose", parent)
    bonnet = Surface()
    # Long continuous highlight on a softly flattened, two-tone ceramic cap.
    bonnet.lathe([
        (FRONT,.008,DARK), (-2.779,.021,DARK), (-2.775,.036,DARK),
        (-2.768,.05,DARK), (-2.755,.066,DARK), (-2.733,.084,DARK),
        (-2.699,.104,DARK), (-2.662,.122,DARK), (-2.611,.143,DARK),
        (-2.608,.144,COLD), (-2.598,.147,COLD), (-2.597,.144,DEEP),
        (-2.593,.145,DEEP), (-2.592,.149,LIGHT), (-2.537,.169,LIGHT),
        (-2.474,.19,LIGHT), (-2.409,.209,LIGHT), (-2.346,.224,LIGHT),
        (-2.28,.236,LIGHT), (-2.214,.245,LIGHT), (-2.153,.252,LIGHT),
        (-2.114,.255,LIGHT), (-2.106,.255,DARK), (-2.104,.252,DEEP),
        (-2.099,.252,COLD), (-2.097,.256,SIDE), (-2.068,.258,SIDE),
        (-2.016,.26,SIDE), (-2.011,.259,SIDE), (-2.005,.254,DARK),
        (-2.003,.234,DEEP), (-2.003,.208,COLD), (-2.001,.205),
    ], crown=True)
    # Historical child ID used when the game tests breakaway resource ownership.
    bonnet.build("nose.001", tip, mat)
    clips = Surface()
    for j in range(8):
        a = tau*(j+.5)/8
        clips.saddle(a, [(-2.152,.016,.237,.252), (-2.123,.027,.235,.259),
                         (-2.04,.027,.243,.263), (-2.024,.016,.241,.261)], SIDE)
        boss(clips, a, -2.067, 0, .262, .012)
    clips.build("Cap keys", tip, mat, .0009)


def body(parent, mat):
    front = Surface()
    # Shoulder and a closed end under the detachable cap.
    front.lathe([
        (-2,.192,DARK), (-1.991,.2,DARK), (-1.991,.235,COLD),
        (-1.998,.239,COLD), (-1.998,.249,COLD), (-1.993,.257,COLD),
        (-1.986,.261,DARK), (-1.962,.261,DARK), (-1.959,.258,DARK),
        (-1.956,.252,DEEP), (-1.839,.252,DARK), (-1.836,.258),
    ])
    front.lathe([
        (-1.948,.251,DARK), (-1.939,.266,COLD), (-1.931,.272,SIDE),
        (-1.887,.272,SIDE), (-1.88,.271,DARK), (-1.87,.264,DARK),
        (-1.855,.26,DARK), (-1.851,.251),
    ])
    shoulder = front.build("Forward shoulder", parent, mat)
    panels = Surface()
    shell = "SHELL"
    panels.lathe([
        (-1.837,.251,DEEP), (-1.834,.257,shell), (-1.826,.26,shell),
        (-1.293,.26,shell), (-1.286,.258,COLD), (-1.284,.252,DEEP),
        (-1.276,.252,DARK), (-1.273,.258,shell), (-1.269,.26,shell),
        (.389,.26,shell), (.394,.257,DARK), (.396,.252,DEEP),
        (.404,.252,COLD), (.406,.257,shell), (.41,.26,shell),
        (1.149,.26,shell), (1.155,.257,DARK), (1.158,.248,DEEP),
        (1.168,.248,COLD), (1.173,.267,COLD), (1.178,.269,DARK),
        (1.228,.269,COLD), (1.233,.268,COLD), (1.239,.251,DEEP),
        (1.249,.251,DARK), (1.252,.257,shell), (1.257,.26,shell),
        (1.839,.26,shell), (1.85,.258,DARK), (1.858,.25),
    ], 128)
    core = panels.build("body", parent, mat)
    shoulder.parent = core
    closures(core, mat)
    cladding(core, mat)


def surround(root, mat, y, long=False):
    # Alternating broad satin and dark recesses stay visible in the chase view.
    shell = Surface()
    rows = [
        (-.19,.176,DARK), (-.176,.19,DARK), (-.155,.191,COLD),
        (-.15,.19,COLD), (-.144,.18,DARK), (-.126,.177,DARK),
        (-.032,.16,COLD), (-.027,.163,COLD), (-.022,.163,DARK),
        (-.016,.158,WARM), (-.009,.158,COLD), (-.004,.156,COLD),
        (0,.151,COLD), (0,.139,WARM), (-.005,.135,WARM),
        (-.024,.132,DARK), (-.042,.134,DARK), (-.053,.127,DARK),
        (-.107,.111,DEEP), (-.141,.104,DEEP), (-.155,.098,DEEP),
        (-.157,.085),
    ]
    shell.lathe([(y+v, *data) for v,*data in rows])
    piece = shell.build("Aft medallion" if long else "nozzle", root, mat)
    rim(piece, mat, y, long)


def rear(parent, mat):
    basket = Surface()
    basket.lathe([
        (1.851,.246,DEEP), (1.873,.246,COLD), (1.878,.253,COLD),
        (1.892,.253,DARK), (1.902,.242,DARK), (2.2,.235,DARK),
        (2.369,.217,DARK), (2.457,.205,COLD), (2.468,.205,COLD),
        (2.476,.202,DARK), (2.481,.197,DEEP), (2.498,.197,WARM),
        (2.501,.202,WARM), (2.508,.208,WARM), (2.513,.21,COLD),
        (2.535,.21,DARK), (2.553,.21,DARK), (2.562,.209,DARK), (2.568,.199,DARK),
        (2.581,.199,DARK), (2.589,.19,DARK), (2.597,.188,DARK),
        (2.618,.17),
    ])
    surround(parent, mat, REAR)
    fluting(basket.build("tailcone", parent, mat), mat)
    short = Surface()
    short.lathe([
        (2.781,.171,COLD), (2.785,.183,COLD), (2.808,.188,COLD),
        (2.83,.229,DARK), (2.849,.247,DARK), (2.85,.252,DARK),
        (2.857,.26,COLD), (2.877,.26,COLD), (2.884,.254,DARK),
        (2.889,.244,DARK), (2.956,.241,DARK), (3.19,.24,DARK),
        (3.241,.236,DEEP), (3.269,.236,COLD), (3.272,.245,COLD),
        (3.28,.249,WARM), (3.306,.249,DARK), (3.332,.222,DARK),
        (3.364,.195,DARK), (3.396,.179,DARK), (3.406,.168),
    ])
    piece = short.build("booster", parent, mat)
    surround(piece, mat, END, True)
    cuff(piece, mat)


def contact_group(ob):
    # A hidden or detached part must never leave a dark footprint.
    while ob.parent and ob.parent.parent:
        ob = ob.parent
    return ob.name if ob.name in ("nose", "intake", "wings", "fins", "booster") else "Permanent"


def occluders(objects):
    # All source vertices share local space.
    verts, faces = [], []
    for ob in objects:
        start = len(verts)
        verts.extend(v.co[:] for v in ob.data.vertices)
        faces.extend([start+i for i in f.vertices] for f in ob.data.polygons)
    return BVHTree.FromPolygons(verts, faces)


def bake_contacts():
    """Deterministic cosine hemisphere bake for local contact on shared trim UVs."""
    objects = [ob for ob in bpy.context.scene.objects if ob.type == 'MESH']
    groups = {}
    for ob in objects:
        groups.setdefault(contact_group(ob), []).append(ob)
    trees = {group: occluders(pieces) for group,pieces in groups.items()}
    samples = 24
    directions = []
    for i in range(samples):
        a = i*tau*.61803399
        r = sqrt((i+.5)/samples)
        directions.append(Vector((r*cos(a), r*sin(a), sqrt(1-r*r))))
    for ob in objects:
        tree = trees[contact_group(ob)]
        data = ob.data
        layer = data.color_attributes.new("Contact", "BYTE_COLOR", "POINT")
        radius = .075
        values = []
        for vertex in data.vertices:
            normal = vertex.normal
            start = vertex.co + normal*.0003
            rotation = normal.to_track_quat("Z", "Y")
            exposure = 0
            for v in directions:
                distance = tree.ray_cast(start, rotation @ v, radius)[3]
                if distance is not None:
                    exposure += (1-distance/radius)**2
            value = 1 - .43 * exposure / samples
            values.extend((value, value, value, 1))
        layer.data.foreach_set("color", values)


def editor_material(material):
    # Mirror the multiplication done by glTF's COLOR_0 in the artist's viewport.
    tree = material.node_tree
    node = tree.nodes
    bsdf = next(n for n in node if n.type == "BSDF_PRINCIPLED")
    colour = bsdf.inputs["Base Color"]
    contact = node.new("ShaderNodeVertexColor")
    contact.layer_name = "Contact"
    contact.location = (-580,800)
    blend = node.new("ShaderNodeMixRGB")
    blend.location = (-230,675)
    blend.blend_type = "MULTIPLY"
    blend.inputs[0].default_value = 1
    tree.links.new(colour.links[0].from_socket, blend.inputs[1])
    tree.links.new(contact.outputs["Color"], blend.inputs[2])
    tree.links.new(blend.outputs[0], colour)


def studio():
    """Optional artist preview only. Create this collection after GLB export."""
    scene = bpy.context.scene
    rig = bpy.data.collections.new("Studio | F12 still")
    scene.collection.children.link(rig)
    target = Vector((0,.42,0))

    def place(data, location):
        ob = bpy.data.objects.new(data.name, data)
        rig.objects.link(ob)
        ob.location = location
        ob.rotation_euler = (Vector(location)-target).to_track_quat("Z","Y").to_euler()
        return ob

    for name, position, power, width, length, tint in [
        ("Silk", (3,-.7,4), 580, 1.7, 6, (1,.955,.86)),
        ("Cool strip", (-3,-2,1.3), 470, .8, 5, (.75,.875,1)),
        ("Bounce", (1,4,-3), 320, 1.5, 4, (.93,.96,1)),
    ]:
        source = bpy.data.lights.new(name, "AREA")
        source.shape = "RECTANGLE"
        source.energy, source.color = power, tint
        source.size, source.size_y = width, length
        place(source, position)
    scene.camera = place(bpy.data.cameras.new("Studio still"), (11.9, 6.3, 5.6))
    scene.camera.data.lens = 81
    scene.world = bpy.data.worlds.new("Cool grey")
    scene.world.color = (.046,.062,.089)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 2560, 1220
    scene.render.resolution_percentage = 100
    rig.hide_select = True


def editor():
    # Start the artist in a framed perspective view in the Layout workspace.
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.clip_start = .001
            space.shading.type = "MATERIAL"
            origin = Vector((0, .3, 0))
            view = space.region_3d
            view.view_location = origin
            view.view_rotation = Vector((6.4,4.8,2.8)).to_track_quat("Z","Y")
            view.view_distance = 6.6


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.name = "Distance Run | WX-17"
    root = link("tomahawk", None)
    material = make_material()
    for name, y in [("socket_exhaust", REAR+.04), ("socket_booster", END+.04)]:
        anchor = link(name, root)
        anchor.location.y = y
        anchor.rotation_euler.x = -TOP
        anchor.empty_display_type = "SINGLE_ARROW"
    for model in [nose, body, rear, upgrades]:
        model(root, material)
    bpy.context.view_layer.update()
    bake_contacts()
    editor()
    bpy.context.preferences.filepaths.save_version = 0
    # glTF's MikkTSpace calculation requires triangles or quads. Keep the artist's
    # control cages unchanged in the .blend and triangulate the n-gons on export.
    for ob in bpy.context.scene.objects:
        if ob.type == "MESH":
            tri = ob.modifiers.new("Export triangles", "TRIANGULATE")
            tri.min_vertices = 5
            if hasattr(tri, "keep_custom_normals"):
                tri.keep_custom_normals = True
    bpy.ops.export_scene.gltf(filepath=str(MODEL), export_format="GLB", use_active_scene=True,
                              export_yup=True, export_apply=True, export_animations=False,
                              export_texcoords=True, export_normals=True, export_tangents=True,
                              export_vertex_color="NAME", export_vertex_color_name="Contact",
                              export_materials="EXPORT", export_image_format="AUTO",
                              export_cameras=False, export_lights=False)
    for ob in bpy.context.scene.objects:
        if ob.type == "MESH":
            ob.modifiers.remove(ob.modifiers["Export triangles"])
    studio()
    editor_material(material)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/"distance-hero.blend"), relative_remap=True)
    bpy.ops.file.make_paths_relative()
    bpy.ops.wm.save_mainfile()
    print(f"WX-17 | {MODEL.stat().st_size:,} bytes")


if __name__ == "__main__":
    build()
