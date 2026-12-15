"""High-flight grove sprites assembled from the actual Blender overhead bakes."""
from pathlib import Path
from PIL import Image
from random import Random
import numpy as np

root=Path(__file__).resolve().parents[2]
bakes=root/'assets-src/textures/woodland'
out=root/'public/assets/textures/woodland'
out.mkdir(parents=True,exist_ok=True)
rng=Random(75019)

def group(name,conifer):
    size=512
    canvas=Image.new('RGBA',(size,size))
    shadows=canvas.copy()
    crowns=[]
    # Three branching belts of trees with pooled open spaces between them.
    anchors=[(123,182),(253,263),(320,337),(397,306)] if conifer>.5 else [(108,306),(200,246),(320,172),(315,290)]
    for i in range(28):
        prefix='Pine' if rng.random()<conifer else 'Broadleaf'
        suffix=rng.choice(['','_B','_C','_D'])
        image=Image.open(bakes/f'Tree_{prefix}{suffix}_Far_top.png').convert('RGBA')
        d=rng.randint(81,146) if prefix=='Broadleaf' else rng.randint(61,113)
        ax,ay=rng.choice(anchors)
        x=max(67,min(445,int(rng.gauss(ax,52))))
        y=max(67,min(445,int(rng.gauss(ay,66))))
        image=image.resize((d,d),Image.Resampling.LANCZOS).rotate(rng.randrange(360),resample=Image.Resampling.BILINEAR)
        shade=Image.new('RGBA',image.size,(51,62,34))
        shade.putalpha(image.getchannel('A'))
        shadows.alpha_composite(shade,(x-d//2+7,y-d//2+6))
        # Pools of sky light on the upper left of each crown, broken by overlapping neighbours.
        data=np.asarray(image,dtype=float).copy()
        yy,xx=np.mgrid[0:d,0:d]
        light=(1.5-.44*(xx+yy)/d)*rng.uniform(.94,1.37)
        data[:,:,:3]=data[:,:,:3]*light[:,:,None]*[1.13,1.05,.83]+[13,12,6]
        image=Image.fromarray(np.clip(data,0,255).astype('uint8'))
        crowns.append((d,image,x,y))
    canvas.alpha_composite(shadows)
    for d,image,x,y in sorted(crowns,key=lambda c:c[0]):
        canvas.alpha_composite(image,(x-d//2,y-d//2))
    pixels=np.array(canvas)
    pixels[pixels[:,:,3]==0,:3]=[54,76,35]
    pixels[:,:,3]=np.asarray(pixels[:,:,3],float)*np.minimum(1,np.minimum.outer(
        np.minimum(np.arange(size),np.arange(size)[::-1]),np.minimum(np.arange(size),np.arange(size)[::-1]))/14)
    final=np.asarray(Image.fromarray(pixels).resize((384,384),Image.Resampling.LANCZOS)).copy()
    final[final[:,:,3]<10,:3]=[83,104,51]
    Image.fromarray(final).save(out/f'{name}.png')
group('upland',.76)
group('lowland',.28)
