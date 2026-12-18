"""Original street kit. Run with Blender 5.3 in background. See docs/specs/city-art.md."""
from pathlib import Path
from math import cos, sin, tau, dist
from random import Random
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
material = bpy.data.materials.new("City finishes")
material.use_nodes = True
tree = material.node_tree
paint = tree.nodes.new("ShaderNodeVertexColor")
paint.layer_name = "Finish"
shader = tree.nodes.get("Principled BSDF")
shader.inputs["Roughness"].default_value = .68
tree.links.new(paint.outputs[0], shader.inputs["Base Color"])
stone, zinc, shadow, bone, slate = "b3aea2", "748382", "303d43", "dad6c7", "526468"
glass = ["3e5865","617f8a","547381","708b92","425e6f","8b9993","425965","52707d"]
rng = Random(273)


def plan(w,d,c):
    x,y = w/2,d/2
    return [(-x+c,-y),(x-c,-y),(x,c-y),(x,y-c),(x-c,y),(c-x,y),(-x,y-c),(-x,c-y)]


def circle(n):
    return [(cos(i*tau/n),sin(i*tau/n)) for i in range(n)]


class Skin:
    def __init__(self):
        self.points = {}
        self.faces = []
        self.tints = []

    def panel(self, pts, color):
        ids = [self.points.setdefault(tuple(round(v,6) for v in p),len(self.points)) for p in pts]
        self.faces.append(ids)
        self.tints.append(color)

    def join(self,a,b,color):
        for i in range(len(a)):
            self.panel([a[i-1],a[i],b[i],b[i-1]],color)

    def sweep(self,rings,colors):
        self.panel(rings[0][::-1],colors[0])
        for a,b,color in zip(rings,rings[1:],colors):
            self.join(a,b,color)
        self.panel(rings[-1],colors[-1])

    def contour(self,x,y,levels):
        self.sweep([[(x+u,y+v,z) for u,v in plan(w,d,c)] for z,w,d,c,_ in levels],
                   [level[-1] for level in levels])

    def pipe(self,a,b,r,s,color,n=8):
        axis = (Vector(b)-Vector(a)).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        self.sweep([[Vector(p)+radius*(i*u+j*v) for i,j in circle(n)]
                    for p,radius in ((a,r),(b,s))],[color])

    def finish(self,name,width,height,depth):
        # Centre the complete outline, including projecting trim and the lamp arm.
        lo,hi = ([fn(coord) for coord in zip(*self.points)] for fn in (min,max))
        origin = [(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]]
        scale = [size/(b-a) for size,a,b in zip((width,depth,height),lo,hi)]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([[(p[i]-origin[i])*scale[i] for i in range(3)] for p in self.points],[],self.faces)
        assert not mesh.validate(verbose=True), name
        layer = mesh.color_attributes.new(name="Finish",type="BYTE_COLOR",domain="CORNER")
        for poly,tint in zip(mesh.polygons,self.tints):
            color = tuple(v/255 for v in bytes.fromhex(tint))+(1,)
            for i in poly.loop_indices:
                layer.data[i].color_srgb = color
        mesh.materials.append(material)
        mesh.update()
        obj = bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(obj)
        print(name,len(mesh.loop_triangles),"triangles")
        return obj


