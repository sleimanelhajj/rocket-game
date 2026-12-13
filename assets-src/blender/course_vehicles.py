"""Original, static course vehicles. Loaded with the mesh tools in build_course_01.py."""
from math import cos, sin, tau, hypot


# The lower panels share a cold, dark underside. Dust catches the exposed bevels.
RUBBER, TREAD, DUSTY = '232424', '343532', '4b4b41'
GAP, STEEL, ALLOY = '191e1c', '454943', '858579'
SHADE, FOREST, OLIVE, SAGE = '32382d', '464e39', '626a4c', '767d61'
LOAM, KHAKI, FAWN = '564e3d', '756d55', '95886d'
SEALED, TINT, SKY = '172427', '2d4146', '52666a'
LENS, AMBER, REAR = 'd4c9a5', 'c38b4e', '873e33'


def _sheet(m, sections):
    """Blend a series of offset cross-sections with unequal rakes fore and aft."""
    loops = [[(x, mid+f, h) for x, f in outline(w, d, c)]
             for h, mid, w, d, c, colour in sections]
    m.loft(loops, [row[-1] for row in sections])


def _rim(m, side, x, f, z, radius, width, cargo=False):
    """A single folded sidewall contour with inset rings, hub and edge wear."""
    n = 20 if cargo else 12
    rings = [(-.52, .84, RUBBER), (-.4, 1, TREAD), (.36, 1, RUBBER),
             (.47, .92, TREAD), (.51, .79, RUBBER), (.48, .66, GAP),
             (.42, .63, SAGE), (.46, .59, FOREST), (.33, .51, SHADE),
             (.34, .34, OLIVE), (.54, .26, SAGE), (.55, .21, FOREST)]
    m.loft([[(side*(x+dx*width), f+u*radius*r, z+v*radius*r) for u, v in oval(n)]
            for dx, r, tint in rings], [tint for dx, r, tint in rings])
    for u, v in oval(6):
        p = [(side*(x+.39*width), f+radius*(u*.43+a*.052), z+radius*(v*.43+b*.052))
             for a, b in oval(5)]
        m.paint(p[::-side], ALLOY if cargo else SAGE)
    if cargo:
        # Skewed blocks cut across the crown, with flattened contact patches.
        for i in range(n):
            a = i*tau/n
            def lug(angle):
                return [(side*(x+width*b), f+radius*r*cos(angle+t),
                         max(0, z+radius*r*sin(angle+t)))
                        for b, t, r in ((-.42, 0, .96), (.42, .06, .96),
                                        (.34, .06, 1.04), (-.34, 0, 1.04))]
            m.loft([lug(a), lug(a+.14)], [TREAD, DUSTY if i % 4 == 0 else RUBBER])


def _cover(m, x, y, z, r, tint):
    m.revolve(x, y, [(z, r, SHADE), (z+.07, r, GAP), (z+.085, .94*r, SAGE),
                     (z+.13, .9*r, OLIVE), (z+.135, .79*r, tint)], 18)
    for u, v in oval(8):
        m.decal([(x+(.69*u+.04*a)*r, y+(.69*v+.04*b)*r) for a, b in oval(5)], z+.14, ALLOY)
    m.girder((x-.5*r, y-.8*r, z+.14), (x+.5*r, y-.8*r, z+.14), .063, STEEL)
    m.girder((x-.26*r, y+.35*r, z+.15), (x+.26*r, y+.35*r, z+.15), .05, SHADE)


def _lens(m, x, f, z, scale, tint):
    side = 1 if f > 0 else -1
    rings = [(0, 1, STEEL), (.075, 1, ALLOY), (.086, .83, GAP), (.078, .69, tint)]
    m.loft([[(x+u*scale*r, f+side*d, z+v*scale*r) for u, v in oval(10)]
            for d, r, colour in rings], [colour for d, r, colour in rings])


