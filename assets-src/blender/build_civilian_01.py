"""Distance Run valleys. Blender 5.3 --background --factory-startup --python <file>."""
from math import cos, sin, tau
from pathlib import Path
from runpy import run_path
import bpy

# Keep the same metre scale, vertex palette and axis conversion as the other local art.
tools = run_path(str(Path(__file__).with_name("build_course_01.py")))
Model, oval, face_panel = (tools[k] for k in ("Model", "oval", "face_panel"))
stone, cream, chalk = "867b71", "e5d7b7", "f4eedb"
slate, tin, dark = "455665", "97acaf", "293a46"
rust, red, amber = "8b3727", "c76542", "e6a047"


def cottage(name, clay):
    m = Model(name)
    width, h = (10, 7) if clay else (8, 9)
    m.rib([(-width,-5),(width,-5),(width,h),(0,h+5),(-width,h)],-6,6,
          cream if clay else "d7caba")
    m.rib([(-width-1,h-.5),(0,h+5),(width+1,h-.5),(width+1,h+.2),
           (0,h+5.7),(-width-1,h+.2)],-7,7,red if clay else slate)
    for s in (-1,1):
        def wall(x,z,w,height,paint):
            face_panel(m,x,6.03*s,z,w,height,paint)
        wall(0,.2,width*2,1.7,stone)
        wall(0,2,2.3,4.1,rust)
        wall(0,h+1,2,1.6,dark)
        for x in (-width*.68,-width*.36,width*.36,width*.68):
            for level in (3,h-1.4):
                wall(x,level,2.1,1.95,dark)
                wall(x,level-1.08,2.5,.21,chalk)
        for k in range(1,6):
            u=k*(width+1)/6
            z=h+5.74-k*5.5/6
            m.girder((u*s,-7,z),(u*s,7,z),.16,rust if clay else dark)
    m.body(-width*.47,-3,[(h,1.6,1.7,.1,stone),(h+5.7,1.5,1.6,.1,cream),
                           (h+6,1.9,2,.1,rust),(h+6.5,1.9,2,.1,dark)])
    return m.finish()


def clock():
    m=Model("ClockTower")
    m.body(0,0,[(-5,14,14,1,stone),(3,13,13,1,cream),(26,11,11,1,stone),
                (27,13,13,1,chalk),(39,13,13,1,stone),(40,16,16,1,slate),
                (44,9,9,.8,"577875"),(59,.8,.8,.2,amber),(61,.25,.25,.06,amber)])
    for s in (-1,1):
        for axis in (0,1):
            def dial(polygon,c):
                m.paint([(6.53*s,x,z) if axis else (x,6.53*s,z) for x,z in polygon],c)
            dial([(x*4.5,33+y*4.5) for x,y in oval(20)],dark)
            def hand(x,z):
                def point(u,v):
                    return (6.62*s,u,v) if axis else (u,6.62*s,v)
                m.girder(point(0,33),point(x,z),.56,chalk)
            hand(-2,35.2)
            hand(3,34.7)
    return m.finish()


def mill():
    m=Model("GrainStore")
    for x in (-9,9):
        profile=[(-5,8,stone),(2,8,tin)]
        for z in (7,13,19,25):
            profile.extend([(z,8,slate),(z+.4,8,tin)])
        profile.extend([(26,8,cream),(27,8.5,rust),(32,1.5,red),(33,1.5,stone)])
        m.revolve(x,0,profile,16)
    m.girder((-9,0,33),(9,0,33),1.4,slate)
    return m.finish()


def turbine():
    m=Model("Turbine")
    m.revolve(0,0,[(-5,6,stone),(1,6,slate),(2,3.5,tin),(20,3,chalk),
                   (74,2,red),(77,2,chalk),(84,1.8,slate)])
    m.rib([(-3,81),(3,81),(3.5,85),(2,88),(-2,88),(-3.5,85)],-11,4,chalk)
    return m.finish()


def rotor():
    m=Model("Rotor")
    m.loft([[(u*r,f,v*r) for u,v in oval(12)] for f,r in [(-2,2.8),(2,3.5),(5,.8)]],
           [tin,chalk,red])
    for i in range(3):
        a=i*tau/3
        def section(z,offset,w,twist):
            return [(cos(a)*x-sin(a)*z,y,sin(a)*x+cos(a)*z)
                    for x,y in [(offset-w,twist),(offset,-.8),(offset+w,-twist),(offset,.8)]]
        m.loft([section(1,0,1,1),section(9,0,3,1),section(33,2,1.3,.4),
                section(37,2.6,1,.25),section(41,4,.4,.1)],[tin,chalk,red,chalk,red])
    return m.finish()


objects=[cottage("ClayHouse",True),cottage("SlateHouse",False),clock(),mill(),turbine(),rotor()]
bpy.ops.object.select_all(action='DESELECT')
for obj in objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active=objects[0]
out=Path(__file__).resolve().parents[2]/"public/assets/models/civilian-01.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True,
                          export_apply=True, export_yup=True, export_animations=False,
                          export_vertex_color='NAME', export_vertex_color_name='Livery',
                          export_all_vertex_colors=False, export_normals=True)
print("Exported",out,out.stat().st_size,"bytes")
