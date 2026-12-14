"""Rebuild the Wind Pass racing livery and yard dressing in a fresh Blender process.
Uses the project's existing artwork. All additions are visual. No game data is exported.
"""
from pathlib import Path
from math import pi, sin, cos, tau
import bpy
import bmesh
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
BASE = HERE.parents[1]
OUT = BASE / 'public/assets/models'
bpy.ops.wm.read_factory_settings(use_empty=True)

def source(name):
    path = HERE / name
    exec(compile(path.read_text(encoding="utf-8"), str(path), "exec"), globals())

source("lowpoly_kit.py")
source("build_tomahawk.py")

# Enamel, graphite and reflective safety orange. Each painted area is a separate
# material on the existing highland game model. No changes to animation pivots.
for name, hue, rough, metal in [
    ('tlam_paint', 0xE5E5DB, .32, .18), ('tlam_seam', 0x535C60, .52, .36),
    ('tlam_band', 0xF35E13, .32, .18), ('tlam_booster', 0x394A52, .46, .3),
    ('tlam_metal', 0x929798, .29, .81), ('tlam_dark', 0x203440, .38, .28)
]:
    make_material(name,hue,rough,metal)
enamel=make_material('Marine enamel',0x235161,.37,.26)
orange=make_material('Vermilion enamel',0xFF620D,.34,.16)
ink=make_material('Graphite',0x243039,.52,.32)
ice=make_material('Porcelain',0xF4EEDD,.38,.15)
steel=make_material('Brushed alloy',0xA6B0AF,.31,.78)
tyre=make_material('Tyre',0x24282C,.84,0)
gold=make_material('Ochre',0xFCB12F,.4,.15)
mortar=make_material('Precast',0xADA89A,.85,0)
rubber=make_material('Flex',0x111922,.7,.04)
verts, faces, slots = [], [], []
def strip(start, end, a, b, index, lift=0):
    # Cylindrical screenprint conforming to the supplied art.
    n=max(1,round(96*(b-a)/tau))
    r=R+.003+lift
    for j in range(n+1):
        u=a+(b-a)*j/n
        for yy in [start,end]:
            verts.append((r*cos(u),yy,r*sin(u)))
        if j:
            k=len(verts)-4
            faces.append((k,k+1,k+3,k+2))
            slots.append(index)
for lo, hi, color in [(-1.81,-1.76,0),(-1.7,-1.14,1),(-1.10,-1.05,1),(-.87,-.855,2),
                        (1.12,1.17,1),(1.21,1.57,0),(1.59,1.73,0),(1.76,1.8,2)]:
    strip(lo,hi,0,tau,color)
# Twin number panels, pinstripes and a small group of registration marks.
for s in [0, pi]:
    strip(-1.12,1.14,s+.68,s+.81,1)
    strip(-1.12,1.14,s+.85,s+.885,0)
    strip(-.61,.32,s-.46,s+.48,0)
    for j in range(8):
        strip(.45+j*.042,.474+j*.042,s-.15,s+.17*(1 if j%2 else 1.65),2)
    for j in range(3):
        strip(-1.62+j*.14,-1.55+j*.14,s-.17,s+.17,3,.002)
    for digit,glyph in enumerate([('111','101','101','101','111'),('111','001','010','010','010')]):
        for row,line in enumerate(glyph):
            for col,char in enumerate(line):
                if char=='0':continue
                yy=-.14+(.037*(digit*4+col-3.5))
                u=(2-row)*.14
                if s: u,yy=-u,-.28-yy
                strip(yy-.0187,yy+.0187,s+u-.071,s+u+.071,3,.002)
mesh=bpy.data.meshes.new('Screenprint')
mesh.from_pydata(verts,[],faces)
for m in (enamel,orange,ink,ice):mesh.materials.append(m)
for face,slot in zip(mesh.polygons,slots):
    face.material_index=slot
    face.use_smooth=True
obj=bpy.data.objects.new('racing_07',mesh)
coll.objects.link(obj)
obj.parent=root
# Preserve imported mesh datablock labels relied on by the shared art tests.
for ob in coll.objects:
    if ob.type=='MESH' and ob!=obj:
        ob.data.name=ob.name+'.001'
export_tomahawk(str(BASE))

# Use the existing trailer silhouette. Translate the flat swatch groups into PBR
# finishes and round the exposed corners, without touching its hierarchy.
source('build_launcher_01.py')
surfaces=[ice,steel,ink,rubber,orange,gold,enamel,ink,gold,steel,tyre,ink,orange,enamel,ice,orange]
def bevel(obj,width):
    bevel=obj.modifiers.new('Soft edge highlights','BEVEL')
    bevel.width=width
    bevel.segments=2
    bevel.limit_method='ANGLE'
    bevel.angle_limit=.55
    bevel.harden_normals=True
    norm=obj.modifiers.new('Broad faces','WEIGHTED_NORMAL')
    norm.keep_sharp=True

for ob in list(coll.objects):
    if ob.type!='MESH': continue
    data=ob.data
    coords=data.uv_layers.active.data
    ids=[tuple(coords[p.loop_start].uv) for p in data.polygons]
    data.materials.clear()
    unique=[]
    for poly,(u,v) in zip(data.polygons,ids):
        m=surfaces[int(u*4)+4*int(v*4)]
        if m not in unique:
            unique.append(m)
            data.materials.append(m)
        poly.material_index=unique.index(m)
    data.uv_layers.remove(data.uv_layers.active)
    bevel(ob,.012)

def export_art(file,items):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in items:ob.select_set(True)
    bpy.context.view_layer.objects.active=items[0]
    bpy.ops.export_scene.gltf(filepath=str(OUT/file),export_format='GLB',use_selection=True,
        use_active_scene=True,export_apply=True,export_yup=True,export_animations=False,
        export_cameras=False,export_lights=False,export_materials='EXPORT')

