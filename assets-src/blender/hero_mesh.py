"""Mesh & chart construction for the fictional Distance Run hero prop."""
from math import cos, sin, pi, tau, hypot, ceil
from random import Random

import bmesh
import bpy
from mathutils import Vector
from hero_materials import region, SIZE

# Match the existing game artwork in Blender space.
FRONT, REAR, END = -2.78, 2.78, 3.47
TOP = pi / 2
SIDE, DEEP, DARK, LIGHT, SKIN = "GREEN", "SHADOW", "GRAPHITE", "BONE", "PAINT"
WARM, COLD, GOLD = "BRONZE", "STEEL", "AMBER"


def radial(a, y, h, t=0):
    return h*cos(a) - t*sin(a), y, h*sin(a) + t*cos(a)


def clipped(a, b, width, cut, offset=0):
    r = width / 2
    c = min(r*.92, (b-a)*.46, cut)
    if not c:
        return [(a, offset-r), (b, offset-r), (b, offset+r), (a, offset+r)]
    return [(a+c, offset-r), (b-c, offset-r), (b, offset-r+c), (b, offset+r-c),
            (b-c, offset+r), (a+c, offset+r), (a, offset+r-c), (a, offset-r+c)]


def link(name, parent, mesh=None):
    ob = bpy.data.objects.new(name, mesh)
    (parent.users_collection[0] if parent else bpy.context.scene.collection).objects.link(ob)
    ob.parent = parent
    ob.empty_display_size = .06
    return ob


def finishes(ob, bevel):
    """Keep hard panel shading and continuous glints on eased edges editable."""
    modifier = ob.modifiers.new("Rolled edges", "BEVEL")
    modifier.width = bevel
    modifier.segments = 3
    modifier.limit_method = "ANGLE"
    modifier.angle_limit = .42
    modifier.harden_normals = True
    modifier.face_strength_mode = "FSTR_AFFECTED"
    weight = ob.modifiers.new("Preserve broad faces", "WEIGHTED_NORMAL")
    weight.keep_sharp = True
    weight.use_face_influence = True