def elevation(m,a,b,z,h,name,wall,far):
    length = dist(a,b)
    dx,dy = ((b[i]-a[i])/length for i in range(2))
    def at(x,y,z):
        return a[0]+dx*x+dy*y,a[1]+dy*x-dx*y,z
    def frame(l,r,low,high,y):
        return [at(l,y,low),at(r,y,low),at(r,y,high),at(l,y,high)]
    flats = name=="Apartments"
    depot = name=="Depot"
    shops = name=="Shops"
    count = max(1,round(length/(6 if depot else 4 if flats or shops else 3.1)))
    if far or length<2:
        m.panel(frame(0,length,z,z+h,0),wall if length<2 else slate)
        return
    span = length/count
    for i in range(count):
        l,r = i*span,(i+1)*span
        entry = z==0 and (i==count//2 or shops or depot)
        sill = z if entry else z+h*(.32 if flats else .21)
        head = z+h*.88
        gap = span*(.19 if flats and not entry else .07)
        edge = frame(l+gap,r-gap,sill,head,0)
        inset = frame(l+gap,r-gap,sill,head,-.25)
        if not entry:
            m.panel(frame(l,r,z,sill,0),wall)
        m.panel(frame(l,r,head,z+h,0),bone if entry else wall)
        for left,right in [(l,l+gap),(r-gap,r)]:
            m.panel(frame(left,right,sill,head,0),wall)
        m.join(edge,inset,shadow)
        m.panel(inset,zinc if depot and entry else rng.choice(glass))
        mid = (l+r)/2
        if depot and entry:
            for j in range(1,9):
                m.panel(frame(l+gap,r-gap,sill+j*.1*h,sill+j*.1*h+.06,-.22),slate)
        elif name!="Tower" or entry:
            m.panel(frame(mid-.05,mid+.05,sill,head,-.21),bone if flats else shadow)
        if shops and entry:
            stripe = ["905447","476d65","bd924b"][i%3]
            for j in range(7):
                x = l+j*span/7
                u = x+span/7
                m.panel([at(x,0,head),at(x,1.1,head-.46),at(u,1.1,head-.46),at(u,0,head)],
                        stripe if j%2==0 else bone)
                m.panel(frame(x,u,head-.66,head-.46,1.1),stripe if j%2==0 else bone)
        elif flats and z>0 and i%3==1:
            m.sweep([[at(l+.2,1.25,v),at(r-.2,1.25,v),at(r-.2,0,v),at(l+.2,0,v)]
                     for v in (z+.08,z+.33,z+1.19,z+1.27)],[bone,slate,bone,bone])


def building(name,w,h,d,wall,tiers,far):
    m = Skin()
    z = 0
    for tw,td,cut,floors,top in tiers:
        base = plan(tw,td,cut)
        ring = lambda z:[(x,y,z) for x,y in base]
        if not z:
            m.panel(ring(0)[::-1],shadow)
        else:
            if previous != ring(z):
                m.join(previous,ring(z),zinc)
        rise = (top-z)/floors
        for floor in range(floors):
            if far:
                m.join(ring(z),ring(z+rise*.31),wall)
                m.join(ring(z+rise*.31),ring(z+rise),slate)
            else:
                for a,b in zip(base,base[1:]+base[:1]):
                    elevation(m,a,b,z,rise,name,wall,far)
            z += rise
        previous = ring(z)
    if name=="Depot":
        # North-light roof, four asymmetric ridges with steep clerestories.
        for i in range(4):
            y = -d/2+i*d/4
            profile = [(y,z),(y+d/4,z),(y+d*.18,h)]
            m.sweep([[(x,v,k) for v,k in profile] for x in (-w/2,w/2)],
                    [slate,"466575",zinc,stone])
            if not far:
                for j in range(1,26):
                    x = -w/2+w*j/26
                    m.pipe((x,y,z),(x,y+d*.18,h),.052,.052,stone,5)
        m.panel(previous,zinc)
    else:
        curb = [(x*.95,y*.95,z) for x,y in base]
        deck = [(x,y,z-.45) for x,y,_ in curb]
        m.join(previous,curb,bone)
        m.join(curb,deck,shadow)
        m.panel(deck,"707876")
        x,y,u,v = {"Tower":(-2,1,8,6),"Offices":(-4,3,13,4),
                   "Shops":(-6,-2,5,4),"Apartments":(-8,2,4,7)}[name]
        m.contour(x,y,[(z-.45,u,v,.75,slate),(h-.34,u,v,.75,stone),
                       (h,u-.5,v-.5,.65,zinc)])
        if not far:
            columns,rows = {"Tower":((4,7),(-3,1,5)),"Offices":((5,8,11),(-4,0,4)),
                            "Shops":((7,),(-2,2)),"Apartments":((-3,0,3,6,9),(3,))}[name]
            for x in columns:
                for y in rows:
                    m.contour(x,y,[(z-.45,2.6,3,.2,slate),(z+.48,2.6,3,.2,bone),
                                   (z+.63,2.4,2.8,.18,stone)])
                    m.pipe((x,y,z+.63),(x,y,z+.71),.94,.87,shadow,12)
                    m.pipe((x,y,z+.71),(x,y,z+.82),.31,.31,zinc)
                    for i in range(6):
                        u,v = cos(i*tau/6),sin(i*tau/6)
                        m.pipe((x+.23*u,y+.23*v,z+.74),(x+.86*u,y+.86*v,z+.74),.055,.045,zinc,4)
            for x in ((-9,-8,-7,6,7) if name=="Apartments" else (-5,-4,-3)):
                m.pipe((x,-5,z-.45),(x,-5,z+.84),.29,.27,stone)
                m.pipe((x,-5,z+.84),(x,-5,z+1),.39,.39,slate)
    return m.finish(name+("Far" if far else ""),w,h,d)



def skyscraper(far, pinnacle):
    # A cool faceted stepped tower and a bronze office slab with a split crown.
    m = Skin()
    name,w,h,d = ("Pinnacle",30,180,28) if pinnacle else ("Crown",32,124,26)
    trim,window = (("c6d7dc","36566e") if pinnacle else ("c09360","475452"))
    sections = ([(30,28,2,2),(26,26,7,17),(23,23,6,13),(18,18,5,10)]
                if pinnacle else [(32,26,1,2),(30,20,1,26)])
    z = 0
    for width,depth,cut,floors in sections:
        base = plan(width,depth,cut)
        ring = lambda z:[(x,y,z) for x,y in base]
        if z:
            m.join(previous,ring(z),stone)
        else:
            m.panel(ring(0)[::-1],shadow)
        if far:
            # Read as curtain wall between mechanical levels at distance.
            groups = max(1,floors//4)
            rise = 4*floors/groups
            for _ in range(groups):
                m.join(ring(z),ring(z+1),trim)
                m.join(ring(z+1),ring(z+rise),window)
                z += rise
        else:
            for i in range(floors):
                m.join(ring(z),ring(z+.45),trim if i%5==0 else zinc)
                m.join(ring(z+.45),ring(z+1.2),shadow)
                for j,a in enumerate(base):
                    b = base[(j+1)%len(base)]
                    panes = max(1,round(dist(a,b)/3))
                    def point(k,y):
                        return (*(x+(v-x)*k/panes for x,v in zip(a,b)),y)
                    for k in range(panes):
                        m.panel([point(k,z+1.2),point(k+1,z+1.2),
                                 point(k+1,z+4),point(k,z+4)],
                                window if (i+3*k+j)%5 else ("628598" if pinnacle else "777765"))
                z += 4
            for x,y in base:
                m.pipe((x,y,z-4*floors),(x,y,z),.32,.32,trim,6)
            if not pinnacle and floors>2:
                for y in (-depth/2,depth/2):
                    for x in range(-12,13,3):
                        m.pipe((x,y,8),(x,y,z),.22,.22,trim,4)
        previous = ring(z)
    m.panel(previous,zinc)
    if pinnacle:
        m.contour(0,0,[(z,16,16,4,trim),(z+2,16,16,4,window),
                       (h-2,10,10,3,trim),(h,10,10,3,stone)])
    else:
        for side in (-1,1):
            m.contour(side*8,0,[(z,13,17,.8,shadow),(h-2,13,17,.8,trim),
                                (h,13,17,.8,bone)])
    return m.finish(name+("Far" if far else ""),w,h,d)


def car():
    m = Skin()
    enamel = "526c81"
    m.contour(0,0,[(.17,1.64,4.04,.27,shadow),(.31,1.83,4.38,.28,enamel),
                     (.64,1.84,4.4,.25,enamel),(.79,1.79,4.22,.27,enamel),
                     (.9,1.73,3,.17,shadow)])
    m.contour(0,.24,[(.84,1.77,3.1,.19,"243d4d"),(1.38,1.49,1.82,.23,enamel),
                      (1.5,1.31,1.63,.26,enamel)])
    for s in (-1,1):
        for y in (-1.41,1.4):
            m.pipe((s*.71,y,.34),(s*.95,y,.34),.34,.34,"242527",14)
            m.pipe((s*.95,y,.34),(s*.96,y,.34),.23,.21,stone,12)
            m.pipe((s*.96,y,.34),(s*.97,y,.34),.1,.1,slate)
        m.pipe((s*.89,.29,.85),(s*.745,.29,1.39),.055,.055,enamel)
        for y,c in [(-2.18,"faf1d0"),(2.18,"be4538")]:
            m.pipe((s*.34,y,.58),(s*.7,y,.58),.1,.08,c,6)
    return m.finish("ParkedCar",1.9,1.5,4.4)


def lamp():
    m = Skin()
    for z,v,r,s in [(0,.32,.19,.18),(.32,.47,.175,.105),(.47,5.5,.1,.064)]:
        m.pipe((0,0,z),(0,0,v),r,s,slate)
    m.pipe((0,0,5.45),(0,-.26,5.77),.069,.066,slate)
    m.pipe((0,-.26,5.77),(0,-1,5.88),.066,.058,slate)
    m.contour(0,-1,[(5.72,.29,.56,.11,"fff3c2"),(5.81,.4,.72,.13,shadow),
                     (5.93,.4,.75,.12,zinc),(6,.25,.51,.1,zinc)])
    return m.finish("StreetLight",.4,6,1.5)


def walker():
    m = Skin()
    skin,denim,coat,hair = "b97c59","36475e","ac613d","332522"
    for s in (-1,1):
        heel = (s*.1,s*.19,.12)
        knee = (s*.105,s*.11-.067,.5)
        m.pipe(heel,knee,.064,.081,denim)
        m.pipe(knee,(s*.09,0,.93),.082,.105,denim)
        m.contour(s*.1,s*.19-.05,[(0,.15,.27,.04,shadow),(.06,.15,.27,.04,hair),
                                  (.147,.12,.2,.03,hair)])
        elbow = (s*.213,-s*.11+.035,1.14)
        wrist = (s*.21,-s*.185-.048,.9)
        m.pipe((s*.157,0,1.41),elbow,.096,.066,coat)
        m.pipe(elbow,wrist,.067,.05,coat)
        m.pipe(wrist,(wrist[0],wrist[1]-.032,.794),.048,.04,skin)
    m.contour(0,0,[(.83,.376,.24,.069,coat),(1.08,.32,.21,.06,coat),
                   (1.385,.415,.255,.08,coat),(1.46,.285,.186,.055,coat)])
    m.pipe((0,0,1.42),(0,-.027,1.57),.075,.068,skin)
    m.contour(0,-.046,[(1.512,.118,.153,.034,skin),(1.602,.173,.21,.048,skin),
                        (1.666,.185,.209,.052,hair),(1.72,.19,.22,.058,hair),
                        (1.75,.118,.148,.043,hair)])
    return m.finish("Pedestrian",.55,1.75,.55)


def build():
    designs = [
        ("Tower",26,72,26,"aec0c0",[(26,26,3,2,8),(22,22,3,13,57),(17,17,4,3,68)]),
        ("Offices",32,38,24,"c4baa8",[(32,24,2,6,24),(29,19,2,3,35)]),
        ("Apartments",32,23,22,"ac735c",[(32,22,.68,5,17),(29,18,.8,1,20.8)]),
        ("Shops",28,11,20,"cbb898",[(28,20,.75,1,4.6),(26,18,.8,1,9)]),
        ("Depot",38,12,28,"98a39f",[(38,28,.25,1,5.5),(38,28,.25,1,9)])]
    models = [building(*design,far) for far in (False,True) for design in designs]
    models += [skyscraper(far,p) for far in (False,True) for p in (False,True)]
    models += [car(),lamp(),walker()]
    path = ROOT/"public/assets/models/city.glb"
    bpy.ops.export_scene.gltf(filepath=str(path),export_format="GLB",export_yup=True,
        export_vertex_color="NAME",export_vertex_color_name="Finish",export_animations=False)
    print(path.stat().st_size,"bytes")
    for i,obj in enumerate(models):
        obj.location = ((i%5-2)*44,(i//5)*42,0)
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"assets-src/city.blend"),compress=True)


if __name__=="__main__":
    build()
