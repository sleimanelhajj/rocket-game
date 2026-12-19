"""Direct the two Voss performances with the original opening voice and score."""
from dataclasses import dataclass
from pathlib import Path
import subprocess
import sys

import numpy as np

from broadcast import SR, add_room, music, ramp, timebase, voice_take
from narrator import load_voice


@dataclass(frozen=True)
class Line:
    phonemes: str
    pace: float
    tremor: float
    gain: float
    rest: float
    # Rubato in semitones at evenly spaced beats within the take.
    inflection: tuple[float, ...]


CALLS = {
    # What are you waiting for? Send in the tanks! I want that launcher GONE.
    "column-order": [
        Line("wˈɒt ɑː ju wˈAtɪŋ fɔː?!", 1, .85, .92, .04, (.5, 1, 1.1, 0, -1)),
        Line("sˈɛnd ɪn ðə tˈæŋks!", 1.02, 1, 1.13, .22, (.4, 0, -.4, .5, -1.5)),
        Line("I wˈɒnt ðæt lˈɔːnʧə, ɡˈɒn!", 1.02, 1.16, 1.19, .67, (-1, 1, -.3, -.5, 0, 1.1, -1.5)),
    ],
    # Disbelief. A snapped “Enough!” Then a much quieter personal threat.
    "base-fallen": [
        Line("ðˈA tʊk ˈIən ɡˈAt?!", .95, .79, .82, .46, (-1.4, -1.1, -.5, .3, 2.5)),
        Line("ɪnˈʌf!", .9, 1.35, 1.33, .39, (-.5, 1.6, 2, .9, -2)),
        Line("Il dˈiːl wɪð juː, mIsˈɛlf.", .97, .83, .91, .70, (-1, 0, -.8, -1.1, -.8, -2)),
    ],
}


def inflect(audio, beats):
    # Integrate rate to keep phase continuous across the changing emphasis.
    bend = np.interp(np.arange(len(audio)), np.linspace(0, len(audio), len(beats)), beats)
    times = np.cumsum(2 ** (-bend / 12))
    return np.interp(np.arange(round(times[-1])), times, audio)


def mix_call(name, takes, score):
    parts = [np.zeros(round(.22 * SR))]
    for line, (sr, audio) in zip(CALLS[name], takes, strict=True):
        # A tiny model noise floor can outlast a word by half a second.
        # Leave room after sibilants without stacking these tails on each rest.
        active = np.flatnonzero(np.abs(audio) > .009)
        take = audio[max(0, active[0]-round(.04*sr)):active[-1]+round(.10*sr)]
        performance = voice_take(sr, inflect(take, line.inflection), line.tremor)
        parts.extend((line.gain * performance, np.zeros(round(line.rest * SR))))
    voice = np.concatenate(parts)
    # The second answer grows out of the most dissonant part of the opening.
    offset = (10 if name == "base-fallen" else 4) * SR
    t = timebase(len(voice) / SR)
    if offset + len(voice) > len(score):
        raise ValueError("Dialogue exceeds its music cue")
    bed = score[offset:offset + len(voice)]
    gain = 1 - .42 * ramp(t / .18) * ramp((t[-1] - t) / .47)
    mix = voice[:, None] + bed * gain[:, None]
    add_room(mix, voice)
    mix = .885 * np.tanh(1.38 * mix)
    mix *= (ramp(t / .025) * ramp((t[-1] - t) / .52))[:, None]
    return voice, mix


def render(model, voices, ffmpeg):
    speak = load_voice(model, voices)
    score = music()
    output = Path(__file__).resolve().parents[2] / "public/assets/audio"
    output.mkdir(parents=True, exist_ok=True)
    for name, lines in CALLS.items():
        takes = [speak(line.phonemes, line.pace) for line in lines]
        _, mix = mix_call(name, takes, score)
        print(name, f"{len(mix)/SR:.3f} seconds, peak {np.max(abs(mix)):.3f}")
        if not 4 * SR < len(mix) < 7.92 * SR:
            raise ValueError("Recording would not fit the mission briefing")
        subprocess.run([ffmpeg, "-v", "error", "-y", "-f", "f32le", "-ar", str(SR),
                        "-ac", "2", "-i", "-", "-c:a", "libmp3lame", "-b:a", "128k",
                        "-id3v2_version", "0", output / f"{name}.mp3"],
                       input=mix.astype("<f4").tobytes(), check=True)


if __name__ == "__main__":
    render(*(Path(arg) for arg in sys.argv[1:]))
