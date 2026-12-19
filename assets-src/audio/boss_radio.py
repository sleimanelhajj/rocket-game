"""Render Marshal Voss's two radio cuts from the opening's local voice bank."""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort

from broadcast import SR, music, ramp, rms, shape, threat
from narrator import verify


# Phrases are individually paced. Leave a beat after each barked command.
CALLS = {
    "column-order": [
        ("tˈæŋk kˈɒləm!", .87, .31),
        ("mˈɑːʧ ɒn ðə lˈɔːnʧ sˈIt.", .96, .36),
        ("kɹˈʌʃ ɪt!", .81, .55),
    ],
    "base-fallen": [
        ("mI bˈAs!", .77, .42),
        ("juːl dˈI ət ðə ɡˈAts əv mI fˈɔːtɹəs!", .88, .58),
    ],
}


def render(model, voices, ffmpeg):
    verify(model, "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478")
    style = voices / "bm_george.bin"
    verify(style, "c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc")
    bank = np.fromfile(style, dtype="<f4").reshape(-1, 256)
    vocab = json.loads((voices / "tokenizer.json").read_bytes())["model"]["vocab"]
    settings = ort.SessionOptions()
    settings.intra_op_num_threads = 4
    session = ort.InferenceSession(str(model), settings, providers=["CPUExecutionProvider"])
    bed = music().mean(axis=1)
    output = Path(__file__).resolve().parents[2] / "public/assets/audio"
    output.mkdir(parents=True, exist_ok=True)
    for name, lines in CALLS.items():
        angry = name == "base-fallen"
        voice = np.zeros(round(.24 * SR))
        for phrase, speed, pause in lines:
            ids = [vocab[c] for c in phrase]
            take = session.run(None, {
                "input_ids": np.array([[0, *ids, 0]], dtype=np.int64),
                "style": bank[[len(ids) - 1]],
                "speed": np.array([speed], dtype=np.float32),
            })[0].flatten()
            active = np.flatnonzero(abs(take) > .002)
            take = take[max(0, active[0] - 720):active[-1] + 1680]
            line = threat(24000, take, 1.23 if angry else .95)
            line = shape(line, [(0, 0), (65, 0), (130, 1), (500, .87),
                                (2400, 1.27), (5400, .97), (8800, 0)])
            line = np.tanh(line / (2.6 * rms(line)))
            line *= .169 / rms(line)
            line[:240] *= np.linspace(0, 1, 240)
            line[-900:] *= np.linspace(1, 0, 900)
            print(name, f"{len(voice)/SR:.2f} to {(len(voice)+len(line))/SR:.2f}")
            voice = np.concatenate([voice, line, np.zeros(round(pause * SR))])

        offset = 11 * SR if angry else 0
        mix = voice + .72 * bed[offset:offset + len(voice)]
        for ms, gain in [(69, .09), (128, .043)]:
            delay = round(SR * ms / 1000)
            mix[delay:] += gain * voice[:-delay]
        t = np.arange(len(mix)) / SR
        mix = .86 * np.tanh(1.38 * mix) * ramp(t / .024) * ramp((t[-1] - t) / .44)
        subprocess.run([ffmpeg, "-v", "error", "-y", "-f", "f32le", "-ar", str(SR),
                        "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "96k",
                        "-id3v2_version", "0", output / f"{name}.mp3"],
                       input=mix.astype("<f4").tobytes(), check=True)


if __name__ == "__main__":
    render(*(Path(arg) for arg in sys.argv[1:]))
