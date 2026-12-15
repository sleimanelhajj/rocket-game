"""Shared UV islands for the WX-17 skin and its Blender/glTF material."""

from pathlib import Path

SIZE = 4096
GUTTER = 32
TEXTURES = Path(__file__).resolve().parents[1] / "textures" / "distance-hero"

# Full bleed, top-left pixels. One atlas preserves the single primitive for each
# split upgrade and lets the same mesh data serve the starter and final versions.
TILES = {
    "SHELL": (0, 0, 4096, 1120),
    "WING": (0, 1120, 2048, 1760),
    "FIN": (2048, 1120, 2688, 1760),
    "SPINE": (2688, 1120, 4096, 1328),
    "AMBER": (2688, 1328, 4096, 1760),
    "PAINT": (0, 1760, 1408, 2912),
    "GREEN": (1408, 1760, 2816, 2912),
    "GRAPHITE": (2816, 1760, 4096, 2912),
    "BONE": (0, 2912, 1024, 4096),
    "SHADOW": (1024, 2912, 1792, 4096),
    "STEEL": (1792, 2912, 3200, 4096),
    "BRONZE": (3200, 2912, 4096, 4096),
}


def region(key):
    """UV-safe bounds. Flip image Y when assigning Blender loop coordinates."""
    left, top, right, bottom = TILES[key]
    return left + GUTTER, top + GUTTER, right - GUTTER, bottom - GUTTER


def make_material():
    import bpy

    material = bpy.data.materials.new("WX-17 | Enamel, ink & satin alloy")
    material.use_nodes = True
    material.use_backface_culling = True
    tree = material.node_tree
    bsdf = next(node for node in tree.nodes if node.type == "BSDF_PRINCIPLED")
    bsdf.label = "WX-17 • enamel / matte ink / brushed alloy"
    bsdf.location = (220, 430)
    next(node for node in tree.nodes if node.type == "OUTPUT_MATERIAL").location = (600, 430)

    def node(kind, x, y, label):
        shader = tree.nodes.new(kind)
        shader.location = (x, y)
        shader.label = label
        return shader

    def png(name, y, encoding="Non-Color"):
        sampler = node("ShaderNodeTexImage", -630, y, name)
        sampler.image = bpy.data.images.load(str(TEXTURES / (name + ".png")))
        sampler.image.colorspace_settings.name = encoding
        return sampler.outputs["Color"]

    link = tree.links.new
    link(png("base-color", 560, "sRGB"), bsdf.inputs["Base Color"])
    channels = node("ShaderNodeSeparateColor", -275, 215, "Cavity AO / Roughness / Metal")
    link(png("orm", 215), channels.inputs[0])
    link(channels.outputs["Green"], bsdf.inputs["Roughness"])
    link(channels.outputs["Blue"], bsdf.inputs["Metallic"])
    detail = node("ShaderNodeNormalMap", -275, -145, "Pressing & fine grain • tangent +Y")
    link(png("normal", -145), detail.inputs["Color"])
    link(detail.outputs["Normal"], bsdf.inputs["Normal"])

    # The exporter finds occlusion via this named group. It must not be
    # premultiplied into the base color or the game's ambient light darkens twice.
    group_name = "glTF Material Output"
    group = bpy.data.node_groups.get(group_name)
    if group is None:
        group = bpy.data.node_groups.new(group_name, "ShaderNodeTree")
        group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
        group.nodes.new("NodeGroupInput")
        group.nodes.new("NodeGroupOutput").location = (220, 0)
    ao = node("ShaderNodeGroup", 12, 83, "glTF • indirect light")
    ao.node_tree = group
    link(channels.outputs["Red"], ao.inputs["Occlusion"])
    return material
