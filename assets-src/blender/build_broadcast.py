"""Build the original landscape, field monitors and gantry for The Last Launch Site."""
from pathlib import Path
from math import sin, cos, pi, exp
import bpy
from mathutils import noise, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
out=Path(__file__).resolve().parents[1]/'broadcast'
def mesh(name,vs,faces,tint,emission=0):
    data=bpy.data.meshes.new(name)
    data.from_pydata(vs,[],faces)
    data.update()
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*tint,1)
    shader.inputs['Roughness'].default_value=.71
    if emission:
        shader.inputs['Emission Color'].default_value=(*tint,1)
        shader.inputs['Emission Strength'].default_value=emission
    data.materials.append(m)
    return obj

# Chamfered nested extrusions form the bezel and the recessed display.
def ring(w,h,r,y):
    return [(x,y,z) for x,z in [(-w+r,-h),(w-r,-h),(w,-h+r),(w,h-r),(w-r,h),(-w+r,h),(-w,h-r),(-w,-h+r)]]
vs=[]; faces=[]
for i,(w,h,r,y) in enumerate([(9.6,5.9,.58,.7),(9.6,5.9,.58,-.15),(9.43,5.73,.46,-.31),(8.25,4.75,.17,-.31),(8.03,4.53,.06,-.12),(8,4.5,.02,0)]):
    vs+=ring(w,h,r,y)
    if i:
        k=i*8
        for a in range(8):
            b=(a+1)%8
            faces.append((k-8+a,k-8+b,k+b,k+a))
mesh('Ceramic',vs,faces,(.064,.076,.092))
film=mesh('Broadcast',[(-8,0,-4.5),(8,0,-4.5),(8,0,4.5),(-8,0,4.5)],[(0,1,2,3)],(1,1,1))
uv=film.data.uv_layers.new()
for i,p in enumerate(((0,0),(1,0),(1,1),(0,1))):uv.data[i].uv=p
vs=[];faces=[]
for side in (-1,1):
    for row in range(24):
        z=.355*(row-11.5)
        vs.extend([(x+side*8.87,y,z+h) for x,y,h in ring(.34,.065,.04,-.325)])
        faces.append(tuple(range(len(vs)-8,len(vs))))
mesh('Vent',vs,faces,(.003,.005,.008))
vs=[];faces=[]
for i in range(11):
    vs.extend([(x-7.9+i*.34,y,z-5.17) for x,y,z in ring(.12,.04,.01,-.325)])
    faces.append(tuple(range(len(vs)-8,len(vs))))
mesh('Glow',vs,faces,(1,.09,.014),2.5)
# Tiled mountain horizon with a level, rocky centre.
vs=[];faces=[];N=205
for j in range(N):
    for i in range(N):
        x=(i-N//2)*6;y=(j-N//2)*6
        d=(x*x+y*y)**.5
        n=noise.fractal(Vector((x*.007,y*.007,1.26)),.8,2.,5)
        height=max(0,d-84)*(.20+.14*sin(x*.019+y*.007)+.30*n)
        vs.append((x,y,max(-1,height)-.08))
        if i*j:
            k=j*N+i
            faces.extend([(k-N-1,k-N,k),(k-N-1,k,k-1)])
mesh('Highlands',vs,faces,(.13,.145,.14))
# Airfield pavement. Fine grooves reveal the dolly movement.
vs=[];faces=[]
for row in range(-14,14):
    for col in range(-14,14):
        k=len(vs)
        vs.extend([(col*6+x,row*6+y,0) for x,y in [(0,0),(5.959,0),(5.959,5.959),(0,5.959)]])
        faces.append((k,k+1,k+2,k+3))
mesh('Hardstand',vs,faces,(.19,.21,.214))
vs=[];faces=[]
for row in range(-14,14):
    for x in [-24,-9,9,24]:
        k=len(vs)
        vs.extend([(x+a,row*6+y,.015) for a,y in [(0,0),(.18,0),(.18,4),(0,4)]])
        faces.append((k,k+1,k+2,k+3))
mesh('Striping',vs,faces,(.87,.55,.16))
bpy.ops.export_scene.gltf(filepath=str(out/'set.glb'),export_format='GLB',export_yup=True)
