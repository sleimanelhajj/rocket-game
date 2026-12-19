"""Checks for the common broadcast and radio voice path without model downloads."""
import unittest
import numpy as np

import broadcast
import boss_radio as radio


class Radio(unittest.TestCase):
    def test_same_opening_chain(self):
        sr = 24000
        t = np.arange(sr) / sr
        source = .2 * np.sin(2*np.pi*150*t)
        broadcast_take = broadcast.dialogue([(sr, source)]*5)
        first = int(broadcast.CUES[0][0] * broadcast.SR)
        radio_take = broadcast.voice_take(sr, source, 1)
        np.testing.assert_allclose(radio_take, broadcast_take[first:first+len(radio_take)])

    def test_mixed_calls(self):
        sr = 24000
        t = np.arange(sr) / sr
        wave = .2 * np.sin(2*np.pi*150*t)
        bed = broadcast.music()
        for name, directions in radio.CALLS.items():
            cues = [(sr, wave)]*len(directions)
            dry, mix = radio.mix_call(name, cues, bed)
            self.assertEqual(mix.shape, (len(dry), 2))
            self.assertGreater(np.std(mix[:,0]-mix[:,1]), .005)
            self.assertLess(np.max(np.abs(mix)), .92)
            self.assertLess(np.max(np.abs(mix[[0,-1]])), .001)
            self.assertGreater(np.flatnonzero(dry)[0], .1 * broadcast.SR)
            self.assertGreater(len(dry) - np.flatnonzero(dry)[-1], .35 * broadcast.SR)
            phrase_levels = []
            for run in np.split(dry, np.where(np.diff(dry != 0))[0]+1):
                if len(run) > sr and np.any(run):
                    phrase_levels.append(broadcast.rms(run))
            self.assertGreater(max(phrase_levels) / min(phrase_levels), 1.25)
