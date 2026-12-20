"""Build three metric campaign jet exteriors with baked livery."""
from pathlib import Path
from math import sin, cos, pi, copysign
from random import Random
import bpy
import bmesh
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[2] / "public/assets/models/desert-stealth.glb"
rng = Random(183)
ink, seam, titanium, soot = 0x17202A, 0x45515B, 0x76797B, 0x10141B
paint = bpy.data.materials.new("Worn satin")
paint.diffuse_color = (1,1,1,1)
paint.roughness = .51
paint.metallic = .14
verts, faces, colors = [], [], []


def patch(points, color, gain=1):
    start = len(verts)
    verts.extend(points)
    faces.append(tuple(range(start, len(verts))))
    colors.append(tuple(((color >> shift & 255)/255)**2.2*gain for shift in (16, 8, 0)) + (1,))


def finish(name):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    attr = data.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    for poly, color in zip(data.polygons, colors):
        for i in poly.loop_indices:
            attr.data[i].color = color
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.00001)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    for edge in bm.edges:
        edge.smooth = edge.calc_face_angle(2) < .54
    for face in bm.faces:
        face.smooth = True
    bm.to_mesh(data)
    bm.free()
    data.materials.append(paint)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    verts.clear()
    faces.clear()
    colors.clear()
    return obj


def strip(a, b, color):
    for i in range(len(a)):
        patch([a[i-1], a[i], b[i], b[i-1]], color(i) if callable(color) else color)


