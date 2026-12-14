"""Build the original Ridge utility 4x4. Blender 5.3 --background --factory-startup --python this_file."""
import bpy
from pathlib import Path
from math import sin, cos, tau, pi
from mathutils import Euler, Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[2] / "public/assets/models/ridge-4x4.glb"
# Local X across the axles, nose along -Y. The exporter converts to glTF Y-up.
paint, shade, roof = 'df812a', 'a54f1d', 'eadbb6'
rubber, trim, iron, metal = '202329', '30363b', '4b5358', 'aab5b6'
glass, sky, red, white, amber = '162632', '415865', 'ff3526', 'fff1c5', 'ffac31'
mat = bpy.data.materials.new('Ridge enamel')
mat.use_nodes=True
mat.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.52
verts, faces, colors = [], [], []

def face(points, col):
    idx=len(verts)
    verts.extend(points)
    faces.append(tuple(range(idx, len(verts))))
    colors.append(tuple(int(col[i:i+2],16)/255 for i in (0,2,4))+(1,))

def bevel_rect(w,l,y,z,b=.045):
    b=min(b,w*.25,l*.25)
    a=w/2; d=l/2
    return [(x,t+y,z) for x,t in [(-a+b,-d),(a-b,-d),(a,-d+b),(a,d-b),(a-b,d),(-a+b,d),(-a,d-b),(-a,-d+b)]]

def loft(rows,col,top=None):
    face(rows[0][::-1],col)
    for lo,hi in zip(rows,rows[1:]):
        for j in range(len(lo)):
            face([lo[j-1],lo[j],hi[j],hi[j-1]],col)
    face(rows[-1], top or col)

def box(x,y,z,w,l,h,col,b=.012,rot=(0,0,0)):
    b=min(b,w*.21,l*.21,h*.25)
    origin=Vector((x,y,z))
    R=Euler(rot).to_matrix()
    rows=[]
    for dz,k in [(-h/2,b),(-h/2+b,0),(h/2-b,0),(h/2,b)]:
        rows.append([origin+R@Vector(v) for v in bevel_rect(w-2*k,l-2*k,0,dz,b)])
    loft(rows,col)

def disc(x,y,z,r,depth,col,axis=0,n=20):
    # Two caps and a ring of facets.
    def point(t,offset):
        v=[r*cos(t),r*sin(t)]
        if axis==1: v.reverse()
        v.insert(axis,offset)
        return tuple(a+b for a,b in zip((x,y,z),v))
    rows=[[point(tau*i/n,k*depth/2) for i in range(n)] for k in (-1,1)]
    loft(rows,col)

def mesh(name,pivot=(0,0,0)):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.materials.append(mat)
    attr=data.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='CORNER')
    for poly,c in zip(data.polygons,colors):
        for j in poly.loop_indices: attr.data[j].color_srgb=c
    data.update()
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    obj.location=pivot
    verts.clear(); faces.clear(); colors.clear()

# Lower chassis, sill and chamfered body belt.
box(0,0,.52,1.55,4.18,.36,rubber,.07)
loft([bevel_rect(1.75,4.26,0,.62,.12),bevel_rect(1.95,4.4,0,.84,.12),
      bevel_rect(1.92,4.36,0,1.23,.11),bevel_rect(1.85,4.29,0,1.30,.09)],paint)
