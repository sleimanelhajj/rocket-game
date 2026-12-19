import { Scene } from 'three/webgpu';
import { assetDetailsReady } from '@/core/runtime-assets';
import { warmFracturePhysics } from './collapse-world';
import { createSceneryImpact } from './scenery-impact';

vi.mock('@/core/runtime-assets', async (load) => ({
  ...(await load<typeof import('@/core/runtime-assets')>()),
  assetDetailsReady: vi.fn(),
}));
vi.mock('./collapse-world', () => ({ warmFracturePhysics: vi.fn() }));

it('holds the optional physics import until a heavy background slot is free', async () => {
  let release!: () => void;
  const slot = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.mocked(assetDetailsReady).mockReturnValue(slot);
  vi.stubGlobal('window', {});
  try {
    createSceneryImpact(new Scene());
    expect(warmFracturePhysics).not.toHaveBeenCalled();
    expect(assetDetailsReady).toHaveBeenCalledWith(2, true);
    release();
    await slot;
    expect(warmFracturePhysics).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
