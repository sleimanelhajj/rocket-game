"""Sculpted panels, embossed fasteners and optional cosmetic layers for WX-17."""
from math import cos, sin, tau
from hero_mesh import Surface, SIDE, DEEP, DARK, LIGHT, SKIN, WARM, COLD, GOLD, TOP, radial, clipped


def boss(mesh, a, y, t, height, radius, colour=COLD):
    """One continuous turned rim and a genuinely inset hexagonal head."""
    if not mesh.inserts:
        mesh.inserts = Surface()
    insert = mesh.inserts
    angles = [tau*i/12 for i in range(12)]
    for j, (r,h,key) in enumerate([(1,-.46,DEEP), (1,.02,DEEP), (.83,.052,DEEP),
                                 (.75,.12,colour), (.67,.19,colour), (.35,.19,colour),
                                 (.28,.11,DARK), (.28,-.045,DEEP)]):
        def point(i, angle):
            d = r * radius * (.866 if j >= 5 and i%2 else 1)
            return radial(a, y+d*cos(angle), height+radius*h, t+d*sin(angle))
        points = insert.row(point(i,v) for i,v in enumerate(angles))
        if j:
            insert.bridge(previous, points, key)
        if j in (0,7):
            insert.face(points, insert.chart(DEEP, 2*radius, 2*radius),
                        [(radius*(1+cos(v)),radius*(1+sin(v))) for v in angles])
        previous = points


def door(a, plates, fittings):
    # Asymmetric stepped rebate with a floating enamel lid and two flush latches.
    plates.saddle(a, [(.598,.043,.246,.261), (.652,.095,.246,.261),
                      (1.043,.095,.246,.261), (1.093,.043,.246,.261)], SIDE)
    plates.plate(a, .611, 1.079, .17, .252, .265, DARK, .044)
    plates.plate(a, .619, 1.076, .161, .257, .269, SKIN, .041, edge=COLD)
    for t in (-.048,.048):
        for y in (.68,1.01):
            boss(fittings, a, y, t, .269, .009)
    fittings.plate(a, .761, .916, .077, .267, .271, DARK, .012)
    fittings.plate(a, .768, .909, .065, .268, .273, DEEP, .009)
    fittings.plate(a, .774, .865, .05, .271, .278, COLD, .005)
    fittings.plate(a, .816, .836, .051, .276, .279, GOLD, .002)
    for k in range(3):
        fittings.plate(a, .786+k*.007, .789+k*.007, .038, .277, .2795, SIDE, 0)
    for n in range(3):
        fittings.plate(a, .935+.012*n, .941+.012*n, .044, .267, .27, SIDE, .001)


def cheek(a, plates, fittings):
    # Slim overlapping flanks with a tapered reveal. Broken up at the waist.
    plates.saddle(a, [(-1.207,.012,.252,.257), (-1.076,.043,.251,.281),
                      (.317,.044,.25,.283), (.406,.022,.25,.278),
                      (1.022,.022,.25,.278), (1.145,.011,.249,.256)], DARK)
    plates.saddle(a, [(-1.138,.018,.262,.271), (-1.028,.036,.259,.286),
                      (.026,.036,.26,.286), (.121,.012,.26,.286)], SKIN)
    plates.plate(a, .166, .323, .048, .278, .288, SIDE, .016)
    for t in (-.012,.012):
        fittings.plate(a, .457, .989, .009, .276, .281, COLD, .004, t)
    for y in (-.958, -.064, .204, .277):
        boss(fittings, a, y, 0, .288 if y>0 else .286, .01)


