"""Parked, unarmed concept aircraft for the two open bays. See course-art.md.

Loaded by build_course_01 with the common Model drawing context. All contours
use local (right, forward, up) coordinates. Paint and glazing share one atlas
of face colours with the other scenery.
"""
from math import cos, pi, sin


def jet(name, alt):
    m = Model(name)
    shade, base, top, edge, seam = (
        ("39434d", "586675", "70828d", "89969c", "445260") if alt else
        ("536270", "778994", "92a4ab", "a9b8bb", "637786")
    )
    dark, rubber, alloy, dull = "171f27", "21272b", "a2a9a8", "465058"
    accent = "997356" if alt else "566b7a"

    def wheel(x, y, radius, width):
        profile = [(-.45, .48, dull), (-.44, .63, rubber), (-.51, .82, rubber),
                   (-.4, .96, rubber), (-.27, 1, dark), (.27, 1, rubber),
                   (.4, .96, rubber), (.51, .82, rubber), (.44, .63, alloy),
                   (.46, .57, dull), (.39, .46, seam), (.39, .26, alloy),
                   (.53, .19, dull)]
        sign = -1 if x < 0 else 1
        m.loft([[(x+sign*dx*width, y+radius*r*u, radius*(1+v*r)) for u, v in oval(16)]
                for dx, r, _ in profile], [p[2] for p in profile])

    def shell(contours, colour):
        """Colour by arc as well as by station, retaining shared vertices."""
        rings = [m.loop(points) for points in contours]
        m.face(rings[0][::-1], colour(0, 0))
        for i, (a, b) in enumerate(zip(rings, rings[1:])):
            for j in range(len(a)):
                k = (j + 1) % len(a)
                m.face([a[j], a[k], b[k], b[j]], colour(i, j))
        m.face(rings[-1], colour(len(rings)-2, 0))

    # Slightly flattened belly and continuously changing shoulder line.
    spine = [
        (-10.25, .62, .55, 2.25), (-9.8, .91, .77, 2.24),
        (-8.65, 1.19, .92, 2.26), (-7.3, 1.38, 1.03, 2.28),
        (-6.12, 1.44, 1.07, 2.3), (-6.06, 1.44, 1.07, 2.3),
        (-4.3, 1.53, 1.14, 2.32), (-2.1, 1.57, 1.21, 2.34),
        (-.9, 1.51, 1.24, 2.36), (-.84, 1.51, 1.24, 2.36),
        (1, 1.32, 1.23, 2.36), (2.8, 1.09, 1.16, 2.35),
        (4.35, .98, 1.09, 2.32), (5.55, .93, .98, 2.29),
        (6.7, .86, .86, 2.25), (7.45, .8, .78, 2.22),
        (7.51, .798, .774, 2.22), (8.58, .64, .633, 2.18),
        (9.63, .415, .437, 2.12), (10.47, .19, .21, 2.08),
        (10.91, .057, .07, 2.055), (11, .015, .02, 2.05),
    ]

    def body_tone(band, j):
        upper = sin((j+.5)*pi/12)
        if band in (4, 8, 15):
            return seam
        if band > 15:
            return base if upper > .25 else shade
        if upper < -.48:
            return shade
        if upper < .52:
            return base
        return edge if upper > .92 and band < 8 else top

    shell([[(x*w*(1+.08*max(0, -h)), y, z+h*r) for x, h in oval(24)]
           for y, w, r, z in spine], body_tone)

    # Raised arch of dark glass. The horizon, recessed seat silhouettes and
    # reflected skylights are baked into the panes, visible from overhead.
    cabin = [(1.0, .46, 3.31, .29), (1.52, .625, 3.23, .55),
             (2.18, .76, 3.16, .824), (2.28, .77, 3.15, .86),
             (2.99, .824, 3.10, 1.048), (3.58, .829, 3.09, 1.115),
             (3.67, .83, 3.085, 1.125), (4.3, .796, 3.05, 1.123),
             (4.95, .74, 3., 1.04), (5.2, .705, 2.97, 1.),
             (5.29, .692, 2.964, .977), (5.81, .591, 2.95, .792),
             (6.3, .46, 2.927, .543), (6.95, .282, 2.92, .21),
             (7.16, .176, 2.89, .097)]
    panes = ("283a44", "1c2c36", "1b2c39", "2c4555", "375568", "507185",
             "5d7c8b", "415967", "30444d", "304452", "405765", "4a6273",
             "3c5160", "293a47", "22323a", "182930", "24353b", "293940")

    def glass(i, j):
        if j in (0, 17, 18):
            return seam
        if i < 2 or i == 13:
            return top if 4 < j < 13 else base
        if i in (2, 9) or (alt and i == 5):
            return shade if j < 5 or j > 12 else top
        if j in (7, 8, 9, 10) and i in (3, 6):
            return "24333d"
        if j == 5 and i in (7, 8, 10):
            return "88a2ae"
        return panes[j]

    shell([[(w*cos(pi*j/18), y, z+r*sin(pi*j/18)) for j in range(19)]
           for y, w, z, r in cabin], glass)

    # Each wing is a series of cross-sections. Use the same surface to place
    # narrow panel seams, the two-tone scallops and the painted bay emblem.
    section = [(0, 0), (.045, .32), (.24, .74), (.255, .76), (.49, 1),
               (.7, .99), (.865, .76), (.954, .49), (.995, .20), (1, 0),
               (.98, -.34), (.8, -.58), (.52, -.59), (.24, -.33), (.04, -.105)]

    def swept_panel(rows, side, upright=False):
        def point(row, fraction, height):
            x, back, front, z, depth = row
            if upright:
                x += height*depth
            else:
                z += height*depth
            return (x*side, back+(front-back)*fraction, z)

        def plate(i, j):
            if j >= 9:
                return shade
            if j == 2 or i in (2, 5):
                return seam
            if i == len(rows)-2:
                return accent
            if j >= 7:
                return edge
            if j in (0, 1) or (j >= 5 and i in (1, 4)):
                return base
            if upright:
                return base if side == 1 else shade
            return top

        shell([[point(r, f, h) for f, h in section] for r in rows], plate)

    for side in (-1, 1):
        wing = [
            (.61, -5.86, 6.75, 2.31, .66), (1.42, -5.72, 5.06, 2.35, .57),
            (2.59, -5.3, 2.11, 2.43, .35), (2.65, -5.28, 2.06, 2.43, .35),
            (3.43, -5.06, 1.33, 2.43, .285), (5.16, -5.11, -.41, 2.42, .21),
            (5.21, -5.11, -.46, 2.42, .209), (6.22, -5.18, -1.53, 2.40, .172),
            (7.28, -5.27, -2.7, 2.38, .105), (7.49, -5.2, -3, 2.4, .06)]
        if alt:
            wing = [(x, a+.22*x-.7, b+.13*x, z+.022*x, d)
                    if x > 2 else (x, a, b, z, d) for x, a, b, z, d in wing]
        swept_panel(wing, side)
        swept_panel([(.66, -10.31, -5.13, 2.27, .26), (1.75, -10.48, -5.86, 2.28, .21),
                     (3.16, -10.73, -7.59, 2.31, .144), (3.20, -10.73, -7.63, 2.31, .144),
                     (4.49, -10.83, -9.25, 2.33, .083), (4.55, -10.79, -9.38, 2.35, .068)], side)

        # A small, original folded-ribbon mark follows the sloped upper panels.
        a, b = wing[3:5]
        def motif(u, v):
            x, back, front, z, depth = [lo+(hi-lo)*u for lo, hi in zip(a, b)]
            return (side*x, back+(front-back)*v, z+depth+.018)
        for offset in (0, .078):
            m.paint([motif(u, offset+v) for u, v in
                     ((.1, .52), (.49, .59), (.9, .52), (.9, .555), (.49, .63), (.1, .555))],
                    edge if offset else shade)

        # Blended cheek and rear fairing, nested rim and recessed dark face.
        shoulders = [(-9.41, .93, .63, .65), (-8.6, 1.05, .75, .76),
                     (-7.0, 1.12, .87, .88), (-5.23, 1.13, .92, .91),
                     (-3.1, 1.21, .92, .93), (-.5, 1.27, .87, .88),
                     (.8, 1.35, .742, .792), (2.6, 1.355, .69, .649),
                     (2.75, 1.36, .651, .615), (2.77, 1.36, .563, .534),
                     (2.51, 1.36, .515, .482)]
        def cheek(i, j):
            if i >= 9:
                return dark
            if i == 8:
                return edge
            if i == 7:
                return dull
            return (top if i != 3 else base) if j < 8 else shade
        shell([[(side*(x+w*u), y+.3*v, 2.2+r*v) for u, v in oval(16)]
               for y, x, w, r in shoulders], cheek)

        collars = [(-9.17, .71, shade), (-9.63, .706, dull), (-9.7, .72, alloy),
                   (-9.81, .704, dull), (-10.35, .658, dull), (-10.42, .581, seam),
                   (-10.402, .50, dark), (-10.22, .41, dark)]
        shell([[(side*(.94+x*r), y, 2.23+v*r) for x, v in oval(20)] for y, r, _ in collars],
              lambda i, j: "616d73" if i == 3 and j % 2 else collars[i][2])

        # Flush service panels, weathered grills and inset pale edge lights.
        for y in (-3.41, -2.45):
            for j in range(5):
                m.stripe(side*1.21, y+j*.14, .525, .07, 3.15, dull)
        for j in range(5):
            y = 3.15+j*.19
            m.girder((side*1.085, y, 2.68), (side*1.107, y-.07, 2.97), .045, shade)
        x, _, front, z, _ = wing[-1]
        m.girder((side*(x-.085), front-.25, z+.05), (side*x, front, z+.015),
                 .078, "827a65" if side > 0 else "9a6460")

        # Articulated-looking supports and tapered parked wheel doors.
        wheel(side*1.97, -2.12, .483, .343)
        m.girder((side*1.84, -2.12, .48), (side*1.51, -2.02, 1.81), .174, alloy)
        m.girder((side*1.79, -2.1, .68), (side*1.44, -.97, 1.67), .118, dull)
        m.flank([(-2.61, .84), (-1.83, .84), (-1.45, 1.8), (-2.72, 1.8)],
                1.64*side, 1.71*side, base)

    # A swept centre sail on the graphite variant, two canted sails on the grey.
    for side in ((1,) if alt else (-1, 1)):
        sail = [(2.52, -9.85, -3.58, .273), (3.26, -9.84, -4.72, .187),
                (3.79, -9.88, -5.75, .154), (3.84, -9.88, -5.8, .154),
                (4.66, -9.98, -6.9, .112), (5.21, -10.05, -7.48, .088),
                (5.28, -10.05, -7.53, .083), (5.81, -10.11, -8.18, .058),
                (5.99, -10.08, -8.43, .042)]
        swept_panel([(0 if alt else .61+.245*z, a, b, z, d)
                     for z, a, b, d in sail], side, True)
    wheel(0, 5.92, .354, .255)
    m.girder((-.15, 5.92, .33), (-.15, 5.63, 1.59), .146, alloy)
    m.girder((-.15, 5.88, .64), (-.15, 4.93, 1.53), .09, dull)
    m.girder((-.17, 5.92, .35), (.075, 5.92, .35), .09, dull)
    m.flank([(5.55, .8), (6.15, .96), (6.21, 1.68), (5., 1.51)], .203, .254, base)

    obj = m.finish()
    mesh = obj.data
    mesh.set_sharp_from_angle(angle=.62)
    mesh.polygons.foreach_set("use_smooth", [True]*len(mesh.polygons))
    mesh.update()
    return obj
