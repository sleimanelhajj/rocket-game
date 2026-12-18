"""Encode the voiced opening from the 3D shots and the local 48 kHz master."""
import os
from pathlib import Path
import subprocess
import argparse

ROOT = Path(__file__).resolve().parents[1]
FFMPEG = os.environ.get('FFMPEG', 'ffmpeg')
if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('workdir', type=Path, help='Contains broadcast-frames/ and broadcast-score.wav')
    work = parser.parse_args().workdir.resolve()
    if any(not (work/'broadcast-frames'/f'{i:04}.jpg').exists() for i in range(432)):
        raise RuntimeError('Render all 432 frames before encoding')
    common = [FFMPEG, '-loglevel','error','-y','-framerate','24','-i',str(work/'broadcast-frames'/'%04d.jpg'),
              '-i',str(work/'broadcast-score.wav'),'-t','18','-vf','scale=1280:720:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p','-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709']
    subprocess.run(common+['-c:v','libvpx-vp9','-crf','26','-b:v','2300k','-g','48','-row-mt','1','-threads','8',
                    '-cpu-used','3','-c:a','libopus','-b:a','112k',str(ROOT/'public/assets/intro.webm')],check=True)
    subprocess.run(common+['-c:v',os.environ.get('H264_ENCODER','libopenh264'),'-b:v','6500k','-c:a','aac','-b:a','160k',
                           '-movflags','+faststart',str(work/'Opening.mp4')],check=True)
