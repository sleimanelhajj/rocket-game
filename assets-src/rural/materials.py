"""Build texture atlases and continuous lane tiles. Python + Pillow + NumPy."""
from pathlib import Path
import os
import sys
import numpy as np
from PIL import Image, ImageDraw

CACHE = Path(os.environ["TEMP"])/"highland-rural"
DEST = Path(__file__).resolve().parents[2]/"public/assets/textures/rural"
DEST.mkdir(parents=True,exist_ok=True)
LAYERS = {"Diffuse":"color", "nor_gl":"normal", "arm":"arm"}


def read(asset, layer, n):
    size = "4k" if asset=="worn_asphalt" and layer=="Diffuse" else "2k"
    path=CACHE/f"{asset}-{layer}-{size}.jpg"
    return np.asarray(Image.open(path).convert("RGB").resize((n,n),Image.Resampling.LANCZOS),dtype=np.float32)


def save(array,name):
    Image.fromarray(np.clip(array,0,255).astype('uint8')).save(DEST/f"{name}.webp", quality=93,method=4)


def village():
    scans=["roof_09","roof_slates_02","rustic_stone_wall","white_plaster_rough_02","brown_planks_05","brick_wall_001"]
    for layer,suffix in LAYERS.items():
        atlas=np.full((3072,3072,3),255,np.uint8)
        if suffix=="normal": atlas[:]=(128,128,255)
        if suffix=="arm":
            atlas[:]=(255,203,0)
            atlas[2048:,:1024]=(255,43,0)
            atlas[2048:,1024:2048]=(255,122,178)
        for i,scan in enumerate(scans):
            data=read(scan,layer,928)
            if suffix=="color":
                # Vertex tints supply local palette and contact darkening.
                matte=data.mean((0,1))
                gain=[1.42,1.46,1.42,.92,1.32,1.27][i]
                data=219+(data*211/matte-211)*gain
            row,col=divmod(i,3)
            atlas[row*1024:(row+1)*1024,col*1024:(col+1)*1024]=np.pad(
                data.clip(0,255).astype(np.uint8),((48,48),(48,48),(0,0)),mode="wrap")
        save(atlas,"village-"+suffix)


def lanes():
    # Periodic distress along the road. An RGBA margin exposes the actual terrain.
    w,h=1024,2048
    rng=np.random.default_rng(78632)
    x=np.abs(np.arange(w,dtype='float32')[None,:]+.5-w/2)*2/w
    y=np.arange(h,dtype='float32')[:,None]/h
    def cloud(n):
        cells=rng.normal(0,1,(n*2,n)).astype(np.float32)
        padded=np.pad(cells,1,mode='wrap')
        a=w//n
        return np.asarray(Image.fromarray(padded).resize((w+2*a,h+2*a),Image.Resampling.BICUBIC))[a:-a,a:-a]
    noise=cloud(8)*.55+cloud(32)*.4+cloud(128)*.27+cloud(512)*.28
    grain=rng.normal(0,1,(h,w)).astype(np.float32)
    wear=(np.abs((x-.37))-.185)**2
    tread=np.exp(-wear*156)
    grit=np.clip((x-.759+noise*.019+grain*.009)*60,0,1)
    edge=np.clip((.977-x+noise*.025+grain*.019)*16,0,1)
    crack=Image.new("L",(w,h),0)
    pen=ImageDraw.Draw(crack)
    for _ in range(13):
        a=rng.integers(110,910)
        b=rng.integers(140,h-230)
        drift=rng.uniform(-4,5)
        for j in range(rng.integers(10,35)):
            u,v=a+drift+rng.uniform(-4,4), b+rng.uniform(2,7)
            pen.line((a,b,u,v),int(rng.integers(114,220)),width=int(rng.integers(1,4)))
            a,b=u,v
    fissure=np.asarray(crack,dtype=np.float32)/255
    markings=((x<.013)&((y*3)%1<.36))|(np.abs(x-.689)<.011)
    paint=markings*np.clip(.79+noise*.25+grain*.26,0,1)
    for layer,suffix in LAYERS.items():
        road=np.tile(read("worn_asphalt",layer,512),(4,2,1))
        dirt=np.tile(read("gravel_road",layer,512),(4,2,1))
        if suffix=="color":
            road=(road-road.mean((0,1)))*.94+np.array([83,84,84],np.float32)
            road+=(noise*8+grain*4-tread*9-fissure*48)[...,None]
            road+=(220-road)*paint[...,None]
            dirt=(dirt-dirt.mean((0,1)))+np.array([151,132,103],np.float32)
            dirt+=(noise*14+grain*6)[...,None]
            growth=np.clip((x-.69+noise*.1)*3,0,1)+np.clip((.22-x+noise*.08)*4,0,1)*.52
            track=dirt+(np.array([96,110,54],np.float32)-dirt)*growth[...,None]
            track+=(np.exp(-(x-.41)**2*64)*20-8)[...,None]
        else:
            track=dirt
        lane=road+(dirt-road)*grit[...,None]
        if suffix=="color":
            lane=np.dstack((lane,edge*255))
            track=np.dstack((track,np.clip((.86-x+noise*.082+grain*.042)*9,0,1)*255))
        save(track,"track-"+suffix)
        save(lane,"lane-"+suffix)


if __name__=="__main__":
    if "roads" not in sys.argv: village()
    if "village" not in sys.argv: lanes()
