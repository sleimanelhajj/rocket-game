"""Blender 5.3 Distance Run landmarks. Build with --background --factory-startup --python <this script>.
See docs/specs/course-art.md. Each named asset is a single vertex-painted mesh.
"""
from math import cos, sin, tau
from pathlib import Path
from random import Random
from runpy import run_path

import bmesh
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[2] / "public/assets/models/course-01.glb"
IVORY, LIGHT, METAL = "dbdcc8", "a4b7ba", "627580"
STONE, DUST = "868c88", "b0a692"

SWATCH = bpy.data.materials.new("Course enamel")
SWATCH.use_nodes = True
shader = next(n for n in SWATCH.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
shader.inputs["Roughness"].default_value = 0.74
paint = SWATCH.node_tree.nodes.new("ShaderNodeVertexColor")
paint.layer_name = "Livery"
SWATCH.node_tree.links.new(paint.outputs["Color"], shader.inputs["Base Color"])


def rgb(code):
    return tuple(c / 255 for c in bytes.fromhex(code)) + (1,)


def oval(n=12):
    return [(cos(i*tau/n), sin(i*tau/n)) for i in range(n)]


def outline(width, depth, clip):
    """Chamfered plan, starting at the aft edge."""
    w, d = width / 2, depth / 2
    c = min(clip, w * 0.8, d * 0.8)
    return [(-w+c, -d), (w-c, -d), (w, -d+c), (w, d-c),
            (w-c, d), (-w+c, d), (-w, d-c), (-w, -d+c)]


def rect(x, y, w, d):
    return [(x-w/2, y-d/2), (x+w/2, y-d/2), (x+w/2, y+d/2), (x-w/2, y+d/2)]


class Model:
    """Local design coordinates are (right, forward, height). Forward is Blender -Y."""
    def __init__(self, name):
        self.name = name
        self.vertices, self.faces, self.colours = [], [], []

    def loop(self, points):
        start = len(self.vertices)
        self.vertices.extend((x, -f, z) for x, f, z in points)
        return list(range(start, len(self.vertices)))

    def face(self, ids, colour):
        self.faces.append(ids)
        self.colours.append(colour)

    def loft(self, sections, paints):
        """Join matching silhouette contours. Paint each band and the final end cap."""
        loops = [self.loop(p) for p in sections]
        self.face(loops[0][::-1], paints[0])
        for a, b, colour in zip(loops, loops[1:], paints):
            for i in range(len(a)):
                self.face([a[i-1], a[i], b[i], b[i-1]], colour)
        self.face(loops[-1], paints[-1])

    def body(self, x, y, bands):
        self.loft([[(x+u, y+v, z) for u, v in outline(w, d, c)] for z, w, d, c, _ in bands],
                  [b[-1] for b in bands])

    def revolve(self, x, y, profile, n=12):
        self.loft([[(x+u*r, y+v*r, z) for u, v in oval(n)] for z, r, _ in profile],
                  [b[-1] for b in profile])

    def rib(self, profile, f1, f2, colour):
        self.loft([[(x, f, z) for x, z in profile] for f in (f1, f2)], [colour]*2)

    def flank(self, profile, x1, x2, colour):
        self.loft([[(x, f, z) for f, z in profile] for x in (x1, x2)], [colour]*2)

    def paint(self, polygon, colour):
        self.face(self.loop(polygon), colour)

    def decal(self, points, z, colour):
        self.paint([(x, y, z) for x, y in points], colour)

    def stripe(self, x, y, w, d, z, colour):
        self.decal(rect(x, y, w, d), z, colour)

    def girder(self, a, b, size, colour):
        axis = (Vector(b) - Vector(a)).normalized()
        u = axis.orthogonal().normalized() * size/2
        v = axis.cross(u)
        self.loft([[Vector(p) + n for n in [u+v, v-u, -u-v, u-v]] for p in (a, b)], [colour]*2)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        tags = mesh.attributes.new("chip", 'INT', 'FACE')
        shades = list(dict.fromkeys(self.colours))
        by_tint = {t: i for i, t in enumerate(shades)}
        tags.data.foreach_set("value", [by_tint[c] for c in self.colours])
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        for face in bm.faces:
            if face.normal.z < 0 and all(edge.is_boundary for edge in face.edges):
                face.normal_flip()
        bm.to_mesh(mesh)
        bm.free()
        palette = [rgb(t) for t in shades]
        codes = [palette[t.value] for t in mesh.attributes["chip"].data]
        mesh.attributes.remove(mesh.attributes["chip"])
        layer = mesh.color_attributes.new(name="Livery", type='BYTE_COLOR', domain='CORNER')
        for face, colour in zip(mesh.polygons, codes):
            for j in face.loop_indices:
                layer.data[j].color_srgb = colour
        mesh.materials.append(SWATCH)
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        print(f"{self.name}: {sum(len(f)-2 for f in self.faces)} triangles")
        return obj

# Architectural palette. Concrete tones vary by pour, with darker reveals and worn metal.
CONCRETE, CAST, WEATHER = "aba89e", "787770", "777469"
FRAME, FRAME_LIT, STEEL, SEAM = "454e4e", "747d7e", "586567", "323939"
WALL, SHADE, CREAM = "b5ae96", "777162", "e1dccb"
PANE, PANE_LIT, REVEAL = "35454b", "5b717b", "232b2e"
TIN, TIN_DARK, TIN_LIGHT = "6c7771", "525f59", "828e83"
LANE, TAR, PAINT, OCHRE = "545758", "3e4243", "dad7c8", "d8b265"
TILE = ("a9a89f", "b5b2a6", "b8b5ad", "aba89d", "b0afa4", "b6b3a9", "a6a599")


def face_panel(m, x, f, z, w, h, tint):
    m.paint([(u, f, v) for u, v in rect(x, z, w, h)], tint)


def side_panel(m, x, f, z, d, h, tint):
    m.paint([(x, u, v) for u, v in rect(f, z, d, h)], tint)


def slabs(m, x, f, w, d, z, nx, ny):
    """Concrete paving joints, each section a slightly different age."""
    rng = Random(w * d)
    m.stripe(x, f, w, d, z, CAST)
    for i in range(nx):
        for j in range(ny):
            u = x + ((i + .5) / nx - .5) * w
            v = f + ((j + .5) / ny - .5) * d
            m.stripe(u, v, w / nx - .08, d / ny - .08, z + .018, rng.choice(TILE))


def lightpole(m, x, f, height):
    m.revolve(x, f, [(0, .34, CAST), (.65, .29, FRAME), (.78, .14, STEEL),
                     (height, .08, FRAME_LIT)], 6)
    m.girder((x, f, height-.42), (x, f+1.84, height), .16, FRAME)
    m.rib([(x-.38, height-.24), (x+.38, height-.24), (x+.26, height+.12),
           (x-.26, height+.12)], f+1.38, f+2.56, STEEL)
    face_panel(m, x, f+2.58, height-.08, .54, .18, "eddcb3")


def fence(m, a, b, spacing=5):
    """Faded perimeter mesh suggested by thin rails and diagonal bracing."""
    start, end = Vector(a), Vector(b)
    count = max(1, round((end-start).length / spacing))
    for i in range(count + 1):
        x, f = start.lerp(end, i/count)
        m.girder((x, f, 0), (x, f, 2.66), .12, FRAME)
        if i == count:
            break
        u, v = start.lerp(end, (i+1)/count)
        m.paint([(x, f, .09), (x, f, .31), (u, v, .31), (u, v, .09)], FRAME_LIT)
        for y in (.39, 1.03, 1.68, 2.34):
            m.paint([(x, f, y), (x, f, y + .06), (u, v, y + .06), (u, v, y)], STEEL)
        for bottom, top in ((.32, 2.39), (2.39, .32)):
            m.paint([(x, f, bottom), (x, f, bottom+.07), (u, v, top+.07), (u, v, top)], FRAME)


def gable(m, x, f, width, depth, eave, rise, roof, wall):
    """Folded steel roof, painted flashing and a continuous concrete skirt."""
    w, d = width/2, depth/2
    m.flank([(f-d, .04), (f+d, .04), (f+d, eave), (f, eave+rise), (f-d, eave)],
            x-w, x+w, wall)
    cap = [(f-d-.49, eave-.14), (f, eave+rise), (f+d+.49, eave-.14),
           (f+d+.49, eave+.06), (f, eave+rise+.22), (f-d-.49, eave+.06)]
    m.flank(cap, x-w-.51, x+w+.51, roof)
    for sign in (-1, 1):
        front = f+d*sign
        face_panel(m, x, front+sign*.02, .46, width, .87, WEATHER)
        face_panel(m, x, front+sign*.02, eave-.23, width, .49, SHADE)
        side_panel(m, x+sign*(w+.02), f, .46, depth, .87, WEATHER)
        m.girder((x-w-.52, front+sign*.49, eave), (x+w+.52, front+sign*.49, eave), .24, TIN_DARK)
        # Profile seams follow the roof pitches instead of floating above them.
        n = round(width / 1.12)
        for i in range(n+1):
            u = x-w + width*i/n
            m.paint([(u-.04, f, eave+rise+.24), (u+.04, f, eave+rise+.24),
                     (u+.04, front+sign*.49, eave+.08), (u-.04, front+sign*.49, eave+.08)],
                    TIN_LIGHT if i % 3 else TIN_DARK)
        for t in (-1, 1):
            u = x+t*(w-.41)
            m.girder((u, front+sign*.1, .22), (u, front+sign*.1, eave), .14, FRAME_LIT)
    m.girder((x-w-.55, f, eave+rise+.22), (x+w+.55, f, eave+rise+.22), .24, TIN_LIGHT)


def window(m, x, f, z, sign, horizontal, w, h, lit):
    """Inset reveals and reflected sky, suitable for both long and end elevations."""
    def pane(du, dz, offset, width, height, tint):
        if horizontal:
            face_panel(m, x+du, f+sign*offset, z+dz, width, height, tint)
        else:
            side_panel(m, x+sign*offset, f+du, z+dz, width, height, tint)
    pane(0, 0, .036, w+.26, h+.24, SHADE)
    pane(0, 0, .05, w+.12, h+.13, CREAM)
    pane(0, 0, .066, w, h, PANE if lit else REVEAL)
    pane(0, h*.2, .078, w, h*.6, PANE_LIT if lit else PANE)
    pane(0, 0, .091, .083, h, IVORY)
    pane(0, h*.2, .099, w, .07, CREAM)
    pane(0, -h*.5, .11, w+.35, .12, CONCRETE)


def front_door(m, x, f, w, h, roller=False):
    face_panel(m, x, f+.03, h/2, w+.34, h, REVEAL)
    face_panel(m, x, f+.052, h/2, w, h-.3, TIN_DARK)
    if roller:
        for i in range(14):
            face_panel(m, x, f+.075, .23+i*(h-.46)/14, w, .047, TIN_LIGHT)
        for i in (-1, 0, 1):
            face_panel(m, x+i*w*.26, f+.09, h*.63, w*.21, .48, PANE)
    else:
        for s in (-1, 1):
            face_panel(m, x+s*w*.24, f+.08, h*.63, w*.35, h*.43, PANE_LIT)
        face_panel(m, x, f+.087, h*.5, .07, h-.15, FRAME)
        face_panel(m, x, f+.1, h*.42, .39, .1, LIGHT)
    face_panel(m, x, f+.11, h+.28, w*.5, .18, "ebe6ce")


def plant_room(m, x, f, z):
    """Rectangular sheet metal ventilation cap and louvred grilles."""
    m.body(x, f, [(z, 2.81, 1.54, .08, SEAM), (z+.22, 2.66, 1.48, .07, FRAME_LIT),
                  (z+1.13, 2.65, 1.44, .07, CONCRETE), (z+1.24, 2.79, 1.58, .08, LIGHT)])
    for i in range(6):
        face_panel(m, x, f+.76, z+.33+i*.13, 2.23, .061, FRAME)


def barracks():
    m = Model("Barracks")
    rng = Random(97)
    # Worn service paths cross a gravel yard. Separate paved aprons and a gated entry.
    m.stripe(0, 0, 94, 72, 0, "807e67")
    for i in range(98):
        u, v = rng.uniform(-44, 44), rng.uniform(-34, 34)
        m.decal([(u+x, v+f) for x, f in outline(2.2, 1.7, .7)], .004 + i*.00016,
                rng.choice(("85836f", "7b7861", "817c68")))
    m.stripe(0, 21, 12, 30, .027, LANE)
    m.stripe(0, 17.5, 89, 7.5, .033, LANE)
    m.stripe(0, -25, 89, 6.25, .023, LANE)
    for z in (-25, 17.5):
        for i in range(-9, 10):
            m.stripe(i*4.6, z, 2.1, .14, .045, DUST)
    for sign in (-1, 1):
        m.stripe(sign*21, -2, 4.41, 41, .032, STONE)
        m.stripe(sign*5.44, 28.42, .15, 14.39, .06, PAINT)
        slabs(m, sign*25, 27, 24, 10.7, .04, 8, 3)
        for i in range(9):
            m.stripe(sign*(13.75+i*2.8), 26.1, .13, 7.3, .084, PAINT)
        for x in (12.4, 38.8):
            lightpole(m, sign*x, 22.3, 7.4)
    slabs(m, 0, .1, 38.5, 26.2, .053, 8, 6)
    # Three-storey dormitory with alternating window reflections and end vents.
    gable(m, 0, 0, 36, 22, 9.35, 2.3, TIN, WALL)
    for s in (-1, 1):
        for z in (1.95, 4.9, 7.8):
            face_panel(m, 0, s*11.03, z-1.21, 36, .15, SHADE)
            side_panel(m, s*18.031, 0, z-1.21, 22, .14, SHADE)
            for i in range(-5, 6):
                if not i and z < 2.5:
                    continue
                window(m, 3.13*i, s*11, z, s, True, 1.73, 1.54, rng.random()>.32)
            for i in range(-2, 3):
                window(m, s*18, i*3.82, z, s, False, 1.88, 1.54, rng.random()>.27)
        for i in range(8):
            side_panel(m, s*18.05, 0, 9.56+i*.14, 4.42, .073, FRAME)
        m.girder((s*2.75, 13.1, .16), (s*2.75, 13.1, 3.48), .22, FRAME)
        plant_room(m, s*9, 3.46, 10.8)
        for i in range(5):
            m.paint([(s*(5.08+i*1.81+dx), f, 11.93-.218*f) for dx,f in rect(0, 6.2, 1.49, 2.58)], PANE)
    front_door(m, 0, 11.11, 2.7, 2.95)
    m.flank([(11, 3.54), (13.55, 3.27), (13.55, 3.54), (11, 3.81)], -3.22, 3.22, TIN_DARK)
    for i in range(3):
        m.rib(rect(0, .15+i*.14, 6.1, .16), 11, 13.6-i*.45, CONCRETE)
    # Corrugated maintenance huts and detached dormitory wings.
    for s in (-1, 1):
        x = s*33.23
        for f in (-13, 6):
            slabs(m, x, f, 19, 15, .05, 5, 4)
            gable(m, x, f, 16.4, 12, 4.88, 1.6, TIN_DARK, "9e9e8b")
            if f < 0:
                front_door(m, x, f+6, 6.8, 4.21, True)
                for t in (-1,1):
                    window(m, x+t*5.65, f+6, 2.73, 1, True, 2.34, 1.24, True)
            else:
                front_door(m, x, f+6, 2, 3.11)
                for i in (-2,-1,1,2):
                    window(m, x+3.21*i, f+6, 2.39, 1, True, 1.83, 1.58, i>0)
            for t in (-1, 1):
                for i in (-1,0,1):
                    window(m, x+8.2*t, f+3.38*i, 2.74, t, False, 1.39, 1.27, i!=0)
            m.revolve(x+5, f-1, [(5.8, .34, FRAME), (7.36, .31, METAL), (7.47, .46, SEAM)], 8)

    fence(m, (-46.65, -35.55), (46.65, -35.55))
    for s in (-1, 1):
        fence(m, (s*46.65, -35.55), (s*46.65, 35.56))
        fence(m, (s*46.65, 35.56), (s*6.25, 35.56))
        m.girder((s*6.14, 34.9, .1), (s*6.14, 34.9, 4), .5, CAST)
        m.girder((s*5.77, 33.67, 1.14), (s*.54, 33.67, 1.14), .21, PAINT)
        for i in range(6):
            face_panel(m, s*(1+i*.85), 33.79, 1.14, .48, .21, "9f5144")
    # Glazed gatehouse, with a broad weather canopy.
    m.body(-8.82, 30, [(.05, 4.63, 6.4, .35, CAST), (1.25, 4.61, 6.4, .34, PANE),
                       (3.1, 4.61, 6.4, .34, STEEL), (3.43, 5.36, 7.12, .42, TIN_LIGHT)])
    for i in (-1,0,1):
        for s in (-1,1):
            m.girder((-8.82+s*2.31, 30+i*2.76, 1.2), (-8.82+s*2.31, 30+i*2.76, 3.2), .1, IVORY)
    return m.finish()

def runway_surface(m, centre, length, pours):
    """One asphalt section. Keep the same heights at both expansion joints."""
    rng = Random(16 + centre)
    m.stripe(centre, 112, length, 56, 0, "7b7a6a")
    m.stripe(centre, 112, length, 49, .017, TAR)
    step = length / pours
    for j in range(4):
        for i in range(pours):
            m.stripe(centre + (i + .5 - pours/2)*step, 94+12*j, step-.07, 11.93, .032,
                     rng.choice(("565958", "535655", "505453", "545757", "555856")))
    for y in (89.35, 134.65):
        m.stripe(centre, y, length, .54, .055, PAINT)


def taxiway(m, x, start):
    # Flared throat, holding position and curved lead-ins towards both headings.
    m.decal([(x+u, f) for u, f in ((-14,start),(14,start),(14,73),(35,91),(-35,91),(-14,73))],
            .068, LANE)
    m.stripe(x, (start+82)/2, .46, 82-start, .082, OCHRE)
    for t in (-1, 1):
        m.stripe(x+t*9.51, (start+78)/2, .28, 78-start, .08, PAINT)
        for i in range(12):
            a, b = i*tau/48, (i+1)*tau/48
            m.decal([(x+t*(30-r*cos(arc)), 82+r*sin(arc))
                     for r,arc in ((29.75,a),(30.25,a),(30.25,b),(29.75,b))], .087, OCHRE)
    for i in range(2):
        m.stripe(x, 71+i, 17, .3, .092, OCHRE)
        for j in range(-5, 6):
            m.stripe(x+j*1.55, 73+i, .86, .3, .092, OCHRE)


def runway(m):
    runway_surface(m, 0, 570, 24)
    for x in range(-273, 274, 21):
        m.stripe(x, 112, 12.7, .55, .062, PAINT)
    for s in (-1, 1):
        for t in (-1, 1):
            for x in range(17, 285, 18):
                m.stripe(x*s, 112+t*24.1, 1.1, .46, .06, "ffdfa3")
        taxiway(m, s*87, 57)
        m.stripe(s*87, 51.5, .46, 11, .082, OCHRE)


def service_apron(m, x):
    # The eastern apron accepts the independently destructible maintenance shed.
    slabs(m, x, 12.5, 120, 85, .001, 20, 14)
    taxiway(m, x, 55)
    m.stripe(x, 39.75, .46, 30.5, .049, OCHRE)
    for t in (-1, 1):
        # Vehicle lanes, equipment staging areas and diagonal safety hatching.
        m.stripe(x+t*54, 12, 8, 82, .035, LANE)
        for j in range(13):
            m.stripe(x+t*54, j*6-24, .2, 3.3, .047, PAINT)
        for dx in (42, 48):
            m.stripe(x+t*dx, 8, .22, 68, .045, PAINT)
        for j in range(16):
            f = 4*j-24
            m.decal([(x+t*u, f+v) for u,v in ((42,0),(48,3),(48,3.42),(42,.42))], .048, PAINT)
        m.stripe(x+t*26, 30, 30, .25, .049, PAINT)
        m.stripe(x+t*26, 44, 51, .25, .048, OCHRE)
    if x < 0:
        # Transient parking on the western apron, with nose wheel stop marks.
        m.stripe(x, 5, .46, 39, .049, OCHRE)
        for t in (-1, 1):
            m.stripe(x+t*25, 15, .35, 58, .049, OCHRE)
        for u in (-25, 0, 25):
            for f in (-11, -7, -3):
                m.stripe(x+u, f, 5, .25, .061, OCHRE)
            for t in (-1, 1):
                m.stripe(x+u+t*11, 2, .24, 38, .045, PAINT)


def runway_extension():
    """Campaign-only outer paving and threshold paint in the main hangar frame."""
    m = Model("RunwayExtension")
    rng = Random(74)
    for s in (-1, 1):
        runway_surface(m, s*417.5, 265, 12)
        service_apron(m, s*410)
        for x in range(294, 463, 21):
            m.stripe(s*x, 112, 12.7, .55, .062, PAINT)
        for y in (93, 96.4, 99.8, 103.2, 106.6, 117.4, 120.8, 124.2, 127.6, 131):
            m.stripe(528*s, y, 26, 1.85, .06, PAINT)
        m.stripe(544*s, 112, 1.5, 45, .06, PAINT)
        for t in (-1, 1):
            m.stripe(363*s, 112+t*12.9, 28, 4, .06, PAINT)
            for offset in (11, 14):
                m.stripe(450*s, 112+t*offset, 19, 1.6, .06, PAINT)
            for i in range(19):
                m.stripe(s*rng.uniform(320, 387), 112+t*rng.uniform(1.4, 6.32),
                         rng.uniform(8, 69), rng.uniform(.16, .43), .04+i*.001, TAR)
            for x in range(287, 550, 18):
                if t < 0 and abs(x-410) < 32:
                    continue
                m.stripe(x*s, 112+t*24.1, 1.1, .46, .06, "ffdfa3")
            for i in range(7):
                y = 112+t*(2+i*3.35)
                m.stripe(s*547, y, 1.4, 1.6, .04, TAR)
                m.stripe(s*547, y, .64, .92, .1, "8dc5a7")
        # Stencilled runway numerals in a condensed block typeface.
        for centre, segments in zip((-4.26,4.26), (("abdeg", "abc") if s == 1 else ("abcdef", "abcdfg"))):
            for k,(p,q,w,d) in zip("abcdefg", ((-7,0,1.4,5.6),(-3.5,2.1,5.6,1.4),
                    (3.5,2.1,5.6,1.4),(7,0,1.4,5.6),(3.5,-2.1,5.6,1.4),(-3.5,-2.1,5.6,1.4),(0,0,1.4,5.6))):
                if k in segments:
                    m.stripe(s*(494+p), 112-s*(q+centre), w, d, .064, PAINT)

    return m.finish()


def tower(m, x, f):
    # Cantilevered octagonal glazing above the apron office.
    m.body(x, f, [(.03, 12, 12, 1, CAST), (1.3, 11, 11, 1, CONCRETE),
                  (14, 9.83, 9.83, 1.13, FRAME), (15.6, 15, 15, 3.83, STEEL),
                  (16.15, 15, 15, 3.83, STONE)])
    m.revolve(x, f, [(16.15, 5.91, FRAME), (17.1, 6, PANE_LIT),
                     (20.37, 7, FRAME), (20.7, 7.3, CONCRETE), (21, 7.3, FRAME_LIT)], 12)
    rings = oval(12)
    for i, (u,v) in enumerate(rings):
        a,b = rings[i-1]
        m.girder((x+u*6,f+v*6,17), (x+u*7,f+v*7,20.55), .19, FRAME)
        m.girder((x+u*7.5,f+v*7.5,16), (x+u*7.5,f+v*7.5,17.24), .1, FRAME)
        m.girder((x+u*7.5,f+v*7.5,17.24), (x+a*7.5,f+b*7.5,17.24), .11, FRAME)
    for i in range(4):
        for u in (-2.42,2.42):
            face_panel(m, x+u, f+5.58-i*.13, 3.1+i*2.88, 2.68, 1.46, PANE)
    plant_room(m, x+1.7, f, 21)
    m.revolve(x-1, f, [(21,.27,FRAME),(25.1,.14,"8d4438"),(25.44,.18,"de9b72")], 8)


def hangar():
    m = Model("Hangar")
    runway(m)
    slabs(m, 0, 16, 204, 87.8, .001, 26, 12)
    # Apron truck lanes and stand boundaries.
    for s in (-1,1):
        m.stripe(82*s, 13.5, 8.3, 80, .03, LANE)
        m.stripe(18*s, 22, .34, 48, .068, OCHRE)
        m.stripe(18*s, 24.95, 27, .3, .071, PAINT)
        m.stripe(52.5*s, 46, 69, .52, .07, OCHRE)
        for i in range(13):
            m.stripe(82*s, -23+i*6.1, .15, 3, .046, PAINT)
        for i in range(7):
            m.stripe(s*(46+i*4), 36, .15, 6.06, .05, PAINT)
        m.stripe(s*58, 33, 24, .17, .07, PAINT)
        for i in range(2):
            m.stripe(18*s, 13+i*3.6, 4.3, .24, .084, OCHRE)
        gable(m, s*56, -15, 24, 17, 6.72, 1.94, TIN_DARK, "969788")
        for t in (-1,1):
            front_door(m, s*56+t*5.5, -6.5, 8.1, 5.15, True)
        for f in (-19,-15,-11):
            window(m, s*68, f, 4.26, s, False, 3.4, 1.31, True)
        for f in (-14, 22):
            lightpole(m, s*72, f, 10.7)
        fence(m,(s*101,-26),(s*101,33),7)
        fence(m,(s*101,-26),(s*43,-26),7)
    tower(m, 57, 12)
    gable(m, -58, 11, 23, 14, 5.03, 1.22, TIN, CONCRETE)
    front_door(m, -58, 18, 2.8, 3.6)
    for s in (-1,1):
        for i in range(3):
            window(m, -58+s*(3.41+i*2.84), 18, 2.63, 1, True, 2.34, 2, i!=0)
    # Segmented arch structure, with the roof panels slid open above the two bays.
    roof = [(-39,15),(-36,18.8),(-30,21.85),(-22,23.95),(-12,25.33),(0,26),
            (12,25.33),(22,23.95),(30,21.85),(36,18.8),(39,15)]
    m.rib([(-39,0),(39,0)]+roof[::-1],-24,-23,FRAME_LIT)
    for s in (-1,1):
        m.flank([(-23,0),(22,0),(22,15),(-23,15)],s*38,s*39,"8a918b")
        side_panel(m, s*39.03, -.55, 1.75, 45, 3.5, CAST)
        for i in range(46):
            side_panel(m,s*39.06,-22.5+i,9.15,.19,11.42,TIN_LIGHT)
        for j in range(7):
            f = -20+j*6.3
            m.girder((s*39,f,0),(s*39,f,15),.38,FRAME)
            for i in range(3):
                side_panel(m, s*39.11, f+i*1.76+1.17, 11, 1.42, 2.27, PANE)
        for j in range(3):
            x = s*(31.9+j*2.48)
            m.rib(rect(x,7.21,2.48,14.4),21.75,22+j*.38,STEEL)
            for i in range(7):
                face_panel(m,x,22.04+j*.38,1+i*2,2.12,1.82,TIN_LIGHT)
            face_panel(m,x,22.06+j*.38,11,2.04,1.74,PANE)
        for u in (4.39,30.8):
            m.girder((s*u,22.1,.09),(s*u,22.1,15.7),.49,FRAME)
            for i in range(4):
                face_panel(m,s*u,22.46,.62+i*.81,.46,.4,OCHRE)
    # Narrow spine with cladding and framed roller doors on each side.
    m.rib([(-4.5,0),(4.5,0),(4.5,25.5),(0,26),(-4.5,25.5)],-23,22,TIN_DARK)
    for i in range(13):
        face_panel(m,-4.15+i*.69,22.05,11,.14,21.8,TIN_LIGHT)
    front_door(m,0,22.15,3.24,4.72)
    for s in (-1,1):
        for f in range(-20,21,5):
            m.girder((s*4.5,f,.12),(s*4.5,f,24.54),.31,FRAME)
        for i in range(7):
            face_panel(m,s*(6.6+i*3.78),-22.92,13.21,3.35,2.33,PANE)
    for i, ((x,z),(u,v)) in enumerate(zip(roof,roof[1:])):
        panel=[(x,z),(u,v),(u,v-.45),(x,z-.45)]
        length=23 if i in (0,1,8,9) else -10
        m.rib(panel,-24,length,"939994" if i%2 else "9da49e")
        for f in range(-23,length):
            m.paint([(x,f,z+.03),(u,f,v+.03),(u,f+.13,v+.03),(x,f+.13,z+.03)],TIN_LIGHT)
        m.rib(panel,21.75,23.65,FRAME_LIT)
        for f in (-23,-10,22.6):
            m.girder((x,f,z-.34),(u,f,v-.34),.32,FRAME)
            m.girder((x,f,z-2.1),(u,f,v-2.1),.29,FRAME)
            m.girder((x,f,z-.39),(x,f,z-2.11),.19,STEEL)
            m.girder((x,f,z-.39),(u,f,v-2.1),.17,STEEL)
    for z in (14.32,15.12):
        m.girder((-39,22.65,z),(39,22.65,z),.45,SEAM)
    for x in range(-36,37,6):
        m.girder((x,22.55,14.44),(x,22.55,16.83),.25,STEEL)
        face_panel(m,x,22.97,14.99,1.12,.22,"f2dfb7")
    return m.finish()

def author(file):
    return run_path(str(Path(__file__).with_name(file)), init_globals=globals())


def export():
    vehicles = author("course_vehicles.py")
    planes = author("course_aircraft.py")
    sites = author("course_sites.py")
    objects = [vehicles["tank"](), vehicles["truck"](), sites["radar"](),
               sites["defence_system"](), sites["defence_battery"](),
               planes["jet"]("JetA", False), planes["jet"]("JetB", True),
               barracks(), hangar(), runway_extension(), author("course_maintenance.py")["maintenance"]()]
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True,
                              export_apply=True, export_yup=True, export_animations=False,
                              export_vertex_color='NAME', export_vertex_color_name='Livery',
                              export_all_vertex_colors=False, export_normals=True)
    print("Exported", OUT, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    export()
