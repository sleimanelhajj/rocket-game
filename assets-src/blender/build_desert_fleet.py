"""Desert Front display models. Blender 5.3 --background --factory-startup --python."""
from math import sin, cos, tau, radians, hypot
from pathlib import Path
from random import Random
from runpy import run_path

import bpy
from mathutils import Vector

kit = run_path(str(Path(__file__).with_name("build_course_01.py")))
OUT = Path(__file__).resolve().parents[2] / "public/assets/models/desert-fleet.glb"
PAIR = (-1,1)
RNG = Random(4313)
CARBON, EDGE, RUBBER, VOID = '282931','40424a','19191c','0b0d11'
CHROME, STEEL, GUN, BRASS = 'd9d9cd','919798','565c64','b27b43'
COPPER, CLAY, RED, HONEY = 'cb6936','be4f2b','9c3223','eca337'
SLATE, LEAD, ASH, MIST = '687078','858b8e','a7adb1','c2c6c6'
GLASS, BLUE, GLINT = '102232','286d85','93d4db'
WHITE, DUST, BONE, SAND = 'e6e4d8','aaa799','ccc7b4','b9b29f'
BASE = kit["SWATCH"]
BASE.name = 'Desert | satin polyurethane'


def finish(name, metal, roughness):
    mat = BASE.copy()
    mat.name = name
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = roughness
    return mat


METAL = finish('Desert | brushed hardware',.59,.33)
OPTIC = finish('Desert | optical coating',.19,.105)
TREAD = finish('Fleet | vulcanised rubber',0,.89)
WEAVE = finish('Fleet | carbon laminate',.13,.39)
ENAMEL = finish('Fleet | baked enamel',.08,.45)
BASE.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value = .57


