"""New Shepard NS-13. Original exterior illustration for the civil flight scene.

Run in a clean Blender session. All points are authored in Z-up space. A material
batch shares a pivot with its parent so no transforms need baking at export.
"""
from collections import defaultdict
from math import cos, sin, radians, tau, pi, sqrt
from pathlib import Path

import bpy

OUT = Path(__file__).resolve().parents[2] / "public/assets/models/new-shepard.glb"
FRONT = radians(21)
R = 1.655
WHITE, PEARL, INK, RUBBER, SEAM = "Porcelain", "SilverWhite", "OriginBlue", "Carbon", "Joints"
METAL, GLASS, GOLD, RED, SABLE = "Titanium", "SapphireGlass", "Ochre", "Signal", "Plume"
# Display-space paint samples, roughness, metallic fraction.
PAINT = {
    WHITE: ("faf9f5", .44, .05), PEARL: ("d9dcde", .36, .19),
    INK: ("144dba", .41, .04), RUBBER: ("191e28", .65, .02),
    SEAM: ("838489", .55, .18), METAL: ("bfc3c6", .31, .72),
    GLASS: ("375c80", .135, .45), GOLD: ("c79750", .39, .48),
    RED: ("ab3639", .53, .03), SABLE: ("243357", .55, .07),
}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
batches = defaultdict(lambda: ([], [], [], []))


def material(name):
    hex_code, roughness, metallic = PAINT[name]
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    # Blender exports the vertex colours as a multiplier on this linear paint.
    rgb = [int(hex_code[i:i+2], 16) / 255 for i in (0, 2, 4)]
    shader.inputs["Base Color"].default_value = [((c+.055)/1.055)**2.4 for c in rgb] + [1]
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


def assemble():
    palette = {name: material(name) for name in PAINT}
    for name in ("Booster", "Capsule"):
        root = bpy.data.objects.new(name, None)
        scene.collection.objects.link(root)
        for (section, paint), (verts, faces, shades, smooth) in batches.items():
            if section != name:
                continue
            mesh = bpy.data.meshes.new(name + " " + paint)
            mesh.from_pydata(verts, [], faces)
            mesh.materials.append(palette[paint])
            mesh.polygons.foreach_set("use_smooth", smooth)
            attribute = mesh.color_attributes.new(name="Wear", type="BYTE_COLOR", domain="POINT")
            for cell, shade in zip(attribute.data, shades):
                rgb = shade if isinstance(shade, tuple) else (shade,)*3
                cell.color = (*rgb, 1)
            mesh.update()
            obj = bpy.data.objects.new(mesh.name, mesh)
            scene.collection.objects.link(obj)
            obj.parent = root


def add(paint, points, polygons, shade=1., smooth=True):
    verts, faces, shades, smoothing = batches[section, paint]
    k = len(verts)
    verts.extend(points)
    shades.extend(shade if isinstance(shade, list) else [shade]*len(points))
    for face in polygons:
        faces.append(tuple(i+k for i in face))
        smoothing.append(smooth)


def join(n, count, loop=True):
    """Quads between successive cross-sections with matching point counts."""
    for base in range(0, n*(count-1), n):
        for i in range(n if loop else n-1):
            a, b = base+i, base+(i+1)%n
            yield a, b, b+n, a+n


def xyz(angle, radius, z, dx=0):
    return (radius*sin(angle)+dx*cos(angle), -radius*cos(angle)+dx*sin(angle), z)


def patina(a, z):
    """Warm, broken staining, strongest on the lower part of the reused paint."""
    t = max(0, min(1, (2.64-z)/2.55))
    f = .54 + .21*sin(22*a+z*.72) + .14*sin(37*a-z*.4) + .11*cos(7*a+z)
    soot = t**1.17*(.76*f+.30)
    return 1-.84*soot, .992-soot, .984-soot*1.045


def revolve(paint, profile, shade=1., n=88, bottom=False, top=False):
    points, colors = [], []
    for z, r in profile:
        for i in range(n):
            a = tau*i/n
            points.append(xyz(a, r, z))
            colors.append(shade(a, z) if callable(shade) else shade)
    faces = list(join(n, len(profile)))
    if bottom:
        faces.append(tuple(reversed(range(n))))
    if top:
        faces.append(tuple(range(len(points)-n, len(points))))
    add(paint, points, faces, colors)


