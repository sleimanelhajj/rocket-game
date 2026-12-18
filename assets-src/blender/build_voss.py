"""Rear-facing Voss and observation bridge for the final cut. Y up, facing -Z."""
from pathlib import Path
from math import pi, cos, sin
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
verts, faces, colors = [], [], []
def loft(hexcolor,sections,n=20):
    for j,(x,y,z,w,d) in enumerate(sections):
        k=len(verts)
        for i in range(n):
            a=(i+.5)*2*pi/n
            verts.append((x+w*cos(a),-z-d*sin(a),y))
            colors.append(hexcolor)
            if j:
                v=k+i
                u=k+(i+1)%n
                faces.append((v-n,u-n,u,v))
        if j==0: faces.append(tuple(range(k,k+n)))
    faces.append(tuple(reversed(range(k,k+n))))
def flush(name):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    a=mesh.color_attributes.new(name="Color",type="BYTE_COLOR",domain="POINT")
    for i,c in enumerate(colors): a.data[i].color_srgb=(*[v/255 for v in bytes.fromhex(c)],1)
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    verts.clear();faces.clear();colors.clear()
coat='24292d'
loft(coat,[(0,y,z,w,d) for y,z,w,d in [(.1,.07,.29,.2),(.82,.05,.215,.16),(1.1,.03,.2,.14),(1.31,.01,.255,.169),(1.49,0,.324,.168),(1.54,0,.28,.134),(1.58,0,.13,.11)]])
loft('51423a',[(0,1.51,0,.105,.09),(0,1.66,-.025,.093,.089)])
loft('12181b',[(0,1.51,.016,.151,.134),(0,1.62,.012,.137,.111)])
loft('988058',[(0,1.607,.012,.139,.115),(0,1.612,.012,.139,.115)])
for s in [-1,1]:
    loft(coat,[(s*x,y,z,w,d) for x,y,z,w,d in [(.19,.92,.13,.064,.07),(.29,1.07,.11,.096,.085),(.324,1.15,.07,.087,.088),(.298,1.29,.035,.094,.10),(.277,1.435,.012,.101,.117),(.263,1.50,0,.083,.102),(.24,1.527,0,.035,.06)]])
    loft('51463b',[(s*.23,1.508,0,.115,.069),(s*.23,1.533,0,.106,.056)])
    for i in range(3):
        loft('efbb56',[(s*(.205+i*.03),1.533,-.001,.012,.053),(s*(.205+i*.03),1.54,0,.011,.051)],8)
flush('Overcoat')
loft('a97355',[(0,y,z,w,d) for y,z,w,d in [(1.59,-.077,.061,.067),(1.635,-.056,.098,.1),(1.695,-.041,.111,.131),(1.76,-.038,.12,.131),(1.812,-.025,.108,.116),(1.85,-.019,.073,.088),(1.865,-.019,.029,.048)]])
for s in [-1,1]:
    loft('ad765a',[(s*.104,1.655,-.018,.012,.018),(s*.122,1.706,-.016,.018,.032),(s*.122,1.742,-.017,.012,.025)],10)
loft('534f4c',[(0,y,z,w,d) for y,z,w,d in [(1.646,.043,.074,.037),(1.697,.018,.105,.086),(1.757,-.023,.124,.131),(1.818,-.028,.12,.132),(1.857,-.031,.092,.104),(1.88,-.033,.063,.087),(1.89,-.043,.022,.045)]])
for i in range(-24,25):
    a=i*.058
    loft(['928b82','75706b','443f3b'][i%3],[(w*sin(a+b),y,z+d*cos(a+b),.005,.004) for y,z,w,d,b in [(1.66,.048,.064,.036,0),(1.71,.012,.113,.093,0),(1.765,-.025,.124,.134,.05),(1.82,-.029,.117,.134,.1),(1.869,-.034,.086,.099,.18),(1.89,-.043,.022,.04,.22)]],5)
flush('Voss')
for x in [-6,-2.1,2.1,6]:
    loft('19202b',[(x,.0,-1,.075,.14),(x,2.75,-1,.069,.13),(x,3.1,-1,.18,.23),(x,3.6,-1,.26,.25)],8)
for y in [0,.65,3.35]:
    loft('222b37',[(0,y,-1,12,.25),(0,y+.06,-1,12,.25)],4)
loft('14191f',[(0,-.24,2.52,12,5),(0,.0,2.52,12,5)],4)
flush('Gallery')
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[1]/'broadcast/voss-gallery.glb'),export_format='GLB',export_yup=True,export_animations=False,export_materials='NONE',export_vertex_color='ACTIVE',export_texcoords=False)
