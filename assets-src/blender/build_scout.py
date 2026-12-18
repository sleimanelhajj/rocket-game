"""Advance scout. Author in centimetres, Y up, facing +Z. See docs/specs/scout.md."""
from pathlib import Path
from math import pi, cos, sin
from mathutils import Vector
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[2] / "public/assets/models/scout.glb"
vertices, faces, colors = [], [], []
cloth, leaf, shade = '74764f', '535c42', '404634'
strap, sand, pouch = '897b53', 'c5ad77', '716344'
rubber, steel, iron = '25261f', '45484a', '212529'
skin, shadow, lens = 'b87e56', '86543a', '263c40'


def xyz(v):
    return (v[0]/100, -v[2]/100, v[1]/100)


def part(name, origin, parent=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    attr = mesh.color_attributes.new(name="Field", type='BYTE_COLOR', domain='POINT')
    for i, color in enumerate(colors):
        attr.data[i].color_srgb = (*[n/255 for n in bytes.fromhex(color)], 1)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = xyz(origin)
    vertices.clear()
    faces.clear()
    colors.clear()
    return obj


def loft(color, rings, n=8, transform=lambda v: v, camo=False):
    """Rings from bottom to top, with separate horizontal and depth radii."""
    for j, (y, x, z, rx, rz) in enumerate(rings):
        base = len(vertices)
        for i in range(n):
            a = (i+.5)*2*pi/n
            vertices.append(xyz(transform((x+rx*cos(a), y, z+rz*sin(a)))))
            tint = (i//2 + j + round(x)) % 7
            colors.append((leaf if tint < 2 else strap if tint == 4 else color) if camo else color)
            if j:
                k, l = base+i, base+(i+1)%n
                faces.append((k-n, k, l, l-n))
        if not j:
            faces.append(tuple(range(base, base+n)))
    faces.append(tuple(reversed(range(base, base+n))))


def block(color, p, size, transform=lambda v: v):
    x,y,z = p
    w,h,d = size
    loft(color, [(y+t*h/2, x,z, w*.707107,d*.707107) for t in (-1,1)], 4, transform)


def rod(color, a, b, r, end=None, n=8):
    axis = Vector(b)-Vector(a)
    rotation = Vector((0,1,0)).rotation_difference(axis.normalized())
    loft(color, [(0,0,0,r,r),(axis.length,0,0,end or r,end or r)], n,
         lambda v: Vector(a) + rotation @ Vector(v))


def roundel(color, p, r, n=8):
    x,y,z = p
    w,h,d = r
    loft(color, [(y+h*t,x,z,w*s,d*s) for t,s in [(-1,.42),(-.45,.97),(.35,1),(1,.47)]], n)


# Pelvis and belt
loft(leaf, [(-8,0,0,15,10),(-1,0,0,19,13),(10,0,0,16,12)], 12)
loft(shade, [(3,0,0,19,14),(9,0,0,19,14)], 12)
block(strap,(0,6,14),(8,5,2))
hips = part('Hips',(0,98,0))

for s, side in [(-1,'L'), (1,'R')]:
    loft(cloth,[(-45,0,0,7.5,8),(-40,0,0,8.6,8),(-35,0,-1,8,9),(-30,0,-1,9,10),
                (-23,s,0,9.8,11),(-11,s,0,10,12),(-4,0,0,10,11),(3,0,0,8,9)], 10, camo=True)
    block(leaf,(s*9,-19,0),(5,15,14))
    block(strap,(s*9.5,-14,0),(5.5,5,15))
    thigh = part('Thigh'+side,(s*10,-1,0),hips)
    loft(leaf, [(-38,0,0,6,6),(-32,0,0,8,7),(-29,0,0,7,8),(-24,0,-1,7.5,8),
                (-15,0,-2,8,9),(-8,0,-1,7,8),(-2,0,0,8,9),(4,0,0,7,7)], 10,camo=True)
    roundel(shade,(0,-2,6),(7.5,9,4))
    roundel(strap,(0,-2,8),(6,7,3))
    rod(rubber,(0,-41,0),(0,-33,0),7)
    shin = part('Shin'+side,(0,-43,0),thigh)
    loft(rubber,[(-9,0,6,7.3,15),(-6,0,6,7.5,15),(-3,0,6,7.1,14)],10)
    loft('52412e',[(-6,0,6,7.4,14.7),(-2,0,5,7,14),(1,0,1,6.8,9),(6,0,0,6.8,7)],10)
    for y in (-2,0,2):
        block(strap,(0,y,10-y),(8,.8,1.5))
    part('Boot'+side,(0,-42,0),shin)

# Tunic, body armour, radio pack and webbing
loft(cloth,[(-4,0,0,16,12),(9,0,0,17,12),(24,0,0,21,14),(40,0,0,24,14),
            (47,0,0,23,12),(53,0,0,10,9)],12,camo=True)
loft(shade,[(4,0,0,18,15),(30,0,0,22,17),(44,0,0,21,15),(48,0,0,15,14)],10)
block(leaf,(0,28,-17),(35,40,17))
block(strap,(0,39,-25),(31,12,6))
rod(iron,(-14,42,-19),(-18,73,-19),.65,.4)
for s in (-1,1):
    rod(strap,(s*12,51,-9),(s*13,49,11),4)
    rod(strap,(s*13,49,11),(s*12,6,15),3.8)
    block(pouch,(s*18,6,2),(9,13,13))
    block(strap,(s*18,10,2),(10,5,14))
for x in (-10,0,10):
    block(pouch,(x,17,16),(9,16,7))
    block(strap,(x,22,17),(9.5,7,8))
    block(sand,(x,19,21),(2,3,1))
block(leaf,(0,39,16),(16,7,2))
block(sand,(0,39,17),(11,2,1))

# A diagonal carry, with both hands fixed to the weapon in torso space.
def gun(v):
    x,y,z = v
    return (.94*x+.34*y, 32-.34*x+.94*y, 27+z)


block(iron,(0,0,0),(28,9,6),gun)
block(steel,(0,3,0),(28,2,6.5),gun)
block(rubber,(-22,0,0),(17,5,4),gun)
block(shade,(-30,-1,0),(11,10,5),gun)
block(iron,(-35,-1,0),(2,12,6),gun)
block(steel,(23,0,0),(21,6,5),gun)
for x in range(15,34,3):
    block(iron,(x,0,0),(1.4,7,6),gun)
rod(iron,gun((33,0,0)),gun((52,0,0)),1.3)
rod(steel,gun((48,0,0)),gun((54,0,0)),2)
block(iron,(32,5,0),(2,6,2),gun)
block(iron,(-3,6,0),(8,5,4),gun)
rod(steel,gun((-10,9,0)),gun((5,9,0)),2.7)
block(iron,(6,-10,0),(8,14,5),gun)
block(steel,(7,-17,0),(8,3,5),gun)
block(iron,(-9,-9,0),(5,13,4),gun)
for s, hand in [(-1,gun((-9,-6,1))), (1,gun((22,-2,1)))]:
    shoulder=(s*22,42,1)
    elbow=(s*30,15,11)
    roundel(cloth,shoulder,(10,10,11))
    rod(leaf,shoulder,elbow,10,7)
    block(strap,(s*32,35,5),(5,9,9))
    roundel(shade,elbow,(7.5,8,8))
    rod(cloth,elbow,hand,7.7,5)
    roundel(rubber,hand,(5.8,6.1,5))
    for i in range(3):
        rod(pouch,(hand[0]-3,hand[1]-2+2*i,hand[2]+4),
            (hand[0]+3,hand[1]-2+2*i,hand[2]+4),1)
torso = part('Torso',(0,7,0),hips)

# Head, headset, wraparound goggles, chin strap and helmet rim
rod(shadow,(0,48,1),(0,62,2),7)
loft(skin,[(55,0,6,5,6),(60,0,4,8,10),(70,0,3,9.5,11),(79,0,2,8,9)],12)
for s in (-1,1):
    roundel(shade,(s*9,67,1),(3,6,5))
    rod(shade,(s*9,68,6),(s*5,56,10),1.15)
    roundel(lens,(s*4.6,68,12),(5.6,3.6,3))
    rod('809998',(s*2,69,15),(s*7,70,14),.5)
roundel(skin,(0,64,14),(1.7,2.5,2))
block(shadow,(0,60.5,14),(5,.75,1))
loft(leaf,[(70,0,2,12,15),(74,0,2,12.6,15),(80,0,2,11.2,13),
           (83,0,2,8,10),(84,0,2,4,5)],12,camo=True)
loft(shade,[(70,0,2,13,16),(72,0,2,13,16)],12)
block(strap,(0,76,16),(6,6,3))
block(shade,(0,76,18),(4,4,2))
# Pivot at the base of the neck.
vertices[:] = [(x,y,z-.51) for x,y,z in vertices]
part('Head',(0,51,0),torso)

bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True,
                          export_animations=False, export_materials='NONE',
                          export_vertex_color='ACTIVE', export_texcoords=False)
print(out, out.stat().st_size)