def band(mat, z, r, width, shade=1., n=88):
    revolve(mat, [(z-width/2, r), (z+width/2, r)], shade, n)


def ribbon(mat, a, path, radius, shade=1.):
    """A curved stripe specified by left and right edges in unrolled space."""
    pts = [xyz(a+x/R, radius, z) for left, right, z in path for x in (left, right)]
    add(mat, pts, join(2, len(path), False), shade)


def rectangle(mat, a, x, z, w, h, r=R+.008, shade=1.):
    ribbon(mat, a, [(x-w/2, x+w/2, z-h/2), (x-w/2, x+w/2, z+h/2)], r, shade)


def rail(mat, a, profile, shade=1.):
    """Soft bevel around the long edges of a raised panel or seam."""
    points = []
    for z, r0, r1, width in profile:
        b = min(width*.24, (r1-r0)*.38)
        h = width/2
        for u, r in [(-h, r0), (-h, r1-b), (b-h, r1), (h-b, r1), (h, r1-b), (h, r0)]:
            points.append(xyz(a, r, z, u))
    end = len(points)
    faces = [*join(6, len(profile)), tuple(reversed(range(6))), tuple(range(end-6,end))]
    add(mat, points, faces, shade, False)


def outline(mat, angle, z, width, height, rounding, surface, shade=1., taper=0., steps=3):
    """Rounded frames laid over a curved surface, specified outside to inside."""
    pts, colors = [], []
    hx, hz = width/2-rounding, height/2-rounding
    for inset, offset in surface:
        for i, (dx, dz) in enumerate(((hx, hz), (-hx, hz), (-hx, -hz), (hx, -hz))):
            for k in range(steps+1):
                t = (i+k/steps)*pi/2
                x, y = dx+cos(t)*(rounding-inset), dz+sin(t)*(rounding-inset)
                r = radius_at(z+y) if section == "Capsule" else R
                pts.append(xyz(angle+x*(1-taper*y)/r, r+offset, z+y))
                colors.append(shade(x, y) if callable(shade) else shade)
    add(mat, pts, join((steps+1)*4, len(surface)), colors)


def hatch(angle, z, width, height, offset=.009):
    corner = min(.085, width*.24, height*.24)
    outline(SEAM, angle, z, width, height, corner, [(0,offset), (.014,offset)])
    outline(PEARL, angle, z, width, height, corner, [(.014,offset), (.025,offset+.004)])


def letter(a, bottom, c, w, h):
    # A narrow geometric sans, drawn from strokes. The baseline rises up the side.
    def stroke(points):
        # Subdivide long strokes to keep the ink close to the curved paint.
        length = max(abs(points[i][1]-points[i-1][1]) for i in range(4))
        if abs(points[0][1]-points[1][1]) > abs(points[1][1]-points[2][1]):
            points = points[1:]+points[:1]
        n = 1+int(length*6)
        path = []
        for i in range(n+1):
            for (x0,y0),(x1,y1) in [(points[0],points[3]),(points[1],points[2])]:
                u = (.5-y0-(y1-y0)*i/n)*h
                v = bottom+(x0+(x1-x0)*i/n)*w
                path.append(xyz(a+u/R, R+.007, v))
        add(INK, path, join(2, n+1, False))

    def bar(x, y, x1, y1):
        stroke([(x,y), (x1,y), (x1,y1), (x,y1)])

    def arc(x, y, rx, ry, start, end):
        def pos(i, inner):
            t = pi*(start+(end-start)*i/10)
            return x+(rx-inner*.22)*cos(t), y+(ry-inner*.134)*sin(t)
        for i in range(10):
            stroke([pos(i,0), pos(i+1,0), pos(i+1,1), pos(i,1)])

    if c in "BLERN":
        bar(0,0,.22,1)
    if c in "LE":
        bar(.22,0,1,.146)
    if c == "E":
        bar(.22,.44,.88,.584)
        bar(.22,.854,1,1)
    if c == "I":
        bar(0,0,1,1)
    if c == "N":
        bar(.78,0,1,1)
        stroke([(.22,.64), (.78,0), (.78,.36), (.22,1)])
    if c in "BR":
        for y in ([.48,0] if c == "B" else [.48]):
            bar(.22,y,.68,y+.134)
            bar(.22,y+.386,.68,y+.52)
            arc(.68, y+.26, .32,.26, -.5, .5)
    if c == "R":
        stroke([(.41,.48),(.68,0),(.95,0),(.66,.48)])
    if c == "U":
        bar(0,.33,.22,1)
        bar(.78,.33,1,1)
        arc(.5,.33,.5,.33,1,2)
    if c in "OG":
        arc(.5,.69,.5,.31,.14 if c=="G" else 0,1)
        arc(.5,.31,.5,.31,1,2)
        bar(0,.31,.22,.69)
        if c == "G":
            bar(.78,.31,1,.5)
            bar(.5,.435,.78,.565)
            bar(.78,.5,1,.565)
        else:
            bar(.78,.31,1,.69)


