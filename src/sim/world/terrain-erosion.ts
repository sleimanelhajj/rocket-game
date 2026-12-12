/**
 * Offline terrain erosion: depression filling, D8 flow routing, implicit stream-power incision and
 * thermal (talus) weathering, plus flow/deposit surface masks. Spec: docs/specs/terrain-erosion.md §3.
 * Pure and deterministic; no `@/` imports so `scripts/erode-terrain.ts` can run it with Node.
 */

export interface ErosionGrid {
  readonly verticesPerSide: number;
  readonly cellSizeM: number;
  readonly halfExtentM: number;
  /** Row-major by game z: heights[j · verticesPerSide + i]. */
  readonly heights: Float32Array;
}

/** Area left untouched (launch pad): weight 1 within radiusM, fading to 0 by radiusM + blendM. Game x/z. */
export interface ErosionProtect {
  readonly x: number;
  readonly z: number;
  readonly radiusM: number;
  readonly blendM: number;
}

export interface ErosionParams {
  readonly iterations: number;
  /** Erodibility × time step per iteration (stream-power K). */
  readonly streamK: number;
  /** Drainage-area exponent m. */
  readonly areaExponent: number;
  /** Rise / run above which material slides (angle of repose). */
  readonly talusSlope: number;
  readonly thermalPasses: number;
  /** Fraction of the excess height moved per thermal pass. */
  readonly thermalRate: number;
  /** Land is never cut below seaLevelM + minLandM. */
  readonly minLandM: number;
  /** Height step per cell when filling depressions. */
  readonly fillEpsilonM: number;
  readonly seaLevelM: number;
  /** Drainage area at which the flow mask reaches 1. */
  readonly flowFullAreaM2: number;
  /** Deposited thickness at which the deposit mask reaches 1. */
  readonly depositFullM: number;
  readonly alluvialFlowMin: number;
  readonly alluvialSlopeFlat: number;
  readonly alluvialSlopeSteep: number;
  /** Soft-dilation passes over the masks (land only): max(own, 3×3 average). */
  readonly maskBlurPasses: number;
  readonly protect: ErosionProtect | null;
}

export interface ErosionResult {
  readonly heights: Float32Array;
  /** [0, 1] per vertex; 0 on the sea. */
  readonly flow: Float32Array;
  /** [0, 1] per vertex; 0 on the sea. */
  readonly deposit: Float32Array;
}

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Min-heap of cell indices keyed by a height snapshot (typed arrays: ~1M entries). */
class CellHeap {
  private readonly idx: Int32Array;
  private readonly key: Float64Array;
  size = 0;
  constructor(capacity: number) {
    this.idx = new Int32Array(capacity);
    this.key = new Float64Array(capacity);
  }
  push(cell: number, h: number): void {
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      // ties broken by cell index → deterministic order
      if (this.key[p]! < h || (this.key[p] === h && this.idx[p]! < cell)) break;
      this.idx[i] = this.idx[p]!;
      this.key[i] = this.key[p]!;
      i = p;
    }
    this.idx[i] = cell;
    this.key[i] = h;
  }
  pop(): number {
    const top = this.idx[0]!;
    const n = --this.size;
    const cell = this.idx[n]!;
    const h = this.key[n]!;
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      const r = c + 1;
      if (r < n && (this.key[r]! < this.key[c]! || (this.key[r] === this.key[c] && this.idx[r]! < this.idx[c]!))) c = r;
      if (h < this.key[c]! || (h === this.key[c] && cell < this.idx[c]!)) break;
      this.idx[i] = this.idx[c]!;
      this.key[i] = this.key[c]!;
      i = c;
    }
    this.idx[i] = cell;
    this.key[i] = h;
    return top;
  }
}

