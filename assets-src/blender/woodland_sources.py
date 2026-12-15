"""Cache verified CC0 texture sources locally. Rebuilding the library is then offline."""
from pathlib import Path
from urllib.request import Request, urlopen
import json
from hashlib import md5

folder = Path(__file__).resolve().parents[1] / 'textures' / 'woodland'
folder.mkdir(parents=True, exist_ok=True)

def read(url):
    return urlopen(Request(url,headers={'User-Agent':'Highland woodland artist texture preparation'}),timeout=50).read()

from concurrent.futures import ThreadPoolExecutor

def fetch(asset):
    files = json.loads(read('https://api.polyhaven.com/files/'+asset))
    print(asset, json.loads(read('https://api.polyhaven.com/info/'+asset))['authors'],flush=True)
    def download(key):
        item = files[key]['2k' if asset=='pine_bark' else '1k']['jpg']
        destination = folder / item['url'].split('/')[-1]
        print(destination,flush=True)
        data = destination.read_bytes() if destination.exists() else read(item['url'])
        assert md5(data).hexdigest() == item['md5']
        if not destination.exists():
            destination.write_bytes(data)
    with ThreadPoolExecutor(max_workers=3) as maps:
        list(maps.map(download,['Diffuse','nor_gl','arm']))

with ThreadPoolExecutor(max_workers=3) as workers:
    list(workers.map(fetch, ['pine_bark','jolcham_oak_bark_01','mossy_rock']))
