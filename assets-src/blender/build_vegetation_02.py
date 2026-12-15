"""Highland woodland, Blender 5.3. Run via --background --factory-startup --threads 3 --python."""
import sys
from pathlib import Path
from math import pi, cos, sin
from random import Random
import bpy
import bmesh
from mathutils import Vector
import numpy as np

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
import build_vegetation_01 as common

ROOT = Path(__file__).resolve().parents[2]
folder = ROOT / "assets-src/textures/woodland"
common.TEX = str(folder)
scene = bpy.context.scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
rng = Random(501)
R = rng.uniform
Z = Vector((0,0,1))
O = Vector((0,0,0))

def axis(a):
    return Vector((cos(a),sin(a),0))

def img(file):
    return bpy.data.images.load(str(folder / file), check_existing=True)

def pbr(name,asset,diffuse=None):
    mat = common.material("veg_"+name,img(diffuse or asset+'_diff.jpg'))
    graph = mat.node_tree
    bsdf = next(n for n in graph.nodes if n.type=='BSDF_PRINCIPLED')
    nrm=graph.nodes.new("ShaderNodeNormalMap")
    nrm.inputs['Strength'].default_value = .75
    split=graph.nodes.new("ShaderNodeSeparateColor")
    for kind,target in [('nor_gl',nrm),('arm',split)]:
        tex = graph.nodes.new('ShaderNodeTexImage')
        tex.image=img(asset+'_'+kind+'.jpg')
        tex.image.colorspace_settings.name='Non-Color'
        graph.links.new(tex.outputs['Color'],target.inputs['Color'])
    graph.links.new(nrm.outputs['Normal'],bsdf.inputs['Normal'])
    graph.links.new(split.outputs['Green'],bsdf.inputs['Roughness'])
    graph.links.new(split.outputs['Blue'],bsdf.inputs['Metallic'])
    bsdf.inputs['Metallic'].default_value=0
    return mat

def cutout(name,image,alpha):
    mat=common.material('veg_'+name,image,cutout=True)
    next(n for n in mat.node_tree.nodes if n.type=='MATH').inputs[1].default_value=alpha
    return mat

