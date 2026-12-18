"""Original exhibition-inspired exteriors, one Blender unit per metre. No interiors."""
import bpy, math, os
from math import sin, cos, pi
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
root=Path(__file__).resolve().parents[2]
def node(name,parent=None,xyz=(0,0,0),data=None):
    ob=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(ob)
    ob.parent=parent
    ob.location=xyz
    return ob
paint=bpy.data.materials.new('Enamel')
paint.use_nodes=True
bs=paint.node_tree.nodes.get('Principled BSDF')
bs.inputs['Roughness'].default_value=.43
bs.inputs['Metallic'].default_value=.26
vc=paint.node_tree.nodes.new('ShaderNodeVertexColor')
vc.layer_name='Finish'
paint.node_tree.links.new(vc.outputs[0],bs.inputs['Base Color'])
dark=0x232b30
rubber=0x14191a
edge=0x879391
ivory=0xe2dfcf
ochre=0xc18f45
steel=0x53626b
olive=0x63694d
red=0x9a452c
def xyz(x,h,s):return (x,-s,h)
class Skin:
    def __init__(self):
        self.v=[];self.f=[];self.colors=[];self.soft=[]
    def face(self,verts,c,soft=False):
        self.f.append(tuple(verts));self.colors.append(c);self.soft.append(soft)
    def hull(self,sections,c,n=36):
        # Swept elliptical stations, (forward, width radius, height radius, height, lateral).
        first=len(self.v)
        for i,line in enumerate(sections):
            z,w=line[:2];h=line[2] if len(line)>2 else w;y=line[3] if len(line)>3 else 0;x=line[4] if len(line)>4 else 0
            for j in range(n):
                a=j*2*pi/n
                self.v.append(xyz(x+w*cos(a),y+h*sin(a),z))
            if i:
                for j in range(n):
                    a=first+(i-1)*n+j;b=first+(i-1)*n+(j+1)%n
                    self.face([a,b,b+n,a+n],c[i-1] if isinstance(c,list) else c,True)
        self.face(range(first+n-1,first-1,-1),dark)
        self.face(range(len(self.v)-n,len(self.v)),c[-1] if isinstance(c,list) else c)
    def panel(self,points,vec,c):
        a=len(self.v);n=len(points)
        for s in [-.5,.5]:
            for x,h,z in points:self.v.append(xyz(x+s*vec[0],h+s*vec[1],z+s*vec[2]))
        for j in range(n):
            k=(j+1)%n
            self.face([a+j,a+k,a+n+k,a+n+j],edge if j==0 else c)
        self.face(range(a+n-1,a-1,-1),c);self.face(range(a+n,a+2*n),c)
    def emit(self,name,parent,at=(0,0,0)):
        m=bpy.data.meshes.new(name+' Skin')
        m.from_pydata(self.v,[],self.f);m.update()
        tint=m.color_attributes.new(name='Finish',type='BYTE_COLOR',domain='CORNER')
        for p,c,soft in zip(m.polygons,self.colors,self.soft):
            rgb=[((c>>k)&255)/255 for k in [16,8,0]]+[1]
            p.use_smooth=soft
            for j in p.loop_indices:tint.data[j].color_srgb=rgb
        m.materials.append(paint)
        return node(name,parent,xyz(*at),m)
def band(m,z,r,w,c):
    m.hull([(z-w/2,r),(z-w*.42,r*1.013),(z+w*.42,r*1.013),(z+w/2,r)],c)
def vehicle(name,L,D,c,profile,splits):
    parent=node(name);r=D/2
    def z(t):return L*(t-.5)
    points=[(z(t),w*r) for t,w in profile]
    begin=0
    for end,label in splits+[(len(points)-1,name+'Hull')]:
        m=Skin()
        m.hull(points[begin:end+1],c if label!='booster' else steel,48)
        lo,hi=points[begin][0],points[end][0]
        m.hull([(lo,r*.54),(lo+L*.004,r*.49),(lo+L*.008,r*.6)],dark)
        for k,t in enumerate([.044,.062,.14,.235,.31,.47,.55,.615,.73,.79,.818]):
            p=z(t)
            if lo<p<hi and t<profile[-4][0]:
                band(m,p,r,L*(.002 if k%3 else .005),[dark,edge,ochre,steel,edge][k%5])
        if begin:
            band(m,lo+L*.007,r,L*.013,dark)
        for a in [0,pi*.5,pi,1.5*pi]:
            if lo<z(.7) and hi>z(.17):
                fr=max(lo+.01*L,z(.17));to=min(hi-.01*L,z(.70))
                m.hull([(fr,r*.03,r*.03,sin(a)*r,cos(a)*r),(to,r*.03,r*.03,sin(a)*r,cos(a)*r)],edge,7)
        # Broken stencils and inspection plates follow the painted surface.
        for k in range(15):
            p=z(.55+k*.0037)
            if lo<p<hi:
                for side in (-1,1):
                    x=side*r*1.001
                    h=r*(.18 if k%4 else .32)
                    m.panel([(x,0,p),(x,h,p),(x,h,p+.0016*L),(x,0,p+.0016*L)],(r*.009,0,0),ivory if c!=ivory else dark)
        m.emit(label,parent);begin=end
    if name in ['Grad','Tomahawk']:
        span={'Grad':.149,'Tomahawk':.77}[name]
        tail=z(.065 if name!='Tomahawk' else .245)
        for i in range(4):
            a=i*pi/2;axis=(cos(a),sin(a));u,v=axis
            m=Skin()
            m.panel([(u*d,v*d,t*L) for d,t in [(r*.9,-.032),(span,-.047),(span,.005),(r,.065)]],(-v*r*.065,u*r*.065,0),steel if c==ivory else c)
            m.emit(name+'Fin'+str(i),parent,(0,0,tail))
    if name=='Tomahawk':
        for s,l in [(-1,'L'),(1,'R')]:
            m=Skin()
            m.panel([(0,0,-.16),(1.25*s,0,-.31),(1.30*s,0,-.27),(1.30*s,0,-.08),(.08*s,0,.18)],(0,.036,0),edge)
            m.emit('Wing'+l,parent,(0,.05,.13))
        m=Skin();m.hull([(-1.63,.08,.055,-.22),(-1.36,.17,.1,-.25),(-.72,.173,.128,-.26),(-.64,.157,.108,-.25)],steel,20);m.emit('IntakeLip',parent)
    return parent
