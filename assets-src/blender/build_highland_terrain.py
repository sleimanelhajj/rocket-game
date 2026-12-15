"""Blender 5.3. Editable terrain stage. Linked scans live in assets-src/textures."""
from pathlib import Path
import bpy
from math import radians

SRC = Path(__file__).resolve().parents[1]
ROOT = SRC / 'textures/highlands'
DEST = SRC / 'terrain/highlands'
bpy.ops.wm.read_factory_settings(use_empty=True)
main = bpy.context.scene
main.name = '01  |  Limestone basin'
main.unit_settings.system = 'METRIC'

def image(path):
    return bpy.data.images.load(str(path),check_existing=True)

def displacement(name, path, width, vertices, scale, position, zero=0):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=vertices, y_subdivisions=vertices,
        size=width,location=position,calc_uvs=True)
    mesh=bpy.context.object
    mesh.name=name
    for p in mesh.data.polygons:
        p.use_smooth=True
    tex=bpy.data.textures.new(name+'  |  Elevation',type='IMAGE')
    tex.image=image(path)
    tex.image.colorspace_settings.name='Non-Color'
    deform=mesh.modifiers.new('Elevation in metres', 'DISPLACE')
    deform.texture=tex
    deform.texture_coords='UV'
    deform.direction='Z'
    deform.strength=scale
    deform.mid_level=zero
    return mesh

def start(name):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    tree=mat.node_tree
    bsdf=tree.nodes.get('Principled BSDF')
    bsdf.location=(300,100)
    tree.nodes.get('Material Output').location=(680,100)
    def node(kind,x,y):
        item = tree.nodes.new('ShaderNode'+kind)
        item.location=(x,y)
        return item
    def link(a,source,b,dest):
        tree.links.new(a.outputs[source],b.inputs[dest])
    return mat,bsdf,node,link

def studio(scale):
    bpy.ops.object.light_add(type='SUN',location=(0,0,scale))
    sun=bpy.context.object
    sun.rotation_euler=(radians(46),0,radians(29))
    sun.data.energy=3.5
    sun.data.angle=radians(1.1)
    bpy.context.scene.world=bpy.data.worlds.new('Overcast fill')
    bpy.context.scene.world.color=(.43,.5,.6)
    bpy.ops.object.camera_add(location=(0,-scale*.81,scale*.78),rotation=(radians(46),0,0))
    camera=bpy.context.object
    camera.data.clip_end=scale*5
    camera.data.lens=33
    bpy.context.scene.camera=camera

# 24.576 km, viewed at 1:100 in metres. 16-bit guide maps 16 units per metre.
mountain=displacement('Cirques  |  Elevation 1 to 100',DEST/'cirques-height.png',245.76,385,
    65535/(16*100),(0,0,0))
sub=mountain.modifiers.new('Subdivide before displacement','SUBSURF')
sub.subdivision_type='SIMPLE'
sub.levels=0
sub.render_levels=2
mountain.modifiers.move(1,0)
mat,p,node,link=start('Alpine cover  |  altitude and slope')
info=node('NewGeometry',-900,0)
height=node('SeparateXYZ',-700,200)
normal=node('SeparateXYZ',-700,-80)
link(info,'Position',height,0)
link(info,'Normal',normal,0)
angle=node('Math',-510,0)
angle.operation='MULTIPLY_ADD'
angle.inputs[1].default_value=-.7
angle.inputs[2].default_value=.7
link(normal,'Z',angle,0)
factor=node('Math',-320,0)
factor.operation='MULTIPLY_ADD'
factor.inputs[1].default_value=.045
link(height,'Z',factor,0)
link(angle,0,factor,2)
cover=node('ValToRGB',-100,100)
stops=[(.02,(.014,.043,.027)),(.33,(.069,.139,.047)),(.51,(.245,.267,.11)),(.57,(.18,.174,.153)),(.79,(.405,.384,.32)),(.935,(.805,.84,.91))]
grad=cover.color_ramp.elements
grad.remove(grad[1])
for i,(stop,rgb) in enumerate(stops):
    point = grad.new(stop) if i else grad[0]
    point.position,point.color=stop,(*rgb,1.0)
link(factor,0,cover,'Fac')
link(cover,0,p,'Base Color')
p.inputs['Roughness'].default_value=.91
mountain.data.materials.append(mat)
studio(264)

palette = bpy.data.scenes.new('02  |  Scanned ground library')
bpy.context.window.scene=palette
paths=[]
for line in (ROOT/'sources.sha256').read_text().splitlines():
    filename=line.split('/')[-1]
    path=ROOT/filename
    paths.append(path if path.is_file() else ROOT.parent/filename)
for i in range(10):
    base,norm,arm,disp=paths[4*i:4*i+4]
    name=base.name.split('_diff_')[0].replace('_',' ').title()
    label=f'{i:02d}  |  {name}'
    tile=displacement(label, disp, 2.25, 81, .08,((i%5-2)*2.55,(.5-i//5)*2.77,0),.5)
    mat,p,node,link=start(label)
    mat.asset_mark()
    def photo(path,y):
        tex=node('TexImage',-910,y)
        tex.image=image(path)
        if path!=base:
            tex.image.colorspace_settings.name='Non-Color'
        return tex
    color=photo(base,580)
    data=photo(arm,245)
    axes=photo(norm,-90)
    bump=photo(disp,-430)
    split=node('SeparateColor',-510,130)
    link(data,'Color',split,0)
    ao=node('MixRGB',-180,300)
    ao.blend_type='MULTIPLY'
    ao.inputs[0].default_value=.68
    link(color,'Color',ao,1)
    link(split,0,ao,2)
    link(ao,0,p,'Base Color')
    link(split,1,p,'Roughness')
    tangent=node('NormalMap',-410,-150)
    link(axes,'Color',tangent,'Color')
    relief=node('Bump',-110,-185)
    relief.inputs['Strength'].default_value=.19
    relief.inputs['Distance'].default_value=.025
    link(bump,'Color',relief,'Height')
    link(tangent,'Normal',relief,'Normal')
    link(relief,'Normal',p,'Normal')
    tile.data.materials.append(mat)
studio(12.9)
bpy.context.window.scene=main
for space in bpy.context.screen.areas:
    if space.type=='VIEW_3D':
        space.spaces.active.region_3d.view_distance=276
        space.spaces.active.clip_end=2000
for item in bpy.data.images:
    if item.filepath:
        item.filepath=bpy.path.relpath(item.filepath,start=str(DEST))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(DEST/'cirques.blend'),compress=True,relative_remap=False)
