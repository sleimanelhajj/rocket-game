import { splitByDistance } from './vegetation-lod';

// Spec: docs/specs/vegetation.md §3.1
const at = (x: number, z: number) => ({ x, z, id: `${x},${z}` });

describe('splitByDistance', () => {
  it('puts instances within the distance in near, the rest in far', () => {
    const { near, far } = splitByDistance([at(0, 0), at(99, 0), at(0, 100), at(150, 150)], 0, 0, 100);
    expect(near.map((p) => p.id)).toEqual(['0,0', '99,0', '0,100']);
    expect(far.map((p) => p.id)).toEqual(['150,150']);
  });

  it('measures from the focus, in x/z only', () => {
    const { near, far } = splitByDistance([at(1000, 1000)], 1000, 1050, 60);
    expect(near).toHaveLength(1);
    expect(far).toHaveLength(0);
  });

  it('distance 0 sends everything to far (stand-ins only)', () => {
    expect(splitByDistance([at(0, 0)], 0, 0, 0).near).toHaveLength(0);
  });
});
