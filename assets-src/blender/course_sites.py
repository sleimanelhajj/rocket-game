"""Fictional static set dressing for the island. Executed by build_course_01.py.

The course shares a vertex-colour material. Recesses, seams, faded roof panels
and the shading around each building are painted directly onto its mesh.
"""

from math import sin, cos, tau

SHADE, RUBBER, IRON, EDGE = "232925", "181c19", "353d38", "727965"
MOSS, DULL, DRAB, FADE = "474f3b", "575e46", "696e54", "797e65"
TIN, LIGHT, GLINT = "858779", "9f9f8c", "c6c7b6"
FILL, RUST, SAND = "787364", "705f4b", "988765"


def slab(m, width, depth, panels=6):
    """Concrete expansion joints with chipped perimeter trim."""
    m.body(0, 0, [(0, width-.08, depth-.08, .45, "494945"),
                  (.12, width, depth, .4, "646457"),
                  (.2, width-.14, depth-.14, .38, "67665c")])
    w, d = (width-.68)/panels, (depth-.68)/panels
    shades = ("989786", "9b998b", "8f8d7c", "959381", "969589")
    for i in range(panels):
        for j in range(panels):
            x, y = (i-(panels-1)/2)*w, (j-(panels-1)/2)*d
            m.stripe(x, y, w-.042, d-.04, .209, shades[(3*i+j*j+j)%len(shades)])
    for s in (-1, 1):
        for i in range(8):
            m.stripe(s*(width/2-.64), (i-3.5)*(depth-2)/8, .1, .68, .221, "c6ba86")


def shelter(m, x, y, w, d, roof=3.15, body=DULL):
    """Pressed metal exterior, hatch recesses, framing, rain gutter and dark grilles."""
    m.stripe(x, y, w+.38, d+.4, .226, "575747")
    m.body(x, y, [(.22, w-.23, d-.23, .15, SHADE),
                  (.48, w-.23, d-.23, .15, IRON),
                  (.59, w, d, .15, body),
                  (roof-.24, w, d, .15, MOSS),
                  (roof-.17, w+.11, d+.11, .15, IRON),
                  (roof-.07, w+.11, d+.11, .14, EDGE),
                  (roof, w-.03, d-.03, .14, DRAB)])
    for i in range(11):
        m.stripe(x, y+(i-5)*(d-.4)/11, w-.32, .064, roof+.01, EDGE)
    for sign in (-1, 1):
        u = x+sign*(w/2+.012)
        for j in range(7):
            f = y+(j-3)*(d-.32)/7
            m.girder((u,f,.55), (u,f,roof-.23), .077, MOSS)
        # Dark grille and silver metal slats
        v = u+sign*.06
        f0 = y-.24*d
        m.flank([(f0-.15*d,1), (f0+.15*d,1), (f0+.15*d,roof-.52), (f0-.15*d,roof-.52)],
                v, v+.034*sign, RUBBER)
        for j in range(5):
            z = 1.06+j*(roof-1.58)/5
            m.girder((v+sign*.05,f0-.14*d,z), (v+sign*.05,f0+.14*d,z), .055, EDGE)
    for sign in (-1, 1):
        f=y+sign*d/2
        m.rib([(x-.67,.48),(x+.67,.48),(x+.67,roof-.42),(x-.67,roof-.42)],f,f+sign*.03,SHADE)
        m.rib([(x-.59,.55),(x+.59,.55),(x+.59,roof-.49),(x-.59,roof-.49)],f+sign*.04,f+sign*.07,DRAB)
        m.girder((x+.36,f+sign*.12,1.52), (x+.54,f+sign*.12,1.52), .08,TIN)
        m.girder((x-.33,f+sign*.08,roof-.29),(x+.33,f+sign*.08,roof-.29),.105,GLINT)
    m.body(x+.08*w,y+.2*d,[(roof+.03,.6*w,.25*d,.1,IRON),
                           (roof+.24,.59*w,.24*d,.1,DRAB)])
    for j in range(6):
        m.stripe(x+.08*w,y+.2*d+(j-2.5)*.03*d,w*.48,.055,roof+.26,SHADE)


