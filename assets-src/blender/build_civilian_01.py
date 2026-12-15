"""Jura village modular kit, in metres. See docs/rural-assets.md for build steps."""
from math import cos, sin, tau, floor, ceil
from pathlib import Path
from random import Random
from runpy import run_path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
rng = Random(426)
bpy.ops.wm.read_factory_settings(use_empty=True)
tools = run_path(str(Path(__file__).with_name("build_course_01.py")))
Model, oval = tools["Model"], tools["oval"]
stone, cream, chalk = "867b71", "e5d7b7", "f4eedb"
slate, tin, dark = "455665", "97acaf", "293a46"
rust, red = "8b3727", "c76542"
clay, shale, limestone = "c37960", "64747f", "b4a797"
whitewash, larch, brick = "e9dfc9", "956140", "a45139"
glass = ["304452", "293b45", "506575", "364e58", "263436"]
iron, bronze, deep, trim = "4a514f", "60746b", "302c27", "d7c8b3"
# Matched to the atlas. Projected tile width and height in world metres.
surfaces = {
    clay:(0,2.2), shale:(1,5.3), limestone:(2,3.6), whitewash:(3,5.5),
    larch:(4,1.7), brick:(5,2.6), **{color:(6,6) for color in glass},
    iron:(7,100), bronze:(7,100), "ca9562":(0,3.4), "91877c":(2,3.6),
    "754f37":(4,3.2), "f6e8d3":(3,5.5), "d5bd9b":(3,5.5),
}

def pieces(poly, axis):
    """Clip each planar face at repeat seams, retaining shared material scale."""
    for cut in range(floor(min(p[axis] for p in poly))+1, ceil(max(p[axis] for p in poly))):
        low, high = [], []
        a = poly[-1]
        for b in poly:
            da, db = a[axis]-cut, b[axis]-cut
            if da*db < 0:
                c = tuple(x+(y-x)*da/(da-db) for x,y in zip(a,b))
                low.append(c)
                high.append(c)
            if db <= 0: low.append(b)
            if db >= 0: high.append(b)
            a = b
        if len(low) >= 3: yield low
        poly = high
    if len(poly) >= 3: yield poly