def livery(a):
    z = 9.125
    for c in "BLUE ORIGIN":
        if c == " ":
            z += .113
        else:
            w = .083 if c == "I" else .265
            letter(a-.19, z, c, w, .482)
            z += w+.088

    # The quill arcs across the face of the hull towards the right shoulder.
    def spine(t):
        return -1.45 + 6.08*t - 1.23*t*t, 2.16 + 5.25*t + 5.28*t*t

    def paint_band(s, e, width, skew, root, tip):
        path, shades = [], []
        for i in range(96):
            t = s+(e-s)*i/95
            x, z = spine(t)
            d = width*(1-.81*t)
            path.append((x+skew-d, x+skew+d, z))
            shades.extend([root+(tip-root)*t]*2)
        ribbon(SABLE, a, path, R+.013, shades)

    paint_band(.015, .977, .121, 0, .95, .48)
    # Each asymmetrical tapered barb follows the cylindrical surface. Narrow
    # irregular breaks in the ink give the oversized feather its ragged edge.
    for side in (-1, 1):
        for j in range(15):
            base = .235 + .048*j + side*.005
            fullness = sin((j+1)*pi/17)**.45
            spread = (1.18 if side == 1 else 1.57)*fullness
            reach = (.054 if side == 1 else .114)*fullness
            if j in (2, 8, 12):
                spread *= .85
            points, colors = [], []
            for i in range(11):
                k = i/10
                t = base+reach*k
                for high in ((0, 1) if side == 1 else (1, 0)):
                    ds = .043*(1-k**2.6)+.002
                    x, z = spine(t+ds*high)
                    x += side*(.143*(1-base*.78)+spread*(k-.22*k*k))
                    z += k*k*(.45 if side < 0 else -.33)
                    points.append(xyz(a+x/R, R+.016, z))
                    colors.append(.58+.18*sin(j*6.92)+k*.17)
            # The pairs are arranged vertically. Reverse the strip for an
            # outward normal on both sides of the spine.
            add(SABLE, points, [p[::-1] for p in join(2,11,False)], colors)


def hull():
    # Rolled circular edges cast small highlights even under distant sky light.
    revolve(RUBBER, [(0,.77),(.044,.78),(.18,.78),(.26,.74)], bottom=True)
    for z in (.024, .082, .143):
        band(METAL, z, .786, .016, .36)
    revolve(SEAM, [(.14,.75),(.22,1.39),(.26,1.48),(.33,1.56)], .38)
    revolve(PEARL, [(.31,1.53),(.355,1.604),(.421,1.642),(.46,R),(.49,R)], .47)
    revolve(WHITE, [(z,R) for z in (.488,.59,.74,.85,.99,1.15,1.29,1.55,1.75,2,2.38,2.65,4.64,9.1,12.59,13.37)], patina)
    for z in (.56, .79, 2.50, 2.57, 8.43, 8.48, 12.88, 13.31):
        band(SEAM if z < 1 or z > 13 else PEARL, z, R+.004, .013)
    for i in range(16):
        a = FRONT+tau*i/16
        rectangle(PEARL,a+.08,0,1.54,.011,1.88,shade=.7)
        rectangle(PEARL,a+.08,0,12.93,.012,.77,shade=.91)
        for z in (.705, 2.43, 13.23):
            rectangle(SEAM,a+.08,0,z,.025,.029)
        if i%4 == 0:
            hatch(a, 1.42, .47, .84)
            hatch(a+.31, 2.12, .235, .27)
            for j in range(4):
                rectangle(SEAM, a, -.027, 1.39+.047*j, .24, .018, R+.021)
            for u in (-.18, .18):
                rectangle(METAL,a,u,.973,.085,.031)
    for a in (FRONT, FRONT+pi):
        livery(a)
        flag(a-.104, 2.94)
        brushwork(a)


