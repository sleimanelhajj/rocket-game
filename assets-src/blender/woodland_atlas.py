"""Draw branchlet and meadow atlases. Run with system Python and Pillow and numpy."""
from PIL import Image, ImageDraw
from pathlib import Path
from math import cos, sin, pi
from random import Random
import numpy as np

folder = Path(__file__).resolve().parents[1] / 'textures' / 'woodland'
folder.mkdir(exist_ok=True, parents=True)
rng = Random(286)
R = rng.uniform
def shift(p,a,d):
    return p[0]+d*cos(a), p[1]+d*sin(a)

def tint(rgb,s):
    return tuple(min(255, int(c*s)) for c in rgb)

def leaf(p,a,h,w,rgb,oak=False):
    a += R(-0.23,0.23)
    q = shift(p,a,h)
    for s in (-1,1):
        edge = [p]
        for k in range(1,19):
            t = k/19
            rad = (sin(pi*t)**.68)*(1+.25*sin(t*pi*10) if oak else 1)
            edge.append(shift(shift(p,a,t*h),a+pi/2,rad*w*s))
        draw.polygon(edge+[q],tint(rgb,1+.13*s))
    if w>4:
        draw.line([p,q],tint(rgb,1.24),1)
        for k in range(3,14,3):
            for s in (-1,1):
                draw.line([shift(p,a,k*h/19),shift(shift(p,a,(k+2)*h/19),a+pi/2,s*w*.8)],tint(rgb,1.12),1)

def spray(kind):
    # Forking primary branch, secondary twigs, leaf petioles. Colours deepen near the stem.
    fir = kind in ('spruce','pine')
    base = dict(oak=(82,115,41),birch=(95,128,46),ash=(71,109,51),spruce=(48,84,57),pine=(57,91,61))[kind]
    for j in range(15):
        t = j/15
        p = (254+11*sin(7*t),507-425*t)
        q = (254+11*sin(7*(j+1)/15),507-425*(j+1)/15)
        draw.line([p,q],(93,70,42),int(8-6*t))
        a = -pi/2 + ((j%2)*2-1)*R(.65,1.3) if j<14 else -pi/2
        length = (184+48*sin(t*4.5)-76*t)*R(.82,1.14) if j<14 else 58
        for k in range(6):
            b = shift(p,a,length*k/6)
            c = shift(p,a,length*(k+1)/6)
            draw.line([b,c],(85,72,40),3)
            for s in (-1,1):
                aa = a+R(.35,1.2)*s
                tip = shift(c,aa,R(17,55))
                draw.line([c,tip],(85,77,42),2)
                g = R(.63,1.13)*(.75+k*.055+t*.14)
                if fir:
                    for i in range(32):
                        u = i/32
                        pt = (c[0]+(tip[0]-c[0])*u,c[1]+(tip[1]-c[1])*u)
                        angle = aa+(-1 if i%2 else 1)*R(.32,1.45)
                        d = R(13,29) if kind=='pine' else R(9,21)
                        draw.line([pt,shift(pt,angle,d)],tint(base,g*R(.72,1.42)),rng.randint(2,4))
                else:
                    for i in range(3):
                        h = R(21,45) if kind=='oak' else R(17,39)
                        leaf(tip,aa+(i-1)*1.24,h,h*R(.19,.41),tint(base,g*R(.75,1.35)),kind=='oak')

def grass(kind):
    for k in range(121):
        p = (R(72,440),516)
        lean = R(-97,94)
        d = R(117,470)*(1-.4*abs(p[0]-256)/190)
        g = R(.65,1.34)
        straw = kind=='straw' or (k%14==0)
        col = (147,132,77) if straw else (93,139,56)
        for j in range(1,11):
            t = j/10
            q = (p[0]+lean*t*.2,p[1]-.1*d*(1.3-.65*t))
            draw.line([p,q],tint(col,g*(.57+.58*t)),int((1-t)*5)+1)
            p=q
        if d>321 and k%(6 if kind=='straw' else 16)==0:
            for j in range(12):
                leaf((p[0]+j*lean*.003,p[1]-j*4), -pi/2+.44*(-1)**j, R(8,16),2,(162,157,87))

