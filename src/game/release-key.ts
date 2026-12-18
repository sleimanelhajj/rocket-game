/** Production saves belong to one deployed revision. See docs/specs/career.md. */
export function releaseKey(base: string) {
  const release = import.meta.env.CAREER_RELEASE;
  return release ? `${base}:${release}` : base;
}