class Surface(kit['Model']):
    def loop(self, points):
        return super().loop((x,-y,z) for x,y,z in points)

    def finish(self, scale=(1,1,1)):
        # Bake the sculpting coordinates into vertices so animation pivots stay metric.
        self.vertices = [(x*scale[0],y*scale[1],z*scale[2]) for x,y,z in self.vertices]
        obj = super().finish()
        mesh = obj.data
        for mat in (METAL,OPTIC,TREAD,WEAVE,ENAMEL):
            mesh.materials.append(mat)
        for f,tint in zip(mesh.polygons,self.colours):
            if tint in (GLASS,GLINT,BLUE):
                f.material_index = 2
            elif tint in (CHROME,STEEL,GUN,BRASS,COPPER):
                f.material_index = 1
            elif tint in (RUBBER,VOID):
                f.material_index = 3
            elif tint in (CARBON,EDGE):
                f.material_index = 4
            elif tint in (RED,CLAY,HONEY,WHITE):
                f.material_index = 5
        mesh.set_sharp_from_angle(angle=radians(38))
        mesh.shade_smooth()
        return obj

    def hull(self, sections, x=0, n=28):
        self.loft([[(x+w*u,y,z+h*v) for u,v in kit['oval'](n)]
                   for y,z,w,h,_ in sections], [s[-1] for s in sections])

    def tube(self, path, r, paint, sides=8):
        loops = []
        u = None
        points = list(map(Vector,path))
        for i,p in enumerate(points):
            a = (points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
            u = (a.orthogonal() if u is None else u-a*u.dot(a)).normalized()
            v = a.cross(u)
            loops.append([p+r*(x*u+y*v) for x,y in kit['oval'](sides)])
        self.loft(loops,[paint]*len(path))

    def bolt(self,x,y,z,r):
        self.revolve(x,y,[(z,r,GUN),(z+r*.24,r,STEEL),(z+r*.4,r*.79,STEEL),
                          (z+r*.4,r*.46,VOID),(z+r*.27,r*.40,VOID)],6)

    def lens(self,x,y,z,r):
        rows = [(-.49,.95,EDGE),(-.3,1,STEEL),(-.23,1,RUBBER),(-.17,.97,VOID),
                (-.12,1,CARBON),(0,1,STEEL),(.03,.93,VOID),(.03,.77,EDGE),
                (-.05,.70,BLUE),(-.03,.62,GLASS),(.09,.47,GLASS),(.155,.22,GLASS)]
        self.hull([(y+d*r,z,w*r,w*r,c) for d,w,c in rows],x,32)
        self.hull([(y+.105*r,z+.28*r,.082*r,.055*r,GLINT),
                   (y+.119*r,z+.28*r,.079*r,.05*r,GLINT)],x-.19*r,10)

    def wing(self, side, stations, colours):
        # Coordinates follow the curved skin around the leading edge.
        profile = [(0,0),(.016,.35),(.05,.62),(.12,.84),(.23,.97),(.32,1),
                   (.48,.91),(.63,.71),(.74,.53),(.744,.51),(.75,.515),(.84,.37),
                   (.982,.093),(1,.03),(1,-.055),(.75,-.225),(.744,-.218),
                   (.74,-.23),(.43,-.38),(.25,-.41),(.09,-.33),(.015,-.16)]
        loops = [self.loop([(side*x,y-u*d,z+v*h) for u,v in profile]) for x,y,z,d,h in stations]
        self.face(loops[0],colours[1])
        self.face(loops[-1],colours[1])
        for j,(a,b) in enumerate(zip(loops,loops[1:])):
            seam = stations[j+1][0]-stations[j][0] < .009
            for i in range(len(a)):
                c = colours[2] if seam or i in (9,10,16,17) else colours[1] if i in (0,1,12,13,14,15) else colours[0]
                self.face([a[i-1],a[i],b[i],b[i-1]],c)
                if i in (4,5,6,7,8,12,19) and not seam:
                    self.wear([a[i-1],a[i],b[i],b[i-1]],colours[3],i==5)

    def wear(self,ids,c,rivets):
        a,b,d,e = (Vector(self.vertices[i]) for i in ids)
        normal = (e-a).cross(b-a).normalized()
        normal *= .0008 if (normal.z>0)==(a.z>=0) else -.0008
        def mark(x,y,w,h,paint):
            points = [a.lerp(e,u).lerp(b.lerp(d,u),v)+normal for u,v in
                      ((x,y),(x+w,y+.028),(x+w*.8,y+h),(x,y+h*.7))]
            self.face(self.loop([(p.x,p.y,p.z) for p in points]),paint)
        for _ in range(6):
            mark(RNG.random()*.92,RNG.random()*.78,RNG.uniform(.006,.055),RNG.uniform(.028,.1),c)
        if rivets:
            for i in range(10):
                mark(.04+i*.095,.26,.009,.073,SLATE)


def prop(parent,hub,r,blades,angle,name):
    m = Surface(name)
    for k in range(blades):
        a = angle+k*tau/blades
        loops = []
        for span,w,sweep,twist in ((.036,.04,0,.035),(.21,.071,.01,.038),(.46,.085,.023,.03),
                                  (.72,.068,.007,.019),(.89,.055,-.026,.012),(.925,.051,-.04,.01),
                                  (.982,.04,-.074,.006),(1,.021,-.093,.005)):
            ring = []
            for u,v in kit['oval'](10):
                y = sweep+u*w
                p,q,h = (r*t for t in (span*cos(a)-y*sin(a),span*sin(a)+y*cos(a),u*twist+v*.008))
                if name.startswith('Rotor'):
                    p,q = p/1.0065,q/1.0065
                ring.append((p,q,h) if name.startswith('Rotor') else (p,h,q))
            loops.append(ring)
        m.loft(loops,[EDGE,CARBON,CARBON,CARBON,HONEY,CARBON,EDGE,RUBBER])
    obj = m.finish()
    obj.parent = parent
    obj.location = hub


def motor(m,x,y):
    m.revolve(x,y,[(-.091,.09,EDGE),(-.063,.136,CARBON),(-.029,.139,GUN),(.022,.127,VOID),
                   (.044,.131,COPPER),(.116,.131,VOID),(.118,.148,EDGE),(.135,.15,CARBON),
                   (.184,.149,GUN),(.203,.145,CARBON),(.221,.092,STEEL),(.239,.057,EDGE),
                   (.274,.054,GUN),(.291,.043,STEEL)],24)
    for u,v in kit['oval'](12):
        m.girder((x+.128*u,y+.128*v,.036),(x+.131*u,y+.131*v,.122),.025,RUBBER)
        m.tube([(x+.079*u,y+.079*v,.216),(x+.135*u,y+.135*v,.203)],.009,VOID,5)
    m.bolt(x,y,.29,.041)


def fpv():
    m = Surface('FPV')
    unit = .1125/hypot(1.004,.94)
    hubs = []
    for s in PAIR:
        for t in PAIR:
            x,y = 1.004*s,.94*t
            hubs.append((x*unit,y*unit,.255*unit))
            m.loft([[(s*d-v*s,t*d*.94+v*t,z) for v,z in
                     [(-w,-.075),(w,-.075),(w,-.012),(w*.87,.005),(-w*.87,.005),(-w,-.012)]]
                    for d,w in ((.09,.122),(.35,.076),(.76,.052),(.93,.081),(1.03,.096))],
                   [EDGE,CARBON,EDGE,CARBON,CARBON])
            for i in (-1,0,1):
                m.tube([(s*d+i*.025,t*d*.94-i*.025,z) for d,z in
                        ((.17,.085),(.34,.025),(.68,.022),(.85,.03),(.94,.055))],.014,RUBBER)
            for d in (.42,.75):
                m.girder((s*(d-.064),t*(d*.94+.064),.034),(s*(d+.064),t*(d*.94-.064),.034),.038,GUN)
            motor(m,x,y)
    frame(m)
    # Swept carbon legs, rubber runners, clamp bands and boot caps.
    floor = -.055/unit
    for s in PAIR:
        x = .426*s
        for t in PAIR:
            m.tube([(.184*s,.39*t,-.082),(.24*s,.39*t,-.231),
                    (.402*s,.45*t,floor+.103),(x,.46*t,floor+.052)],.033,CARBON,12)
            m.tube([(x,.405*t,floor+.044),(x,.499*t,floor+.044)],.044,CLAY,12)
            m.tube([(x,.64*t,floor+.09),(x,.692*t,floor+.147)],.042,RUBBER,12)
            for j in range(4):
                y = (.19+.046*j)*t
                m.tube([(x,y,floor+.04),(x,y+.022*t,floor+.04)],.04,RUBBER,12)
        m.tube([(x,y,floor+h) for y,h in ((-.67,.12),(-.59,.039),(-.52,.034),
                (.52,.034),(.59,.039),(.67,.12))],.034,EDGE,12)
        # Raised wraparound lens surrounds and contrasting safety guards.
        m.tube([(.202*s,.61,-.076),(.223*s,.772,-.056),(.214*s,.828,.115),
                (.203*s,.712,.257)],.029,CLAY,10)
        for t in PAIR:
            x,y = 1.004*s,.94*t
            m.tube([(x+s*.178*cos(a),y+t*.178*sin(a),-.036)
                    for a in (-.61,-.3,0,.3,.62,.93,1.24,1.57,1.88,2.19)],.026,CLAY,10)
            for a in (0,1.57):
                m.girder((x,y,-.04),(x+s*.178*cos(a),y+t*.178*sin(a),-.04),.044,EDGE)
    obj = m.finish((unit,)*3)
    for i,p in enumerate(hubs):
        prop(obj,p,.0635,3,i*.63,'Rotor'+str(i))


def frame(m):
    for z in (-.103,.235):
        m.body(0,0,[(z,.56,1.43,.113,CARBON),(z+.028,.56,1.43,.113,GUN),(z+.033,.547,1.41,.11,EDGE)])
    for s in PAIR:
        for y in (-.594,-.27,.28,.575):
            x=.219*s
            m.revolve(x,y,[(-.08,.037,GUN),(.01,.034,CLAY),(.205,.031,GUN),(.236,.036,CARBON)],10)
            m.bolt(x,y,.268,.033)
        m.flank([(.45,-.076),(.72,-.08),(.806,.121),(.69,.265),(.49,.238)],.175*s,.205*s,EDGE)
        m.tube([(.182*s,-.57,.064),(.164*s,-.74,.158),(.224*s,-1.15,.231)],.016,RUBBER)
        m.tube([(.178*s,-.84,.176),(.244*s,-1.21,.218)],.028,EDGE)

        for j in range(8):
            m.girder((.219*s,-.21+j*.061,.097),(.219*s,-.21+j*.061,.128),.032,STEEL)
    for j in range(3):
        m.body(0,-.04,[(j*.061,.44,.59,.02,CARBON),(j*.061+.026,.44,.59,.02,'364643')])
    m.hull([(.47,.092,.14,.14,VOID),(.68,.098,.164,.157,CARBON),(.731,.098,.14,.14,VOID)],n=12)
    m.lens(0,.806,.102,.143)
    m.body(0,-.081,[(.268,.36,.88,.05,EDGE),(.303,.412,.93,.055,'424448'),
                      (.531,.412,.93,.055,CARBON),(.57,.362,.89,.038,GUN)])
    for y in (-.366,.196):
        m.body(0,y,[(.239,.46,.123,.02,RUBBER),(.563,.46,.123,.02,CARBON),(.594,.41,.123,.015,EDGE)])
        for i in range(9):
            m.stripe(-.18+i*.045,y,.009,.11,.595,CARBON)
    for i in range(7):
        m.stripe(-.153+i*.048,-.08,.024,.206,.571,CLAY if i<2 else CARBON)
    m.stripe(0,.093,.299,.054,.5715,WHITE)
    for j in range(29):
        m.stripe(-.14+j*.01,.093,.003+j%3*.002,.039,.572,VOID)
    for j in range(75):
        x,y=RNG.uniform(-.168,.168),RNG.uniform(-.29,.13)
        m.decal([(x,y),(x+.009,y+.006),(x+.002,y+.004)],.573,STEEL)
    for s in PAIR:
        m.tube([(.09*s,-.5,.445),(.113*s,-.73,.43),(.136*s,-.824,.284),
                (.11*s,-.795,.16),(.064*s,-.57,.09)],.032,RED if s==1 else RUBBER)

def wheel(parent,name,centre,r):
    m = Surface(name)
    # Sidewall bulge, moulding lines, grooves, bead, inset hub and axle cap.
    half = [(0,1,RUBBER),(.069,1,RUBBER),(.08,.966,VOID),(.095,.966,VOID),
            (.105,1,RUBBER),(.177,.996,RUBBER),(.184,.966,VOID),(.20,.966,VOID),
            (.21,.994,RUBBER),(.256,.979,RUBBER),(.31,.916,RUBBER),(.337,.833,RUBBER),
            (.341,.785,EDGE),(.337,.775,RUBBER),(.326,.613,RUBBER),(.303,.54,VOID),
            (.303,.518,STEEL),(.324,.5,WHITE),(.324,.451,LEAD),(.26,.423,GUN),
            (.255,.37,MIST),(.299,.23,ASH),(.34,.192,STEEL),(.354,.123,GUN)]
    bands = [(-x,w,c) for x,w,c in reversed(half[1:])] + half
    m.loft([[(x*r,u*w*r,v*w*r) for u,v in kit['oval'](40)] for x,w,_ in bands],
           [c for x,w,c in bands])
    for s in PAIR:
        for u,v in kit['oval'](8):
            m.tube([(.255*r*s,.34*r*u,.34*r*v),(.29*r*s,.34*r*u,.34*r*v)],.06*r,GUN)
            m.tube([(.29*r*s,.34*r*u,.34*r*v),(.31*r*s,.34*r*u,.34*r*v)],.035*r,CHROME,6)
    obj = m.finish()
    obj.parent = parent
    obj.location = centre


def undercarriage(parent):
    group = bpy.data.objects.new('GearReaper',None)
    bpy.context.collection.objects.link(group)
    group.parent = parent

    def hinge(mesh,pivot,centre,radius):
        pivot = Vector(pivot)
        mesh.vertices = [Vector(v)-pivot for v in mesh.vertices]
        leg = mesh.finish()
        leg.parent = group
        leg.location = pivot
        wheel(leg,leg.name.replace('Leg','Wheel'),Vector(centre)-pivot,radius)

    for s in PAIR:
        g = Surface('PortLegReaper' if s<0 else 'StarboardLegReaper')
        x = 1.54*s
        g.tube([(.236*s,-.63,-.364),(.236*s,-.45,-.364)],.096,GUN,16)
        g.tube([(.236*s,-.54,-.364),(.519*s,-.58,-.59),(1.26*s,-.72,-1.28),
                (1.38*s,-.76,-1.59),(1.38*s,-.76,-1.77)],.075,ASH,16)
        g.tube([(1.34*s,-.76,-1.77),(x,-.76,-1.77)],.06,GUN,16)
        g.tube([(.38*s,-.125,-.34),(.72*s,-.357,-.79),(.94*s,-.656,-.98)],.034,STEEL,12)
        g.tube([(.52*s,-.585,-.67),(1.28*s,-.775,-1.36),(1.32*s,-.82,-1.71)],.013,RUBBER)
        for j in range(3):
            a = .65+j*.231
            g.tube([(s*a,-.61-j*.043,-a-.03),(s*(a+.053),-.62-j*.043,-a-.08)],.084,LEAD,16)
        g.flank([(-.225,-.389),(-.28,-.611),(-.875,-.747),(-.953,-.38)],s*.421,s*.454,MIST)
        hinge(g,(.236*s,-.54,-.364),(x,-.76,-1.77),.33)

    g = Surface('NoseLegReaper')
    g.tube([(-.146,3.06,-.4),(.146,3.06,-.4)],.104,GUN,16)
    for s in PAIR:
        # Nose fork with lower pivot, trailing brace and bolt heads.
        g.tube([(0,3.06,-1.48),(.109*s,3.05,-1.626),(.109*s,2.96,-1.88)],.033,MIST,12)
        g.tube([(0,2.96,-1.88),(.143*s,2.96,-1.88)],.037,GUN,12)
        g.tube([(.044*s,3.06,-1.51),(.07*s,2.924,-1.334),(.061*s,3.06,-1.26)],.018,STEEL)
        g.flank([(2.61,-.44),(2.72,-.74),(3.27,-.71),(3.35,-.46)],s*.148,s*.167,ASH)
    g.revolve(0,3.06,[(-1.576,.058,ASH),(-1.51,.064,CHROME),(-1.25,.064,GUN),
                      (-1.22,.095,ASH),(-.94,.092,SLATE),(-.91,.105,MIST),(-.48,.118,ASH)],20)
    g.tube([(0,2.37,-.4),(0,2.76,-.966),(0,3.06,-1.095)],.044,LEAD,12)
    hinge(g,(0,3.06,-.4),(0,2.96,-1.88),.22)


def reaper():
    m = Surface('Reaper')
    m.hull([(-1.036,.018,.011,.011,EDGE),(-1.002,.018,.038,.038,GUN),(-.817,.018,.039,.039,SLATE),
            (-.812,.018,.041,.041,ASH),(-.745,.018,.064,.067,LEAD),(-.698,.017,.077,.081,ASH),
            (-.514,.011,.097,.092,MIST),(-.509,.011,.097,.092,ASH),(-.401,.005,.093,.085,ASH),
            (-.305,0,.082,.078,LEAD),(-.301,0,.082,.078,ASH),(.104,0,.087,.08,LEAD),
            (.108,0,.087,.08,ASH),(.37,.002,.096,.091,ASH),(.496,.012,.102,.107,LEAD),
            (.5,.012,.102,.107,ASH),(.627,.028,.109,.127,ASH),(.718,.036,.107,.133,MIST),
            (.778,.041,.098,.123,ASH),(.832,.043,.081,.102,ASH),(.872,.041,.053,.069,ASH),
            (.891,.036,.032,.044,LEAD),(.899,.031,.009,.012,SLATE)],n=40)
    m.hull([(-.692,.073,.05,.039,LEAD),(-.512,.088,.076,.052,ASH),
            (-.43,.09,.065,.053,SLATE),(-.429,.09,.057,.044,VOID),(-.45,.09,.046,.032,VOID)])
    m.revolve(0,.688,[(-.096,.072,LEAD),(-.061,.074,ASH),(-.03,.068,ASH)],24)
    m.hull([(.607,-.117,.01,.01,LEAD),(.62,-.117,.05,.05,ASH),(.641,-.117,.068,.068,ASH),
            (.69,-.117,.081,.081,SLATE),(.695,-.117,.081,.081,ASH),(.737,-.117,.066,.066,
            GUN),(.751,-.117,.054,.054,SLATE)],n=28)
    m.lens(-.016,.767,-.122,.031)
    m.lens(.028,.762,-.108,.014)
    for s in PAIR:
        spans = [(.049,.154,0,.322,.035),(.157,.148,.001,.311,.031),
                 (.162,.148,.001,.311,.031),(.497,.118,.009,.273,.025),(.5,.118,.009,.273,.025),
                 (.94,.074,.017,.214,.018),(.944,.074,.017,.214,.018),(1.31,.033,.025,.164,.014),
                 (1.314,.033,.025,.164,.014),(1.752,-.014,.033,.1,.01),(1.8,-.028,.034,.076,.007)]
        m.wing(s,spans,[ASH,LEAD,SLATE,MIST])
        m.wing(s,[(.024,-.548,.027,.266,.023),(.144,-.68,.165,.22,.016),
                  (.15,-.686,.172,.218,.016),(.313,-.88,.361,.14,.012),
                  (.328,-.9,.38,.13,.01)],[ASH,LEAD,SLATE,MIST])
        m.flank([(-.124,-.001),(.121,.011),(.083,-.076),(-.048,-.076)],s*.391,s*.409,LEAD)
        m.flank([(-.108,.002),(.089,.008),(.07,-.057),(-.068,-.057)],s*.694,s*.706,ASH)
        m.hull([(-.79,.028,.017,.021,VOID),(-.749,.028,.025,.027,GUN),
                (-.661,.028,.022,.019,SLATE)],.07*s,16)
        for j in range(7):
            y=-.597+j*.012
            m.tube([(.09*s,y,.031),(.098*s,y-.006,0)],.0025,EDGE,6)
        m.flank([(.177,.07),(.225,.074),(.192,.134),(.172,.135)],s*.023,s*.028,LEAD)
    m.flank([(-.608,-.047),(-.74,-.051),(-.897,-.211),(-.831,-.218)],-.009,.009,LEAD)
    width, length, height = 20.1/3.6,11/1.935,5.22
    for s in PAIR:
        # Tapered shoe at the base of the inner rack, outboard fairings and tip lamps.
        m.hull([(-.126,-.076,.003,.003,SLATE),(-.085,-.076,.015,.009,ASH),
                (.057,-.076,.015,.009,LEAD),(.104,-.076,.002,.003,ASH)],s*2.23/width,16)
        for x,y,z in ((.94,-.14,.013),(1.31,-.13,.021),(1.62,-.117,.027)):
            m.hull([(y-.032,z,.002,.002,SLATE),(y+.023,z,.009,.008,LEAD),
                    (y+.105,z,.005,.004,ASH)],s*x,12)
        m.hull([(-.092,.034,.003,.004,SLATE),(-.055,.034,.009,.009,RED if s<0 else BLUE),
                (-.031,.034,.006,.006,WHITE)],s*1.79,16)
        for j in range(9):
            y = -.255+.031*j
            m.tube([(.082*s,y,.007),(.088*s,y,.007)],.002,STEEL)
        m.tube([(.038*s,-.749,.05),(.049*s,-.663,.069),(.062*s,-.543,.082)],.003,GUN)
        m.tube([(.048*s,.53,.11),(.044*s,.568,.124),(.041*s,.612,.142)],.003,LEAD)
    m.lens(.02,.76,-.149,.011)
    m.revolve(0,-.233,[(.066,.041,SLATE),(.082,.04,ASH),(.087,.036,MIST)],24)
    m.revolve(0,-.233,[(.087,.012,RED),(.092,.012,RED),(.097,.008,WHITE)],16)
    obj = m.finish((width,length,height))
    prop(obj,(0,-.99*length,.018*height),1.49,3,.14,'PropReaper')
    undercarriage(obj)


def shahed():
    m = Surface('Shahed')
    m.hull([(-1.873,.028,.046,.046,EDGE),(-1.793,.028,.08,.08,GUN),(-1.606,.028,.108,.101,VOID),
            (-1.558,.019,.153,.141,EDGE),(-1.492,.016,.184,.16,DUST),(-1.432,.008,.194,.176,BONE),
            (-.96,.01,.228,.215,SAND),(-.948,.01,.228,.215,BONE),(-.49,.016,.235,.228,BONE),
            (.295,.018,.243,.241,DUST),(.304,.018,.243,.241,BONE),(.91,.021,.248,.251,BONE),
            (1.178,.02,.247,.248,DUST),(1.19,.02,.247,.248,BONE),(1.411,.019,.231,.232,BONE),
            (1.57,.019,.203,.203,BONE),(1.709,.019,.155,.155,SAND),(1.807,.019,.092,.092,BONE),
            (1.841,.019,.044,.044,BONE),(1.853,.019,.009,.009,DUST)],n=40)
    for s in PAIR:
        spans=[(.08,1.549,-.009,2.94,.175),(.323,1.19,-.008,2.596,.145),
               (.329,1.182,-.008,2.588,.145),(.716,.619,-.005,2.055,.121),
               (.722,.61,-.005,2.046,.121),(1.021,.177,-.002,1.621,.097),
               (1.028,.167,-.002,1.611,.097),(1.371,-.333,0,1.157,.078),
               (1.377,-.342,0,1.148,.078),(1.779,-.914,.001,.61,.046)]
        m.wing(s,spans,[BONE,SAND,LEAD,WHITE])
        # Closed, wrapped fairing along the delta's outer edge.
        m.loft([[(s*(1.769+u*w),lead-v*d,z) for u,v in
                ((0,0),(.83,.055),(1,.26),(.44,.94),(0,1),(-.44,.94),(-1,.26),(-.83,.055))]
                for z,lead,d,w in ((-.31,-1.142,.41,.009),(-.28,-1.076,.452,.014),
                                  (-.048,-.878,.659,.022),(.048,-.872,.658,.023),
                                  (.375,-1.16,.393,.014),(.383,-1.167,.386,.014),
                                  (.47,-1.27,.302,.009))],[SAND,BONE,DUST,BONE,LEAD,BONE,SAND])
        for j in range(2):
            y=-1.691+j*.122
            m.tube([(.082*s,y,.021),(.21*s,y,.045),(.23*s,y,.082)],.049,GUN,12)
            for i in range(7):
                m.tube([((.116+i*.015)*s,y,.028),((.124+i*.015)*s,y,.03)],.061,EDGE,12)
        m.tube([(.183*s,-1.555,-.02),(.204*s,-1.657,-.107),(.178*s,-1.813,-.099)],.025,STEEL)
        for j in range(3):
            m.flank([(-1.53,.116),(-1.41,.132),(-1.265,.211),(-1.28,.225)],s*(.049+j*.026),s*(.062+j*.026),SAND)
    for j in range(5):
        m.stripe(-.038+j*.016,-.39,.008,.087,.249,DUST)
    m.revolve(0,-.39,[(.211,.166,DUST),(.235,.159,SAND),(.248,.142,BONE)],24)
    for x,y in kit['oval'](8):
        m.bolt(x*.13,-.39+y*.13,.248,.007)
    for s in PAIR:
        # Reinforced end-plate roots, rounded hinge caps and recessed trailing seams.
        m.hull([(-1.54,.003,.005,.004,DUST),(-1.41,.008,.028,.031,BONE),
                (-1.016,.008,.031,.055,SAND),(-.89,.004,.006,.011,BONE)],s*1.744,16)
        for j in range(6):
            x = .41+j*.232
            y = -1.345-.075*x
            m.hull([(y-.04,.002,.005,.004,LEAD),(y+.012,.008,.016,.012,DUST),
                    (y+.056,.013,.014,.014,BONE),(y+.105,.016,.003,.003,SAND)],s*x,12)
        for j in range(8):
            y = -.81+j*.18
            m.tube([(s*.219,y,.079),(s*.229,y,.083)],.006,GUN)
        for j in range(5):
            y = -1.406+j*.076
            m.tube([(s*1.765,y,.094),(s*1.794,y,.094)],.007,STEEL)
    for y,z in ((.71,.254),(-.826,.214)):
        m.revolve(0,y,[(z-.033,.089,DUST),(z,.094,SAND),(z+.006,.087,BONE)],32)
        for u,v in kit['oval'](8):
            m.bolt(u*.071,y+v*.071,z+.006,.006)
    length = 3.5/3.726
    obj = m.finish((2.5/(2*1.794),length,.824))
    prop(obj,(0,-1.83*length,.028*.824),.447,2,.39,'PropShahed')


def missile():
    m = Surface('Missile')
    m.hull([(-.5,0,.032,.032,VOID),(-.492,0,.039,.039,GUN),(-.47,0,.039,.039,SAND),
            (-.445,0,.04,.04,BONE),(-.249,0,.04,.04,SLATE),(-.244,0,.04,.04,BONE),
            (.09,0,.04,.04,HONEY),(.119,0,.04,.04,BONE),(.307,0,.04,.04,LEAD),
            (.312,0,.04,.04,ASH),(.392,0,.039,.039,ASH),(.444,0,.031,.031,MIST),
            (.476,0,.021,.021,EDGE),(.495,0,.009,.009,GLASS),(.5,0,.002,.002,GLASS)])
    for x,y in kit['oval'](4):
        for p,w in ((-.474,.111),(.201,.073)):
            m.loft([[(x*r-y*d,t,y*r+x*d) for t,d in
                     ((p,-.003),(p+b,-.002),(p+b,.002),(p,.003))]
                    for r,b in ((.036,.142),(w*.94,.069),(w,.058))],[LEAD,ASH,STEEL])
    m.finish()


bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()
for build in (fpv,shahed,reaper,missile):
    build()
bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',export_yup=True,
                          export_animations=False,export_vertex_color='NAME',
                          export_vertex_color_name='Livery',export_normals=True)
print(OUT.stat().st_size,'bytes')