def rail(m, cx, cy, dx, dy, z, posts):
    for i in range(posts+1):
        x,y = cx+dx*i/posts, cy+dy*i/posts
        m.girder((x,y,z),(x,y,z+1),.065,IRON)
    for h in (.48, 1.01):
        m.girder((cx,cy,z+h),(cx+dx,cy+dy,z+h),.062,EDGE)


def radar():
    m=Model("Radar")
    slab(m,17.9,15.9)
    shelter(m,-6.18,-2.4,3.4,7,3.03)
    shelter(m,6.18,-3.3,3.4,5,2.7,MOSS)
    # Open, tapered steel landmark with cross-bracing and perimeter walkway.
    m.revolve(0,-.9,[(.21,4.1,IRON),(.65,3.65,FILL),(.76,3.6,LIGHT)],16)
    m.revolve(0,-.9,[(.76,1.62,MOSS),(6.4,1.1,DRAB)],12)
    for i in range(8):
        a=i*tau/8
        def post(r,a,h):
            return (r*cos(a),-.9+r*sin(a),h)
        m.girder(post(3.21,a,.7),post(2.43,a,6.61),.22,IRON)
        for j in range(3):
            h=.76+j*1.91
            r=3.21-j*.25
            m.girder(post(r,a,h),post(r-.25,a+tau/8,h+1.91),.099,EDGE)
            m.girder(post(r,a,h),post(r-.25,a-tau/8,h+1.91),.096,DULL)
            m.girder(post(r,a,h),post(r,a+tau/8,h),.15,DULL)
    m.body(0,-.9,[(6.41,5.8,5.8,.38,IRON),(6.72,6.45,6.45,.36,EDGE)])
    for sign in (-1,1):
        rail(m,-3+0.01, -.9+3*sign,6,0,6.73,5)
        rail(m,3*sign,-3.9,0,6,6.73,5)
    m.revolve(0,-.9,[(6.73,2.18,SHADE),(7.22,2.05,MOSS),(7.39,2.24,EDGE),
                      (7.78,2.12,IRON),(9.42,1.34,DRAB),(10.9,1.21,DULL)],20)
    for sign in (-1,1):
        m.girder((sign*1.32,-1,8.5),(sign*3.8,-2,11.9),.54,MOSS)
    # Tilted, shallow segmented shell. Distinct metal tones make the curvature
    # readable on both the pale face and its much darker, ribbed back.
    def dish(r, angle, offset=0):
        x=r*cos(angle)
        v=r*sin(angle)
        u=2.46*(r/7.68)**2+offset
        return (x,-1+.835*u-.55*v,11.45+.55*u+.835*v)
    rings=(.12,1.65,3.22,4.88,6.31,7.68)
    n=32
    for i in range(n):
        a,b=tau*i/n, tau*(i+1)/n
        for j,(r,t) in enumerate(zip(rings,rings[1:])):
            silver=("a5a79c","afb1a6","b3b4a8","a7a999")[(i+j*2)%4]
            face=[dish(r,a),dish(t,a),dish(t,b),dish(r,b)]
            back=[dish(r,a,-.16),dish(t,a,-.16),dish(t,b,-.16),dish(r,b,-.16)]
            m.loft([back,face],[IRON,silver])
            if i%2==0:
                m.girder(dish(r,a,-.24),dish(t,a,-.24),.135,EDGE)
                m.girder(dish(r,a,.024),dish(t,a,.024),.04,TIN)
        m.girder(dish(7.68,a),dish(7.68,b),.14,DULL)
    for j in range(4):
        m.girder(dish(6.2,(j+.5)*tau/4),dish(0,0,5.61),.13,IRON)
    m.loft([[dish(.41,i*tau/12,h) for i in range(12)] for h in (5.42,6,6.14)],[MOSS,EDGE,DRAB])
    return m.finish()


