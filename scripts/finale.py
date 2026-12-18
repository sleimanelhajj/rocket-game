"""Score the 312 frames produced by broadcast/render.mjs <work> finale."""
from pathlib import Path
import os
import subprocess
import sys
import wave

import numpy as np

work = Path(sys.argv[1])
rate = 48000
t = np.arange(rate * 13) / rate
rng = np.random.default_rng(93)


def noise(width):
    # Independent filtered noise beds keep glass and concrete apart.
    v = rng.standard_normal(len(t))
    sums = np.cumsum(np.pad(v, (width, 0)))
    return (sums[width:] - sums[:-width]) / np.sqrt(width)


def envelope(at, attack, decay):
    u = np.maximum(0, t-at)
    return (1-np.exp(-u/attack))*np.exp(-u/decay)


def tone(f):
    return np.sin(2*np.pi*f*t)


bass = (.16*tone(43)+.09*tone(65)+.06*tone(88))*envelope(0, .6, 6)
bass += .28*tone(36)*envelope(.72, .015, .67)
bass += .16*(tone(49)+tone(73.4))*envelope(10.92, .06, 1)
for at in [3.91, 5.68, 6.45, 8.65, 9.37]:
    u = np.maximum(t-at, 0)
    bass += .46*np.sin(2*np.pi*(32*u+5*(1-np.exp(-13*u))))*envelope(at, .009, .57)


def channel():
    wind = noise(125)*.042 + noise(11)*.005
    swell = np.clip((t-.7)/3.2, 0, 1)**3
    layer = wind*(1+5*swell)*np.exp(-np.maximum(0, t-3.91)*3)
    layer += noise(350)*(.1*envelope(.72, .4, 2)+.06*envelope(4.55, .3, 3))
    for at, weight in [(3.91, 1), (5.51, 1.1), (6.03, .5), (6.6, .34), (8.24, .55), (8.65, 1.2), (9.37, .86), (10.14, .52)]:
        layer += weight*(noise(240)*.46*envelope(at, .015, .68)
                         +noise(17)*.17*envelope(at, .004, .29)
                         +noise(1)*.082*envelope(at, .001, .056))
    for at in rng.uniform(3.93, 4.44, 44):
        layer += tone(rng.uniform(1450, 7200))*.029*envelope(at, .002, .057)
    for at in rng.uniform(5.55, 10.44, 175):
        i = int(rate*at)
        layer[i:i+3400] += rng.standard_normal(3400)*.06*np.exp(-t[:3400]*87)
    return np.tanh(bass+layer)*np.clip(13-t, 0, 1)


score = work/'finale.wav'
with wave.open(str(score), 'wb') as stream:
    stream.setparams((2, 2, rate, 0, 'NONE', ''))
    stream.writeframes((np.stack([channel(), channel()], axis=1)*29100).astype('<i2').tobytes())
out = Path(__file__).resolve().parents[1]/'public/assets/intel/end.webm'
subprocess.run([os.environ.get('FFMPEG','ffmpeg'),'-loglevel','error','-y','-framerate','24','-i',
                str(work/'finale-frames/%04d.jpg'),'-i', str(score), '-t','13','-vf',
                'scale=1280:720:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
                '-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
                '-c:v','libvpx-vp9','-crf','24','-b:v','3300k','-g','48','-row-mt','1',
                '-threads','8','-cpu-used','4','-c:a','libopus','-b:a','112k',str(out)],check=True)