def brushwork(a):
    # Fine slivers of worn, grey ink on the shoulder and uneven soot by the foot.
    for j in range(82):
        f = j/81
        start = 13.944
        end = min(14.84, start + .10 + .81*sin(f*pi)**.5 + .052*cos(14*j))
        dx = .021 + .005*sin(7.4*j)
        pos = a+.94+f*.998
        path = []
        for i in range(5):
            x = -.068*i
            path.append((x, x+dx, start+(end-start)*i/4))
        ribbon(SEAM, pos, path, 2.023, .42+.31*sin(j*7.92)+.25*f)
    for j in range(46):
        pos = a + pi*(j/46) + .03*sin(3.8*j)
        end = .68+.38*(1+sin(j*5.44))+.11*cos(j)
        w = .009+.012*(1+sin(j*7.62))
        ribbon(PEARL, pos, [(-w, w, .49), (-.6*w,.3*w,end*.44+.33),
                             (-.003, .006, end)], R+.005, [.29,.41,.64,.73,.94,.93])


def flag(a,z):
    rectangle(WHITE,a,0,z,.348,.207,R+.021)
    for i in range(7):
        rectangle(RED,a,0,z-.089+i*.0297,.34,.01485,R+.026)
    rectangle(SABLE,a,-.101,z+.044,.137,.107,R+.03)
    for i in range(4):
        for j in range(3):
            rectangle(WHITE,a,-.146+i*.03,z+.014+j*.031,.009,.01,R+.035)


def shoulder():
    revolve(PEARL, [(13.365,R),(13.48,1.645),(13.73,1.638),(13.81,1.59),
                    (13.84,1.57),(14.33,1.53),(14.45,1.48),(14.48,1.44)], .74, top=True)
    band(METAL, 13.82, 1.587, .032)
    # Finished top visible once the capsule is lifted free.
    revolve(RUBBER, [(14.477,1.34),(14.72,1.31),(14.77,1.25)], top=True)
    band(METAL,14.61,1.332,.038)
    revolve(PEARL, [(14.766,.95),(14.86,.896),(14.9,.82)], .87, top=True)
    for i in range(16):
        a = FRONT+i*tau/16
        outline(RUBBER,a,13.60,.339,.328,.122,[(0,.005),(.026,.018)])
        rectangle(RUBBER,a,0,13.6,.288,.284,1.668,shade=.51)
    # The projecting white cuff has an open, shadowed underside.
    revolve(METAL, [(14.875,1.913),(13.91,1.913),(13.86,1.941),
                     (13.857,1.983),(13.88,2.006),(13.94,2.011)], .74)
    revolve(WHITE, [(13.939,2.011),(14.84,2.011),(14.883,1.997),
                    (14.897,1.954),(14.897,1.915),(14.874,1.913)])
    band(SEAM,14.867,2.009,.027)
    for i in range(16):
        a = FRONT+i*tau/16
        rectangle(PEARL,a,0,14.398,.016,.899,2.017,shade=.77)
        for u in (-.18, .18):
            rectangle(SEAM,a,u,14.78,.022,.022,2.018)
        if i%4 in (1,2):
            for z in (14.27,14.54):
                rectangle(SEAM,a,.114,z,.126,.184,2.019)
                rectangle(RUBBER,a,.114,z,.093,.146,2.025)


def side_panels(a):
    # Raised seams sweep out into small tapered covers near the darkened skirt.
    rail(PEARL,a,[(.47,1.60,1.745,.31),(2.27,1.633,1.745,.315),
                  (4.86,1.642,1.733,.209),(6.85,1.646,1.714,.125),(13.55,1.633,1.714,.127)])
    rail(WHITE,a,[(.52,1.738,1.758,.22),(2.53,1.735,1.76,.24),(5.68,1.677,1.74,.078),
                  (6.8,1.697,1.729,.071),(13.25,1.70,1.729,.071)])
    rail(GOLD,a,[(13.21,1.714,1.73,.06),(13.76,1.64,1.715,.06)])
    rail(PEARL,a,[(13.61,1.598,1.755,.167),(13.93,1.57,2.056,.183),
                  (14.50,1.53,2.056,.184),(14.835,1.51,2.049,.174)])
    rectangle(SEAM,a,0,14.39,.099,.856,2.058,.39)
    rectangle(METAL,a,0,14.39,.05,.853,2.064,.62)
    for z in (13.19,13.42,13.53):
        rectangle(METAL,a,0,z,.158,.036,1.74)
    # Small fairings around the foot, with bevels along the edges.
    rail(PEARL,a,[(.411,1.58,1.72,.118),(.8,1.631,2.458,.126),
                  (1.47,1.631,2.458,.134),(1.94,1.61,1.73,.131)], .85)
    rail(WHITE,a,[(.495,1.668,1.745,.128),(.835,1.675,2.398,.144),
                  (1.44,1.675,2.398,.149),(1.884,1.663,1.748,.136)], .88)
    rail(METAL,a,[(.802,2.414,2.467,.13),(1.47,2.414,2.467,.13)], .69)


