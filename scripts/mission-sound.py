"""Score mission briefings offline with NumPy and FFmpeg. See ground-campaign.md."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile

import numpy as np

RATE = 48000
DIR = Path(__file__).resolve().parents[1] / 'public/assets/intel'
ROOMS = {'Command': 1, 'Research': 2, 'CityHQ': 3}
MOTORS = {'Truck': 36, 'Tank': 27, 'JetA': 98, 'JetB': 122, 'Hangar': 67}
RADIO = {'Radar': 660, 'DefenceBattery': 440, 'DefenceSystem': 554}
SITES = {'Barracks': 55, 'Headquarters': 65.41}


def score(key, duration):
    rng = np.random.default_rng(int.from_bytes(key.encode(), 'little'))
    n = int(RATE * duration)
    t = np.arange(n) / RATE
    tau = 2 * np.pi
    p = t / duration

    def band(lo, hi):
        # Smooth bandpass with independent phases for each layer.
        f = np.fft.rfftfreq(n, 1 / RATE)
        spectrum = np.fft.rfft(rng.normal(size=n))
        x = np.fft.irfft(spectrum * np.exp(-(f / hi)**4) * (1 - np.exp(-(f / lo)**4)), n)
        return x / np.std(x)

    def tone(freq):
        return np.sin(tau * t * freq)

    def strike(start, decay, attack=.006):
        age = np.maximum(0, t - start)
        return -np.expm1(-age / attack) * np.exp(-age / decay)

    def ping(start, freq):
        return strike(start, .105) * (tone(freq) + .21 * tone(freq * 2.01))

    def knock(start):
        age = np.maximum(0, t - start)
        return strike(start, .083, .002) * (
            np.sin(tau * (69 * age - 1.65 * np.exp(-age * 37))) + .47 * grit)

    # A shared low string chord and air bed bridge cuts between missions.
    root = rng.choice([48.999, 55, 65.406, 73.416])
    grit = band(640, 3850)
    air = band(120, 940)
    mix = .21 * (tone(root) + .65 * tone(root * 1.502) + .4 * tone(root * 2.014))
    mix += .11 * air + .15 * band(36, 130)
    mix += .5 * knock(.115)
    if key in MOTORS:
        turbine = key.startswith('Jet') or key == 'Hangar'
        phase = tau * MOTORS[key] * (t + .055 * p * t + .0008 * tone(3.2))
        engine = sum(np.sin(phase * k) / k**.62 for k in range(1, 9))
        if turbine:
            engine += .82 * air + .46 * grit + .29 * np.sin(phase * 6.17)
        else:
            engine += (.2 + .34 * np.sin(phase)**4) * air
            for beat in np.arange(.08, duration, .106 if key == 'Tank' else .249):
                engine += .76 * knock(beat)
        mix += (.19 + .4 * p) * engine
    elif key == 'Maintenance':
        # Air wrench spins down as the camera passes the red tool chests.
        for start in (.23, .56, .74):
            mix += .65 * knock(start) + .26 * ping(start, 720)
        mix += .46 * band(800, 3200) * strike(.79, .43, .09)
        mix += .19 * np.sin(tau * (360 * t - 47 * t**2)) * strike(.77, .42)
        for start in (1.49, 2.29):
            mix += .34 * ping(start, 392) + .19 * ping(start + .14, 587)
        mix += .16 * tone(96) + .08 * tone(144)
    elif key == 'Scout':
        for step in np.arange(.15, duration, 1 / 3.2):
            mix += 1.45 * knock(step) + .39 * grit * strike(step + .052, .058)
        mix += .24 * air * (.6 + .4 * tone(1.6))
    elif key in RADIO or key in ROOMS:
        station = ROOMS.get(key, 0)
        hz = RADIO.get(key, 330 * 2**(station / 4))
        mix += .12 * tone(99.7) + .07 * band(360, 1030)
        for beat in np.arange(.26, duration, .74 + .09 * station):
            mix += .49 * ping(beat, hz) + .22 * ping(beat + .105, hz * 1.5)
            mix += .22 * grit * strike(beat - .08, .036)
        if key == 'Research':
            mix += .17 * np.sin(tau * (480 * t + 55 * tone(.39)))
        elif key == 'DefenceBattery':
            mix += knock(.72) + knock(.84) + knock(2.1)
    elif key.startswith('host'):
        index = int(key[4:]) - 36
        cut = 35 / 24
        mix += .3 * air * np.exp(-((t - 1.24) / .35)**2)
        mix += 1.5 * knock(cut) + .9 * grit * strike(cut, .084)
        for j, ratio in enumerate([1, 1.5, 1.19, .75]):
            hz = (392 + index * 44) * ratio
            mix += .39 * ping(cut + .12 + .174 * j, hz)
            mix += .42 * tone(hz / 4) * strike(cut + .22 + j * .55, 1.25, .11)
        mix += .085 * grit * strike(cut, 3) * (1 + tone(6 + index))
    else:
        # Distant building bell and restrained percussion.
        for beat in [.2, 1.56, 1.79]:
            mix += .79 * knock(beat)
        for partial in [2, 3, 4.013, 6.86]:
            mix += .87 / partial * tone(SITES[key] * partial) * strike(.36, 1.7)

    mix *= np.clip(t / .09, 0, 1) * np.clip((duration - t) / .2, 0, 1)
    return (.77 * np.tanh(.149 * mix / mix.std())).astype('<f4').tobytes()


def ff(*args, pcm=None):
    return subprocess.run([os.getenv('FFMPEG', 'ffmpeg'), '-v', 'error', '-xerror', *args],
                          input=pcm, check=True, stdout=subprocess.PIPE).stdout


def check(path, duration):
    data = path.read_bytes()
    if b'A_OPUS' not in data or b'V_VP9' not in data:
        raise ValueError(f'{path}: missing VP9 or Opus')
    audio = ff('-fflags', '+noparse+nofillin', '-i', path, '-map', '0:a:0', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-')
    samples = np.frombuffer(audio, dtype='<f4')
    rms, peak = samples.std(), np.max(np.abs(samples))
    if abs(len(samples) / RATE - duration) > .01 or not (.075 < rms < .16 and peak < .95):
        raise ValueError(f'{path}: length {len(samples)}, RMS {rms}, peak {peak}')
    print(f'{path.name:24} {duration:.1f}s  RMS {rms:.3f}  peak {peak:.3f}')
    return audio


def video_hash(path):
    return ff('-i', path, '-map', '0:v:0', '-c:v', 'copy', '-f', 'hash', '-')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--test', action='store_true')
    parser.add_argument('--only', nargs='+', help='Score or verify just the named briefings')
    args = parser.parse_args()
    selected = set(args.only or [])
    seen = set()
    with tempfile.TemporaryDirectory(dir=DIR.parent) as tmp:
        for path in sorted(DIR.glob('*.webm')):
            key = path.stem
            if key in {'end', 'intro'} or (selected and key not in selected):
                continue
            duration = 5 if key.startswith('host') else 4.5 if key in ROOMS else 3
            output = path if args.test else Path(tmp) / path.name
            if not args.test:
                ff('-copyts', '-i', path, '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', 'pipe:0',
                   '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'libopus',
                   '-b:a', '64k', '-avoid_negative_ts', 'disabled', output, pcm=score(key, duration))
                if video_hash(path) != video_hash(output):
                    raise ValueError(f'{path}: VP9 payload changed')
            audio = check(output, duration)
            if audio in seen:
                raise ValueError(f'{path}: identical soundtrack')
            seen.add(audio)
            if not args.test:
                output.replace(path)
    expected = len(selected) if selected else 20
    if len(seen) != expected:
        raise ValueError(f'Expected {expected} scored briefings, got {len(seen)}')


if __name__ == '__main__':
    main()
