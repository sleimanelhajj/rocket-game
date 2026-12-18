/** Stereo ground impacts in garage order. Spec: docs/specs/run-audio.md */
type Burst = readonly [onsetMs: number, cutoffHz: number, decayMs: number, gain: number, attackMs?: number];
export type Cue = {
  seed?: number;
  durationS: number;
  delaysMs: readonly [left: number, right: number];
  layers: readonly Burst[];
  flecks: number;
};

const IMPACT: Cue = {
  durationS: 2.35,
  delaysMs: [113, 151],
  layers: [
    [0, 5600, 12, 0.78],
    [0, 640, 67, 1.1],
    [0, 95, 175, 1.4],
    [36, 220, 160, 0.52],
    [110, 105, 435, 0.32],
    [249, 165, 130, 0.32, 20],
    [490, 105, 120, 0.18, 20],
    [861, 86, 155, 0.12, 20],
    [1334, 62, 200, 0.06, 20],
  ],
  flecks: 12,
};

// Different noise fields keep the three attacks from summing coherently in a crossfade.
const HEAVY: Cue = {
  durationS: 2.35,
  delaysMs: [149, 196],
  seed: 0x793b1,
  layers: [
    [0, 4800, 16, 0.84],
    [0, 450, 82, 1.2],
    [3, 82, 255, 1.55],
    [42, 285, 194, 0.62, 7],
    [139, 124, 460, 0.49, 17],
    [281, 315, 164, 0.29, 11],
    [476, 95, 270, 0.39, 32],
    [762, 165, 135, 0.18, 24],
    [953, 76, 340, 0.22, 47],
    [1490, 80, 210, 0.12, 52],
  ],
  flecks: 19,
};
const MASSIVE: Cue = {
  durationS: 2.35,
  delaysMs: [208, 279],
  seed: 0x9b2ab,
  layers: [
    [0, 5100, 21, 0.9],
    [0, 340, 142, 1.32],
    [2, 63, 343, 1.83],
    [26, 1060, 66, 0.51, 3],
    [91, 177, 336, 0.8, 17],
    [187, 69, 540, 0.74, 42],
    [353, 390, 230, 0.39, 18],
    [545, 89, 334, 0.64, 39],
    [821, 205, 210, 0.29, 47],
    [1040, 62, 337, 0.48, 65],
    [1337, 127, 185, 0.24, 28],
    [1637, 56, 187, 0.29, 71],
  ],
  flecks: 31,
};

// Keep the original Sejjil timing, seeds and frequency contours. Drive the
// existing soft saturation harder for more sustained pressure at each stop.
function sejjil(cue: Cue): Cue {
  return {
    ...cue,
    layers: cue.layers.map(([ms, hz, decay, gain, attack = 0.7]) => [ms, hz, decay, gain * 1.32, attack]),
  };
}

type Stage = 0 | 1 | 2;
interface Voice {
  seed: number;
  echo: number;
  edge: number;
  bass: number;
  weight: number;
  accents: readonly Burst[];
  upgrades: readonly [readonly Burst[], readonly Burst[]];
}

// Each family has its own attack rhythm. Larger blasts introduce extra
// pressure fronts, with progressively darker, more widely spaced reflections.
function score(voice: Voice, stage: Stage): Cue {
  const { seed, echo, edge, bass, weight, accents } = voice;
  const delay = echo + stage * 33;
  const drive = weight * (1 + stage * 0.18);
  const roll = [0.31, 0.64, 1.31][stage]! * (1 + (weight - 1) * stage * 0.25);
  const late = [0.08, 0.2, 0.44][stage]!;
  const layers: Burst[] = [
    [0, edge, 13 + stage * 5, 1.15],
    [0, edge / 10, 74 + stage * 24, drive * 1.3],
    [3, bass, 185 + stage * 63, drive * 1.6],
    ...accents.map<Burst>(([ms, hz, decay, level, attack = 1]) => [
      ms,
      hz,
      decay + 15 * stage,
      level * drive,
      attack,
    ]),
    [118, bass * 1.3, 400, roll * weight, 21],
    [215 + echo, bass * 2.1, 218, roll * 0.93, 15],
    [409 + echo, bass, 170, roll * 0.75, 23],
    [739 + echo, bass, 220, late * 2, 24],
    [1334, bass * 0.82, 187, late, 20],
  ];
  if (stage !== 0) layers.push(...voice.upgrades[stage === 1 ? 0 : 1]);
  return {
    seed: seed + stage * 197,
    durationS: 2.35,
    delaysMs: [delay, delay * 1.35],
    layers,
    flecks: 14 + stage * 12,
  };
}

function family(voice: Voice) {
  return [score(voice, 0), score(voice, 1), score(voice, 2)] as const;
}

export const BLASTS = [
  // 122mm: a dry, close snap with a short rattling back edge.
  family({
    seed: 0x122,
    echo: 77,
    edge: 7900,
    bass: 136,
    weight: 1,
    accents: [
      [19, 3200, 17, 0.78],
      [51, 1400, 29, 0.51],
      [78, 345, 97, 0.52],
    ],
    upgrades: [
      [
        [95, 4200, 26, 1.2],
        [105, 290, 88, 1],
      ],
      [
        [124, 4100, 28, 1.2],
        [213, 3100, 38, 1.3],
        [214, 235, 114, 1.4],
      ],
    ],
  }),
  // Tomahawk: a sharp secondary report across a short gap.
  family({
    seed: 0x30c,
    echo: 102,
    edge: 6300,
    bass: 104,
    weight: 1.12,
    accents: [
      [129, 4900, 18, 0.95],
      [133, 381, 64, 1.05],
      [137, 104, 143, 1.08],
    ],
    upgrades: [
      [
        [303, 3100, 34, 1.3],
        [307, 181, 146, 1.5],
      ],
      [
        [364, 4100, 37, 1.5],
        [490, 2400, 54, 1.4],
        [498, 140, 235, 1.7],
      ],
    ],
  }),
  // Khorramshahr: staggered, descending bursts.
  family({
    seed: 0x711,
    echo: 137,
    edge: 4100,
    bass: 87,
    weight: 1.21,
    accents: [
      [66, 2100, 27, 0.92],
      [117, 950, 42, 0.78],
      [216, 680, 38, 0.68],
      [228, 127, 108, 0.69],
      [385, 341, 128, 0.86],
    ],
    upgrades: [
      [
        [354, 1700, 54, 1.5],
        [448, 880, 70, 1.2],
        [484, 115, 191, 1.6],
      ],
      [
        [393, 2200, 67, 1.4],
        [575, 1580, 75, 1.3],
        [825, 980, 88, 1.3],
        [834, 92, 329, 1.7],
      ],
    ],
  }),
  [sejjil(IMPACT), sejjil(HEAVY), sejjil(MASSIVE)],
  // Sarmat: slow, overlapping waves beneath a tearing onset.
  family({
    seed: 0x9fe,
    echo: 187,
    edge: 3600,
    bass: 59,
    weight: 1.59,
    accents: [
      [35, 1370, 104, 0.49, 9],
      [58, 185, 187, 0.88, 26],
      [254, 72, 176, 0.42, 35],
      [164, 980, 332, 0.85, 48],
      [537, 127, 596, 1.25, 104],
    ],
    upgrades: [
      [
        [583, 2200, 167, 1.3],
        [598, 88, 404, 1.8],
        [1150, 310, 234, 0.75, 56],
      ],
      [
        [341, 1850, 212, 1.5],
        [893, 1350, 231, 1.6],
        [917, 95, 494, 1.9],
        [1450, 680, 230, 1.3, 30],
      ],
    ],
  }),
] as const;
