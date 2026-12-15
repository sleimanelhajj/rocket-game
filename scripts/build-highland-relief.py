"""An original periodic alpine relief. Python 3, NumPy, Pillow.
The result is a data map sampled by both the horizon mesh and in-play rock materials.
"""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/assets/textures/terrain/highlands"
OUT.mkdir(exist_ok=True, parents=True)
N = 1536
CELL = 24576 / N
rng = np.random.default_rng(87421)
z, x = np.mgrid[:N, :N].astype('f') / N

def field(width, depth, x=x, z=z):
    values = rng.normal(size=(depth,width)).astype('f')
    def weights(p, n):
        t = p*n
        idx = np.floor(t).astype('i')
        d = t - idx.astype('f')
        return idx % n, (idx+1) % n, d*d*(3-2*d)
    i,k,u = weights(x,width)
    j,l,v = weights(z,depth)
    return ((1-u)*values[j,i]+u*values[j,k])*(1-v) + ((1-u)*values[l,i]+u*values[l,k])*v

def mountains():
    # Fold asymmetrically. Distort the contour at each scale, so buttresses
    # branch toward the valley and fracture into crags on the summit.
    u = x + .049*field(4,4) + .009*field(13,11) + .0015*field(71,79)
    v = z + .053*field(3,4) + .006*field(20,15) + .0012*field(95,103)
    axis = field(7,5,u,v) + .39*field(15,10,u,v) + .17*field(31,17,u,v)
    peaks = 1.0/(1+abs(axis))**2.7
    ridge = peaks + .44*field(6,7,u,v) + .25*field(13,9,u,v)
    detail = np.zeros_like(ridge)
    for i in [21,41,74,143,287,607]:
        crest = abs(field(i, int(i*.72), u, v))
        detail += (.64 - crest)*(6/i)**.97
    m = 660 + 870*ridge + 640*detail
    return np.maximum(24, m + .66*np.maximum(0,170-m))

def erode(h):
    # D8 steepest-neighbour runoff. Propagate rainfall downstream, then
    # lower channels according to catchment area and local inclination.
    steps = [(i,j) for i in [-1,0,1] for j in [-1,0,1] if i or j]
    for _ in range(4):
        slope = np.zeros_like(h)
        target = np.arange(N*N,dtype='i').reshape(h.shape)
        dest = target.copy()
        for i,j in steps:
            drop = (h - np.roll(h,(i,j),(0,1)))/(CELL*np.hypot(i,j))
            mask = drop > slope
            dest[mask] = np.roll(target,(i,j),(0,1))[mask]
            slope[mask] = drop[mask]
        runoff = np.ones(N*N, 'f')
        rainfall = runoff.copy()
        outlets = (dest == target).ravel()
        for _ in range(48):
            rainfall[outlets] = 0
            rainfall = np.bincount(dest.ravel(), rainfall, minlength=N*N)
            runoff += rainfall
        incise = np.minimum(21, 3.3*slope*np.sqrt(runoff.reshape(h.shape)))
        h -= incise
        # A small talus flux stabilises over-steep cuts. Conserve the moved rock.
        for i,j in [(1,0),(0,1)]:
            drop = h-np.roll(h,(i,j),(0,1))
            move = np.sign(drop) * np.maximum(0, abs(drop)-CELL*1.08)*.23
            h += np.roll(move,(-i,-j),(0,1)) - move
    return np.maximum(h,0)

def bake(h):
    def derivative(axis):
        return (np.roll(h,1,axis) - np.roll(h,-1,axis))/(2*CELL)
    dx = derivative(1)
    dz = derivative(0)
    norm = np.sqrt(1+dx*dx+dz*dz)
    curvature = np.zeros_like(h)
    for s in [1,4,16,45]:
        for i,j in [(s,0),(0,s),(-s,0),(0,-s)]:
            curvature += (h - np.roll(h,(i,j),(0,1))) / (s*CELL)
    cavity = np.clip(.79 + .061 * curvature, .29, 1)
    data = np.stack([h/2880, dx/norm*.5+.5, dz/norm*.5+.5, cavity], -1)
    # Keep four independent grayscale panels to prevent chroma subsampling.
    atlas = Image.new("L",(2*N,2*N))
    for i, channel in enumerate(np.rint(np.clip(data,0,1)*255).astype('u1').transpose(2,0,1)):
        atlas.paste(Image.fromarray(channel),((i%2)*N,(i//2)*N))
    atlas.save(OUT / "cirques.webp",quality=95,method=4)
    preview()
    src = ROOT / "assets-src/terrain/highlands"
    src.mkdir(exist_ok=True, parents=True)
    Image.fromarray(np.clip(h*16,0,65535).astype('uint16')).save(src / "cirques-height.png")
    print(np.percentile(h,[0,10,50,90,95,99,100]))

def preview():
    with Image.open(OUT/"cirques.webp") as image:
        image.resize((384,384),Image.Resampling.LANCZOS).save(OUT/"cirques-starter.webp",quality=92,method=4)

if __name__ == "__main__":
    bake(erode(mountains()))
