"""Single-bay workshop. Loaded with the builder's Model, palette and panel helpers."""


def maintenance():
    m = Model("Maintenance")
    zinc, silver, dark, blue = "86969c", "c3cec9", "26353c", "355761"
    gold, sun, amber, glass = "cc9533", "deb85c", "a85b1e", "6b9199"
    red, rubber, lamp = "b53927", "242829", "fff1bd"

    def box(x, f, h, w, d, height, tint):
        m.rib(rect(x, h, w, height), f-d/2, f+d/2, tint)

    # The taxi line leads to a stop bar. Two marked work strips flank the clear lane.
    box(0, 0, .025, 77.8, 47.8, .05, CAST)
    slabs(m, 0, 0, 77.6, 47.6, .055, 10, 6)
    m.stripe(0, 8, .32, 31.6, .089, sun)
    m.stripe(0, -7.8, 6, .38, .09, sun)
    for s in (-1, 1):
        m.stripe(s*17, 0, 10, 39, .081, "727f7c")
        for u in (12, 22):
            m.stripe(s*u, 0, .22, 39.4, .089, PAINT)
        for f in (-19.5, 19.5):
            m.stripe(s*17, f, 10.2, .2, .089, PAINT)
            for i in range(8):
                x = s*(12.2+i*1.16)
                m.paint([(x, f, .092), (x+s*.49, f, .092),
                         (x+s*1.4, f*.92, .092), (x+s*.91, f*.92, .092)], sun)
        for f in range(-6, 22, 4):
            m.stripe(s*9, f, .2, 2.1, .088, PAINT)
        for f in (11, 18):
            m.paint([(0, f-1, .094), (s*1.8, f+1, .094),
                     (s*1.8, f+1.55, .094), (0, f-.45, .094)], sun)

    # An open rear service portal maintains a sight line down the full bay.
    for s in (-1, 1):
        box(s*26, -23.45, 10, 25, .85, 20, zinc)
        box(s*26, -23.42, 2.4, 25.3, 1.08, 4.8, blue)
        for i in range(5):
            x = s*(16+i*4.92)
            box(x, -23.44, 14, 4.67, .98, 4, dark)
            for j in (-1, 1):
                face_panel(m, x, -23.44+j*.51, 14, 4.3, 3.55, glass)
                face_panel(m, x, -23.44+j*.53, 14, .12, 3.56, silver)
        box(s*13.5, -23.45, 9.8, .6, 1.08, 19.6, dark)
        # Recessed side loading doors and a continuous clerestory.
        box(s*38.34, -8.5, 10, .75, 30, 20, zinc)
        box(s*38.34, 20, 10, .75, 7, 20, zinc)
        box(s*38.34, 11.5, 15, .75, 10, 10, zinc)
        box(s*38.34, 11.5, 5, .42, 10, 10, blue)
        for i in range(20):
            side_panel(m, s*38.6, 11.5, .28+i*.5, 9.8, .08, FRAME_LIT)
        for i in range(4):
            side_panel(m, s*38.62, 7.9+i*2.4, 4.1, 2.1, 1.15, PANE)
        for f in (6.55, 16.45):
            box(s*38.37, f, 5.3, 1.1, .46, 10.6, dark)
            for i in range(4):
                side_panel(m, s*38.96, f, .5+i*.82, .43, .39, sun)
        for i in range(46):
            f = i-22.5
            h = 10.6 if 6.5 <= f <= 16.5 else .25
            side_panel(m, s*38.74, f, (20+h)/2, .115, 20-h, silver)
        for i in range(6):
            f = (i-2.5)*7.6
            box(s*38.35, f, 15.45, .94, 7.25, 4.8, dark)
            for j in (-1, 1):
                for k in (-1, 0, 1):
                    side_panel(m, s*(38.35+j*.5), f+k*2.31, 15.45, 2.16, 4.33,
                               glass if (i+k)%3 else PANE_LIT)
                side_panel(m, s*(38.35+j*.53), f, 16.25, 7.25, .13, silver)
        for i in range(7):
            f = (i-3)*7.6
            box(s*37.62, f, 10, .8, .58, 20, dark)
            box(s*37.62, f, 1.45, 1.15, 1, 2.88, CAST)
            m.girder((s*37.5, f, 12.5), (s*30.3, f, 19.6), .49, blue)
            box(s*29, f, 19.22, 18, .42, .68, dark)
            box(s*20.6, f, 10, .65, .62, 20, blue)
            box(s*20.6, f, 1.7, .84, .83, 3.3, gold)

        # Raised daylight monitors, standing seams, drainage channels and fascia.
        box(s*29.5, 0, 20.22, 19, 48, .62, silver)
        box(s*29.5, 0, 21.45, 6, 39, 2, dark)
        box(s*29.5, 0, 22.6, 6.8, 40, .35, zinc)
        for i in range(12):
            for j in (-1, 1):
                side_panel(m, s*(29.5+j*3.03), (i-5.5)*3.2, 21.46, 3.05, 1.53, glass)
        for i in range(31):
            f = (i-15)*1.53
            m.stripe(s*29.5, f, 18.85, .11, 20.56, zinc)
            if abs(f) < 20:
                m.stripe(s*29.5, f, 6.7, .08, 22.81, STEEL)
        for x in (20.28, 38.72):
            box(s*x, 0, 20.27, .52, 48, 1.18, blue)
        box(s*20.32, 0, 15.25, 1.2, 45.8, .57, FRAME)
        box(s*20.32, 0, 15.65, .4, 45.8, .25, silver)

        # Stacked sliding leaves. The exposed upper rails carry the door motors.
        for i in range(4):
            x, f = s*(23.52+i*4.34), 22.14+i*.4
            box(x, f, 8.35, 4.55, .34, 16.6, blue)
            for j in range(8):
                face_panel(m, x, f+.19, 1.15+j*2, 4.16, 1.79, glass if j == 5 else zinc)
            face_panel(m, x, f+.22, 3.14, 4.15, 1.62, blue)
            box(x, f, 16.93, 1.74, .55, .58, dark)
        box(s*21.29, 22.2, 8.5, .48, .55, 17, dark)
        for i in range(5):
            face_panel(m, s*21.29, 22.51, .6+i*.87, .46, .46, sun)
        for x in (19.8, 37.5):
            box(s*x, 23.16, 1.18, .44, .44, 2.3, gold)
            box(s*x, 23.16, 1.72, .47, .47, .36, dark)

    # Folded rear cap and front transfer truss, with a staggered double chord.
    box(0, -18.6, 20.22, 40, 10.8, .62, silver)
    for i in range(-12, 13):
        m.stripe(i*1.54, -18.6, .1, 10.7, 20.56, zinc)
    box(0, -23.45, 18.45, 27, 1, 3, blue)
    for h in (17.63, 20.12):
        box(0, 23.03, h, 77.8, 1.4, .69, dark)
    for i in range(18):
        x = (i-9)*4.3
        h = 17.7 if i%2 else 20.1
        m.girder((x, 23, h), (x+4.3, 23, 37.8-h), .29, zinc)
        if i%3 == 0:
            box(x+2.15, 23.4, 18.96, 2.4, .8, .95, blue)
            face_panel(m, x+2.15, 23.84, 18.96, 2.03, .63, lamp)
    for s in (-1, 1):
        box(s*37, 22.85, 22, .16, .16, 3.2, dark)
        m.revolve(s*37, 22.85, [(23.4, .38, amber), (23.8, .34, "ff6631"),
                                (24, .24, "ffb97c")], 8)

    # Bridge crane parked aft. Twin rails, motor, reeved cable and open hook.
    for f in (-12.8, -10.6):
        box(0, f, 16.91, 41.4, .7, 1.75, gold)
        for h in (16.13, 17.8):
            box(0, f, h, 41.6, 1.05, .19, sun)
        for i in range(-5, 6):
            box(i*3.54, f, 16.95, .16, .94, 1.58, amber)
    for s in (-1, 1):
        box(s*20.32, -11.7, 16.12, 1.22, 4.8, .65, dark)
    box(-12, -11.7, 18.24, 4.4, 3.8, .72, blue)
    box(-12.5, -11.7, 18.99, 2.2, 2.43, .88, gold)
    for x in (-12.54, -11.46):
        box(x, -11.7, 12.5, .085, .085, 11, dark)
    box(-12, -11.7, 7.1, 1.52, .93, 1.65, sun)
    for i in range(3):
        x = -12.72+i*.44
        m.paint([(x, -11.21, 6.36), (x+.2, -11.21, 6.36),
                 (x+.51, -11.21, 7.84), (x+.31, -11.21, 7.84)], dark)
    hook = [(-12, 6.35), (-12, 6), (-12.43, 5.6), (-12.35, 5.15), (-11.79, 5), (-11.48, 5.52)]
    for (x, h), (u, v) in zip(hook, hook[1:]):
        m.girder((x, -11.7, h), (u, -11.7, v), .23, dark)

    # Rolling access stand with open grated stair, handrails and cross bracing.
    box(-14.6, 1, 3.85, 4.2, 9, .44, blue)
    for x in (-16.51, -12.69):
        for f in (-3.26, 1, 5.26):
            box(x, f, 2.72, .21, .21, 5.24, zinc)
            box(x, f, .38, .42, .56, .58, rubber)
        for h in (4.7, 5.3):
            box(x, 1, h, .12, 8.65, .12, sun)
            m.girder((x, 5.25, h), (x, 11.3, h-3.75), .15, sun)
        m.girder((x, -3.26, .65), (x, 1, 3.76), .16, STEEL)
        m.girder((x, 5.26, .65), (x, 1, 3.76), .16, STEEL)
        m.girder((x, 5.25, 3.8), (x, 11.36, .17), .25, blue)
        box(x, 11.22, .87, .16, .16, 1.49, zinc)
    for h in (4.7, 5.3):
        box(-14.6, -3.26, h, 3.9, .13, .13, sun)
    for i in range(13):
        box(-14.6, 5.67+i*.45, 3.71-i*.29, 3.78, .46, .16, silver)

    # Tool carts, castors, drawer pulls and a pair of looped pneumatic lines.
    for x, f in ((14.5, 7), (16, 11), (-15, -6.8), (15.4, -8)):
        m.stripe(x, f, 4.13, 2.09, .086, FRAME)
        for u in (-1.27, 1.27):
            for v in (-.53, .53):
                box(x+u, f+v, .35, .46, .32, .52, rubber)
        box(x, f, 1.28, 3.44, 1.55, 1.66, red)
        box(x, f, 2.16, 3.64, 1.69, .17, dark)
        for i in range(4):
            face_panel(m, x, f+.79, .72+i*.37, 3.16, .28, "8e2d21")
            face_panel(m, x, f+.82, .81+i*.37, 2.78, .063, silver)
        box(x+1.18, f, 2.44, .78, .86, .42, gold)
    for f, tint in ((1, rubber), (2, amber)):
        points = [(15+2.37*u, f+1.69*v, .18) for u, v in oval(16)]
        for a, b in zip(points, points[1:]+[(12, f-.25, .18)]):
            m.girder(a, b, .17, tint)
    return m.finish()
