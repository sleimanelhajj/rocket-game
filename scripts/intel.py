"""Encode only pre-rendered mission footage. No video synthesis runs on the player's device."""
import os
import subprocess
import sys
from pathlib import Path

work = Path(sys.argv[1])
out = Path(__file__).resolve().parents[1]/'public/assets/intel'
out.mkdir(parents=True,exist_ok=True)
for shot in sorted((work/'intel-frames').iterdir()):
    if not shot.is_dir() or shot.name == 'end':
        continue
    count = 120 if shot.name.startswith('host') else 72
    if not all((shot/f'{n:04d}.jpg').exists() for n in range(count)):
        raise RuntimeError('Missing footage for '+shot.name)
    subprocess.run([os.environ.get('FFMPEG','ffmpeg'),'-loglevel','error','-y','-framerate','24','-i',
                    str(shot/'%04d.jpg'),'-frames:v',str(count),'-an','-vf',
                    'scale=1024:576:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
                    '-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
                    '-c:v','libvpx-vp9','-crf','25','-b:v',
                    '1150k' if shot.name in {'Hangar','Maintenance'} else '2100k','-g','48','-row-mt','1',
                    '-threads','8','-cpu-used','4', str(out/(shot.name+'.webm'))],check=True)