# Loft the entire airframe across paired sections. Closed hatch outlines, panel
# breaks, hinge strips and wear are cut directly into the colored surface.
def wing(stations, body, accent, variant, transform=lambda x,y,z: (x,y,z), trim=False):
    chord = [0, .025, .075, .08, .19, .32, .325, .41, .49, .495, .61, .68, .685,
             .74, .78, .79, .9, .97, 1]
    for side in [-1, 1]:
        def section(station):
            x, front, back, height, lift = station
            def point(t, sign):
                depth = .055 + max(0, sin(pi*t**.72))**.79
                return transform(side*x, front+(back-front)*t,
                                 lift + height*depth*(1 if sign == 1 else -.72))
            return [point(t, 1) for t in chord] + [point(t, -1) for t in reversed(chord)]

        prev = section(stations[0])
        if trim:
            patch(prev, body)
        for a, b in zip(stations, stations[1:]):
            narrow = b[0]-a[0] < .011
            panel = rng.uniform(.94, 1.05)
            def color(i):
                k = min(i, 2*len(chord)-i)
                if k == 0 or k == len(chord):
                    return titanium
                if narrow or k in (3, 15):
                    return seam if variant != 2 else ink
                if k in (6, 9, 12) and b[0] < 1.12:
                    return 0x66717B if variant != 2 else 0x394551
                if b[0] > 1.72 or (trim and .60 <= a[0] < .64):
                    return accent
                if variant == 0 and b[0] < .24 and k <= 4:
                    return 0x4B5863
                if k < 3:
                    return 0x909AA0 if variant != 2 else 0x454F59
                if k >= 16:
                    return 0x76828A if variant != 2 else 0x414C59
                return body
            this = section(b)
            for i in range(len(this)):
                gain = panel*rng.uniform(.96, 1.04)
                finish_color = color(i)
                if i > len(chord):
                    gain *= .84
                    # Closed nose and main wheel doors follow the belly.
                    door = b[0] <= .13 and 4 <= 2*len(chord)-i <= 6
                    door |= .22 <= a[0] and b[0] <= .56 and 9 <= 2*len(chord)-i <= 12
                    if door and not trim:
                        finish_color = ink if narrow or 2*len(chord)-i in (6,9,12) else body
                        gain *= .69
                if variant == 2 and (int(b[0]*6) + i//4) % 4 == 1:
                    gain *= .73
                patch([prev[i-1], prev[i], this[i], this[i-1]], finish_color, gain)
            prev = this
        patch(prev, seam)


def duct(x, sections, shell, exhaust=False):
    """Sculpt a continuous surround, rolled rim, dark throat and rear bevel."""
    def ring(y, z, w, h):
        def bend(v):
            return copysign(abs(v)**(.94 if exhaust and h>.08 else .66), v)
        return [(x+w*bend(cos(i*pi/16)), y, z+h*bend(sin(i*pi/16))) for i in range(32)]
    prev = ring(*sections[0])
    patch(prev, shell)
    for j, station in enumerate(sections[1:]):
        band = ring(*station)
        if exhaust:
            if j == 0:
                color = 0x5D6267
            elif j == 1:
                color = 0x35373B
            else:
                color = lambda i: [0x42444A, 0x5D5957, 0x83796F, 0x655F5B][i % 4]
        else:
            color = seam if abs(station[0] - sections[j][0]) < .01 else shell
        strip(prev, band, color)
        prev = band
    y, z, w, h = sections[-1]
    for dy, r, color in [(0, .94, titanium), (.003, .88, 0x958D7F), (.008, .86, ink),
                         (.022, .81, 0x37383D), (.029, .80, soot), (.074, .69, 0x232529)]:
        inner = ring(y+dy*(-1 if exhaust else 1), z, w*r, h*r)
        strip(prev, inner, color)
        prev = inner
    patch(prev, soot)


def panels(profile, body, accent, variant):
    # Insert close pairs for the engraved spanwise lines and door borders.
    stations = [profile[0]]
    for a, b in zip(profile, profile[1:]):
        if b[0] < 1.78:
            stations.append(tuple(v+(u-v)*.003/(b[0]-a[0]) for u,v in zip(a,b)))
        stations.append(b)
    wing(stations, body, accent, variant)
    # Two swept identification chevrons and small maintenance hashes, laid on
    # interpolated sections so that the markings follow the wing camber.
    def mark(x, t, side):
        for a,b in zip(profile, profile[1:]):
            if a[0] <= x <= b[0]:
                f = (x-a[0])/(b[0]-a[0])
                _, front, back, h, lift = (u+(v-u)*f for u,v in zip(a,b))
                return (x*side, front+(back-front)*t, lift+h*(.055+sin(pi*t**.72)**.79)+.003)
    for s in [-1,1]:
        for k in [.23,.33]:
            for i,j,u,v in [(1.17,1.29,k,k+.087),(1.29,1.41,k+.087,k)]:
                patch([mark(i,u,s),mark(j,v,s),mark(j,v-.042,s),mark(i,u-.042,s)], accent)
        # Painted inspection outlines, fastener dots and position lamps.
        for a,b in [(.46,.565),(.62,.71)]:
            for lo,hi in [(.35,.357),(.478,.485)]:
                patch([mark(a,lo,s),mark(b,lo,s),mark(b,hi,s),mark(a,hi,s)], seam)
            for x in [a,b]:
                patch([mark(x,.35,s),mark(x+.005,.35,s),mark(x+.005,.485,s),mark(x,.485,s)], seam)
                for t in [.372,.462]:
                    patch([mark(x+.006*cos(i*pi/4), t+.006*sin(i*pi/4),s) for i in range(8)],ink)
        lamp = 0xFF493D if s<0 else 0x40EEC0
        patch([mark(1.74,.09,s),mark(1.795,.09,s),mark(1.795,.20,s),mark(1.74,.20,s)],lamp)
        for j in range(5):
            u = .56+j*.026
            patch([mark(.76,u,s),mark(.85,u,s),mark(.85,u+.013,s),mark(.76,u+.013,s)], ink)


def tube(start, end, radius, color, taper=1, count=10):
    a, b = Vector(start), Vector(end)
    axis = (b-a).normalized()
    u = axis.orthogonal().normalized() * radius
    v = axis.cross(u)
    offsets = [u*cos(i*2*pi/count) + v*sin(i*2*pi/count) for i in range(count)]
    near = [tuple(a+d) for d in offsets]
    far = [tuple(b+d*taper) for d in offsets]
    patch(near, color)
    strip(near, far, color)
    patch(far, color)


def tire(x, y, z, radius):
    # A turned cross section includes both tire shoulders, tread grooves,
    # rim bead, recessed wheel disc and separate raised axle cap.
    rubber, tread, rim, hub = 0x1B1E24, 0x292B2E, 0xD6D7D3, 0x878D8F
    profile = [(.34,.13,hub), (.27,.17,rim), (.235,.23,hub), (.22,.41,hub),
               (.29,.44,rim), (.29,.50,rim), (.315,.62,rubber), (.32,.78,tread),
               (.29,.89,rubber), (.24,.96,tread), (.17,.995,tread), (.12,1,tread),
               (.10,.98,soot), (.08,1,rubber), (.01,1,tread), (0,.98,soot)]
    bands = [(-u,r,c) for u,r,c in profile]
    bands += [(u,r,profile[i+1][2]) for i,(u,r,_) in reversed(list(enumerate(profile[:-1])))]
    previous = None
    for offset, size, color in bands:
        ring = [(x+radius*offset, y+radius*size*cos(i*pi/12), z+radius*size*sin(i*pi/12))
                for i in range(24)]
        if previous:
            strip(previous, ring, color)
        else:
            patch(ring, rim)
        previous = ring
    patch(previous, rim)
    for sign in [-1, 1]:
        for i in range(8):
            a = pi*i/4
            cy, cz = y+.32*radius*cos(a), z+.32*radius*sin(a)
            tube((x+sign*.21*radius,cy,cz), (x+sign*.24*radius,cy,cz),
                 .052*radius, ink, count=6)


def landing_gear(name, length, span, ground, track, front, rear):
    # Body contours are drawn on a common illustration grid. Bake dimensions
    # into the vertices so the hinge and axle transforms stay at unit scale.
    xscale = span/3.6
    nose = max(y for _,y,_ in verts)
    tail = min(y for _,y,_ in verts)
    yscale = length/(nose-tail)
    zscale = {"Kizilelma":3.12, "X47B":5.45, "Okhotnik":5.85}[name]
    verts[:] = [(x*xscale, (y-(nose+tail)/2)*yscale, z*zscale) for x,y,z in verts]
    plane = finish(name)
    gear = bpy.data.objects.new("Gear"+name, None)
    bpy.context.collection.objects.link(gear)
    gear.parent = plane
    enamel, alloy = 0xC7CED1, 0x777F86
    for side in [0,-1,1]:
        radius = ground*(.176 if side else .133)
        y = rear if side else front
        x = side*track
        z = -ground+radius
        paired = (not side and name != 'Kizilelma') or (side and name == 'Okhotnik')
        offsets = [-.44,.44] if paired else [0]
        for offset in offsets:
            tire(x+radius*offset,y,z,radius)
        prefix = {-1:"Port", 0:"Nose", 1:"Starboard"}[side]
        axle = Vector((x,y,z))
        verts[:] = [tuple(Vector(v)-axle) for v in verts]
        wheels = finish(prefix+"Wheel"+name)
        width = (.78 if paired else .44)*radius
        tube((x-width,y,z),(x+width,y,z),.064,alloy)
        # External fork, drag brace, contrasting collars and a small door.
        leg = x - side*.18
        knee = Vector((leg,y+.16,z+radius*1.14))
        top = Vector((x, y+.31 if side else y, -.12 if name == "Kizilelma" else -.21))
        for sign in [-1,1]:
            tube((x+sign*width,y,z),(leg+sign*.06,y+.16,knee.z),.044,enamel,1.28)
        tube((leg-.12,knee.y,knee.z),(leg+.12,knee.y,knee.z),.075,alloy)
        tube(knee, top, .064, 0xA0A8AE)
        tube(knee.lerp(top,.28),top,.092,enamel,1.15)
        for t in [.29,.47,.61]:
            tube(knee.lerp(top,t), knee.lerp(top,t+.055), .111, alloy)
        joint = knee.lerp(top,.26)
        brace = Vector((leg*.78,y-.39,z+.65))
        tube(joint, brace,.044,alloy)
        tube(brace, (leg*.84,y-(.79 if side else .28),-.14), .049,enamel,1.4)
        tube((brace.x-.065,brace.y,brace.z),(brace.x+.065,brace.y,brace.z),.062,ink)
        # Narrow hanging door with a folded rim.
        sign = side or 1
        edge = leg + sign*.23
        corners = [(edge,y-.39,-.08),(edge,y+.54,-.08),
                   (edge+sign*.08,y+.32,knee.z+.06),(edge+sign*.08,y-.24,knee.z+.12)]
        inset = [(a-sign*.029,b,c) for a,b,c in corners]
        patch(corners, 0x616A74 if name == "Okhotnik" else 0xA1ABB1)
        patch(inset, seam)
        strip(corners,inset,alloy)
        verts[:] = [tuple(Vector(v)-top) for v in verts]
        hinge = finish(prefix+"Leg"+name)
        hinge.parent = gear
        hinge.location = top
        wheels.parent = hinge
        wheels.location = axle-top


# Each row gives lateral offset, forward and aft contour, crown and rise.
panels([(0,2.27,-1.99,.265,0),(.07,2.07,-1.97,.248,0),(.16,1.75,-1.89,.222,0),
        (.24,1.25,-1.82,.166,0),(.32,.69,-1.74,.15,0),(.46,.30,-1.57,.123,0),
        (.65,.03,-1.51,.073,0),(.97,-.47,-1.46,.052,0),(1.13,-.65,-1.43,.046,0),
        (1.44,-.96,-1.40,.031,0),(1.72,-1.20,-1.41,.021,0),(1.8,-1.26,-1.43,.016,0)],
       0x79848E,0xB04038,0)
wing([(.12,1.31,.58,.045,0),(.4,1.09,.59,.035,0),(.79,.76,.61,.013,.024)],
     0x77818D,0xB04038,0,trim=True)
wing([(.25,-.68,-1.80,.049,.079),(.48,-1.26,-1.98,.032,.44),
      (.60,-1.44,-2.00,.020,.651),(.64,-1.53,-2.02,.014,.726)],
     0x6A7782,0xB04038,0,lambda x,y,z:(x+copysign(.82,x)*(z-(abs(x)-.22)*1.5-.054),y,z),True)
for sign in [-1,1]:
    duct(sign*.321,[(-1.36,.0,.064,.07),(-.15,.0,.157,.148),(-.145,.0,.157,.148),
                    (.42,.015,.126,.135),(.54,.015,.127,.144)],0x6D7A83)
duct(0,[(-1.76,0,.2,.17),(-1.99,0,.182,.163),(-2.02,0,.182,.163),(-2.19,0,.146,.138)],titanium,True)
landing_gear("Kizilelma",14.5,10,1.85,1.76,3.32,-1.02)

panels([(0,1.04,-.88,.188,0),(.11,.94,-.865,.18,0),(.23,.82,-.83,.138,0),
        (.39,.64,-.69,.106,0),(.54,.47,-.56,.091,0),(.72,.27,-.41,.066,0),
        (.94,.035,-.60,.053,0),(1.12,-.04,-.64,.041,0),(1.46,-.17,-.69,.031,.008),
        (1.72,-.27,-.72,.023,.014),(1.8,-.3,-.73,.018,.017)],0xBEC6CA,0x374957,1)
duct(0,[(-.59,.018,.085,.045),(-.32,.072,.166,.089),(.12,.165,.189,.115),(.126,.165,.189,.115),
        (.53,.201,.144,.079)],0x97A5B2)
duct(0,[(-.61,.033,.208,.085),(-.8,.044,.196,.067),(-.82,.044,.194,.066),(-1,.045,.16,.041)],titanium,True)
landing_gear("X47B",11.63,18.93,2,2.32,3.18,-1.41)

panels([(0,1.22,-.89,.172,0),(.12,1.1,-.84,.158,0),(.22,.99,-.76,.151,0),
        (.37,.83,-.66,.128,0),(.55,.64,-.53,.099,0),(.74,.44,-.68,.073,0),
        (.95,.22,-.86,.056,0),(1.12,.04,-.74,.048,0),(1.45,-.30,-.95,.036,0),
        (1.72,-.59,-1.11,.024,.004),(1.8,-.68,-1.16,.016,.007)],0x5D6B78,0x9A443C,2)
duct(0,[(-.67,.014,.123,.047),(-.39,.063,.184,.113),(.15,.173,.178,.117),(.156,.173,.178,.117),
        (.59,.192,.146,.086)],0x566370)
duct(0,[(-.55,.018,.195,.146),(-.83,.018,.148,.127),(-.85,.018,.149,.128),(-1.07,.018,.112,.106)],titanium,True)
landing_gear("Okhotnik",14,20,2.3,2.18,3.91,-1.32)
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True,
                          export_animations=False, export_vertex_color="ACTIVE")
