"""Extract a small first-paint GLB from the final, self-contained woodland library."""
from io import BytesIO
from pathlib import Path
from struct import pack, unpack_from
import json
from PIL import Image

folder=Path(__file__).resolve().parents[2]/'public/assets/models'
data=(folder/'vegetation-02.glb').read_bytes()
size=unpack_from('<I',data,12)[0]
source=json.loads(data[20:20+size])
payload=data[28+size:]
model={"asset":source['asset'],"scene":0,"scenes":[{"nodes":[]}]}
binary=bytearray()
memo={}

def append(name,item):
    values=model.setdefault(name,[])
    values.append(item)
    return len(values)-1

def add_view(data,target=None):
    view={'byteOffset':len(binary),'byteLength':len(data),'buffer':0}
    if target: view['target']=target
    binary.extend(data)
    binary.extend(bytes(-len(binary)%4))
    return append('bufferViews',view)

def get(name,index):
    if (name,index) in memo:
        return memo[name,index]
    obj=source[name][index]
    if name=='nodes':
        obj['mesh']=get('meshes',obj['mesh'])
    elif name=='meshes':
        for prim in obj['primitives']:
            prim['material']=get('materials',prim['material'])
            prim['indices']=get('accessors',prim['indices'])
            for field,old in prim['attributes'].items():
                prim['attributes'][field]=get('accessors',old)
    elif name=='materials':
        obj.pop('normalTexture',None)
        pbr=obj['pbrMetallicRoughness']
        pbr.pop('metallicRoughnessTexture',None)
        pbr['metallicFactor']=0
        tex=pbr['baseColorTexture']
        tex['index']=get('textures',tex['index'])
    elif name=='textures':
        obj['source']=get('images',obj['source'])
        if 'sampler' in obj: obj['sampler']=get('samplers',obj['sampler'])
    elif name in ('images','accessors'):
        view=source['bufferViews'][obj['bufferView']]
        offset=view.get('byteOffset',0)
        data=payload[offset:offset+view['byteLength']]
        if name=='images':
            image=Image.open(BytesIO(data))
            limit=384 if 'meadow' in obj['name'] else 160
            image.thumbnail((limit,limit))
            out=BytesIO()
            image.save(out,'PNG' if obj['mimeType']=='image/png' else 'JPEG')
            data=out.getvalue()
        obj['bufferView']=add_view(data,view.get('target'))
    memo[name,index]=append(name,obj)
    return memo[name,index]

for i,n in enumerate(source['nodes']):
    if n['name'] in ('Tree_Pine_Far','Tree_Broadleaf_Far','Tree_Broadleaf_B_Far','Tree_Broadleaf_C_Far','Tree_Broadleaf_E_Far','Bush_A','Bush_B','Grass_A','Rock_A'):
        model['scenes'][0]['nodes'].append(get('nodes',i))
model['buffers']=[{'byteLength':len(binary)}]
header=json.dumps(model,separators=(',',':')).encode('utf8')
header+=b' '*(-len(header)%4)
out=pack('<4sIII4s',b'glTF',2,28+len(header)+len(binary),len(header),b'JSON')+header+pack('<I4s',len(binary),b'BIN\0')+binary
(folder/'vegetation-preview.glb').write_bytes(out)
print(len(out),'bytes')