def crown(plates, fittings):
    # Recesses alternate with broad, clean faces. This is the chase camera side.
    plates.saddle(TOP, [(-1.0,.032,.25,.259), (-.85,.065,.25,.294),
                        (-.65,.078,.25,.307), (.60,.078,.25,.307),
                        (.77,.064,.25,.30), (1.394,.064,.25,.30),
                        (1.674,.026,.25,.259)], DARK)
    for s in (-1, 1):
        a = TOP + .327*s
        plates.saddle(a, [(-.897,.012,.252,.26), (-.733,.031,.251,.301),
                          (.301,.031,.251,.301), (.44,.024,.25,.29),
                          (1.34,.024,.25,.287), (1.55,.011,.25,.258)], SIDE, DARK, lip=COLD)
        fittings.plate(a, -.501, .253, .014, .299, .304, COLD, .006)
        for y in (-.679, .319):
            boss(fittings, a, y, 0, .301, .012)
    plates.plate(TOP, -.692, .444, .124, .299, .314, DEEP, .023)
    plates.plaque(clipped(-.678, .431, .104, .017),
                  lambda y,t,h: radial(TOP, y, h, t), .312, .321,
                  "SPINE", COLD, DARK, True)
    plates.plate(TOP, .468, .689, .102, .281, .312, SIDE, .016)
    for y in (.496,.659):
        boss(fittings, TOP, y, 0, .312, .012)
    fittings.plate(TOP, .562, .588, .102, .309, .314, GOLD, .003)
    plates.plate(TOP, .788, 1.321, .104, .296, .308, DEEP, .014)
    for i in range(8):
        y = .803 + .061*i
        plates.saddle(TOP, [(y,.046,.302,.31), (y+.048,.046,.299,.32)], SIDE, DARK, 4)


def cladding(parent, mat):
    plates, fittings = Surface(), Surface()
    for a in [0, 2*TOP]:
        door(a, plates, fittings)
    for a in [-.8, 2*TOP+.8]:
        cheek(a, plates, fittings)
    crown(plates, fittings)
    # Quiet underside, deliberately clear of the pad.
    plates.saddle(-TOP, [(-1.74,.023,.249,.258), (-1.635,.054,.25,.27),
                         (.417,.054,.25,.27), (.58,.023,.249,.258)], SIDE, DARK)
    fittings.plate(-TOP, -1.553, .365, .038, .266, .274, DARK, .01)
    for y in (-1.488, -1.415, .227, .304):
        boss(fittings, -TOP, y, 0, .274, .011)
    plates.build("Crown and access panels", parent, mat, .0032)
    fittings.build("Latches and edge details", parent, mat, .00045)


def closures(parent, mat):
    pads, bright = Surface(), Surface()
    for y, turn in [(-1.903,.38), (1.205,.07)]:
        for k in range(6):
            a = k*tau/6+turn
            pads.saddle(a, [(y-.069,.021,.248,.267), (y-.049,.042,.248,.286),
                            (y+.042,.042,.248,.286), (y+.065,.028,.248,.269)], DARK)
            pads.plate(a, y-.047, y+.041, .066, .281, .292, COLD, .01)
            bright.plate(a, y-.034, y-.006, .069, .29, .295, GOLD, .002)
            boss(bright, a, y+.019, 0, .292, .012)
    pads.build("Shoulder clips", parent, mat, .0032)
    bright.build("Ochre witness tabs", parent, mat, .0006)


def fluting(parent, mat):
    panels, rims = Surface(), Surface()
    # Broad swept petals nest into the graphite underlayer.
    for i in range(8):
        a = i*tau/8
        start = 1.828 if i%2 else 1.79
        panels.saddle(a, [(start,.028,.248,.257), (1.886,.094,.242,.271),
                          (2.176,.091,.229,.268), (2.344,.083,.211,.252),
                          (2.395,.074,.206,.246), (2.466,.058,.196,.23),
                          (2.492,.034,.181,.218)],
                      SIDE if i%2 else SKIN, DARK, 10, True, COLD)
        if i%2:
            panels.saddle(a, [(1.976,.032,.238,.27), (2.023,.039,.239,.275),
                              (2.248,.037,.228,.273), (2.347,.017,.2,.253)], DARK,
                          SIDE, lip=COLD)
            for k in range(4):
                y = 2.052 + .029*k
                rims.plate(a, y, y+.007, .063, .271, .277, SIDE, .002)
            boss(rims, a, 2.201, 0, .274, .012, WARM)
            boss(rims, a, 1.938, 0, .271, .011)
        else:
            panels.saddle(a, [(2.002,.025,.234,.271), (2.036,.044,.222,.276),
                              (2.167,.044,.224,.275), (2.389,.044,.197,.254),
                              (2.472,.037,.191,.236), (2.522,.024,.176,.207)], DARK, SIDE)
            for t in (-.039,.039):
                boss(rims, a, 1.948, t, .267, .012)
            rims.plate(a, 2.062, 2.103, .079, .271, .278, SIDE, .004)
            rims.plate(a, 2.081, 2.099, .078, .276, .279, GOLD, 0)
    panels.build("Overlapping enamel petals", parent, mat, .00145)
    rims.build("Petal hardware", parent, mat, .0008)


