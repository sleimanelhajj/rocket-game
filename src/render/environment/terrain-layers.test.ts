import { TERRAIN_MATERIAL_CONFIG as cfg } from '@/config/terrain-material';
import { terrainLayerWeights, type LayerWeights } from './terrain-layers';

const dominant = (w: LayerWeights): string => (['sand', 'grass', 'rock', 'snow'] as const)[w.indexOf(Math.max(...w))]!;
const FLAT = 1;
const CLIFF = 0.55; // normalY of a ~57° slope

describe('terrainLayerWeights', () => {
  it('weights are in [0,1] and sum to 1 across many inputs', () => {
    for (let h = -40; h <= 320; h += 7) {
      for (const ny of [1, 0.95, 0.85, 0.7, 0.5, 0.2]) {
        for (const j of [-1, 0, 1]) {
          const w = terrainLayerWeights(h, ny, j, cfg);
          w.forEach((x) => {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(1);
          });
          expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
        }
      }
    }
  });

  it('beach and underwater ground are sand', () => {
    expect(dominant(terrainLayerWeights(1, FLAT, 0, cfg))).toBe('sand');
    expect(dominant(terrainLayerWeights(-20, FLAT, 0, cfg))).toBe('sand');
  });

  it('flat meadows are grass', () => {
    expect(dominant(terrainLayerWeights(40, FLAT, 0, cfg))).toBe('grass');
    expect(terrainLayerWeights(40, FLAT, 0, cfg)[1]).toBeCloseTo(1, 6);
  });

  it('cliffs are rock at any height', () => {
    expect(dominant(terrainLayerWeights(40, CLIFF, 0, cfg))).toBe('rock');
    expect(dominant(terrainLayerWeights(120, CLIFF, 0, cfg))).toBe('rock');
  });

  it('high ground above the treeline is rock, peaks are snow', () => {
    expect(dominant(terrainLayerWeights(cfg.rockHeightM + cfg.rockHeightBlendM, FLAT, 0, cfg))).toBe('rock');
    expect(dominant(terrainLayerWeights(cfg.snowFullM + 30, FLAT, 0, cfg))).toBe('snow');
  });

  it('snow does not stick to very steep peaks', () => {
    expect(dominant(terrainLayerWeights(cfg.snowFullM + 30, 0.4, 0, cfg))).toBe('rock');
  });

  it('jitter shifts boundaries but only a little', () => {
    const mid = (cfg.snowStartM + cfg.snowFullM) / 2;
    const lo = terrainLayerWeights(mid, FLAT, -1, cfg)[3];
    const hi = terrainLayerWeights(mid, FLAT, 1, cfg)[3];
    expect(hi).toBeGreaterThan(lo);
    expect(hi - lo).toBeLessThan(0.5);
  });

  it('is continuous (no hard jumps) as height rises', () => {
    let prev = terrainLayerWeights(0, FLAT, 0, cfg);
    for (let h = 0.2; h <= cfg.snowFullM + 100; h += 0.2) {
      const w = terrainLayerWeights(h, FLAT, 0, cfg);
      w.forEach((x, i) => expect(Math.abs(x - (prev[i] ?? 0))).toBeLessThan(0.1));
      prev = w;
    }
  });

  describe('erosion masks (terrain-erosion.md §6)', () => {
    const SLOPE = 0.85; // normalY of a moderately steep hillside (grass without masks)
    it('no surface or an empty surface changes nothing', () => {
      for (const [h, ny] of [[40, FLAT], [120, SLOPE], [300, CLIFF], [2, FLAT]] as const) {
        expect(terrainLayerWeights(h, ny, 0, cfg, { flow: 0, deposit: 0 })).toEqual(terrainLayerWeights(h, ny, 0, cfg));
      }
    });

    it('steep gullies show more rock', () => {
      const plain = terrainLayerWeights(120, SLOPE, 0, cfg);
      const gully = terrainLayerWeights(120, SLOPE, 0, cfg, { flow: 1, deposit: 0 });
      expect(gully[2]).toBeGreaterThan(plain[2] + 0.3);
    });

    it('flow on flat ground does not add rock', () => {
      expect(terrainLayerWeights(40, FLAT, 0, cfg, { flow: 1, deposit: 0 })[2]).toBeCloseTo(0, 6);
    });

    it('riverbeds (high flow + deposit) turn to gravel (sand layer)', () => {
      const bed = terrainLayerWeights(40, FLAT, 0, cfg, { flow: 1, deposit: 1 });
      expect(dominant(bed)).toBe('sand');
      expect(terrainLayerWeights(40, FLAT, 0, cfg, { flow: 0.3, deposit: 1 })[0]).toBeCloseTo(0, 6);
    });

    it('scree aprons on slopes show more rock', () => {
      const plain = terrainLayerWeights(120, SLOPE, 0, cfg);
      expect(terrainLayerWeights(120, SLOPE, 0, cfg, { flow: 0, deposit: 1 })[2]).toBeGreaterThan(plain[2] + 0.2);
    });

    it('snow is unchanged and weights still sum to 1', () => {
      for (const flow of [0, 0.5, 1]) {
        for (const deposit of [0, 0.5, 1]) {
          for (const [h, ny] of [[cfg.snowFullM + 30, FLAT], [120, SLOPE], [40, FLAT], [1, FLAT]] as const) {
            const w = terrainLayerWeights(h, ny, 0, cfg, { flow, deposit });
            expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
            w.forEach((x) => expect(x).toBeGreaterThanOrEqual(0));
            expect(w[3]).toBeCloseTo(terrainLayerWeights(h, ny, 0, cfg)[3], 6);
          }
        }
      }
    });
  });
});
