/** Distribution policy must survive SDK download failures. */
export function isPortalBuild() {
  const mode = import.meta.env.VITE_CRAZYGAMES;
  return mode === 'basic' || mode === 'full';
}
