"""Kokoro-82M English takes. All weights and the tokenizer stay outside the game."""
from pathlib import Path
import hashlib
import json
import sys

import numpy as np
import onnxruntime as ort
from broadcast import dialogue, master, write

# Manually directed pronunciation, in the order of the five subtitle entries.
LINES = [
    ("ðɪs ˈIlənd, bɪlˈɒŋz tə mˈi.", .74),
    ("mI ɡˈʌnz ə tɹˈAnd ɒn jɔː lˈɑːst lˈɔːnʧ sˈIt.", .92),
    ("ɡO ˈɒn, dɪstɹˈY mI ɹˈAdɑː,", 1.05),
    ("mI bˈɪldɪŋz, mI kəmˈɑːnd sˈɛntəz!", .91),
    ("ju wˈOnt stˈɒp mˈi!", .83),
]


def verify(path, expected):
    if hashlib.sha256(path.read_bytes()).hexdigest()!=expected:
        raise ValueError(f"Unexpected SHA-256 for {path.name}")


def load_voice(model, voices):
    verify(model,'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478')
    style = voices/'bm_george.bin'
    verify(style,'c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc')
    raw = (voices/'tokenizer.json').read_bytes()
    if hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()!='4280f55fc1c32211bc9bb4d55545759a00054ecd':
        raise ValueError("Unexpected tokenizer")
    vocab = json.loads(raw)['model']['vocab']
    bank = np.fromfile(style,dtype='<f4').reshape(-1,256)
    settings = ort.SessionOptions()
    settings.intra_op_num_threads = 4
    model = ort.InferenceSession(str(model),settings,providers=['CPUExecutionProvider'])

    def speak(phrase, speed):
        ids = [vocab[ch] for ch in phrase]
        clip = model.run(None, {
            'input_ids': np.array([[0,*ids,0]],dtype=np.int64),
            'style': bank[[len(ids)-1]],
            'speed': np.array([speed],dtype=np.float32),
        })[0].flatten()
        return 24000, clip

    return speak


def render(model, voices, output):
    speak = load_voice(model, voices)
    takes = [speak(*line) for line in LINES]
    write(output/'broadcast-score.wav',master(dialogue(takes)))


if __name__=='__main__':
    render(*(Path(arg) for arg in sys.argv[1:]))
