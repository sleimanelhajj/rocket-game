import { isPortalBuild } from '@/config/distribution';

/** Standalone production saves belong to one deployed revision. See docs/specs/career.md. */
export function releaseKey(base: string) {
  if (isPortalBuild()) return base + ':crazygames';
  const release = import.meta.env.CAREER_RELEASE;
  return release ? `${base}:${release}` : base;
}