box(0,-1.51,1.31,1.77,1.23,.095,paint,.042)
box(0,-1.53,1.367,1.02,1.03,.024,shade)
loft([bevel_rect(1.88,3.16,.55,1.29,.095),bevel_rect(1.67,2.59,.762,1.975,.11)],glass,trim)
box(0,.77,1.992,1.78,2.72,.11,roof,.05)
for side in (-1,1):
    # Recessed wheel openings, guard lips and door protection.
    box(side*.977,0,.654,.18,1.96,.106,trim)
    box(side*.97,0,.94,.04,4.03,.065,shade)
    for y in [-1.43,1.43]:
        for r,col,width in [(.525,rubber,.15),(.571,trim,.08)]:
            for i in range(7):
                a=(i+.5)*pi/7
                x=side*(.969 if col==rubber else 1.006)
                box(x,y+r*cos(a),.445+r*sin(a),.19,.255,width,col,.008,(a-pi/2,0,0))
    for y in [-.87,.15,1.19]:
        box(side*.972,y,1.02,.012,.022,.45,trim,.002)
    for y in [-.025,.96]:
        box(side*.993,y,1.157,.046,.202,.048,trim)
    # Window highlights, sloped pillars, mirrors, roof rails and tail lamps.
    for ya,yb,yc,yd in [(-.96,.1,.1,-.565),(.22,1.19,1.19,.22),(1.28,2.02,1.93,1.28)]:
        pts=[(side*.941,ya,1.342),(side*.941,yb,1.342),(side*.851,yc,1.90),(side*.851,yd,1.90)]
        face(pts[::side],sky)
    for y,ang in [(-.785,-.56),(.16,0),(1.245,0),(2.033,.11)]:
        box(side*.889,y,1.622,.083,.089,.79 if ang<0 else .68,paint if y<0 or y>2 else trim,.009,(ang,-side*.153,0))
    box(side*1.035,-.773,1.437,.252,.136,.135,trim,.03)
    box(side*1.05,-.698,1.435,.189,.016,.084,metal,.003)
    box(side*.712,.77,2.093,.055,2.25,.082,trim)
    box(side*.795,2.189,1.038,.225,.076,.437,trim)
    for z,col in [(.936,red),(1.075,white),(1.161,red)]:
        box(side*.795,2.238,z,.175,.046,.074,col,.008)
    box(side*.726,-2.2,1.127,.363,.055,.156,white)
    box(side*.807,-2.224,.968,.171,.044,.065,amber)
for y in [-1.43,1.43]:
    disc(0,y,.444,.086,1.86,rubber)
# Rear window, hatch frame, wiper, spoiler and contrasting roof basket.
box(0,2.114,1.613,1.53,.028,.54,sky,.005,(.105,0,0))
box(0,2.159,1.387,1.5,.05,.075,paint)
box(0,2.123,1.91,1.48,.035,.093,trim)
box(0,2.144,1.929,.58,.025,.037,red)
box(.365,2.167,1.467,.602,.026,.026,rubber,.004,(0,-.079,0))
box(0,2.119,2.013,1.73,.21,.075,trim)
for y in (-.09,.45,.99,1.53):
    box(0,y,2.164,1.56,.064,.062,iron)
for x in (-.73,.73):
    box(x,.71,2.24,.047,1.74,.103,trim)
box(-.28,.973,2.31,.75,.98,.25,'685e49',.046)
for y in [.68,1.27]:box(-.28,y,2.319,.765,.042,.257,rubber)
box(.44,.88,2.27,.496,1.165,.18,shade,.034)
# Horizontal grille, lower valance, skid plate and towing eyes.
box(0,-2.209,1.088,1.064,.055,.274,rubber)
for z in [.995,1.091,1.186]:box(0,-2.243,z,1.03,.02,.021,metal,.002)
for end in (-1,1):
    box(0,end*2.187,.665,2.023,.252,.25,trim,.06)
    box(0,end*2.279,.596,.911,.116,.127,iron)
    for side in [-1,1]:box(side*.655,end*2.308,.64,.091,.07,.096,amber)
disc(-.26,2.333,1.13,.415,.266,rubber,1,28)
disc(-.26,2.476,1.13,.253,.065,iron,1)
disc(-.26,2.518,1.13,.132,.03,trim,1)
for i in range(6):
    a=tau*i/6
    disc(-.26+.193*cos(a),2.517,1.13+.193*sin(a),.043,.022,rubber,1,8)
box(.429,2.219,.902,.399,.033,.125,roof)
mesh('Body')
# Wheels use axle-centred origins and independent steering and roll.
for y,prefix in [(-1.43,'Front'),(1.43,'Rear')]:
    for side in (-1,1):
        suffix='L' if side==-1 else 'R'
        if prefix=='Rear':
            obj=bpy.data.objects['Front'+suffix].copy()
            obj.name=prefix+suffix
            obj.location.y=y
            bpy.context.collection.objects.link(obj)
            continue
        disc(0,0,0,.439,.335,rubber,0,28)
        disc(side*.168,0,0,.349,.04,trim,0,24)
        disc(side*.193,0,0,.253,.037,metal,0,20)
        disc(side*.213,0,0,.196,.035,iron,0,18)
        disc(side*.234,0,0,.092,.038,trim,0,12)
        for i in range(6):
            a=tau*i/6
            disc(side*.236,.145*cos(a),.145*sin(a),.04,.02,rubber,0,8)
        mesh(prefix+('L' if side==-1 else 'R'),(side*.928,y,.439))
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_materials='EXPORT')
print('Ridge 4x4 exported',out.stat().st_size)