class Model(common.Builder):
    def __init__(self,name,mats,h):
        super().__init__(name,mats)
        self.h=h

    def vert(self,co,sway_r,sway_g=0,shade=1):
        v=super().vert(co,max(0,sway_r),sway_g)
        v[self.sway]=(min(1,max(0,sway_r)),sway_g,shade,1)
        return v

    def bend(self,p,t=0):
        return .55*(max(0,p.z)/self.h)**2

    def wood(self,points,widths,n=5,cap=False):
        self.tube(points,widths,n,0,self.bend,tile_m=max(.32,min(2.35,max(widths)*7)))
        if cap:
            v=list(self.bm.verts)[-n-1:-1]
            self.face(v,[(.5+.41*cos(i*2*pi/n),.5+.41*sin(i*2*pi/n)) for i in range(n)],0)

    def frond(self,base,right,stem,tile,centre,droop=.15,steps=2,mat=1,flex=1):
        shade=R(.68,1)
        for i in range(steps+1):
            t=i/steps
            centreline=base + stem*t - Z*(droop*t*t)
            row=[]
            for j in range(2):
                p=centreline + right*(2*j-1)
                # Wind pins the petiole. Encoded AO avoids identical tones across a crown.
                row.append((self.vert(p,self.bend(centreline)+.09*t*flex,flex*t,shade*(.6+.4*t)),
                            ((tile%4+.012+.976*j)/4,(1-tile//4+.012+.976*t)/2)))
            if i:
                a,b,c,d=prev+[row[1],row[0]]
                self.face([v[0] for v in (a,b,c,d)],[v[1] for v in (a,b,c,d)],mat,(centre,.62))
            prev=row

def arbor(name,h,radius,bark,lean,wood_only=False):
    b=Model(name,[bark] if wood_only else [bark,crown],h)
    pts=[]
    for i in range(22):
        t=i/21
        d=axis(1.1)*lean*t**1.45 + axis(8*t)*(.035+.15*t)+axis(R(0,6.28))*.034
        pts.append(d+Z*(-.35+(h+.35)*t))
    widths=[radius*((1-i/22)**.86+.49*np.exp(-i*1.8)) for i in range(22)]
    b.wood(pts,widths,13,True)
    for i in range(7):
        d=axis(i*.9+R(-.22,.22))
        b.wood([Z*.85,d*radius*1.15+Z*.32,d*radius*2.8-Z*.11,d*radius*4-Z*.38],
               [radius*.53,radius*.56,radius*.29,.025],6)
    return b,pts

def conifer(name,h,radius,lean,skirt,w,pine):
    b,trunk=arbor(name,h,radius,conifer_bark,lean)
    for k in range(3,43):
        t=k/43
        base=trunk[int(t*21)].lerp(trunk[int(t*21)+1],(t*21)%1)
        dead=t<skirt
        a=k*2.4+R(-.3,.3)
        for i in range(rng.randint(1,2) if dead else rng.randint(2,4)):
            theta=a+i*2.12+R(-.35,.35)
            d,s=axis(theta),axis(theta+pi/2)
            u=max(0,(t-skirt)/(1-skirt))
            length=R(.24,1.24) if dead else w*(.15+.87*(1-u)**(.49 if pine else .83))*R(.73,1.2)
            rise=length*(R(.17,.55) if pine else R(-.16,.15))+.35*u
            branch=[base, base+d*(length*.45)+Z*(rise*.46-length*.12),
                    base+d*length+Z*rise+s*R(-.19,.19)]
            b.wood(branch,[.012+.019*length,.008+.01*length,.007],4 if length>2 else 3)
            if dead: continue
            n=max(2,round(length*1.65))
            for j in range(n):
                v=j/n
                root=branch[0].lerp(branch[1],2*v) if v<.5 else branch[1].lerp(branch[2],2*v-1)
                # Lateral pendulous sprays. Upper leader and pine sprays turn skyward.
                for side in (-1,1):
                    theta2=theta+side*R(.44,1.09)
                    size=(.53+.22*length)*R(.8,1.32)*(1-.38*v)
                    vector=axis(theta2)+Z*(R(.33,.97) if pine else R(-.34,.53))
                    roll=R(-1.3,1.3)
                    cross=axis(theta2+pi/2)*cos(roll)+Z*sin(roll)
                    b.frond(root,cross*(size*.49),vector.normalized()*size,
                            int(pine)+rng.choice([0,4]),root-Z*.24,size*(.09 if pine else .32))
            for j in range(3):
                size=R(.67,1.24)*(.7+.11*length)
                b.frond(branch[-1]-d*.27,(s*cos(j)+Z*sin(j))*(size*.48),
                        (d+Z*R(.12,1.13)).normalized()*size,int(pine)+rng.choice([0,4]),
                        branch[1],.12)
    for a in range(3):
        b.frond(trunk[-2],axis(a)*.36,Z*1.5,int(pine),trunk[-3],0)
    return b

def broad(name,h,radius,lean,w,start,limbs,tile,dead=False):
    birch=tile==3
    b,trunk=arbor(name,h,radius,birch_bark if birch else oak_bark,lean,dead)
    for i in range(limbs):
        k=round(start+(20-start)*i/limbs)
        anchor=trunk[k]
        a=i*2.4+R(-.4,.4)
        d=axis(a)
        length=R(.74,1.13)*w*(1-.51*(i/limbs)**2)
        rise=R(.39,.95)*min(length*1.55,h-anchor.z+.5)
        stem=[anchor]
        for j in range(1,6):
            t=j/5
            stem.append(anchor+d*(length*(t**.72))+Z*rise*(t**1.38)+axis(R(0,6.28))*.13)
        b.wood(stem,[radius*(.45-.39*j/5)*(1-.54*i/limbs) for j in range(6)],6,dead)
        for j in range(2,6):
            p=stem[j]
            side=a+(-1)**j*R(.49,1.76)
            vec=axis(side)*R(.54,1.65)+Z*R(.12,1.41)
            if dead: vec*=R(.27,1.03)
            q=p+vec
            mid=p+vec*.5+axis(R(0,6.28))*.2
            b.wood([p,mid,q],[.051,.024,.009],4,dead)
            if dead: continue
            for m in range(3):
                phi=side+m*2.24+R(-.55,.55)
                origin=q if m==0 else mid
                tip=origin+axis(phi)*R(.46,1.08)+Z*R(-.31,.81)
                b.wood([origin,tip],[.016,.004],3)
                for l in range(4):
                    angle=phi+l*1.68+R(-.44,.44)
                    size=R(1.08,1.83)*(1.12 if tile==2 else .93)
                    roll=R(-1.23,1.23)
                    cross=axis(angle+pi/2)*cos(roll)+Z*sin(roll)
                    direction=(axis(angle)+Z*R(-.37,1.63)).normalized()
                    droop=R(.53,1.12) if birch else R(.04,.56)
                    b.frond(tip.lerp(origin,R(.07,.72)),cross*(.56*size),direction*size,
                        rng.choice([2,6]) if tile==2 else tile,mid-Z*.42,droop)
    return b

def lod(ob,offset):
    # Orthographic side and overhead bakes. Fit every species to its measured geometry.
    name=ob.name+'_Far'
    extent=max(max(abs(v.co.x),abs(v.co.y)) for v in ob.data.vertices)*2+.4
    h=max(v.co.z for v in ob.data.vertices)+.64
    span=max(extent,h)
    side=common.render_standin(scene,ob,name+'_side',span,span,(384,384),samples=3)
    top=common.render_standin(scene,ob,name+'_top',extent,extent,(224,224),samples=2,overhead=True)
    b=Model(name,[cutout('side_'+name,side,.37),cutout('top_'+name,top,.4)],h)
    for j in range(3):
        d=axis(j*pi/3)
        for i in range(2):
            vs=[]
            uv=[]
            for x,y in [(i,0),(i+1,0),(i+1,1),(i,1)]:
                p=d*((x-1)*span*.5)+Z*(y*span-.30)
                vs.append(b.vert(p,.52*y))
                uv.append((x*.5,y))
            b.face(vs,uv,0,(Z*h*.39,.26))
    v=[b.vert(axis(pi/4+i*pi/2)*(extent*.7071)+Z*h*.68,.32) for i in range(4)]
    b.face(v,[(1,1),(0,1),(0,0),(1,0)],1,(Z*h*.23,.68))
    ob=b.finish(offset)
    ob.location.y=22
    return ob

conifer_bark=pbr('pine_bark','pine_bark')
oak_bark=pbr('oak_bark','jolcham_oak_bark_01')
birch_bark=pbr('birch_bark','jolcham_oak_bark_01','birch.jpg')
crown=cutout('crown',img('crown.png'),.34)
meadow=cutout('meadow',img('meadow.png'),.29)

trees=[
    conifer('Tree_Pine',18,.37,.18,.17,3.65,False),
    conifer('Tree_Pine_B',15,.28,-.65,.26,2.86,False),
    conifer('Tree_Pine_C',17,.37,1.04,.52,4.18,True),
    conifer('Tree_Pine_D',13,.28,-1.51,.4,3.44,True),
    conifer('Tree_Pine_E',8,.17,.23,.13,1.83,False),
    broad('Tree_Pine_F',12,.25,.64,1.37,7,11,2,True),
    broad('Tree_Broadleaf',11,.48,.83,3.64,5,13,2),
    broad('Tree_Broadleaf_B',9,.51,-1.22,4.2,4,11,2),
    broad('Tree_Broadleaf_C',13,.22,.98,1.68,6,15,3),
    broad('Tree_Broadleaf_D',10,.17,-.87,1.35,4,11,3),
    broad('Tree_Broadleaf_E',6,.15,.28,1.46,4,8,7),
    broad('Tree_Broadleaf_F',8,.32,-.73,2.27,6,8,2,True),
]
for i,tree in enumerate(trees):
    ob=tree.finish(i*20)
    lod(ob,i*20)

def undergrowth(name,tile,count,h):
    b=Model(name,[meadow],h)
    for i in range(count):
        a=2.4*i+R(-.39,.39)
        d=axis(a)
        fern=tile==6
        p=d*R(.01,.12 if fern else .43)-Z*.075
        hh=h*R(.62,1.22)
        if fern:
            b.frond(p,axis(a+pi/2)*.23,d*hh*.86+Z*hh,tile+i%2,O-Z,.55*hh,4,0,.37)
        else:
            b.frond(p,axis(a+R(-1.32,1.32))*R(.18,.33),d*R(.015,.08)+Z*hh,
                    tile+(i%2 if tile<4 else 0),O-Z*2,.02,2,0,.47)
    if tile<4:
        # Individual 3D foreground blades, with a local solid strip of the atlas.
        for j in range(14):
            a=R(0,2*pi)
            p=axis(a)*R(.01,.42)-Z*.034
            side=axis(a+pi/2)*R(.003,.009)
            hh=h*R(.43,.92)
            q=p+Z*hh*.61+axis(a)*hh*.08
            r=q+Z*hh*.28+axis(a)*hh*.25
            verts=[b.vert(p-side,0),b.vert(p+side,0),b.vert(q+side*.6,.17),b.vert(q-side*.6,.17),b.vert(r,.6,.23)]
            uv=(.132,.53)
            b.face(verts[:4],[uv]*4,0,(O-Z,1))
            b.face([verts[3],verts[2],verts[4]],[uv]*3,0,(O-Z,1))
    return b

def bush(name,h,n,tile):
    b=Model(name,[oak_bark,crown],h)
    tilt = axis(R(0,6.28))
    for i in range(n):
        a=i*2.4+R(-.31,.31)
        branch = R(.24,1.1)
        p=axis(a)*R(.13,1.02)+Z*h*branch+tilt*(.32*branch)
        b.wood([O-Z*.13,p],[.036,.006],4)
        for j in range(6):
            origin = p*R(.22,1)
            d=axis(a+1.2*j)
            b.frond(origin,axis(a+1.2*j+pi/2)*R(.24,.45),
                    d*R(.31,.71)+Z*R(.14,.81),tile,O,.23)
    return b

def timber(name,fallen):
    b=Model(name,[oak_bark],12)
    if fallen:
        length=R(1.9,3.8)
        line=[Vector((i*.25*length,.07*sin(i),.19+R(-.08,.08))) for i in range(5)]
        b.wood(line,[.174,.149,.131,.09,.047],10,True)
        for i in range(1,5):
            b.wood([line[i],line[i]+Vector((.3,(-1)**i*.39,R(.16,.31)))],[.06,.028],6,True)
    else:
        h=R(.39,.76)
        b.wood([-Z*.29,Z*.19,Z*h],[.44,.33,.265],14,True)
        for j in range(6):
            b.wood([Z*h*.73,axis(j)*R(.44,.8)-Z*.13],[.19,.08],6,True)
    return b

def rock(name,s):
    b=Model(name,[stone],3)
    for off,size in [(O,1),(Vector((.9,.5,0)),.55),(Vector((-.85,.5,0)),.39)]:
        res=bmesh.ops.create_icosphere(b.bm,subdivisions=3,radius=1)
        for v in res['verts']:
            r=R(.87,1.1)
            x,y,z=v.co
            v.co=Vector((1.24*x+.27*z,y,min(.72,z)*s+.41))*size*r+off
            v[b.sway]=(0,0,1,1)
    b.bm.normal_update()
    for face in b.bm.faces:
        dominant=max(range(3),key=lambda i:abs(face.normal[i]))
        for loop in face.loops:
            p=loop.vert.co
            loop[b.uv].uv=(p[(dominant+1)%3]*.55,p[(dominant+2)%3]*.55)
    return b

stone=pbr('stone','mossy_rock')
ground=[
    undergrowth('Grass_A',0,8,.51),undergrowth('Grass_B',0,9,.68),
    undergrowth('Grass_C',2,6,.55),undergrowth('Grass_D',0,6,.31),
    undergrowth('Grass_Daisy',4,4,.6),undergrowth('Grass_Buttercup',5,3,.51),
    undergrowth('Fern_A',6,8,.68),undergrowth('Fern_B',6,11,.42),
    bush('Bush_A',1.6,12,7),bush('Bush_B',.68,12,2),
    timber('Limb_A',True),timber('Limb_B',True),timber('Stump_A',False),timber('Stump_B',False),
    rock('Rock_A',1.09),rock('Rock_B',.67)]
for i,model in enumerate(ground):
    ob=model.finish(i*5)
    ob.location.y=-15

for ob in scene.objects:
    ob.hide_render=False
    ob.select_set(True)
bpy.context.view_layer.objects.active=scene.objects['Tree_Pine']
bpy.context.preferences.filepaths.save_version=0
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'assets-src/vegetation-02.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/assets/models/vegetation-02.glb'),
    export_format="GLB",use_selection=True,export_yup=True,export_cameras=False,export_lights=False,
    export_animations=False,export_normals=True,export_vertex_color="NAME",export_vertex_color_name="sway",
    export_all_vertex_colors=False,export_image_format="AUTO")