/** Working state shared by the passes of one erodeTerrain call. */
interface State {
  readonly n: number;
  readonly cell: number;
  readonly h: Float64Array;
  /** Depression-filled copy of h: routing surface during the iterations (pits stay, their rims get cut). */
  readonly filled: Float64Array;
  /** 1 = outlet (sea, map border or protected core): never changed. */
  readonly fixed: Uint8Array;
  /** Lowest height erosion may reach per cell. */
  readonly floor: Float64Array;
  /** Protection weight (1 = untouched). */
  readonly keep: Float32Array;
  /** Net material added (fill + talus), signed. */
  readonly deposited: Float64Array;
  /** Scratch for the Jacobi talus pass. */
  readonly delta: Float64Array;
  /** Land cells in ascending (filled) height order; `count` valid entries. */
  readonly order: Int32Array;
  count: number;
  readonly recv: Int32Array;
  readonly dist: Float64Array;
  readonly area: Float64Array;
  readonly heap: CellHeap;
  readonly visited: Uint8Array;
  readonly dd: readonly number[];
}

const DI = [-1, 0, 1, -1, 1, -1, 0, 1];
const DJ = [-1, -1, -1, 0, 0, 1, 1, 1];
/** Freeman MFD slope exponent. */
const MFD_EXPONENT = 1.1;
/** Seed of the stochastic routing (per iteration: SEED + iteration). */
const ROUTING_SEED = 0x5eed;

/**
 * Priority flood with epsilon (Barnes 2014) on `h` (in place): every land cell gets a strictly downhill path to an
 * outlet. Pop order = ascending height → `s.order`. Raised amounts go to `deposited` when given.
 */
function fillDepressions(s: State, eps: number, h: Float64Array, deposited: Float64Array | null): void {
  const { n, fixed, visited, heap } = s;
  visited.fill(0);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      if (!fixed[k]) continue;
      visited[k] = 1;
      let nearLand = false;
      for (let d = 0; d < 8 && !nearLand; d++) {
        const a = i + DI[d]!;
        const b = j + DJ[d]!;
        if (a >= 0 && b >= 0 && a < n && b < n && !fixed[b * n + a]) nearLand = true;
      }
      if (nearLand) heap.push(k, h[k]!);
    }
  }
  s.count = 0;
  while (heap.size > 0) {
    const c = heap.pop();
    if (!fixed[c]) s.order[s.count++] = c;
    const i = c % n;
    const j = (c - i) / n;
    for (let d = 0; d < 8; d++) {
      const a = i + DI[d]!;
      const b = j + DJ[d]!;
      if (a < 0 || b < 0 || a >= n || b >= n) continue;
      const m = b * n + a;
      if (visited[m]) continue;
      visited[m] = 1;
      const min = h[c]! + eps;
      if (h[m]! < min) {
        if (deposited) deposited[m]! += min - h[m]!;
        h[m] = min;
      }
      heap.push(m, h[m]!);
    }
  }
}

/** Deterministic PRNG (mulberry32) → [0, 1). */
function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Receivers + drainage area. With `random`, each cell drains to a lower neighbour picked with probability ∝ slope
 * (stochastic D8: breaks the 8-direction grid artefacts over the iterations); without it, steepest descent.
 */
function routeFlow(s: State, h: Float64Array, random: (() => number) | null): void {
  const { n, order, recv, dist, area, dd } = s;
  const cellArea = s.cell * s.cell;
  const slopes = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let q = 0; q < s.count; q++) {
    const c = order[q]!;
    const i = c % n;
    const j = (c - i) / n;
    let best = -1;
    let bestSlope = 0;
    let sum = 0;
    for (let d = 0; d < 8; d++) {
      const slope = (h[c]! - h[(j + DJ[d]!) * n + i + DI[d]!]!) / dd[d]!; // land cells are never on the border
      slopes[d] = slope > 0 ? slope : 0;
      sum += slopes[d]!;
      if (slope > bestSlope) {
        bestSlope = slope;
        best = d;
      }
    }
    if (random && sum > 0) {
      let pick = random() * sum;
      for (let d = 0; d < 8; d++) {
        pick -= slopes[d]!;
        if (slopes[d]! > 0 && pick <= 0) {
          best = d;
          break;
        }
      }
    }
    recv[c] = best < 0 ? c : (j + DJ[best]!) * n + i + DI[best]!;
    dist[c] = best < 0 ? s.cell : dd[best]!;
    area[c] = cellArea;
  }
  for (let q = s.count - 1; q >= 0; q--) {
    const c = order[q]!;
    const r = recv[c]!;
    if (r !== c && !s.fixed[r]) area[r]! += area[c]!;
  }
}