def _belt(m, side):
    outline_yz = [(-6.12, .99), (-5.02, .04), (-4.78, 0), (2.29, 0),
                  (2.53, .045), (3.82, 1.03), (3.86, 1.34), (3.58, 1.58),
                  (-5.92, 1.58), (-6.18, 1.36)]
    # A dark dished surround behind the running wheels.
    bands = [(1.45, 1, TREAD), (2.29, 1, DUSTY), (2.34, .93, TREAD),
             (2.34, .86, RUBBER), (2.15, .81, GAP)]
    m.loft([[(side*x, -1.1+(f+1.1)*(.77+.23*k), .79+(z-.79)*k) for f, z in outline_yz]
            for x, k, col in bands], [col for x, k, col in bands])
    for i in range(6):
        _rim(m, side, 2.16, -4.34+1.21*i, .69, .58, .41)
    for f in (-5.43, 3.05):
        _rim(m, side, 2.14, f, 1.07, .44, .4)
    for (f, z), (end, top) in zip(outline_yz, outline_yz[1:]+outline_yz[:1]):
        df, dz = end-f, top-z
        length = hypot(df, dz)
        if z == top:
            continue
        sections = max(1, round(length/.22))
        for i in range(sections):
            plan = [(f+df*t+dz*d/length, z+dz*t-df*d/length)
                    for t, d in (((i+.08)/sections, -.045), ((i+.92)/sections, -.045),
                                 ((i+.85)/sections, .042), ((i+.17)/sections, .042))]
            m.flank([(y, max(0, h)) for y, h in plan], side*1.49, side*2.34, DUSTY if i%3 else STEEL)


def _aprons(m, s):
    # Independent bent side panels leave fine, dark recesses along the joins.
    colours = [FOREST, OLIVE, KHAKI, OLIVE, FOREST, FOREST, LOAM, OLIVE]
    for i, tint in enumerate(colours):
        f = -6.20+1.26*i
        drop = 1.27 if i in (0, 7) else 1.03
        shape = [(f, 1.72), (f+.06, drop+.1), (f+.18, drop),
                 (f+1.12, drop+.04), (f+1.23, 1.32), (f+1.21, 1.72)]
        m.loft([[(s*x, y, z) for y,z in shape] for x in (2.23, 2.46)], [SHADE, tint])
        for off in (.2, 1.02):
            y = f+off
            m.flank([(y-.055,1.72),(y+.055,1.72),(y+.05,1.49),(y-.05,1.52)],
                    s*2.44, s*2.48, STEEL)
        m.girder((s*2.47,f+.12,1.64),(s*2.47,f+1.12,1.64),.035,SAGE)
        # Stamped lids, slightly offset horizontally on alternate sides.
        if i in (0, 7):
            continue
        y = f+.6
        m.body(s*1.99, y, [(1.71,.88,1.22,.07,SHADE), (1.86,.88,1.22,.07,SAGE),
                            (1.92,.79,1.13,.11,tint)])
        m.stripe(s*2.12,y,.25,.06,1.93,STEEL)