CAP = [(14.9,1.729),(14.927,1.86),(14.98,1.973),(15.052,2.006),
       (15.16,2.012),(15.42,1.985),(15.92,1.887),(16.39,1.765),
       (16.86,1.614),(17.22,1.469),(17.39,1.379),(17.53,1.261),
       (17.67,1.103),(17.793,.912),(17.889,.688),(17.958,.458),(18,.191)]


def radius_at(z):
    for (z0,r0),(z1,r1) in zip(CAP,CAP[1:]):
        if z0 <= z <= z1:
            return r0+(z-z0)*(r1-r0)/(z1-z0)
    raise ValueError(z)


def window(a):
    # Rounded, tapered window with a painted reveal and a rolled black gasket.
    z = 16.66
    def frame(mat, inset):
        outline(mat, a, z, .914, 1.128, .204, inset, taper=.21, steps=6)
    frame(PEARL, [(0,.004),(.037,.038),(.056,.046)])
    frame(METAL, [(.056,.046),(.067,.048)])
    frame(RUBBER, [(.067,.048),(.086,.053),(.106,.039),(.113,.024)])
    # A regular surface follows the compound curve. A soft sky tint in the
    # glass keeps the dark glazing readable without a reflection probe.
    pts, colors = [], []
    for j in range(17):
        y = .463*sin((j/16-.5)*pi)
        d = max(0, abs(y)-.36)
        half = (.25+sqrt(max(0,.103**2-d**2)))*(1-y*.21)
        r = radius_at(z+y)
        for i in range(9):
            x = half*(i-4)/4
            pts.append(xyz(a+x/r, r+.029, z+y))
            sky = .065 + .52*((y+.46)/.92)**2 + .21*max(0,1-abs(x-y*.18+.16)*16)
            colors.append((sky*.61, sky*.79, sky))
    add(GLASS,pts,join(9,17,False),colors)
    for side in (-1,1):
        for j in range(5):
            y = z-.324+.162*j
            r = radius_at(y)
            angle = a+side*.43*(1-(y-z)*.21)/r
            rectangle(SEAM,angle,0,y,.017,.017,r+.048)


def cabin():
    revolve(RUBBER, CAP[:3], bottom=True)
    revolve(WHITE,CAP[2:],top=True)
    band(PEARL,15.186,2.015,.027)
    for i in range(6):
        a = FRONT-.106+i*tau/6
        window(a)
        b = a+pi/6
        stripe = CAP[4:-1]
        pts = [xyz(b+x/(r+.005),r+.005,z) for z,r in stripe for x in (0,.012)]
        add(PEARL,pts,join(2,len(stripe),False),.78)
        hatch(b,15.548,.237,.272,.014)
        hatch(a,15.455,.602,.262,.012)
        for j in range(4):
            angle = b-.11+j*.07
            rectangle(SEAM, angle,0,15.28,.023,.024,2.006)
        for y in (15.78,15.85):
            r = radius_at(y)
            rectangle(SEAM,a,0,y,.158,.018,r+.013)
        if i == 2:
            outline(PEARL,a,16.322,1.37,2.146,.29,[(0,.026),(.038,.029)],taper=.19,steps=8)
    revolve(PEARL,[(17.955,.476),(17.973,.402),(17.975,.378)])


section = "Booster"
hull()
shoulder()
for k in range(4):
    side_panels(FRONT+pi/4+k*pi/2)

section = "Capsule"
cabin()
assemble()
OUT.parent.mkdir(exist_ok=True, parents=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_yup=True,
                          export_vertex_color="NAME", export_vertex_color_name="Wear",
                          export_animations=False, export_cameras=False, export_lights=False)
print("GLB", OUT, OUT.stat().st_size, "bytes")