/** Multiple-flow-direction drainage area (Freeman 1991, slope^1.1 split): smooth flow mask. */
function mfdArea(s: State, h: Float64Array): void {
  const { n, order, area, dd, fixed } = s;
  const cellArea = s.cell * s.cell;
  for (let q = 0; q < s.count; q++) area[order[q]!] = cellArea;
  const w = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let q = s.count - 1; q >= 0; q--) {
    const c = order[q]!;
    const i = c % n;
    const j = (c - i) / n;
    let sum = 0;
    for (let d = 0; d < 8; d++) {
      const slope = (h[c]! - h[(j + DJ[d]!) * n + i + DI[d]!]!) / dd[d]!;
      w[d] = slope > 0 ? Math.pow(slope, MFD_EXPONENT) : 0;
      sum += w[d]!;
    }
    if (sum <= 0) continue;
    for (let d = 0; d < 8; d++) {
      const m = (j + DJ[d]!) * n + i + DI[d]!;
      if (w[d]! > 0 && !fixed[m]) area[m]! += (area[c]! * w[d]!) / sum;
    }
  }
}

/** Implicit stream-power incision (Braun & Willett 2013), upstream after downstream. */
function incise(s: State, p: ErosionParams): void {
  const { h, order, recv, dist, area, keep, floor } = s;
  for (let q = 0; q < s.count; q++) {
    const c = order[q]!;
    const r = recv[c]!;
    if (r === c) continue;
    const f = p.streamK * (1 - keep[c]!) * Math.pow(area[c]!, p.areaExponent) / dist[c]!;
    if (f <= 0) continue;
    h[c] = Math.max(floor[c]!, Math.min(h[c]!, (h[c]! + f * h[r]!) / (1 + f)));
  }
}

/**
 * Talus slides (Jacobi: every cell reads the same snapshot, so no sweep-direction streaks). Material above the angle
 * of repose is shared among all lower neighbours in proportion to their excess. `deposited` tracks the net change.
 */
function weather(s: State, p: ErosionParams): void {
  const { n, h, fixed, keep, floor, deposited, dd, delta } = s;
  const ex = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let pass = 0; pass < p.thermalPasses; pass++) {
    delta.fill(0);
    for (let j = 1; j < n - 1; j++) {
      for (let i = 1; i < n - 1; i++) {
        const k = j * n + i;
        if (fixed[k] || keep[k] === 1) continue;
        let sum = 0;
        let max = 0;
        for (let d = 0; d < 8; d++) {
          const e = h[k]! - h[(j + DJ[d]!) * n + i + DI[d]!]! - p.talusSlope * dd[d]!;
          ex[d] = e > 0 ? e : 0;
          sum += ex[d]!;
          if (e > max) max = e;
        }
        if (max <= 0) continue;
        const move = Math.min(max * 0.5 * p.thermalRate * (1 - keep[k]!), h[k]! - floor[k]!);
        if (move <= 0) continue;
        for (let d = 0; d < 8; d++) {
          if (ex[d]! <= 0) continue;
          const m = (j + DJ[d]!) * n + i + DI[d]!;
          const share = (move * ex[d]!) / sum * (1 - keep[m]!);
          delta[k]! -= share;
          if (!fixed[m]) delta[m]! += share; // into the sea: carried away
        }
      }
    }
    for (let k = 0; k < delta.length; k++) {
      if (delta[k] === 0) continue;
      h[k]! += delta[k]!;
      deposited[k]! += delta[k]!;
    }
  }
}

