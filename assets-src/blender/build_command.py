"""Command room. The screen planes are animated in command.js."""
import bpy
from pathlib import Path
from collections import defaultdict
bpy.ops.wm.read_factory_settings(use_empty=True)
parts=defaultdict(list)
def box(mat,x,y,z,w,h,d):
    parts[mat].append((x,-z,y,w,d,h))

for i in range(-6,6):
    for z in range(-5,8):
        box('deck',i+.5,-.051,z,.992,.1,.992)
    box('wall',i+.5,2.3,-4.7,.978,4.6,.2)
    box('wall',i+.5,4.6,1,.97,.2,12)
for s in [-1,1]:
    for z in range(-4,8):
        box('wall',s*6,2.25,z,.22,4.5,.97)
        box('steel',s*5.8,2.25,z,.23,4.5,.1)
        box('amber',s*5.65,2.4,z,.04,1.5,.05)
    for z in [-3,-.4,2.2,4.8]:
        box('steel',0,4.39,z,12,.2,.3)
        box('light',s*2.95,4.27,z,3.5,.06,.22)
    for i in range(9):
        box('steel',s*5,1.65,-4.38,.9,.3,.48)
        box('black',s*5,1.65+(i-4)*.29,-4.09,.88,.26,.1)
        for j in range(6):
            box('amber' if j==1 else 'light',s*5+.09*j-.27,1.65+(i-4)*.29,-4.03,.04,.04,.02)
    box('amber',s*.7,.005,1,.045,.01,11)
for x,w in [(0,5.3),(-3.55,1.59),(3.55,1.59)]:
    box('black',x,2.4,-4.3,w+.13,3.13,.3)
    box('light',x,.77,-4.3,w,.025,.13)
for z in [-1.35,1.65]:
    for x in [-4,-1.95,1.95,4]:
        box('steel',x,.79,z,2.03,.1,1.08)
        box('black',x,.68,z,2,.13,1)
        box('amber',x,.72,z+.51,1.95,.02,.02)
        for dx in [-.47,.47]:
            box('black',x+dx,1.23,z-.24,.92,.57,.08)
            box('steel',x+dx,.96,z-.28,.14,.28,.09)
            box('black',x+dx,.86,z-.24,.44,.04,.28)
            box('wall',x+dx*1.69,.32,z,.32,.64,.94)
        box('black',x,.865,z+.24,.73,.035,.25)
        for i in range(14):
            for j in range(5):
                box('keys',x-.32+i*.049,.89,z+.155+j*.042,.043,.018,.035)
        for i in range(6):
            box('amber' if i<2 else 'light',x+.57+i*.055,.86,z+.17,.039,.035,.055)
        box('black',x,.52,z+1,.64,.13,.57)
        box('steel',x,.28,z+1,.13,.5,.13)
        box('black',x,.07,z+1,.59,.08,.44)
        box('black',x,.94,z+1.27,.59,.84,.14)
        box('wall',x,1.43,z+1.27,.43,.16,.16)
        for s in [-1,1]:
            box('steel',x+s*.32,.63,z+1,.045,.32,.06)
            box('black',x+s*.32,.8,z+1,.08,.05,.37)
for name,color in dict(deck='192531',wall='354558',steel='657788',black='17202d',
                       light='adf8ff',amber='ff6531',keys='718291').items():
    verts=[];faces=[]
    for x,y,z,w,d,h in parts[name]:
        k=len(verts)
        verts.extend((x+i*w/2,y+j*d/2,z+l*h/2) for l in [-1,1] for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)])
        faces.extend(tuple(k+i for i in f) for f in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=[(n/255)**2.2 for n in bytes.fromhex(color)]+[1]
    mesh.materials.append(mat)
    if name in ['black','wall','steel']:
        mod=obj.modifiers.new('Trim','BEVEL')
        mod.width=.02
        mod.segments=2
out=Path(__file__).resolve().parents[1]/'broadcast/command.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_apply=True)