def unwrap(obj):
    # Split only the large photo-textured surfaces. 48 texels of wrapped border
    # around every swatch prevent atlas bleeding during flight.
    mesh = obj.data
    mesh.update()
    colors = mesh.color_attributes["Livery"].data
    verts, faces, uv, rgb = [], [], [], []
    up = Vector((0,0,1))
    for face in mesh.polygons:
        tint = tuple(colors[face.loop_start].color_srgb)
        key = bytes(round(255*t) for t in tint[:3]).hex()
        slot, metres = surfaces.get(key,(8,1000))
        n = face.normal
        if n.length < .01: continue
        u = up.cross(n).normalized() if abs(n.z)<.999 else Vector((1,0,0))
        v = n.cross(u)
        polygon = [(p.dot(u)/metres+.319,p.dot(v)/metres+.237,*p)
                   for p in (mesh.vertices[k].co for k in face.vertices)]
        for part in pieces(polygon,0):
            for region in pieces(part,1):
                ix,iy = (floor(sum(p[i] for p in region)/len(region)) for i in (0,1))
                faces.append(list(range(len(verts),len(verts)+len(region))))
                for a,b,x,y,z in region:
                    verts.append((x,y,z))
                    uv.append(((slot%3+.047+.906*(a-ix))/3,(2-slot//3+.047+.906*(b-iy))/3))
                    # Slight grime rising from footings, including the base of walls.
                    ao = .65+.35*min(1,max(0,(z+.45)/1.9))
                    rgb.append((*[c*ao for c in tint[:3]],1))
    data = bpy.data.meshes.new(obj.name+" atlas")
    data.from_pydata(verts,[],faces)
    data.materials.append(mesh.materials[0])
    layer = data.color_attributes.new(name="Livery", type='BYTE_COLOR', domain='CORNER')
    layer.data.foreach_set('color_srgb',[c for col in rgb for c in col])
    data.uv_layers.new(name='Swatches').data.foreach_set('uv',[c for point in uv for c in point])
    data.update()
    obj.data = data
    bpy.data.meshes.remove(mesh)


class House(Model):
    # Coordinates: across frontage, outwards toward street, elevation.
    def block(self,x,y,z,w,d,h,color):
        self.rib([(x-w/2,z-h/2),(x+w/2,z-h/2),(x+w/2,z+h/2),(x-w/2,z+h/2)],y-d/2,y+d/2,color)

    def transform(self, start, x, y, angle=0, z=0):
        for i in range(start,len(self.vertices)):
            a,b,c = self.vertices[i]
            self.vertices[i] = (x+a*cos(angle)+b*sin(angle),-y+b*cos(angle)-a*sin(angle),z+c)

    def roof(self,w,d,h,rise,tile,hip=0):
        # Pitched clay or slate covering over timber soffit. Short hips vary the skyline.
        a,b=w/2+.62,d/2+.71
        base=h-.71*rise/(d/2)
        peak=h+rise
        for s in (-1,1):
            def slab(points):
                self.loft([[(x,y,z+lift) for x,y,z in points] for lift in (-.07,.15)], [deep,tile])
            slab([(-a,b*s,base),(a,b*s,base),(a-hip,0,peak),(-a+hip,0,peak)])
            if hip:
                slab([(a*s,-b,base),(a*s,b,base),((a-hip)*s,0,peak)])
                for k in (-1,1):
                    self.girder((a*s,k*b,base+.15),((a-hip)*s,0,peak+.15),.19,tile)
            self.block(0,b*s,base-.045,a*2+.1,.18,.19,iron)
            if w<6: continue
            self.revolve(s*(a-.86),(b-.58)*s,[(-.75,.073,bronze),(base-.52,.073,bronze)],8)
            self.girder((s*(a-.86),(b-.58)*s,base-.52),(s*(a-.86),b*s,base),.135,iron)
            if w>6:
                for i in range(int(w/.67)+1):
                    x=-w/2+i*.67
                    self.girder((x,b*s,base-.17),(x,(b-.8)*s,h-.14),.14,"74563d")
        self.girder((-a+hip,0,peak+.17),(a-hip,0,peak+.17),.235,tile)
        if not hip:
            self.flank([(-d/2,h-.02),(d/2,h-.02),(0,peak-.02)],-w/2,w/2,larch if w>6 else whitewash)
        else:
            self.loft([[(-w/2,-d/2,h),(w/2,-d/2,h),(w/2,d/2,h),(-w/2,d/2,h)],
                       [(-a+hip,-.02,peak),(a-hip,-.02,peak),(a-hip,.02,peak),(-a+hip,.02,peak)]],[larch,larch])

    def opening(self,x,z,w,h,paint,door,shutters):
        # Recessed glass and deep four-sided stone returns. No painted windows.
        b=self.block
        b(x,-.235,z,w,.075,h,paint if door else rng.choice(glass))
        for s in (-1,1):
            b(x+s*w/2,-.065,z,.135,.31,h+.16,trim)
            b(x,-.065,z+s*h/2,w+.2,.31,.13,trim)
        b(x,.06,z-h/2,w+.4,.48,.12,"a69a86")
        if door:
            b(x,0,z+h/2+.16,w+.4,.5,.16,limestone)
            for y in range(3):
                b(x,.35+y*.31,z-h/2-.16-y*.18,w+.6,.52,.36,limestone)
            b(x+w*.34,-.14,z-.2,.11,.17,.18,"c8a263")
            for j in (-1,1): b(x,-.177,z+j*.46,w-.3,.046,.7,"493e32")
        else:
            b(x,-.149,z,.065,.09,h,cream)
            b(x,-.15,z+h*.14,w,.09,.069,cream)
            if z<3 and shutters and x>0:
                b(x,.26,z-h/2+.12,1.21,.29,.24,larch)
                for j in range(9):
                    u=x+(j-4)*.13
                    self.revolve(u,.28,[(z-h/2+.19,.11,"4e5929"),(z-h/2+.34,.16,"6a7e40"),
                                        (z-h/2+.44+.05*sin(6.5*j),.065,"c84a35")],6)
            if shutters:
                for side in (-1,1):
                    a=x+side*(w*.74+.14)
                    b(a,.057,z,w*.46,.094,h,paint)
                    for j in (-1,1):
                        b(a,.12,z+j*h*.33,w*.43,.052,.076,deep)

    def facade(self,width,depth,stories,bays,wall,paint,front=True,shop=False):
        pitch = width/bays
        start = len(self.vertices)
        for i in range(bays):
            x=-width/2+(i+.5)*pitch
            for story in range(stories):
                z=story*3.23+.65
                door=story==0 and i==bays//2 and front
                display=story==0 and shop
                w=2.38 if display and not door else 1.32
                sill=z if door else z+(.42 if display else .91)
                h=2.48 if door else 1.93 if display else 1.62
                end=z+3.23
                if sill>z: self.block(x,-.17,(sill+z)/2,pitch,.34,sill-z,wall)
                self.block(x,-.17,(end+sill+h)/2,pitch,.34,end-sill-h,wall)
                for side in (-1,1):
                    self.block(x+side*(pitch+w)/4,-.17,sill+h/2,(pitch-w)/2,.34,h,wall)
                self.opening(x,sill+h/2,w,h,paint,door,pitch>3.06 and not display)
        if shop:
            self.block(0,.15,3.36,width-.4,.4,.45,paint)
            for i in range(32):
                x=(i-15.5)*width/32
                self.flank([(0,3.75),(1.65,3.12),(1.65,2.86),(1.55,2.86),(1.55,3),(0,3.6)],
                           x-width/64,x+width/64,paint if i%2 else cream)
        self.transform(start,0,depth/2)

    def chimney(self,x,y,h):
        self.block(x,y,h-1.6,.89,.74,4,brick)
        self.block(x,y,h+.43,1,.86,.21,limestone)
        for s in (-1,1):
            self.revolve(x+s*.23,y,[(h+.49,.15,rust),(h+.94,.15,rust),(h+.98,.18,deep)],10)


def home(name,w,d,stories,bays,rise,wall,tile,paint,hip=0,shop=False,dormers=False):
    m=House(name)
    h=stories*3.23+.65
    m.block(0,0,-2.54,w+.16,d+.16,6.41,limestone)
    for j in range(4):
        start=len(m.vertices)
        if j%2==0:
            m.facade(w,d,stories,bays,wall,paint,j==0,j==0 and shop)
        else:
            m.facade(d,w,stories,3 if d>=10 else 2,wall,paint,False)
        m.transform(start,0,0,j*tau/4)
    m.roof(w,d,h,rise,tile,hip)
    m.chimney(-w*.32,-1,h+rise+.47)
    if stories>1:
        m.chimney(w*.35,.62,h+rise+.29)
    if not hip:
        for side in (-1,1):
            m.block(side*(w/2+.03),0,h+rise*.4,.18,1.24,1.56,deep)
            m.block(side*(w/2+.12),0,h+rise*.4,.06,1.03,1.32,glass[2])
            m.block(side*(w/2+.18),0,h+rise*.4,.08,.07,1.35,cream)
            m.block(side*(w/2+.18),0,h+rise*.4,.08,1.03,.07,cream)
            m.block(side*(w/2+.16),0,h+rise*.4-.76,.33,1.55,.14,trim)
    if dormers:
        for x in (-w*.21,w*.21):
            start=len(m.vertices)
            m.block(0,0,0,2.43,2.71,1.98,larch)
            m.block(0,1.38,.11,1.37,.14,1.27,glass[0])
            m.block(0,1.47,.11,.085,.07,1.3,cream)
            m.block(0,1.47,-.39,1.53,.24,.12,trim)
            roof_start=len(m.vertices)
            m.roof(2.71,2.43,.99,1.14,tile)
            m.transform(roof_start,0,0,tau/4)
            m.transform(start,x,d*.194,0,h+rise*.44)
    return m.finish()


def chapel():
    m=House("ClockTower")
    # Belfry faces down the lane. The nave extends back along the plot.
    m.block(0,-10,2,10,19,17,whitewash)
    start=len(m.vertices)
    m.roof(19,10,10.5,5,shale,2)
    m.transform(start,0,-10,tau/4)
    for side in (-1,1):
        for i in range(4):
            z=-6-i*3.8
            m.block(side*5.05,z,6,.22,1.57,5,glass[1])
            m.block(side*5.13,z,6,.17,.11,5,trim)
            m.block(side*5.14,z,6,.15,1.58,.12,trim)
            m.block(side*5.17,z-1.74,3,.9,.89,14,limestone)
    m.block(0,0,8,8,8,28,"f6e8d3")
    m.block(0,0,-1,8.43,8.43,7,limestone)
    for x in (-3.8,3.8):
        for y in (-3.8,3.8):
            m.block(x,y,10,.77,.77,24,limestone)
    for h in (9.5,15.6,21.3,22.1):
        m.block(0,0,h,8.75,8.75,.52,limestone)
    m.body(0,0,[(22.36,9.71,9.71,.21,shale),(24,6.8,6.8,.48,bronze),
                (25,6,6,.8,bronze),(27.5,4.7,4.7,1.1,bronze),
                (33,1.7,1.7,.42,bronze),(37,.38,.38,.08,deep)])
    m.revolve(0,0,[(37,.42,"cd9d5c"),(37.6,.42,deep),(39,.074,deep)])
    m.block(0,4.27,2.58,3.17,.3,4.7,"754f37")
    for axis in range(4):
        start=len(m.vertices)
        for x in (-1.17,1.17):
            m.block(x,4.04,12.61,1.52,.13,3.98,deep)
            for j in range(9):
                m.block(x,4.18,10.77+.45*j,1.52,.24,.16,"6d5c50")
        rings=[[(x*r,y,18.48+z*r) for x,z in oval(36)] for y,r in [(3.91,2.49),(4.15,2.37),(4.19,2.19)]]
        m.loft(rings,["93774a","dfc894","253439"])
        for i in range(12):
            a=i*tau/12
            m.girder((sin(a)*1.8,4.29,18.48+cos(a)*1.8),(sin(a)*2.05,4.29,18.48+cos(a)*2.05),.16,chalk)
        for s in (-1.12,1.68):
            m.girder((0,4.3,18.48),(s,4.3,19.34),.125,"e1bd76")
        m.transform(start,0,0,axis*tau/4)
    return m.finish()


def farm(name,w,d,h,tile,wall,silo=False):
    m=House(name)
    m.block(0,0,-2,w+.12,d+.12,7,limestone)
    m.block(0,0,h*.5+.73,w,d,h-1.45,wall)
    m.roof(w,d,h,h*.48,tile)
    for side in (-1,1):
        for i in range(int(w/2.5)+1):
            m.block(i*w/int(w/2.5)-w/2,side*d/2,h/2,.25,.24,h,deep)
        if name in ("Shed","Byre"):
            # Plank sliding doors face the yard. The rear elevation has glazed
            # vent lights and a single smaller personnel door.
            y=side*(d/2+.23)
            if side>0:
                m.block(0,y,3.54,5.76,.21,.17,iron)
                for k in (-1,1):
                    m.block(k*1.18,y,1.57,2.31,.21,3.65,"41554c" if name=="Shed" else "754f37")
                    for i in range(7):
                        m.block(k*(.11+i*.345),y+.12,1.58,.048,.055,3.55,deep)
                    m.block(k*1.18,y+.14,2.85,2.11,.07,.64,glass[0])
                    for i in (-1,0,1):
                        m.block(k*1.18+i*.54,y+.18,2.85,.051,.05,.65,trim)
            else:
                m.block(-2.85,y,1.18,1.33,.24,2.68,"754f37")
                for x in (-.7,1.21,3.12):
                    m.block(x,y,2.34,1.41,.18,1.25,deep)
                    m.block(x,y-.11,2.34,1.24,.09,1.11,glass[2])
                    m.block(x,y-.18,2.34,.06,.06,1.11,trim)
                    m.block(x,y-.18,2.34,1.24,.06,.06,trim)
                    m.block(x,y-.19,1.67,1.56,.37,.09,limestone)
            continue
        m.block(0,side*(d/2+.22),2.36,5.8,.26,5.72,"754f37")
        for k in (-1,1):
            x=k*1.45
            for j in (-1,1):
                m.girder((x-1.36,side*(d/2+.39),2.6+j*2.48),(x+1.36,side*(d/2+.39),2.6-j*2.48),.17,"aea18d")
            m.block(k*2.87,side*(d/2+.4),2.59,.16,.16,5.37,deep)
        m.block(0,side*(d/2+.39),5.29,7,.31,.23,iron)
    if silo:
        x=w*.5+4
        profile=[(-6,3.63,limestone),(1.3,3.63,"9e9a8c")]
        for level in range(2,14):
            profile.extend([(level,3.63,iron),(level+.1,3.63,"a89f90")])
        profile.extend([(14,3.63,bronze),(14.33,3.84,iron),(16,.67,bronze),(16.71,.67,deep)])
        m.revolve(x,0,profile,32)
        for s in (-1,1): m.block(x+s*.36,3.77,7.32,.074,.08,15,iron)
        for j in range(40): m.block(x,3.77,.55+j*.36,.77,.088,.064,iron)
    return m.finish()


def furniture():
    m=House("GardenWall")
    m.block(0,0,-.16,4,.48,2.22,limestone)
    for j in range(6):
        m.block(-5/3+j*2/3,0,1+.03*rng.random(),.65,.57,.19,rng.choice((stone,limestone,"9c907b")))
    yield m.finish()
    m=House("SplitRail")
    for j in range(2):
        m.block(-2+j*2,0,.25,.17,.16,2.2,larch)
        m.block(0,.107,.57+j*.48,4,.09,.14,"754f37")
    yield m.finish()
    m=House("Lamp")
    m.revolve(0,0,[(-.4,.21,iron),(.72,.19,iron),(.82,.103,iron),(5.2,.092,bronze)])
    m.girder((0,0,5.1),(0,1.44,5.63),.13,iron)
    m.revolve(0,1.48,[(5.35,.12,chalk),(5.53,.39,bronze),(5.74,.13,iron)],10)
    yield m.finish()
    m=House("Utility")
    m.revolve(0,0,[(-.7,.2,"754f37"),(8,.135,larch)],9)
    m.block(0,0,7.54,.2,2.74,.19,iron)
    for y in (-1.17,0,1.17): m.revolve(0,y,[(7.5,.13,cream),(7.88,.13,iron)],8)
    yield m.finish()
    m=House("Bridge")
    # Short masonry parapets at the pasture crossing.
    m.block(0,0,-.14,4.62,7,.31,limestone)
    for x in (-2.24,2.24):
        m.block(x,0,.47,.36,7,.95,limestone)
        m.block(x,0,1,.45,7,.15,trim)
        for y in (-3.21,3.21):
            m.block(x,y,.13,.62,.62,2.26,limestone)
            m.block(x,y,1.3,.74,.74,.21,trim)
    yield m.finish()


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




objects=[
    home("ClayHouse",16,10.8,2,5,4.58,whitewash,clay,"506652",dormers=True),
    home("SlateHouse",13.5,9.4,2,4,4.6,"f6e8d3",shale,"773f32",hip=2.44),
    home("Cottage",11,8.6,1,3,4.22,limestone,shale,"45615e",dormers=True),
    home("Farmhouse",19,11.4,2,5,4.1,"d5bd9b","ca9562","564237"),
    home("Manor",17.3,11,3,5,4.89,"f6e8d3",shale,"515843",hip=4.12),
    home("Shop",13.3,9.75,2,3,4.33,whitewash,clay,"654537",shop=True),
    farm("GrainStore",18,13.42,7.14,shale,larch,True),
    farm("Barn",21,11.75,7.81,clay,"754f37"),
    farm("Shed",9.22,6.1,4.42,shale,larch),
    farm("Byre",8.57,6.38,4.24,clay,limestone),
    chapel(), turbine(), rotor(), *furniture()
]
for obj in objects:
    unwrap(obj)
    obj.select_set(True)
bpy.context.view_layer.objects.active=objects[0]
out=ROOT/"public/assets/models/civilian-01.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True,
                          export_apply=True, export_yup=True, export_animations=False,
                          export_vertex_color='NAME', export_vertex_color_name='Livery',
                          export_all_vertex_colors=False, export_normals=True)
print("Exported",out,out.stat().st_size,"bytes")
for i,obj in enumerate(objects):
    obj.location = (33*(i%5), -36*(i//5), 0)
# Keep the editable asset review scene independent of the runtime loader.
# Material preview uses the same PBR atlas and public vertex tints as Three.
material = tools["SWATCH"]
material.name = "Valley masonry, timber, roofing and glass"
nodes = material.node_tree.nodes
link = material.node_tree.links.new
bsdf = tools["shader"]
def node(kind,x,y):
    n = nodes.new(kind)
    n.location=(x,y)
    return n
def atlas(name,y):
    n=node('ShaderNodeTexImage',-920,y)
    n.image=bpy.data.images.load(str(ROOT/f"public/assets/textures/rural/village-{name}.webp"))
    if name!="color": n.image.colorspace_settings.name="Non-Color"
    n.image.pack()
    return n
bsdf.location=(0,320)
tools["paint"].location=(-630,510)
blend=node("ShaderNodeMixRGB",-300,420)
blend.blend_type='MULTIPLY'
blend.inputs[0].default_value=1
link(atlas('color',380).outputs[0],blend.inputs[1])
link(tools["paint"].outputs[0],blend.inputs[2])
link(blend.outputs[0],bsdf.inputs["Base Color"])
arm=node("ShaderNodeSeparateColor",-470,40)
link(atlas('arm',40).outputs[0],arm.inputs[0])
link(arm.outputs[1],bsdf.inputs["Roughness"])
link(arm.outputs[2],bsdf.inputs["Metallic"])
normal=node("ShaderNodeNormalMap",-470,-250)
link(atlas('normal',-270).outputs[0],normal.inputs["Color"])
link(normal.outputs[0],bsdf.inputs["Normal"])
bpy.data.objects["Turbine"].location=(177,40,0)
bpy.data.objects["Rotor"].location=(177,35,84)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"assets-src/rural/Valley.blend"),compress=True)