def tank():
    """Low, tracked silhouette with an asymmetric raised fairing and swept nose."""
    m = Model('Tank')
    for s in (-1, 1):
        _belt(m, s)
        _aprons(m, s)
    _sheet(m, [(.47,-1.27,3.0,9.24,.31,SHADE), (1.24,-1.13,3.68,10.37,.44,FOREST),
               (1.49,-1.15,4.59,10.49,.49,OLIVE), (1.76,-1.19,4.71,10.15,.54,SAGE),
               (1.94,-1.54,3.44,9.12,.4,OLIVE)])
    # Weathered slats and service hatches on both exposed ends of the upper deck.
    for s in (-1, 1):
        m.stripe(s*.78,-5.29,1.43,1.25,1.955,GAP)
        for i in range(10):
            y = -5.85+i*.124
            m.flank([(y,1.958),(y+.088,1.98),(y+.105,2.025),(y+.055,2.014)],
                    s*.13,s*1.46,FOREST if i%3 else STEEL)
        for f in (-5.97,-4.61):
            m.girder((s*.055,f,1.96),(s*1.5,f,1.96),.048,SAGE)
        _lens(m, s*1.62, 4.04, 1.39, .135, LENS)
        _lens(m, s*1.54, -6.35, 1.48, .096, REAR)
        _cover(m, s*.98, 2.19, 1.937, .36, FOREST)
    _sheet(m, [(1.91,-1.48,3.23,5.45,.7,SHADE), (2.06,-1.50,3.37,5.51,.82,FOREST),
               (2.25,-1.59,4.22,5.65,.99,OLIVE), (2.54,-1.66,4.1,5.68,1.02,FOREST),
               (2.99,-1.93,3.48,4.71,.76,SAGE), (3.055,-1.97,3.31,4.50,.71,OLIVE)])
    # Broken shapes of paint follow the sloping shoulders.
    for s in (-1,1):
        for i, tint in enumerate((LOAM, FOREST, KHAKI, OLIVE)):
            f = -3.27+i*.81
            m.loft([[(s*x,y,z) for y,z in [(f,2.24),(f+.77,2.21),(f+.81,2.57),
                                              (f+.69,2.78),(f+.1,2.83)]]
                    for x in (1.72,2.13)], [SHADE, tint])
            m.girder((s*2.14,f+.14,2.55),(s*2.14,f+.63,2.55),.055,STEEL)
    m.decal([(-1.55,-3.47),(-.7,-4.05),(.3,-4.04),(.85,-3.36),(.32,-3.15),(.05,-2.56),
             (-.79,-2.74),(-1.21,-2.42),(-1.55,-2.65)],3.061,FOREST)
    m.decal([(.3,-1.7),(1.3,-2.17),(1.62,-1.92),(1.62,-.66),(.89,.1),(.22,-.35)],3.065,KHAKI)
    _cover(m, -.72, -1.74, 3.054, .60, SAGE)
    _cover(m, .72, -2.32, 3.054, .49, OLIVE)
    m.body(.68,-1.36,[(3.05,.65,.48,.085,FOREST),(3.22,.62,.44,.07,TINT),
                       (3.4,.59,.42,.065,SAGE),(3.46,.64,.46,.07,FOREST)])
    for s in (-1,1):
        m.girder((s*1.16,-3.5,3.02),(s*1.19,-3.52,3.41),.055,STEEL)
    # The swept central ridge is one sealed, stylized outer contour.
    brow = [(.42,.64,.46,FOREST),(1.21,.56,.43,OLIVE),(1.68,.43,.37,FOREST),
            (1.98,.25,.23,STEEL),(2.58,.19,.18,OLIVE),(4.16,.17,.16,KHAKI),
            (4.88,.16,.15,FOREST),(6.35,.152,.147,STEEL),(6.5,.145,.14,SHADE)]
    m.loft([[(x*w,y,2.54+y*.032+v*h) for x,v in oval(12)] for y,w,h,t in brow],
           [row[-1] for row in brow])
    return m.finish()


