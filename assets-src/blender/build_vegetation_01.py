"""
Realistic vegetation for the island -> public/assets/models/vegetation-01.glb. Spec: docs/specs/vegetation.md
Objects: Tree_Pine and Tree_Broadleaf (each with a _B variant and matching _Far cards), Bush_A, Grass_A, Rock_A.
Textures are painted here with numpy (no downloads) and saved to assets-src/textures/vegetation/; the stand-ins
are Cycles renders of the trees. Real-world size, origin = ground contact, Blender +Z up. Deterministic.

Run inside Blender 5.x (GUI or headless), with P = this folder (forward slashes, trailing /):
    P = "<repo>/assets-src/blender/"; exec(open(P + "build_vegetation_01.py").read())
    blender --background --python-expr "P='<repo>/assets-src/blender/'; exec(open(P+'build_vegetation_01.py').read())"
Non-destructive: builds in a temporary scene and removes it afterwards (set KEEP_SCENE = True to inspect).
"""
import math
import os
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

REPO = os.path.normpath(os.path.join(globals().get("P") or os.path.dirname(__file__), "..", ".."))
GLB = os.path.join(REPO, "public", "assets", "models", "vegetation-01.glb")
BLEND = os.path.join(REPO, "assets-src", "vegetation-01.blend")
TEX = os.path.join(REPO, "assets-src", "textures", "vegetation")
SEED = 20261212
rng = random.Random(SEED)
nrng = np.random.default_rng(SEED)

PINE_H, OAK_H = 16.0, 12.0
PINE_B_H = 14.0


# ======================================================================================= textures (numpy)
def canvas(w, h):
    return np.zeros((h, w, 4), np.float32)


def over(cv, x0, y0, a, rgb):
    """Composite colour `rgb` (per-pixel array or tuple) with coverage `a` onto cv[y0:, x0:]."""
    h, w = a.shape
    dst = cv[y0:y0 + h, x0:x0 + w]
    a = a[..., None]
    col = np.broadcast_to(np.asarray(rgb, np.float32), (h, w, 3))
    dst[..., :3] = col * a + dst[..., :3] * (1 - a)
    dst[..., 3:] = a + dst[..., 3:] * (1 - a)


def box(cv, cx, cy, r):
    h, w = cv.shape[:2]
    x0, x1 = max(0, int(cx - r - 2)), min(w, int(cx + r + 3))
    y0, y1 = max(0, int(cy - r - 2)), min(h, int(cy + r + 3))
    if x1 <= x0 or y1 <= y0:
        return None
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    return x0, y0, xx + 0.5, yy + 0.5


def segment(cv, p0, p1, r0, r1, rgb):
    """Tapered anti-aliased line (pixels)."""
    (ax, ay), (bx, by) = p0, p1
    b = box(cv, (ax + bx) / 2, (ay + by) / 2, math.hypot(bx - ax, by - ay) / 2 + max(r0, r1))
    if b is None:
        return
    x0, y0, xx, yy = b
    dx, dy = bx - ax, by - ay
    t = np.clip(((xx - ax) * dx + (yy - ay) * dy) / max(1e-6, dx * dx + dy * dy), 0, 1)
    d = np.hypot(xx - (ax + t * dx), yy - (ay + t * dy))
    a = np.clip(r0 + (r1 - r0) * t - d + 0.5, 0, 1)
    over(cv, x0, y0, a, rgb)


def leaf(cv, base, angle, length, width, rgb, lobes=3.5):
    """Leaf with a lit/shaded half, darker midrib and lobed edge. `base` = petiole end, pixels."""
    ca, sa = math.cos(angle), math.sin(angle)
    b = box(cv, base[0] + ca * length / 2, base[1] + sa * length / 2, length / 2 + width)
    if b is None:
        return
    x0, y0, xx, yy = b
    rx, ry = xx - base[0], yy - base[1]
    u = (rx * ca + ry * sa) / length
    v = -rx * sa + ry * ca
    uc = np.clip(u, 0, 1)
    hw = 0.5 * width * np.clip(np.sin(math.pi * uc), 0, 1) ** 0.75   # clip: sin(pi) < 0 in float32 → NaN * (1 + 0.14 * np.sin(uc * 2 * math.pi * lobes))
    a = np.clip(hw - np.abs(v) + 0.5, 0, 1) * ((u > 0) & (u < 1))
    shade = 0.82 + 0.3 * np.clip(v / np.maximum(hw, 1e-3), -1, 1) - 0.25 * (np.abs(v) < 0.9)
    col = np.asarray(rgb, np.float32)[None, None, :] * shade[..., None]
    over(cv, x0, y0, a, np.clip(col, 0, 1))


