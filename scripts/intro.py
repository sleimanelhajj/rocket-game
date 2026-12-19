"""Cut the 14-second opening from 24 fps renders and the stereo score."""
import argparse
import os
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
FFMPEG = os.environ.get('FFMPEG', 'ffmpeg')

# The master has two clean portrait fragments around the discarded caption.
# Play frames 0–9 once, 105–109 twice each, then cut to the threat on frame 116.
# Source frame 228 lands at 132, in sync with the blast at 5.5 seconds.
CUT = (
    '[0:v]scale=1280:720:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,split=3[wide][close][story];'
    '[wide]trim=end_frame=10,setpts=N/(24*TB)[a];'
    '[close]trim=start_frame=105:end_frame=110,'
    'setpts=N/(12*TB),tpad=stop=1:stop_mode=clone,fps=24,trim=end_frame=10[b];'
    '[story]trim=start_frame=116,setpts=N/(24*TB)[c];'
    '[a][b][c]concat=n=3:v=1:a=0,setpts=N/(24*TB)[v];'
    '[1:a]atrim=start_sample=192000,asetpts=PTS-STARTPTS,afade=t=in:d=0.35[voice]'
)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('workdir', type=Path, help='Contains broadcast-frames/ and broadcast-score.wav')
    parser.add_argument('--webm-only', action='store_true')
    args = parser.parse_args()
    work = args.workdir.resolve()
    if any(not (work/'broadcast-frames'/f'{i:04}.jpg').exists() for i in range(432)):
        raise RuntimeError('Render all 432 frames before encoding')
    inputs = ['-framerate', '24', '-i', str(work/'broadcast-frames'/'%04d.jpg'),
              '-i', str(work/'broadcast-score.wav')]
    common = [FFMPEG, '-loglevel', 'error', '-y', *inputs, '-filter_complex', CUT,
              '-map', '[v]', '-map', '[voice]', '-r', '24', '-t', '14', '-color_range', 'tv',
              '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709']
    subprocess.run(common + ['-c:v','libvpx-vp9','-crf','26','-b:v','2300k','-g','48','-row-mt','1','-threads','8',
                    '-cpu-used','3','-c:a','libopus','-b:a','112k',str(ROOT/'public/assets/intro.webm')],check=True)
    if not args.webm_only:
        subprocess.run(common + ['-c:v',os.environ.get('H264_ENCODER','libopenh264'),'-b:v','6500k','-c:a','aac','-b:a','160k',
                               '-movflags','+faststart',str(work/'Opening.mp4')],check=True)
