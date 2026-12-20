import tempfile
import unittest
import wave
from pathlib import Path
import numpy as np
import broadcast as audio


class Soundtrack(unittest.TestCase):
    def test_radar_impact(self):
        track = np.zeros((audio.N,2))
        audio.add_impact(track)
        at = round(9.5*audio.SR)
        self.assertFalse(track[:at].any())
        attack = track[at:at+4800]
        self.assertGreater(audio.rms(attack),.12)
        self.assertGreater(audio.rms(attack),3*audio.rms(track[at+24000:at+28800]))
        self.assertFalse(track[at+3*audio.SR:].any())

    def test_tremor(self):
        t = np.arange(24000)/24000
        voice = audio.threat(24000,np.sin(2*np.pi*150*t),1)
        crossings = np.flatnonzero(np.diff(np.signbit(voice)))
        pitch = audio.SR/(2*np.diff(crossings))
        self.assertTrue(130 < pitch.mean() < 144)
        self.assertTrue(5 < np.ptp(pitch) < 16)
        level = np.std(voice[:48000].reshape(-1,960),axis=1)
        self.assertGreater(level.max()/level.min(),1.24)

    def test_boundaries_and_headroom(self):
        t = np.arange(24000)/16000
        sample = np.sin(2*np.pi*212*t)*.2
        voice = audio.dialogue([(16000,sample)]*5)
        self.assertEqual(len(voice),864000)
        end = 0
        for start,stop in [(0.4,4.36),(4.8,8.58),(9.95,12.15),(12.25,14.8),(15,17.61)]:
            a,b = int(start*48000),int(stop*48000)
            if a>end: self.assertLess(np.max(np.abs(voice[end:a])),1e-6)
            self.assertGreater(np.std(voice[a:b]),.06)
            end = b
        self.assertLess(np.max(np.abs(voice[end:])),1e-6)
        score = audio.master(voice)
        self.assertGreater(np.std(score[:,0]-score[:,1]),.005)
        self.assertLess(np.max(np.abs(score)),.92)
        self.assertGreater(np.std(score),.08)
        self.assertLess(np.max(np.abs(score[[0,-1]])),.001)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"score.wav"
            audio.write(path,score)
            with wave.open(str(path)) as f:
                self.assertEqual(f.getparams()[:4],(2,2,48000,864000))


if __name__ == "__main__":
    unittest.main()
