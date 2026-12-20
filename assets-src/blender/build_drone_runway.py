"""Author the chapter two airstrip. Blender 5.3 --background --factory-startup --python this_file."""
from pathlib import Path
import math
import random
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = "METRIC"
root = Path(__file__).resolve().parents[2]
output = root / "public/assets/models/drone-runway.glb"
rng = random.Random(9465)


def surface(name, roughness, glow=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = roughness
    tint = nodes.new("ShaderNodeVertexColor")
    tint.layer_name = "Tint"
    mat.node_tree.links.new(tint.outputs[0], shader.inputs["Base Color"])
    if glow:
        shader.inputs["Emission Color"].default_value = (0.84, 0.76, 0.6, 1)
        shader.inputs["Emission Strength"].default_value = 1.6
    return mat


class Sheet:
    def __init__(self):
        self.vertices, self.faces, self.colors = [], [], []

    def face(self, points, color):
        index = len(self.vertices)
        self.faces.append(tuple(range(index, index + len(points))))
        self.vertices.extend(points)
        self.colors.extend([(*color, 1.0)] * len(points))

    def stripe(self, left, near, right, far, z, color):
        self.face([(left, near, z), (right, near, z), (right, far, z), (left, far, z)], color)

    def bake(self, name, mat):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.materials.append(mat)
        mesh.update()
        rgb = mesh.color_attributes.new(name="Tint", type="BYTE_COLOR", domain="POINT")
        for i, value in enumerate(self.colors):
            rgb.data[i].color = value
        uv = mesh.uv_layers.new(name="Aggregate")
        for loop in mesh.loops:
            x, y, _ = self.vertices[loop.vertex_index]
            uv.data[loop.index].uv = (x / 5.7, y / 5.7)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)


road, paint, lights = Sheet(), Sheet(), Sheet()
# Taper the ballast into the grass and darken the heavily used central wheel tracks.
for row in range(-32, 38):
    y = 2 * row
    for side in [-1, 1]:
        x0, x1 = sorted([side * 14, side * 17])
        points = [(x, v, 0 if abs(x) == 14 else -0.23) for x, v in
                  [(x0, y), (x1, y), (x1, y + 2), (x0, y + 2)]]
        road.face(points, (0.43, 0.384, 0.32))
    for u in range(-28, 28):
        x = u * 0.5
        d = abs(x + 0.25)
        t = 0.29 + rng.uniform(-0.014, 0.014)
        t += 0.024 * math.cos(d * 1.62) + 0.01 * math.cos(y * 0.7)
        t -= 0.085 * math.exp(-((d - 2.25) ** 2) / 0.7)
        road.stripe(x, y, x + 0.5, y + 2, 0, (t * 0.94, t, t * 1.08))
for sign in [-1, 1]:
    road.face([(14, sign * 64 if sign == -1 else 76, 0),
               (-14, sign * 64 if sign == -1 else 76, 0),
               (-14, sign * 64 if sign == -1 else 76, -0.21),
               (14, sign * 64 if sign == -1 else 76, -0.21)][::sign], (0.23, 0.21, 0.2))
    for i in range(68):
        y = rng.uniform(-32, 63)
        x = sign * rng.gauss(2.4, 0.57)
        w = rng.uniform(0.015, 0.1)
        shade = rng.uniform(0.082, 0.165)
        road.stripe(x-w, y, x+w, y + rng.uniform(1.4, 11), 0.001, (shade,shade,shade))
white = (0.87, 0.84, 0.75)
amber = (0.96, 0.49, 0.04)
for side in [-1, 1]:
    x = side * 12.9
    paint.stripe(x-0.14,-63,x+0.14,75,0.006,white)
    for y in (-58, 66):
        for i in range(5):
            x = side * (2.35 + i * 2.05)
            paint.stripe(x-0.61,y,x+0.61,y+6,0.006,white)
    for y in (-33, 37):
        x = side*7.8
        paint.stripe(x-1.1,y,x+1.1,y+7,0.006,white)
    for y in range(-61,76,9):
        x = side * 13.7
        # Profiled runway fixtures, base, retaining cap, reflective lens.
        for a,b,r,s,layer,color in [
            (-0.01,0.042,0.24,0.18,paint,(0.096,0.1,0.115)),
            (0.042,0.13,0.15,0.125,paint,amber),
            (0.13,0.23,0.12,0.048,lights,white),
            (0.23,0.25,0.048,0.002,lights,white)]:
            for i in range(10):
                layer.face([(x+radius*math.cos(j*math.pi/5), y+radius*math.sin(j*math.pi/5), z)
                            for j,z,radius in ((i,a,r),(i+1,a,r),(i+1,b,s),(i,b,s))],color)
for y in range(-39,52,9):
    paint.stripe(-0.19,y,0.19,y+4.85,0.007,white)
# Directional stencil numerals read 36 facing down the course, 18 on return.
segments = [(0,5,2.5,5.55),(2,2.8,2.5,5),(2,0.5,2.5,2.8),
            (0,0,2.5,0.5),(0,0.5,0.5,2.8),(0,2.8,0.5,5),(0,2.5,2.5,3)]
for digits, origin, direction in [('36',-49,1),('18',63,-1)]:
    for j,digit in enumerate(digits):
        for k in {'3':[0,1,2,3,6], '6':[0,2,3,4,5,6], '1':[1,2], '8':range(7)}[digit]:
            l,n,r,f=segments[k]
            offset = -3.25 + j*4
            paint.stripe(direction*(l+offset),origin+direction*n,
                         direction*(r+offset),origin+direction*f,0.008,white)
road.bake("Runway", surface("Weathered pavement", 0.87))
paint.bake("Threshold", surface("Traffic paint", 0.7))
lights.bake("Edge lamps", surface("Warm lenses", 0.36, True))
bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", export_yup=True,
                           export_vertex_color="ACTIVE", export_unused_images=False)