def _canvas(m):
    """Gathered fabric around six bows, alternating sag and taut seams along the roof."""
    profile = [(-1.44,1.80),(-1.51,1.87),(-1.49,2.06),(-1.46,2.38),(-1.49,2.69),
               (-1.46,3.02),(-1.43,3.25),(-1.34,3.47),(-1.12,3.68),(-.77,3.8),
               (-.34,3.86),(0,3.88)]
    profile += [(-x,z) for x,z in profile[-2::-1]]
    ribs, colours = [], []
    for bay in range(5):
        for t, tint in [(0,LOAM),(.065,'7a775e'),(.22,'726f55'),(.51,'76745b'),
                        (.76,'817d62'),(.91,'747257')]:
            f = -5.22+(bay+t)*1.33
            points = []
            for j, (x,h) in enumerate(profile):
                sag = sin(t*tau/2)
                wave = sin(t*tau*2 + 1.71*j + .41*bay)
                # Lower edge gathers around ties, the roof falls inward between bows.
                side = min(1, max(0,(3.83-h)*1.8))
                dx = sag*(.045*side*wave-.04)
                dz = sag*(-.105 + .028*wave) * (1-.79*side)
                points.append((x*(1+dx), f+.026*wave*side, h+dz))
            ribs.append(points)
            colours.append(tint)
    ribs.append([(x,1.43,z) for x,z in profile])
    m.loft(ribs, colours+['68664f'])
    # Tail curtain with a rolled hem, loops and two narrow recessed folds.
    curtain = [(-1.18,1.94), (1.18,1.94), (1.18,3.28), (.82,3.51),
               (-.82,3.51),(-1.18,3.28)]
    m.loft([[(x,f,z) for x,z in curtain] for f in (-5.17,-5.29)], [LOAM,'77745d'])
    for x in (-1.11,-.58,.58,1.11):
        m.girder((x,-5.30,1.95),(x*.93,-5.30,3.28),.034,LOAM)
    m.loft([[(x,-5.26+.088*u,1.96+.088*v) for u,v in oval(8)]
            for x in (-1.26,-1.19,-.57,.57,1.19,1.26)], [LOAM, KHAKI, FAWN, KHAKI, LOAM, LOAM])
    for side in (-1,1):
        for i in range(6):
            f = -5.16 + i*1.305
            m.girder((side*1.49,f,1.92),(side*1.535,f+.07,1.52),.047,LOAM)
            m.girder((side*1.535,f-.02,1.63),(side*1.535,f+.12,1.63),.039,ALLOY)


def _cab(m):
    # Forward-raked lower panels and inset, narrowing glass wrap the roof.
    _sheet(m, [(1.26,3.41,2.66,3.26,.31,SHADE), (1.58,3.39,3.0,3.59,.27,FOREST),
               (2.13,3.38,3.0,3.68,.23,OLIVE), (2.33,3.34,2.95,3.58,.21,SAGE),
               (2.4,3.32,2.88,3.52,.21,SEALED), (2.65,3.28,2.84,3.38,.22,TINT),
               (3.17,3.12,2.79,3.06,.24,SKY), (3.32,3.08,2.77,2.96,.23,SHADE),
               (3.37,3.11,2.91,3.11,.26,SAGE), (3.5,3.08,2.8,2.99,.31,OLIVE),
               (3.55,3.03,2.48,2.67,.41,SAGE)])
    _cover(m, -.48, 2.88, 3.547, .53, OLIVE)
    for s in (-1,1):
        # Around each window, the side pillars narrow toward the roof.
        for f, top, width in [(1.79,1.77,.31),(2.37,2.35,.11),(3.18,3.07,.1),(4.84,4.36,.15)]:
            m.loft([[(s*x,y,z) for x,y in rect(w,at,.10,width)]
                    for z,w,at in ((2.33,1.425,f),(3.33,1.37,top))],[FOREST,OLIVE])
        m.girder((s*1.18,5.09,2.37),(s*1.11,4.56,3.34),.105,FOREST)
        m.girder((s*.14,5.078,2.45),(s*.92,4.989,2.64),.026,GAP)
        # Recessed door panels and handles.
        p = [(2.37,1.76),(4.59,1.76),(4.77,2.18),(4.74,2.30),(2.37,2.30)]
        m.flank(p,s*1.475,s*1.512,SHADE)
        m.flank([(3.5+.956*(y-3.5),2.03+.86*(z-2.03)) for y,z in p],s*1.5,s*1.52,OLIVE)
        m.girder((s*1.54,2.57,2.18),(s*1.54,2.93,2.18),.051,STEEL)
        for z in (1.86,2.21):
            m.girder((s*1.54,4.43,z),(s*1.54,4.57,z),.062,ALLOY)
        # Wing mirrors and stepped footboards.
        for z in (2.59,3.13):
            m.girder((s*1.38,4.57,z),(s*1.65,4.49,z),.036,STEEL)
        mirror = [(1.67+x,2.865+z) for x,z in outline(.22,.52,.05)]
        m.rib([(s*x,z) for x,z in mirror],4.43,4.55,STEEL)
        m.paint([(s*(1.67+x),4.416,2.87+z) for x,z in outline(.17,.44,.04)[::-s]],SKY)
        for z in (.64,.97):
            m.body(s*1.43,2.03,[(z,.37,.82,.08,STEEL),(z+.06,.37,.82,.08,DUSTY)])
        _lens(m,s*1.151,5.19,1.85,.152,LENS)
        _lens(m,s*1.16,5.18,1.58,.084,AMBER)
    m.girder((0,5.07,2.37),(0,4.56,3.33),.085,FOREST)
    grille = outline(1.79,.92,.11)
    m.loft([[(x*scale,y,1.8+z*scale) for x,z in grille]
            for y,scale in ((4.91,1),(5.24,1),(5.29,.91),(5.26,.83))],
           [SHADE,OLIVE,STEEL,GAP])
    for i in range(7):
        z = 1.485+i*.104
        m.flank([(5.27,z),(5.31,z+.014),(5.306,z+.056),(5.27,z+.04)],-.68,.68,STEEL)
    m.rib([(x,1.13+z) for x,z in outline(3.07,.36,.13)],4.74,5.37,STEEL)