# One mesh per set with shared material draws. Merge statically in Blender.
parts=[]
def add(mat):
    o=bpy.context.object
    o.data.materials.append(mat)
    parts.append(o)
    return o
def block(loc,size,mat,rounding=.012,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    o=add(mat)
    o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler.z=angle
    if rounding:bevel(o,rounding)
    return o
def disc(loc,r,h,mat,rot=(0,0,0),end=None):
    bpy.ops.mesh.primitive_cone_add(vertices=12 if r<.08 else 24,radius1=r,radius2=r if end is None else end,depth=h,location=loc,rotation=rot)
    ob=add(mat)
    for p in ob.data.polygons:p.use_smooth=len(p.vertices)==4
    if r>.07:bevel(ob,.006)
def tube(points,rad,mat):
    curve=bpy.data.curves.new('Sweep','CURVE')
    curve.dimensions='3D'
    curve.bevel_depth=rad
    curve.bevel_resolution=2
    spline=curve.splines.new('POLY')
    spline.points.add(len(points)-1)
    for p,co in zip(spline.points,points):p.co=(*co,1.)
    obj=bpy.data.objects.new('Sweep',curve)
    bpy.context.scene.collection.objects.link(obj)
    curve.materials.append(mat)
    parts.append(obj)
def join_parts(name,parent=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    ob=bpy.context.object
    ob.name=name
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    if parent:ob.parent=parent
    parts.clear()
    return ob

# Brushed edges, lug caps, deck reflectors, tool-case clasps and mudguards.
for side in (-1,1):
    for y in WHEEL_YS:
        disc((side*1.53,y,.46),.245,.045,steel,(0,pi/2,0))
        disc((side*1.56,y,.46),.19,.035,ink,(0,pi/2,0))
        disc((side*1.59,y,.46),.105,.05,steel,(0,pi/2,0))
        for i in range(6):
            a=i*tau/6
            disc((side*1.59,y+.145*cos(a),.46+.145*sin(a)),.023,.024,steel,(0,pi/2,0))
    for j in range(13):
        block((side*1.156,-2.35+j*.38,DECK_Z),(.016,.26,.068),ice if j%2 else orange,.004)
    for y in [.49,2.26]:
        block((side*1.34,y,DECK_Z+.085),(.41,.09,.04),gold,.006)
    for y in [-2.2,-1.8,-1.4,-1,-.6,-.2,.2]:
        block((side*1.08,y,DECK_Z+.077),(.035,.26,.014),steel,.003)
    for x in [.68,.98]:
        block((side*x,2.53,DECK_Z),(.24,.08,.14),rubber)
        block((side*x,2.58,DECK_Z),(.18,.04,.09),orange if x>.8 else ice,.009)
    block((side*1.32,2.37,.54),(.38,.055,.55),tyre)
    block((side*1.32,2.408,.33),(.32,.02,.061),ice)
    tube([(side*1.07,-1.88,DECK_Z+.086),(side*1.07,-1.88,DECK_Z+.29),
          (side*1.07,-1.8,DECK_Z+.37),(side*1.07,-.97,DECK_Z+.37),
          (side*1.07,-.89,DECK_Z+.29),(side*1.07,-.89,DECK_Z+.086)],.021,steel)
kit=join_parts('coachwork',root)
export_art('launcher-01.glb',list(coll.objects)+[kit])

# Cable reel, generator case, wheel stops and an amber work lamp. Imported twice
# and mirrored in layout by the game. The front of the pad stays open.
for x in (-2.55,0,2.55):
    block((x,0,.16),(2.42,.59,.32),mortar,.045)
    block((x,0,.56),(2.39,.29,.6),mortar,.045)
    for sign in (-1,1):
        block((x+sign*.8,0,.73),(.23,.298,.18),orange,.004)
        block((x+sign*.57,0,.73),(.19,.298,.18),ice,.004)
        block((x+sign*.59,0,.06),(.37,.604,.12),ink,.012)
for x in (-3.75,3.75):
    block((x,1.6,.055),(.55,.55,.11),rubber,.02)
    for i,mat in enumerate([orange,ice,orange,ice,orange]):
        disc((x,1.6,.18+i*.14),.195-.03*i,.14,mat,end=.165-.03*i)
block((-.55,1.08,.43),(1.64,.91,.82),ink,.047)
block((-.55,1.08,.47),(1.56,.94,.63),gold,.036)
for x in (-1.31,.21):
    block((x,1.08,.47),(.082,1,.73),steel,.021)
for i in range(9):
    block((-.8+i*.09,1.56,.47),(.043,.036,.34),rubber,.008)
for x in (-1.16,.06):
    tube([(x,.8,.83),(x,.8,1.),(x,1.36,1.),(x,1.36,.83)],.026,steel)
for x in (1.13,1.78):disc((x,1.14,.48),.46,.06,enamel,(0,pi/2,0))
disc((1.455,1.14,.48),.36,.62,rubber,(0,pi/2,0))
for i in range(9):
    tube([(1.18+i*.069,1.14+.37*cos(a*tau/30),.48+.37*sin(a*tau/30)) for a in range(31)],.026,orange)
tube([(1.3+2.4*sin(i*.09),2.25-1.05*cos(i*.09),.036+max(0,.76-i*.12)) for i in range(54)],.033,rubber)
for x in (-2.5,2.5):
    disc((x,0,.89),.12,.07,ink)
    disc((x,0,1.52),.035,1.27,steel)
    disc((x,0,2.14),.125,.1,ink)
    disc((x,0,2.28),.088,.18,gold)
    disc((x,0,2.38),.096,.04,ink)
yard=join_parts("yard")
export_art('range-apron.glb',[yard])