def cargo(m,x,y,h,w,d,paint):
    """Sealed equipment cases with cast edges, corner guards and inset panels."""
    m.stripe(x,y,w+.28,d+.28,.225,"57574c")
    m.body(x,y,[(.21,w-.26,d-.26,.13,SHADE),(.48,w,d,.16,MOSS),(.64,w,d,.16,paint),
                (h-.16,w,d,.16,IRON),(h,w-.16,d-.16,.15,FADE)])
    for s in (-1,1):
        for q in (-1,1):
            m.girder((x+s*(w/2-.06),y+q*(d/2-.09),.44),(x+s*(w/2-.06),y+q*(d/2-.09),h),.14,EDGE)
        for k in range(5):
            f=y+(k-2)*(d-.7)/5
            m.girder((x+s*w/2,f,.66),(x+s*w/2,f,h-.22),.07,MOSS)
    m.stripe(x,y,w-.47,d-.47,h+.014,SHADE)
    m.stripe(x,y,w-.56,d-.56,h+.028,paint)


def enclosure(m, cx, cy, offset, tint):
    """Grouped fluted silhouettes for the static depot, each with a solid blank cap."""
    m.body(cx,cy,[(.22,6,6,.56,"464a40"),(.81,5.6,5.6,.4,IRON),
                  (1.25,4.98,5.2,.28,tint),(1.6,4.7,5,.24,EDGE)])
    for s in (-1,1):
        for q in (-1,1):
            x,y=cx+s*1.17,cy+q*1.14
            top=8.76+offset
            m.revolve(x,y,[(1.52,1.06,IRON),(2.04,1.06,tint),(2.13,1.03,tint),
                            (top-.48,1.03,SHADE),(top-.4,1.05,EDGE),
                            (top-.26,1.06,MOSS),(top-.12,1.06,IRON),
                            (top-.027,.96,DRAB),(top,.87,EDGE)],12)
            for z in (2.55,top-1.27):
                m.revolve(x,y,[(z,1.08,MOSS),(z+.105,1.08,FADE)],12)
            m.girder((x+s*1.03,y,2.08),(x+s*1.03,y,top-.45),.098,MOSS)
            m.girder((x,y+q*1.03,2.08),(x,y+q*1.03,top-.45),.072,EDGE)
        m.girder((cx+s*2.15,cy,1.61),(cx+s*2.15,cy,top-.53),.16,IRON)
        m.girder((cx+s*2.15,cy-.75,1.62),(cx+s*2.15,cy,4.54),.12,IRON)


def defence_system():
    m=Model("DefenceSystem")
    slab(m,16,16)
    shelter(m,-4.82,-1,3.64,9.49,3.71,DRAB)
    enclosure(m,1.82,-.31,1.05,DULL)
    cargo(m,5.94,3.46,2.27,2.46,4,DRAB)
    cargo(m,-4.82,5.76,1.67,3.16,2.44,MOSS)
    m.girder((-6,2.1,.48),(-6.36,2.1,6.94),.098,IRON)
    for s in (-1,1):
        m.girder((-6.36,2.1,6.8),(-6.36+s*.98,2.1,6.8),.074,TIN)
    return m.finish()


def defence_battery():
    m=Model("DefenceBattery")
    slab(m,30,26,10)
    enclosure(m,-8.72,-4.95,.2,"69664b")
    enclosure(m,8.72,-4.95,.2,DULL)
    shelter(m,0,-5.42,4.66,10.3,4.16,MOSS)
    shelter(m,-9.64,6.92,4.21,8.61,3.46,"776e51")
    for j in range(3):
        cargo(m,6.1+j*2.96,5.92,2.84,2.69,6,(MOSS,DRAB,"74715b")[j])
    for s in (-1,1):
        rail(m,14.35*s,-10.75,0,21.5,.22,12)
        for j in range(5):
            m.stripe(2.4*s,2.26+j*1.86,.14,1.1,.228,"cec2a1")
    return m.finish()