def truck():
    """Six-wheel cargo vehicle with side lockers, weathered canvas and a split windscreen."""
    m = Model('Truck')
    _sheet(m, [(.57,.06,1.63,10.21,.38,GAP), (1.15,0,2.22,10.46,.25,SHADE),
               (1.36,0,2.5,10.13,.25,STEEL)])
    m.body(0,-1.87,[(1.28,2.82,6.84,.09,FOREST),(1.42,3.08,6.84,.07,SHADE),
                     (1.82,3.04,6.79,.05,OLIVE),(1.89,3.09,6.84,.08,SAGE)])
    for side in (-1,1):
        for f in (-4.13,-2.43,3.45):
            _rim(m,side,1.25,f,.694,.67,.49,True)
        # Bent front and rear mudguards follow the tyre shoulders.
        for y1,y2 in [(-4.13,-2.43),(3.45,3.45)]:
            lip = [(y1-.86,.57),(y1-.83,1.15),(y1-.43,1.52),(y2+.46,1.52),
                   (y2+.83,1.14),(y2+.85,.76),(y2+.76,.76),(y2+.73,1.07),
                   (y2+.39,1.41),(y1-.39,1.41),(y1-.74,1.1),(y1-.76,.57)]
            m.flank(lip,side*.98,side*1.56,FOREST)
        m.flank([(-1.41,.55),(1.23,.55),(1.29,.71),(1.29,1.25),
                 (-1.32,1.25),(-1.43,1.12)],side*.89,side*1.45,STEEL)
        for f in (-.91,-.06,.79):
            m.flank([(f+y,.90+z) for y,z in outline(.78,.57,.071)],side*1.42,side*1.49,FOREST)
            m.girder((side*1.51,f-.11,1.07),(side*1.51,f+.11,1.07),.048,DUSTY)
        for i in range(5):
            f = -4.54+1.31*i
            m.flank([(f+y,1.63+z) for y,z in outline(1.18,.29,.056)],
                    side*1.5,side*1.54,OLIVE if i%2 else FOREST)
        _lens(m,side*1.2,-5.275,1.57,.125,REAR)
        _lens(m,side*.95,-5.275,1.57,.082,AMBER)
    m.rib([(x,1.00+z) for x,z in outline(2.93,.25,.08)],-5.38,-5.05,STEEL)
    _cab(m)
    _canvas(m)
    return m.finish()
