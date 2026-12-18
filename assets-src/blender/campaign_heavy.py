"""Original campaign livery and display shells. Coordinates match build_campaign.py."""
from math import sin,cos,pi
from bisect import bisect_right


def build_heavy(Skin,node,paint):
    metal=paint.copy()
    metal.name='Satin titanium'
    bs=metal.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Metallic'].default_value=.64
    bs.inputs['Roughness'].default_value=.31
    ink,coal,tin,silver,bone=0x1c252c,0x303941,0x687683,0xb5bfc2,0xede9d9
    bronze,oxide,red=0xb58858,0x90583f,0xd65b37
    sand,khaki,umber=0xd4c8aa,0xb2a789,0x84795f
    pearl,blue,teal=0xe4e3d9,0x415969,0x227d82
    pine,sage,night=0x485952,0x708070,0x293e3b
    # Stations give the painted contour and the colour continuing towards the nose.
    exhibits=[
        ('Khorramshahr',13.3,.85,red,[],[
            (0,.84,coal),(.012,.86,umber),(.034,.98,khaki),(.066,1,sand),
            (.22,1,khaki),(.24,1,sand),(.46,1,sand),(.63,1,khaki),
            (.68,1,umber),(.70,.995,ink),(.71,.99,sand),(.734,.983,sand),
            (.774,.93,umber),(.785,.90,khaki),(.823,.79,sand),(.89,.54,khaki),
            (.967,.202,coal),(.994,.064,ink),(1,.025,ink)]),
        ('Sejjil',18,.625,teal,[(.435,'StageS')],[
            (0,.83,coal),(.012,.92,blue),(.021,.99,blue),(.048,1,pearl),
            (.135,1,blue),(.149,1,pearl),(.385,1,teal),(.40,1,blue),
            (.431,.985,ink),(.435,.98,blue),(.457,1,pearl),(.652,1,blue),
            (.67,1,pearl),(.73,1,teal),(.747,.987,blue),(.783,.88,pearl),
            (.808,.736,blue),(.826,.718,pearl),(.876,.604,pearl),
            (.965,.222,blue),(.994,.055,ink),(1,.021,ink)]),
        ('Sarmat',35.3,1.5,0xd6a451,[(.38,'StageR1'),(.635,'StageR2')],[
            (0,.91,ink),(.008,.96,coal),(.021,.999,night),(.062,1,pine),
            (.18,1,pine),(.28,1,night),(.309,1,pine),(.358,1,sage),
            (.37,1,coal),(.38,.99,night),(.406,1,pine),(.559,1,night),
            (.566,1,pine),(.61,1,sage),(.628,1,coal),(.635,.99,night),
            (.665,1,pine),(.744,1,pine),(.778,1,night),(.799,.998,sage),
            (.818,.99,pine),(.849,.953,pine),(.885,.863,night),(.916,.736,night),
            (.95,.55,night),(.978,.331,coal),(.995,.117,ink),(1,.034,ink)])]

    for serial,(name,length,r,accent,splits,profile) in enumerate(exhibits,3):
        root=node(name)
        stations=[p[0] for p in profile]
        def radius(t):
            i=max(0,min(len(profile)-2,bisect_right(stations,t)-1))
            a,b=profile[i:i+2]
            return r*(a[1]+(b[1]-a[1])*(t-a[0])/(b[0]-a[0]))
        low=0
        for high,label in splits+[(1,name+'Hull')]:
            mid=(low+high)/2
            def z(t): return (t-mid)*length
            def point(t,a,offset):
                d=radius(t)+r*offset
                return d*cos(a),d*sin(a),z(t)
            hull,trim=Skin(),Skin()
            def patch(mesh,start,end,a,width,offset,color,n=1):
                # Conformal painted panels on curved skins.
                for k in range(n):
                    u=a+width*(k/n-.5)
                    v=u+width/n
                    start_id=len(mesh.v)
                    for t,b in [(start,u),(start,v),(end,v),(end,u)]:
                        x,y,f=point(t,b,offset)
                        mesh.v.append((x,-f,y))
                    mesh.face(range(start_id,start_id+4),color)

            section=[p for p in profile if low<=p[0]<=high]
            hull.hull([(z(t),w*r) for t,w,_ in section],[color for _,_,color in section],64)
            # Shadowed aft face and stepped, burnished lip. The recess is purely visual.
            # Replace the closed base cap so the taper is visible from the chase camera.
            for attr in (hull.f,hull.colors,hull.soft): attr.pop(-2)
            lip=[(.006,.23,0x0b0e13),(.004,.39,ink),(0,.53,oxide),(0,.58,silver),
                 (.002,.622,coal),(.002,.748,tin),(0,.76,ink),(0,section[0][1],ink)]
            trim.hull([(z(low+t),w*r) for t,w,_ in lip],[c for _,_,c in lip],64)
            for attr in (trim.f,trim.colors,trim.soft): attr.pop()
            for j in range(16):
                a=j*pi/8
                x,y=.681*r*cos(a),.681*r*sin(a)
                trim.hull([(z(low+.0003),r*.049,r*.049,y,x),(z(low+.003),r*.056,r*.056,y,x)],tin,6)
            # Narrow alternating highlights along raised joints.
            end=min(high-.014,[.70,.73,.799][serial-3])
            start=low+.022
            seams=[start,start+.012,end-.012,end]
            seams.extend(t for t in [.107,.218,.289,.507,.593,.693,.762] if start+.035<t<end-.038)
            for i,t in enumerate(seams):
                w=.003 if i in (1,2) else .00145
                trim.hull([(z(t+d*w),radius(t+d*w)+r*e) for d,e in
                           [(-1,-.004),(-.7,.014),(.45,.014),(1,-.004)]],
                          [ink,(bronze if i==1 else tin) if i<4 else coal,silver],48)
                if i in (1,2):
                    for k in range(24):
                        patch(trim,t-.35*w,t+.22*w,k*pi/12,.038,.018,silver)
            # Recessed panel lines, stencilled access covers and swept fairings.
            for k in range(8):
                a=(k+.5)*pi/4
                patch(hull,start,end,a,.011,.004,umber if serial==3 else tin)
                if k%2==0:
                    b=a+.13
                    for j in range(3):
                        t=start+.032+j*.005
                        patch(hull,t,t+.0027,b,.15,.01,ink,2)
                    t=end-.052
                    patch(hull,t,t+.028,b,.26,.009,coal,4)
                    patch(hull,t+.002,t+.026,b,.222,.015,khaki if serial==3 else tin,4)
                    for j in range(3):
                        patch(hull,t+.005+j*.005,t+.007+j*.005,b,.125,.021,ink)
                if k%2==1:
                    b=k*pi/4
                    rows=[]
                    for t,rad in [(start,.009),(start+.012,.058),(end-.012,.058),(end,.009)]:
                        x,y,f=point(t,b,.003)
                        rows.append((f,rad*r,rad*r,y,x))
                    trim.hull(rows,[tin,silver if serial==4 else tin,coal],10)
            for side in [0,pi]:
                # Painted alignment blocks, small serials and a paired chevron insignia.
                a=side+.095
                color=ink if serial!=5 else bone
                t=start+.042
                if end-start>.26: patch(hull,t,t+.008,a,.39,.013,accent,5)
                for j in range(6 if end-start>.26 else 0):
                    patch(hull,t+.013+j*.0028,t+.014+j*.0028,a,.34 if j%2 else .23,.012,color,4)
                t=(start+end)/2+(.018 if label=='StageR2' else 0)
                for j in range(2 if end-start>.18 else 0):
                    for s in [-1,1]:
                        p=t-.045+j*.016
                        ids=len(hull.v)
                        for f,b in [(p,0),(p-.016,s*.284),(p-.006,s*.284),(p+.01,0)]:
                            x,y,v=point(f,side+b,.022)
                            hull.v.append((x,-v,y))
                        hull.face(range(ids,ids+4) if s>0 else reversed(range(ids,ids+4)),accent if j else color)
                # Segmented fuselage number on each side, following the curvature.
                for col,digit in enumerate(['abcdef',['abcdg','bcfg','acdfg'][serial-3]]):
                    p=t+(.018 if end-start>.18 else -.02)+(.025*col if side else .025*(1-col))
                    for key,x0,x1,h0,h1 in [
                        ('a',0,1,1.75,2),('b',.76,1,1,1.75),('c',.76,1,.25,1),
                        ('d',0,1,0,.25),('e',0,.24,.25,1),('f',0,.24,1,1.75),('g',0,1,.88,1.12)]:
                        if key in digit:
                            x0,x1=(x0,x1) if side else (1-x1,1-x0)
                            patch(hull,p+.019*x0,p+.019*x1,side+(.105*(h0+h1-2))*(1 if not side else -1),
                                  (h1-h0)*.21,.015,color,2)
            if high==1:
                for t in ([.781,.887,.959],[.816,.876,.961],[.847,.914,.967])[serial-3]:
                    patch(hull,t,t+.0035,0,2*pi,.011,accent if t<.85 else tin,64)
            stage=hull.emit(label,root,(0,0,(mid-.5)*length))
            bright=trim.emit(label+'Trim',stage)
            bright.data.materials[0]=metal
            if label=='StageS':
                for i in range(4):
                    fin=Skin()
                    u,v=cos(i*pi/2),sin(i*pi/2)
                    for points,c in [
                        ([(.57,-.53),(1.12,-.76),(1.1,.11),(.63,1.03)],blue),
                        ([(1.12,-.76),(1.18,-.765),(1.16,.07),(1.1,.11)],teal),
                        ([(.59,-.58),(.695,-.56),(.695,.94),(.59,1.12)],tin)]:
                        fin.panel([(u*d,v*d,f) for d,f in points],(-v*.056,u*.056,0),c)
                    fin.emit('SejjilFin'+str(i),stage,(0,0,z(.066)))
            low=high