def flower(kind):
    for j in range(21):
        a = -pi/2 + R(-.42,.42)
        p = R(143,364),519
        d = R(162,464)
        tip = shift(p,a,d)
        draw.line([p,tip],(68,109,43),4)
        for k in range(7):
            leaf(shift(p,a,d*k/11),a+(-1)**k*R(.54,1.2),R(28,60),R(4,11),(83,113,39))
        for k in range(11):
            col = (255,215,54) if kind=='buttercup' else (244,241,218)
            leaf(tip,k*2*pi/11,R(12,23),5,tint(col,R(.82,1.12)))
        draw.ellipse((tip[0]-6,tip[1]-6,tip[0]+6,tip[1]+6),(223,159,28))

def fern():
    for k in range(30):
        t = k/30
        p = (256+13*sin(t*4),511-t*474)
        draw.line([p,(256+13*sin((t+.034)*4),511-(t+.034)*474)],(100,124,45),int(7-5*t))
        if k<2: continue
        for s in (-1,1):
            a = -pi/2 + s*R(.96,1.38)
            d = 207*((1-t)**.67)*R(.78,1.14)
            draw.line([p,shift(p,a,d)],(75,96,34),2)
            for j in range(25):
                leaf(shift(p,a,d*j/25),a+(-1)**j*.91,(8+d*.05)*(1-.54*j/25),3,tint((73,114,37),R(.76,1.29)))

def save(name):
    data=np.array(image)
    fill=data[data[:,:,3]>100,:3].mean(axis=0)
    data[data[:,:,3]==0,:3]=fill
    # Bleed to prevent dark seams where branches reach a tile edge.
    data[:,:5,3]=data[:,-5:,3]=data[:5,:,3]=0
    return Image.fromarray(data)

if __name__ == '__main__':
    for name,types in [('crown',['spruce','pine','oak','birch','spruce','pine','oak','ash']),
                       ('meadow',['grass','grass','straw','straw','daisy','buttercup','fern','fern'])]:
        atlas=Image.new('RGBA',(2048,1024))
        for i,kind in enumerate(types):
            image=Image.new('RGBA',(512,512))
            draw=ImageDraw.Draw(image)
            if name=='crown': spray(kind)
            elif kind in ('grass','straw'): grass(kind)
            elif kind=='fern': fern()
            else: flower(kind)
            print(kind, np.mean(np.array(image)[:,:,3])/255)
            atlas.paste(save(kind),(i%4*512,i//4*512))
        atlas.save(folder/(name+'.png'))
    for asset in ['pine_bark','jolcham_oak_bark_01','mossy_rock']:
        for kind in ['diff','nor_gl','arm']:
            path = folder/f'{asset}_{kind}_2k.jpg'
            if asset!='pine_bark': path=folder/f'{asset}_{kind}_1k.jpg'
            img=Image.open(path).resize((1024,1024),Image.Resampling.LANCZOS)
            img.save(folder/f'{asset}_{kind}.jpg', quality=90,subsampling=0)
            if asset=='jolcham_oak_bark_01' and kind=='diff':
                # Birch lenticels, derived from oak grain.
                g=np.array(img.convert('L'),dtype=float)
                grain=np.clip(177+.72*(g-g.mean()),40,242)
                for j in range(580):
                    y,x=rng.randint(0,1010),rng.randint(0,1010)
                    grain[y:y+rng.randint(2,7),x:x+rng.randint(8,64)] *= R(.22,.84)
                Image.fromarray(np.stack([grain,grain*.97,grain*.9],axis=2).astype('uint8')).save(folder/'birch.jpg',quality=90)