function protectWeights(grid: ErosionGrid, protect: ErosionProtect | null): Float32Array {
  const n = grid.verticesPerSide;
  const keep = new Float32Array(n * n);
  if (!protect) return keep;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -grid.halfExtentM + i * grid.cellSizeM;
      const z = -grid.halfExtentM + j * grid.cellSizeM;
      const d = Math.hypot(x - protect.x, z - protect.z);
      keep[j * n + i] = d <= protect.radiusM ? 1 : 1 - smoothstep(protect.radiusM, protect.radiusM + protect.blendM, d);
    }
  }
  return keep;
}

export function erodeTerrain(grid: ErosionGrid, p: ErosionParams): ErosionResult {
  const n = grid.verticesPerSide;
  const count = n * n;
  const orig = grid.heights;
  const keep = protectWeights(grid, p.protect);
  const fixed = new Uint8Array(count);
  const floor = new Float64Array(count);
  const landFloor = p.seaLevelM + p.minLandM;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      // protected core = outlet too: never filled or cut, water drains into it
      const edge = i === 0 || j === 0 || i === n - 1 || j === n - 1;
      fixed[k] = edge || orig[k]! <= p.seaLevelM || keep[k] === 1 ? 1 : 0;
      floor[k] = Math.min(orig[k]!, landFloor);
    }
  }
  const c = grid.cellSizeM;
  const s: State = {
    n,
    cell: c,
    h: Float64Array.from(orig),
    filled: new Float64Array(count),
    fixed,
    floor,
    keep,
    deposited: new Float64Array(count),
    delta: new Float64Array(count),
    order: new Int32Array(count),
    count: 0,
    recv: new Int32Array(count),
    dist: new Float64Array(count),
    area: new Float64Array(count),
    heap: new CellHeap(count),
    visited: new Uint8Array(count),
    dd: DI.map((di, d) => (di !== 0 && DJ[d] !== 0 ? c * Math.SQRT2 : c)),
  };

  for (let it = 0; it < p.iterations; it++) {
    s.filled.set(s.h);
    fillDepressions(s, p.fillEpsilonM, s.filled, null);
    routeFlow(s, s.filled, rng(ROUTING_SEED + it));
    incise(s, p);
    weather(s, p);
  }
  // Final state: drains everywhere; masks from its flow network.
  fillDepressions(s, p.fillEpsilonM, s.h, s.deposited);
  routeFlow(s, s.h, null);
  mfdArea(s, s.h);

  const heights = new Float32Array(count);
  const flow = new Float32Array(count);
  const deposit = new Float32Array(count);
  const cellArea = c * c;
  const flowNorm = Math.log(p.flowFullAreaM2 / cellArea);
  for (let k = 0; k < count; k++) heights[k] = fixed[k] ? orig[k]! : s.h[k]!;
  for (let q = 0; q < s.count; q++) {
    const k = s.order[q]!;
    const f = Math.min(1, Math.max(0, Math.log(s.area[k]! / cellArea) / flowNorm));
    const r = s.recv[k]!;
    const slope = r === k ? 0 : (s.h[k]! - s.h[r]!) / s.dist[k]!;
    const alluvial =
      smoothstep(p.alluvialFlowMin, 1, f) * (1 - smoothstep(p.alluvialSlopeFlat, p.alluvialSlopeSteep, slope));
    flow[k] = f;
    deposit[k] = Math.min(1, Math.max(0, s.deposited[k]! / p.depositFullM, alluvial));
  }
  for (let b = 0; b < p.maskBlurPasses; b++) {
    blurLand(flow, fixed, n);
    blurLand(deposit, fixed, n);
  }
  return { heights, flow, deposit };
}

/**
 * One 3×3 soft dilation over non-outlet cells: max(own, box average). Narrow channels keep full strength and gain a
 * soft edge; speckle is filled in. Outlets are neither read nor written (the sea stays 0).
 */
function blurLand(m: Float32Array, fixed: Uint8Array, n: number): void {
  const src = Float32Array.from(m);
  for (let j = 1; j < n - 1; j++) {
    for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      if (fixed[k]) continue;
      let sum = 0;
      let cnt = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const q = k + dj * n + di;
          if (fixed[q]) continue;
          sum += src[q]!;
          cnt++;
        }
      }
      m[k] = Math.max(src[k]!, sum / cnt);
    }
  }
}