def rim(parent, mat, base, long):
    lobes = Surface()
    for j in range(12):
        a = j*tau/12
        b = base
        if long:
            lobes.saddle(a, [(b-.197,.048,.221,.252), (b-.157,.057,.211,.253),
                             (b-.121,.049,.191,.23), (b-.078,.028,.167,.192)],
                          DARK if j%3 else SIDE, DEEP, 6, True)
        lobe = WARM if j%3 == 0 else DARK
        lobes.saddle(a, [(b-.145,.03,.162,.182), (b-.094,.041,.161,.18),
                         (b-.036,.037,.151,.168), (b-.023,.032,.149,.164)],
                     lobe, DARK, 5, True, COLD)
    lobes.build("Fluted metal reveal", parent, mat, .0019)


def cuff(parent, mat):
    plates, fixtures = Surface(), Surface()
    for i in range(10):
        a = tau*i/10
        plates.saddle(a, [(2.875,.024,.237,.247), (2.923,.072,.236,.263),
                          (3.181,.07,.236,.263), (3.242,.048,.225,.252),
                          (3.27,.031,.225,.243)],
                      SIDE if i%5 else DARK, DARK, 6, True, COLD)
        if i%5 == 0:
            plates.plate(a, 2.935, 3.164, .095, .25, .266, SIDE, .017)
            for y in (2.966, 3.118):
                boss(fixtures, a, y, 0, .266, .012)
            fixtures.plate(a, 3.036, 3.066, .095, .264, .267, GOLD, .003)
        else:
            boss(fixtures, a, 2.965, 0, .263, .012)
    plates.build("Aft scallops", parent, mat, .00145)
    fixtures.build("Recessed heel latches", parent, mat, .00055)


def upgrades(parent, mat):
    fins, wings, trim = Surface(), Surface(), Surface()
    for i in range(4):
        a = tau*(i+.5)/4
        def face(r, y, h):
            return radial(a, -y, r, h * (1.15-.7*r))
        plan = [(.207,-2.02), (.315,-2.04), (.599,-2.305), (.62,-2.348),
                (.62,-2.577), (.579,-2.62), (.425,-2.62), (.207,-2.566)]
        fins.plaque(plan, face, -.017, .017, "FIN", DARK, art=True)
        fins.plaque([(.212,-2.061), (.294,-2.084), (.336,-2.155),
                     (.336,-2.552), (.212,-2.534)], face, -.026, .026, DARK, COLD)
        fins.plaque([(.324,-2.145), (.338,-2.161), (.338,-2.51), (.324,-2.51)],
                    face, -.029, .029, COLD)
        for y in (-2.16,-2.46):
            fins.plaque(clipped(.291,.314,.03,.007,y), face, -.029, .029, SIDE)
    for sign in (-1,1):
        def deck(x, y, h):
            return x*sign, -y, -.11 + h*(1.17-.41*x)
        wings.plaque([(.187,.421), (.419,.421), (1.279,.337), (1.335,.281),
                      (1.335,.073), (1.30,.038), (.71,.038), (.39,.055), (.187,.055)],
                     deck, -.018, .018, "WING", DARK, art=True)
        wings.plaque([(.186,.46), (.32,.46), (.435,.337), (.43,.049),
                      (.37,.01), (.186,.01)], deck, -.032, .032, SIDE, DARK)
        wings.plaque([(.27,.441), (.315,.421), (.315,.041), (.27,.035)],
                     deck, -.036, .036, DARK)
        wings.plaque([(.287,.433), (.303,.425), (.303,.042), (.287,.041)],
                     deck, -.04, .04, COLD)
        for y in (.091,.331):
            wings.plaque(clipped(.344,.374,.03,.008,y), deck, -.035, .035, DARK)
        wings.plaque(clipped(.39,.414,.155,.008,.205), deck, -.036, .036, DARK)
    trim.saddle(-TOP, [(.777,.073,.237,.276), (.805,.115,.234,.349),
                      (1.01,.114,.235,.346), (1.552,.067,.24,.264)], SIDE, DARK)
    trim.plate(-TOP, .815, .952, .163, .34, .355, DARK, .021)
    for i in range(5):
        trim.plate(-TOP, .826+.024*i, .836+.024*i, .142, .352, .359, COLD, 0)
    for mesh, name in [(fins,"fins"), (wings,"wings"), (trim,"intake")]:
        mesh.build(name, parent, mat, .0022)
