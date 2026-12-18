"""Encode and test the command center or scout briefing."""
import os
import re
from pathlib import Path
import subprocess
import sys

scout = '--scout' in sys.argv
frames = 72 if scout else 108
movie = Path(__file__).resolve().parents[1]/'public/assets/intel'/('Scout.webm' if scout else 'Command.webm')
ffmpeg = os.environ.get('FFMPEG','ffmpeg')
if sys.argv[1] != '--test':
    subprocess.run([ffmpeg,'-loglevel','error','-y','-framerate','24','-i',
        str(Path(sys.argv[1])/'%04d.jpg'),'-frames:v',str(frames),'-an','-vf',
        'scale=1024:576:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
        '-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
        '-c:v','libvpx-vp9','-crf','24','-b:v','2100k','-g','48','-row-mt','1',
        '-threads','8','-cpu-used','4',str(movie)],check=True)
assert movie.read_bytes()[:4] == bytes.fromhex('1a45dfa3')
result = subprocess.run([ffmpeg,'-hide_banner','-i',str(movie),'-f','null','-'],
                        capture_output=True,text=True,check=True).stderr
for token in ['vp9','1024x576','24 fps','00:00:03.0' if scout else '00:00:04.5']:
    assert token in result, result
assert re.search(rf'frame=\s*{frames}\s', result), result
if sys.argv[1] == '--test':
    assert 'Audio: opus' in result