def bleed(cv):
    """Transparent pixels get the mean opaque colour, so mipmaps of alpha-tested textures don't halo dark."""
    m = cv[..., 3] > 0.5
    if m.any():
        cv[~m, :3] = cv[m, :3].mean(axis=0)
    return cv


def save_png(name, cv):
    os.makedirs(TEX, exist_ok=True)
    h, w = cv.shape[:2]
    img = bpy.data.images.get(name) or bpy.data.images.new(name, w, h, alpha=True)
    if tuple(img.size) != (w, h):
        img.scale(w, h)
    img.pixels.foreach_set(np.ascontiguousarray(cv[::-1]).ravel())
    img.filepath_raw = os.path.join(TEX, name + ".png")
    img.file_format = "PNG"
    img.save()
    return img


def paint_bark(name, dark, light, w=256, h=256, cracks=7):
    """Tileable bark: vertical fissures with integer-frequency warps."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    u, v = x / w, y / h
    val = np.zeros((h, w), np.float32)
    for k in range(4):
        f = cracks * (k + 1) // 2 + k
        warp = (0.012 * np.sin(2 * np.pi * (rng.randint(2, 5) * v + rng.random()))
                + 0.006 * np.sin(2 * np.pi * (rng.randint(7, 12) * v + rng.random()))) / (k + 1)
        val += np.abs(np.sin(2 * np.pi * (f * (u + warp) + rng.random()))) ** 0.6 / (k + 1)
    val /= val.max()
    grain = 0.06 * np.sin(2 * np.pi * (40 * v + 3 * u)) + 0.1 * np.sin(2 * np.pi * (9 * v + 2 * u)) * np.sin(2 * np.pi * 5 * u)
    t = np.clip(val + grain, 0, 1)[..., None]
    cv = canvas(w, h)
    cv[..., :3] = np.asarray(dark) * (1 - t) + np.asarray(light) * t
    cv[..., 3] = 1
    return save_png(name, cv)


def paint_needles(name, w=512, h=512):
    """Spruce branchlet spray: twig from the bottom centre fanning up, dense needles both sides."""
    cv = canvas(w, h)
    twig = (0.28, 0.2, 0.13)
    stems = [((w * 0.5, h * 1.0), (w * 0.5, h * 0.02))]
    for k in range(14):
        t = 0.08 + 0.06 * k
        sx, sy = w * 0.5, h * (1 - t)
        side = 1 if k % 2 else -1
        ang = math.radians(-90 + side * rng.uniform(32, 48))
        ln = h * (0.46 - 0.025 * k) * rng.uniform(0.85, 1.1)
        stems.append(((sx, sy), (sx + math.cos(ang) * ln, sy + math.sin(ang) * ln)))
    for (a, b) in stems:
        segment(cv, a, b, 3.2 if a[0] == b[0] else 2.0, 1.0, twig)
    for (a, b) in stems:
        ln = math.hypot(b[0] - a[0], b[1] - a[1])
        dirx, diry = (b[0] - a[0]) / ln, (b[1] - a[1]) / ln
        n = int(ln / 2.6)
        for i in range(n):
            t = (i + rng.random()) / n
            px, py = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            for side in (-1, 1):
                ang = math.atan2(diry, dirx) + side * math.radians(rng.uniform(40, 65))
                nl = rng.uniform(22, 34) * (1 - 0.4 * t)
                g = rng.uniform(0.75, 1.15)
                col = (0.09 * g, 0.22 * g, 0.11 * g) if rng.random() < 0.8 else (0.16 * g, 0.30 * g, 0.12 * g)
                segment(cv, (px, py), (px + math.cos(ang) * nl, py + math.sin(ang) * nl), 2.0, 0.8, col)
    return save_png(name, bleed(cv))


def paint_leaves(name, w=512, h=512, count=230):
    """Cluster of broad leaves filling a soft round blob (alpha cut-out)."""
    cv = canvas(w, h)
    cx, cy, R = w / 2, h / 2, w * 0.42
    for _ in range(count):
        r = R * math.sqrt(rng.random())
        a = rng.random() * 2 * math.pi
        bx, by = cx + r * math.cos(a), cy + r * math.sin(a)
        ang = a + rng.uniform(-0.9, 0.9)  # leaves point outwards
        ln = rng.uniform(46, 70)
        g = rng.uniform(0.75, 1.2)
        hue = rng.random()
        col = (0.17 * g, 0.33 * g, 0.10 * g) if hue < 0.7 else (0.24 * g, 0.38 * g, 0.12 * g)
        segment(cv, (bx - math.cos(ang) * 8, by - math.sin(ang) * 8), (bx, by), 1.4, 1.0, (0.2, 0.17, 0.1))
        leaf(cv, (bx, by), ang, ln, ln * rng.uniform(0.45, 0.6), col)
    return save_png(name, bleed(cv))


def paint_grass(name, w=256, h=256, blades=46):
    cv = canvas(w, h)
    for _ in range(blades):
        x = rng.uniform(w * 0.12, w * 0.88)
        top = rng.uniform(0.25, 0.95) * h
        lean = rng.uniform(-0.35, 0.35) * w
        g = rng.uniform(0.7, 1.2)
        col = (0.26 * g, 0.36 * g, 0.12 * g) if rng.random() < 0.75 else (0.42 * g, 0.4 * g, 0.2 * g)
        steps = 10
        prev = (x, h)
        for s in range(1, steps + 1):
            t = s / steps
            p = (x + lean * t * t, h - top * t)
            segment(cv, prev, p, 3.0 * (1 - (t - 1 / steps)) + 0.6, 3.0 * (1 - t) + 0.5, col)
            prev = p
    return save_png(name, bleed(cv))


# ======================================================================================= materials
def material(name, img=None, color=(1, 1, 1), cutout=False, roughness=0.85):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    for nd in list(nt.nodes):
        if nd.type not in ("OUTPUT_MATERIAL", "BSDF_PRINCIPLED"):
            nt.nodes.remove(nd)
    bsdf = next(nd for nd in nt.nodes if nd.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    if img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if cutout:
            clip = nt.nodes.new("ShaderNodeMath")       # glTF exporter → alphaMode MASK, cutoff 0.5
            clip.operation = "GREATER_THAN"
            clip.inputs[1].default_value = 0.5
            nt.links.new(tex.outputs["Alpha"], clip.inputs[0])
            nt.links.new(clip.outputs[0], bsdf.inputs["Alpha"])
            mat.use_backface_culling = False
    return mat


# ======================================================================================= geometry helpers
class Builder:
    """bmesh + per-vertex sway colour + UVs + a radial-normal centre per foliage face."""

    def __init__(self, name, mats):
        self.name, self.mats = name, mats
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.verify()
        self.sway = self.bm.verts.layers.float_color.new("sway")
        self.card_centres = {}     # face index → (centre, up_bias) for radial normals

    def vert(self, co, sway_r, sway_g=0.0):
        v = self.bm.verts.new(co)
        v[self.sway] = (min(1.0, sway_r), sway_g, 0.0, 1.0)
        return v

    def face(self, verts, uvs, mat, centre=None):
        f = self.bm.faces.new(verts)
        f.material_index = mat
        for loop, uv in zip(f.loops, uvs):
            loop[self.uv].uv = uv
        if centre is not None:
            self.card_centres[f] = centre
        return f

    def tube(self, pts, radii, sides, mat, sway_fn, tile_m=1.0):
        """Tapered tube along pts with parallel-transported rings; bark UV tiles every tile_m metres."""
        rings, frame_n = [], None
        run = 0.0
        circ = 2 * math.pi * max(radii)
        urep = max(1, round(circ / tile_m))
        for k, p in enumerate(pts):
            t = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]).normalized()
            if frame_n is None:
                frame_n = t.orthogonal().normalized()
            frame_n = (frame_n - t * frame_n.dot(t)).normalized()
            b = t.cross(frame_n)
            if k:
                run += (p - pts[k - 1]).length
            ring = []
            for s in range(sides + 1):          # duplicate seam vertex for clean UVs
                a = 2 * math.pi * s / sides
                co = p + (frame_n * math.cos(a) + b * math.sin(a)) * radii[k]
                ring.append((self.vert(co, sway_fn(co, k / (len(pts) - 1))), (s / sides * urep, run / tile_m)))
            rings.append(ring)
        for r0, r1 in zip(rings, rings[1:]):
            for s in range(sides):
                (a, ua), (b2, ub) = r0[s], r0[s + 1]
                (c, uc), (d, ud) = r1[s + 1], r1[s]
                self.face((a, b2, c, d), (ua, ub, uc, ud), mat)

    def card(self, centre, right, up, mat, sway_r, normal_centre, bend=0.0):
        """Quad (2 tris) or bent card (4 tris) spanning centre ± right, base→tip along up; UV v along up."""
        rows = 2 if bend else 1
        verts, uvs = [], []
        for r in range(rows + 1):
            t = r / rows
            off = up * t + Vector((0, 0, -bend * t * t))
            row = []
            for s, u in ((-1, 0.0), (1, 1.0)):
                co = centre + right * s + off
                row.append((self.vert(co, sway_r + 0.15 * t, 1.0), (u, t)))
            verts.append(row)
        for r in range(rows):
            (a, ua), (b, ub) = verts[r]
            (c, uc), (d, ud) = verts[r + 1][1], verts[r + 1][0]
            self.face((a, b, c, d), (ua, ub, uc, ud), mat, normal_centre)

    def finish(self, x_offset):
        me = bpy.data.meshes.new(self.name)
        self.bm.faces.index_update()            # face order is kept by to_mesh
        centres = {f.index: c for f, c in self.card_centres.items()}
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        for p in me.polygons:
            p.use_smooth = True
        me.color_attributes.active_color = me.color_attributes["sway"]
        me.color_attributes.render_color_index = me.color_attributes.active_color_index
        # custom normals: foliage cards point away from their crown centre; everything else smooth
        base = [Vector(n.vector) for n in me.corner_normals]
        custom = []
        for p in me.polygons:
            c = centres.get(p.index)
            for li in p.loop_indices:
                if c is None:
                    custom.append(base[li])
                else:
                    co = me.vertices[me.loops[li].vertex_index].co
                    centre, up_bias = c
                    custom.append(((co - centre).normalized() + Vector((0, 0, up_bias))).normalized())
        me.normals_split_custom_set(custom)
        ob = bpy.data.objects.new(self.name, me)
        ob.location.x = x_offset
        bpy.context.scene.collection.objects.link(ob)
        tris = sum(len(p.vertices) - 2 for p in me.polygons)
        print(self.name, "tris", tris)
        return ob


def curve(p0, d0, length, n, droop=0.0, wiggle=0.0):
    """Points along a branch starting at p0 in direction d0, bending down by `droop` (m at the tip)."""
    pts = []
    d0 = d0.normalized()
    for k in range(n + 1):
        t = k / n
        p = p0 + d0 * (length * t) + Vector((0, 0, -droop * t * t))
        if wiggle and 0 < k < n:
            p += Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * wiggle
        pts.append(p)
    return pts


# ======================================================================================= models
def build_pine(mats, alternate=False):
    """Spruce-like conifer ≈ 16 m: whorls of drooping branches carrying needle-spray cards."""
    b = Builder("Tree_Pine_B" if alternate else "Tree_Pine", [mats["bark_pine"], mats["needles"]])
    H = PINE_B_H if alternate else PINE_H
    trunk_sway = lambda co, t: 0.3 * (co.z / H) ** 2
    pts = [Vector((rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05), z)) for z in np.linspace(-0.3, H, 12)]
    radii = [0.36 - 0.33 * (k / 11) ** 0.85 for k in range(12)]
    b.tube(pts, radii, 8, 0, trunk_sway, tile_m=0.9)
    golden = math.pi * (3 - math.sqrt(5))
    skirt = 2.2 if alternate else 1.4
    z, k = skirt, 0
    while z < H - 0.6:
        rel = (z - skirt) / (H - skirt)
        length = 0.45 + (2.65 if alternate else 3.6) * (1 - rel) ** 1.05
        count = 5 if rel < 0.75 else 4
        for i in range(count):
            a = k * golden + i * 2 * math.pi / count + rng.uniform(-0.25, 0.25)
            d = Vector((math.cos(a), math.sin(a), rng.uniform(0.05, 0.25)))
            droop = length * rng.uniform(0.18, 0.32)
            bp = curve(Vector((0, 0, z)), d, length, 2, droop)
            stick = [bp[0], bp[-1] + Vector((0, 0, droop * 0.4))]
            sway = lambda co, t, z=z: 0.3 * (z / H) ** 2 + 0.5 * t
            b.tube(stick, [0.05 * (1 - rel * 0.6), 0.01], 3, 0, sway, tile_m=0.5)
            # needle cards along the branch, alternately rolled so the spray reads from any angle
            ncards = max(1, int(length / 0.9 + 0.5))
            side = Vector((-math.sin(a), math.cos(a), 0))
            for c in range(ncards):
                t0 = c / ncards
                base = bp[0].lerp(bp[-1], t0) + Vector((0, 0, -droop * t0 * t0 * 0.6))
                along = (bp[-1] - bp[0]).normalized()
                span = length / ncards * 1.55
                width = (0.55 + 0.4 * (1 - t0)) * (0.65 + 0.35 * (1 - rel))
                for roll_deg in (rng.uniform(-30, 30), rng.choice((-1, 1)) * rng.uniform(60, 80)):
                    roll = math.radians(roll_deg)
                    right = (side * math.cos(roll) + Vector((0, 0, 1)) * math.sin(roll)) * width
                    b.card(base, right, along * span, 1, 0.3 * (z / H) ** 2 + 0.5 * t0,
                           (Vector((0, 0, z - 0.8)), 0.35), bend=span * 0.12 if abs(roll_deg) < 45 else 0.0)
        z += rng.uniform(0.5, 0.62)
        k += 1
    # leader: two crossed vertical cards at the top
    for a in (0, math.pi / 2):
        right = Vector((math.cos(a), math.sin(a), 0)) * 0.35
        b.card(Vector((0, 0, H - 1.2)), right, Vector((0, 0, 1.6)), 1, 0.45, (Vector((0, 0, H - 2)), 0.6))
    return b


def build_broadleaf(mats, alternate=False):
    """Oak-like broadleaf ≈ 12 m: trunk splitting into limbs, branches, twigs; leaf-cluster cards at the tips."""
    b = Builder("Tree_Broadleaf_B" if alternate else "Tree_Broadleaf", [mats["bark_oak"], mats["leaves"]])
    H = 11.0 if alternate else OAK_H
    crown = Vector((0.75, 0.1, 6.7) if alternate else (0, 0, 7.6))
    sway_at = lambda co: 0.25 * (co.z / H) ** 2 + 0.35 * min(1.0, (Vector((co.x, co.y, 0))).length / 5)
    trunk = curve(Vector((0, 0, -0.3)), Vector((0.23 if alternate else 0.05, 0.02, 1)),
                  3.3 if alternate else 4.0, 6, 0, 0.05)
    b.tube(trunk, [0.5, 0.44, 0.4, 0.38, 0.36, 0.34, 0.32], 9, 0, lambda co, t: sway_at(co), tile_m=0.9)
    top = trunk[-1]
    tips = []
    nlimbs = 3 if alternate else 4
    for i in range(nlimbs):
        a = i * 2 * math.pi / nlimbs + rng.uniform(-0.35, 0.35)
        d = Vector((math.cos(a) * 0.75, math.sin(a) * 0.75, 1.0))
        L = rng.uniform(4.2, 5.2)
        limb = curve(top, d, L, 5, -0.6, 0.15)          # negative droop = curving upwards
        b.tube(limb, [0.3, 0.26, 0.22, 0.17, 0.13, 0.09], 6, 0, lambda co, t: sway_at(co), tile_m=0.8)
        for j in range(4):
            t = 0.35 + 0.18 * j
            p = limb[0].lerp(limb[-1], t)
            sa = a + rng.uniform(-1.3, 1.3)
            sd = Vector((math.cos(sa), math.sin(sa), rng.uniform(0.2, 0.9)))
            sl = rng.uniform(2.2, 3.2) * (1.1 - 0.2 * j)
            br = curve(p, sd, sl, 3, sl * 0.12, 0.08)
            b.tube(br, [0.09, 0.06, 0.04, 0.02], 4, 0, lambda co, t: sway_at(co), tile_m=0.5)
            tips.append((br[-1], sd))
            for tw in range(2):
                ta = sa + rng.uniform(-1.0, 1.0)
                td = Vector((math.cos(ta), math.sin(ta), rng.uniform(0.0, 0.8)))
                q = br[1].lerp(br[-1], rng.uniform(0.3, 0.8))
                twig = curve(q, td, rng.uniform(1.0, 1.6), 2, 0.2)
                b.tube(twig, [0.03, 0.018, 0.008], 3, 0, lambda co, t: sway_at(co), tile_m=0.4)
                tips.append((twig[-1], td))
        tips.append((limb[-1], d))
    # leaf clusters around every tip, facing out of the crown
    for (p, d) in tips:
        for _ in range(3):
            c = p + Vector((rng.uniform(-0.7, 0.7), rng.uniform(-0.7, 0.7), rng.uniform(-0.5, 0.6)))
            c = crown + (c - crown) * 0.85    # pull stray tips into the crown
            out = (c - crown + Vector((0, 0, 1.5))).normalized()
            out = (out + Vector((rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), rng.uniform(-0.3, 0.6)))).normalized()
            right = out.orthogonal().normalized()
            right.rotate(Matrix.Rotation(rng.uniform(0, math.pi), 3, out))
            up = out.cross(right).normalized()
            s = rng.uniform(1.0, 1.45)
            b.card(c - up * s, right * s, up * (2 * s), 1, sway_at(c) + 0.1, (crown, 0.25))
    # fill the crown volume (ellipsoid) so it reads as one rounded mass, not leaves on sticks
    for _ in range(115):
        while True:
            q = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))
            if q.length <= 1:
                break
        axes = (4.6, 3.8, 2.7) if alternate else (4.9, 4.9, 3.2)
        c = crown + Vector((q.x * axes[0], q.y * axes[1], q.z * axes[2] + 0.6))
        out = (c - crown).normalized() if (c - crown).length > 0.5 else Vector((0, 0, 1))
        right = out.orthogonal().normalized()
        right.rotate(Matrix.Rotation(rng.uniform(0, math.pi), 3, out))
        up = out.cross(right).normalized()
        s = rng.uniform(1.1, 1.5)
        b.card(c - up * s, right * s, up * (2 * s), 1, sway_at(c) + 0.1, (crown, 0.25))
    return b


def build_bush(mats):
    b = Builder("Bush_A", [mats["bark_oak"], mats["leaves"]])
    centre = Vector((0, 0, 0.35))
    for i in range(5):
        a = i * 2 * math.pi / 5 + rng.uniform(-0.3, 0.3)
        stem = curve(Vector((0, 0, -0.1)), Vector((math.cos(a) * 0.5, math.sin(a) * 0.5, 1)), 0.9, 2, 0.05)
        b.tube(stem, [0.03, 0.02, 0.01], 3, 0, lambda co, t: 0.4 * t, tile_m=0.3)
    for _ in range(16):
        a = rng.random() * 2 * math.pi
        el = rng.uniform(0.1, 1.2)
        out = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)))
        c = centre + out * rng.uniform(0.25, 0.55) + Vector((0, 0, 0.25))
        right = out.orthogonal().normalized()
        right.rotate(Matrix.Rotation(rng.uniform(0, math.pi), 3, out))
        up = out.cross(right).normalized()
        s = rng.uniform(0.32, 0.45)
        b.card(c - up * s, right * s, up * (2 * s), 1, 0.25 + 0.4 * max(0.0, c.z), (centre, 0.4))
    return b


def build_grass(mats):
    b = Builder("Grass_A", [mats["grass"]])
    for i in range(3):
        a = i * math.pi / 3 + rng.uniform(-0.2, 0.2)
        right = Vector((math.cos(a), math.sin(a), 0)) * 0.38
        b.card(Vector((0, 0, -0.05)), right, Vector((0, 0, 0.62)), 0, 0.0, (Vector((0, 0, -3.0)), 0.0), bend=0.08)
    return b


def build_rock(mats):
    """Boulder (v1 design)."""
    b = Builder("Rock_A", [mats["rock"]])
    res = bmesh.ops.create_icosphere(b.bm, subdivisions=2, radius=1.0)
    for v in res["verts"]:
        s = 1 + rng.uniform(-0.28, 0.28)
        v.co = Vector((v.co.x * 1.7 * s, v.co.y * 1.3 * s, v.co.z * 1.05 * s + 0.45))
        v[b.sway] = (0, 0, 0, 1)
    bmesh.ops.dissolve_limit(b.bm, angle_limit=math.radians(11), verts=b.bm.verts, edges=b.bm.edges)
    bmesh.ops.triangulate(b.bm, faces=b.bm.faces)
    for f in b.bm.faces:
        f.material_index = 0
        for loop in f.loops:
            co = loop.vert.co
            loop[b.uv].uv = (co.x * 0.3, co.z * 0.3)
    return b


# ======================================================================================= stand-ins
def render_standin(scene, ob, name, width_m, height_m, res, samples=24, overhead=False):
    """Albedo × soft AO render of `ob` from the side (orthographic, transparent) → PNG."""
    cam_data = bpy.data.cameras.new(name + "_cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = max(width_m, height_m)
    cam = bpy.data.objects.new(name + "_cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (ob.location.x, -60.0, height_m / 2 - 0.3)
    cam.rotation_euler = (math.radians(90), 0, 0)
    if overhead:
        cam.location = (ob.location.x, 0, 60)
        cam.rotation_euler = (0, 0, 0)
    scene.camera = cam
    for o in scene.objects:
        o.hide_render = o not in (ob, cam)
    r = scene.render
    r.resolution_x, r.resolution_y = res
    r.resolution_percentage = 100
    r.film_transparent = True
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.device = "CPU"
    # temporary emission-only materials: albedo × (0.55 + 0.45·AO), alpha-clipped
    saved = []
    for slot in ob.material_slots:
        src = slot.material
        tmp = src.copy()
        nt = tmp.node_tree
        out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        tex = next((n for n in nt.nodes if n.type == "TEX_IMAGE"), None)
        emit = nt.nodes.new("ShaderNodeEmission")
        ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
        if samples < 8:
            ao.samples = 3
        ao.inputs["Distance"].default_value = 1.6
        lift = nt.nodes.new("ShaderNodeMapRange")
        lift.inputs[3].default_value, lift.inputs[4].default_value = 0.55, 1.0
        mul = nt.nodes.new("ShaderNodeMix")
        mul.data_type = "RGBA"
        mul.blend_type = "MULTIPLY"
        mul.inputs["Factor"].default_value = 1.0
        nt.links.new(ao.outputs["AO"], lift.inputs[0])
        if tex:
            nt.links.new(tex.outputs["Color"], mul.inputs["A"])
        else:
            mul.inputs["A"].default_value = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value
        nt.links.new(lift.outputs[0], mul.inputs["B"])
        nt.links.new(mul.outputs["Result"], emit.inputs["Color"])
        final = emit
        if tex and tex.image and src.name in ("veg_needles", "veg_leaves", "veg_crown"):
            transp = nt.nodes.new("ShaderNodeBsdfTransparent")
            clip = nt.nodes.new("ShaderNodeMath")
            clip.operation = "GREATER_THAN"
            clip.inputs[1].default_value = 0.5
            nt.links.new(tex.outputs["Alpha"], clip.inputs[0])
            mix = nt.nodes.new("ShaderNodeMixShader")
            nt.links.new(clip.outputs[0], mix.inputs[0])
            nt.links.new(transp.outputs[0], mix.inputs[1])
            nt.links.new(emit.outputs[0], mix.inputs[2])
            final = mix
        nt.links.new(final.outputs[0], out.inputs["Surface"])
        saved.append((slot, src, tmp))
        slot.material = tmp
    path = os.path.join(TEX, name + ".png")
    r.filepath = path
    bpy.ops.render.render(write_still=True)
    for slot, src, tmp in saved:
        slot.material = src
        bpy.data.materials.remove(tmp)
    bpy.data.objects.remove(cam, do_unlink=True)
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    px = np.array(img.pixels[:], np.float32).reshape(h, w, 4)[::-1].copy()
    bpy.data.images.remove(img)
    return save_png(name, bleed(px))


def build_standin(name, img, width_m, height_m, x_offset):
    """Three vertical cards crossed at 60°, split down the middle so the normals can bend outwards."""
    mat = material("veg_" + name.lower(), img, cutout=True, roughness=0.9)
    b = Builder(name, [mat])
    z0 = -0.3
    for i in range(3):
        a = i * math.pi / 3
        right = Vector((math.cos(a), math.sin(a), 0)) * (width_m / 2)
        for half, (u0, u1) in ((-1, (0.0, 0.5)), (1, (0.5, 1.0))):
            pa = right * (half if half < 0 else 0)
            pb = right * (0 if half < 0 else half)
            rows = []
            for zt in (0.0, 1.0):
                z = z0 + height_m * zt
                sw = 0.3 * zt * zt
                rows.append((b.vert(pa + Vector((0, 0, z)), sw), b.vert(pb + Vector((0, 0, z)), sw)))
            (a0, b0), (a1, b1) = rows
            b.face((a0, b0, b1, a1), ((u0, 0), (u1, 0), (u1, 1), (u0, 1)), 0,
                   (Vector((0, 0, z0 + height_m * 0.45)), 0.45))
    return b.finish(x_offset)


# ======================================================================================= main
def run():
    imgs = dict(
        bark_pine=paint_bark("bark_pine", (0.16, 0.10, 0.07), (0.45, 0.30, 0.22), cracks=5),
        bark_oak=paint_bark("bark_oak", (0.12, 0.11, 0.09), (0.40, 0.37, 0.32), cracks=8),
        needles=paint_needles("needles"),
        leaves=paint_leaves("leaves"),
        grass=paint_grass("grass"),
    )
    mats = dict(
        bark_pine=material("veg_bark_pine", imgs["bark_pine"]),
        bark_oak=material("veg_bark_oak", imgs["bark_oak"]),
        needles=material("veg_needles", imgs["needles"], cutout=True, roughness=0.8),
        leaves=material("veg_leaves", imgs["leaves"], cutout=True, roughness=0.75),
        grass=material("veg_grass", imgs["grass"], cutout=True, roughness=0.9),
        rock=material("veg_rock", None, color=(0.17, 0.14, 0.11), roughness=0.9),
    )
    scene = bpy.context.scene
    pine = build_pine(mats).finish(0)
    oak = build_broadleaf(mats).finish(20)
    bush = build_bush(mats).finish(40)
    grass = build_grass(mats).finish(45)
    rock = build_rock(mats).finish(50)
    pine_w, oak_w = 9.8, 12.5
    pine_img = render_standin(scene, pine, "pine_far", pine_w, PINE_H + 0.6, (256, 512))
    oak_img = render_standin(scene, oak, "broadleaf_far", oak_w, oak_w, (512, 512))
    pine_far = build_standin("Tree_Pine_Far", pine_img, pine_w, PINE_H + 0.6, 60)
    oak_far = build_standin("Tree_Broadleaf_Far", oak_img, oak_w, oak_w, 70)
    pine_b = build_pine(mats, alternate=True).finish(90)
    oak_b = build_broadleaf(mats, alternate=True).finish(110)
    pine_b_img = render_standin(scene, pine_b, "pine_b_far", 8.5, PINE_B_H + 0.6, (256, 512))
    oak_b_img = render_standin(scene, oak_b, "broadleaf_b_far", 14.0, 14.0, (512, 512))
    pine_b_far = build_standin("Tree_Pine_B_Far", pine_b_img, 8.5, PINE_B_H + 0.6, 130)
    oak_b_far = build_standin("Tree_Broadleaf_B_Far", oak_b_img, 14.0, 14.0, 145)
    for o in scene.objects:
        o.hide_render = False
    return [pine, oak, pine_far, oak_far, bush, grass, rock, pine_b, oak_b, pine_b_far, oak_b_far]


if __name__ == "__main__":
    win = bpy.context.window                     # None when run headless
    prev_scene = win.scene if win else None
    scene = bpy.data.scenes.new("vegetation_01_build")
    if win:
        win.scene = scene
    try:
        with bpy.context.temp_override(scene=scene, view_layer=scene.view_layers[0]):
            objs = run()
            for ob in scene.objects:
                ob.select_set(False)
            for ob in objs:
                ob.select_set(True)
            bpy.context.view_layer.objects.active = objs[0]
            props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
            opts = dict(export_format="GLB", use_selection=True, use_active_scene=True, export_apply=True, export_yup=True,
                        export_cameras=False, export_lights=False, export_animations=False, export_normals=True,
                        export_vertex_color="NAME", export_vertex_color_name="sway", export_all_vertex_colors=False, export_image_format="AUTO")
            bpy.ops.export_scene.gltf(filepath=GLB, **{k: v for k, v in opts.items() if k in props})
            print("exported", GLB, os.path.getsize(GLB), "bytes")
            bpy.data.libraries.write(BLEND, set(objs), fake_user=True)
            print("saved", BLEND)
    finally:
        if not globals().get("KEEP_SCENE", False):
            for ob in list(scene.objects):
                me = ob.data
                bpy.data.objects.remove(ob, do_unlink=True)
                if me and getattr(me, "users", 1) == 0 and isinstance(me, bpy.types.Mesh):
                    bpy.data.meshes.remove(me)
            if win:
                win.scene = prev_scene
            bpy.data.scenes.remove(scene)