vehicle('Grad',2.73,.122,0x687252,[(0,.94),(.014,1),(.77,1),(.84,.96),(.94,.56),(.99,.18),(1,.042)],[])
vehicle('Tomahawk',6.2,.53,0xbfc7c6,[(0,.69),(.028,1),(.18,1),(.205,.78),(.252,1),(.89,1),(.94,.91),(.971,.7),(.993,.4),(1,.07)],[(2,'booster')])
from runpy import run_path
run_path(str(Path(__file__).with_name('campaign_heavy.py')))['build_heavy'](Skin,node,paint)
bpy.context.preferences.filepaths.save_version=0
# Aircraft use bespoke lofted shells with canopy, nacelles and swept planforms.
for heli in [True,False]:
    parent=node('Apache' if heli else 'Falcon')
    m=Skin(); c=0x4a5040 if heli else 0x768491
    if heli:
        m.hull([(-7,.12,.16,.8),(-5,.22,.25,.51),(-2,.52,.48,.2),(-1,.78,.85,0),(1,.89,.9,0),(3,.7,.79,-.1),(5,.58,.6,-.31),(5.8,.26,.3,-.4),(6,.09,.11,-.4)],c,20)
        m.hull([(.18,.48,.35,.65),(1,.64,.65,.69),(2.1,.59,.54,.67),(3.6,.5,.44,.4),(4.85,.35,.28,.14)],0x23404a,9)
        m.panel([(0,.5,-7),(0,2.48,-7.38),(0,2.5,-6.95),(0,.39,-6)],(.14,0,0),c)
        m.hull([(5.62,.27,.26,-.43),(6.04,.22,.21,-.43)],dark,12)
        m.panel([(-.14,.7,0),(.14,.7,0),(.122,1.89,0),(-.122,1.89,0)],(0,0,.21),steel)
        rot=Skin()
        for j in range(4):
            a=j*pi/2
            rot.panel([(x*cos(a)-z*sin(a),0,x*sin(a)+z*cos(a)) for x,z in [(0,-.16),(6.98,-.21),(7.2,.09),(.21,.15)]],(0,.055,0),dark)
        rot.emit('MainRotor',parent,(0,1.9,0))
        for s in [-1,1]:
            m.hull([(-2.24,.31,.32,.21,s*.88),(-1.64,.53,.49,.24,s*.91),(.96,.45,.44,.36,s*.91),(1.18,.32,.34,.35,s*.88)],c,16)
            m.panel([(s*.63,0,-1),(s*2.8,-.2,-1.2),(s*2.8,-.2,-.38),(s*.63,0,.33)],(0,.13,0),c)
            m.panel([(s*.52,0,1.2),(s*1.3,-1.37,1.41),(s*1.2,-1.37,1.64),(s*.51,0,1.52)],(.086,0,0),steel)
            m.panel([(s*1.28,-1.45+.31*cos(i*pi/8),1.52+.31*sin(i*pi/8)) for i in range(16)],(.22,0,0),rubber)
    else:
        m.hull([(-7,.51,.54,0),(-5,.78,.77,0),(-1,1.2,.83,0),(2,.89,.71,.07),(4.7,.57,.61,.09),(6,.46,.45,0),(7.82,.035,.03,-.12)],c,24)
        m.hull([(1.38,.27,.23,.69),(2.56,.51,.53,.72),(3.67,.43,.41,.75),(4.49,.26,.28,.51)],0x323e49,16)
        m.hull([(-6.8,.53),(-7.47,.44)],dark,22)
        m.hull([(-2,.51,.45,-.53),(1.7,.69,.48,-.69),(2.03,.62,.36,-.68)],steel,18)
        m.panel([(0,0,-6.9),(0,3.39,-6.94),(0,3.45,-5.44),(0,.52,-1.7)],(.147,0,0),steel)
        for s in [-1,1]:
            for pts in [[(.5,-2.74),(4.92,-2.65),(4.95,-1.4),(1.2,2),(.6,4)],[(.4,-7.3),(2.78,-6.89),(2.75,-5.99),(.59,-3.37)]]:
                m.panel([(s*x,0,z) for x,z in pts],(0,.117,0),c)
    m.emit(parent.name+'Airframe',parent)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets-src/campaign-fleet.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/'public/assets/models/campaign-fleet.glb'),export_format='GLB',export_yup=True,export_vertex_color='ACTIVE',export_materials='EXPORT',export_animations=False)
