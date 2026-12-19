/** Standalone production saves belong to one deployed revision. See docs/specs/career.md. */
export function releaseKey(base: string) {
  const mode = import.meta.env.VITE_CRAZYGAMES;
  if (mode === 'basic' || mode === 'full') return base + ':crazygames';
  const release = import.meta.env.CAREER_RELEASE;
  return release ? `${base}:${release}` : base;
}