class Surface:
    """Keep shared vertices on UV seams. Each disconnected island is editable with Select Linked."""
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.uvs = []
        self.rng = Random(731)
        self.inserts = None

    def row(self, pts):
        start = len(self.vertices)
        self.vertices.extend(pts)
        return list(range(start, len(self.vertices)))

    def face(self, indices, chart, coords):
        self.faces.append(indices)
        self.uvs.extend(chart(*p) for p in coords)

    def chart(self, key, width, height, fit=False):
        # Consistent physical grain scale across trim islands. Shift each crop
        # independently so identical fasteners don't carry identical blemishes.
        l, t, r, b = region(key)
        wd, ht = r-l, b-t
        if not fit:
            scale = min(1000, wd/width, ht/height)
            l += self.rng.random() * (wd-width*scale)
            b -= self.rng.random() * (ht-height*scale)
            wd, ht = width*scale, height*scale
        return lambda x, y: ((l+x*wd/width)/SIZE, 1-(b-y*ht/height)/SIZE)

    def lathe(self, profile, steps=96, crown=False):
        """Continuous longitudinal charts for each finish. Tags refer to the *following* span."""
        # Additional supports for the contact bake on long uninterrupted faces.
        rows = []
        for (y, r, key), (ny, nr, *_) in zip(profile, profile[1:]):
            n = max(1, ceil(abs(ny-y)/.033))
            rows.extend((y+(ny-y)*i/n, r+(nr-r)*i/n, key) for i in range(n))
        profile = rows+[profile[-1]]
        loops = [self.row(radial(j*tau/steps-TOP, y, r) for j in range(steps))
                 for y, r, *_ in profile]
        for i, ((y, r, key), end) in enumerate(zip(profile, profile[1:])):
            y2, r2 = end[:2]
            if key == "SHELL":
                start, length, chart = y-FRONT, y2-y, self.chart(key, END-FRONT, 1, True)
            else:
                length = hypot(y-y2, r-r2)
                start = 0
                if i == 0 or key != profile[i-1][2]:
                    total = length
                    radius = max(r, r2)
                    for p, q in zip(profile[i+1:], profile[i+2:]):
                        if p[2] != key:
                            break
                        total += hypot(p[0]-q[0], p[1]-q[1])
                        radius = max(radius, q[1])
                    if crown and y == FRONT:
                        # Unfold the rounded black cap around its pole.
                        span = total+r
                        atlas = self.chart(key, 2*span, 2*span)
                        chart = lambda u,v: atlas(span+(u+.008)*sin(v*tau), span-(u+.008)*cos(v*tau))
                    else:
                        atlas = self.chart(key, total, tau*radius)
                        chart = lambda u, v: atlas(u, v*tau*radius)
                else:
                    start = last
            last = start + length
            for j in range(steps):
                k = (j+1) % steps
                lo, hi = j/steps, (j+1)/steps
                self.face([loops[i][j], loops[i+1][j], loops[i+1][k], loops[i][k]],
                          chart, [(start,lo), (last,lo), (last,hi), (start,hi)])
        for ring, p in [(loops[0], profile[0]), (loops[-1], profile[-1])]:
            r = p[1]
            self.face(ring, self.chart(DEEP, 2*r, 2*r),
                      [(self.vertices[i][0]+r, self.vertices[i][2]+r) for i in ring])

    def bridge(self, first, second, side, lip=None):
        if lip:
            def step(i, j):
                p, q = Vector(self.vertices[i]), Vector(self.vertices[j])
                return q.lerp(p, min(.4, .003/(p-q).length))
            rim = self.row(step(i,j) for i,j in zip(first, second))
            self.bridge(first, rim, side)
            self.bridge(rim, second, lip)
            return
        width = 0
        lengths = []
        for i, v in enumerate(first):
            lengths.append(width)
            width += (Vector(self.vertices[v])-Vector(self.vertices[first[i-1]])).length
        depths = [(Vector(self.vertices[i])-Vector(self.vertices[j])).length for i, j in zip(first, second)]
        side_uv = self.chart(side, width, max(depths))
        for i in range(len(first)):
            left, right = lengths[i], lengths[i+1] if i+1 < len(first) else width
            if width > 2:
                left, right = 0, right-left
                side_uv = self.chart(side, right, max(depths[i-1], depths[i]))
            self.face([first[i-1], first[i], second[i], second[i-1]], side_uv,
                      [(left,0), (right,0), (right,depths[i]), (left,depths[i-1])])

    def plaque(self, points, xyz, lo, hi, key, edge=None, bottom=None, art=False):
        """A pair of cut faces and their return. xyz sets the local work plane."""
        u, v = zip(*points)
        x0, y0 = min(u), min(v)
        w, h = max(u)-x0, max(v)-y0
        uv = [(x-x0, y-y0) for x, y in points]
        first = self.row(xyz(x, y, lo) for x, y in points)
        second = self.row(xyz(x, y, hi) for x, y in points)
        self.face(first, self.chart(bottom or key, w, h, art), uv)
        self.face(second, self.chart(key, w, h, art), uv)
        self.bridge(first, second, edge or key)

    def plate(self, a, start, end, width, lo, hi, key, cut=.008, offset=0, edge=None):
        self.plaque(clipped(start, end, width, cut, offset),
                    lambda y, t, h: radial(a, y, h, t), lo, hi, key, edge)

    def saddle(self, a, sections, key, edge=None, columns=8, curved=False, lip=None):
        """Follow a swept shoulder. Sections carry y, half-width, seat and crown."""
        ys = [s[0] for s in sections]
        width = 2*max(s[1] for s in sections)
        start, end = min(ys), max(ys)
        def shell(h, crown):
            grid, coords = [], []
            uv = self.chart(key if crown else (edge or key), end-start, width)
            for y, w, seat, head in sections:
                ts = [w*(2*j/columns-1) for j in range(columns+1)]
                height = head if crown else seat
                if curved or not crown:
                    row = self.row(radial(a+t/h, y, height) for t in ts)
                else:
                    row = self.row(radial(a, y, height, t) for t in ts)
                grid.append(row)
                coords.append([(y-start, t+width/2) for t in ts])
            for m in range(len(grid)-1):
                for n in range(columns):
                    ids = [(m,n), (m+1,n), (m+1,n+1), (m,n+1)]
                    self.face([grid[i][j] for i,j in ids], uv, [coords[i][j] for i,j in ids])
            return (grid[0] + [r[-1] for r in grid[1:-1]] +
                    grid[-1][::-1] + [r[0] for r in grid[-2:0:-1]])
        reference = sections[0][3] if curved else sections[0][2]
        self.bridge(shell(reference, False), shell(reference, True), edge or key, lip)

    def build(self, name, parent, material, bevel=0, smooth=.39):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], self.faces)
        if data.validate():
            raise ValueError(name)
        coords = data.uv_layers.new(name="WX-17")
        coords.uv.foreach_set("vector", [x for p in self.uvs for x in p])
        mesh = bmesh.new()
        mesh.from_mesh(data)
        bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
        for f in mesh.faces:
            f.smooth = True
        mesh.to_mesh(data)
        mesh.free()
        data.set_sharp_from_angle(angle=smooth)
        data.materials.append(material)
        ob = link(name, parent, data)
        if self.inserts:
            self.inserts.build(name+" | Inserts", ob, material)
        if bevel:
            finishes(ob, bevel)
        return ob
