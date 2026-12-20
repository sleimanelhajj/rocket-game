import { isPortalBuild } from '@/config/distribution';

// Standalone playtest only. A new digest revokes previous browser passes.
const previewDigest = '9bb41166e283f3874c2c5b275b63d4f7ab585b08f7b0ba132f1e09529ab76c3f';
const key = 'missile-launcher:drone-preview';

export async function dronePreview(expected = previewDigest): Promise<boolean> {
  try {
    const fragment = location.hash;
    const link = fragment.startsWith('#drone=');
    if (link) history.replaceState(history.state, '', location.pathname + location.search);
    if (isPortalBuild()) return false;
    const pass = link ? fragment.slice(7) : localStorage.getItem(key);
    if (!pass || !/^[a-f0-9]{64}$/.test(pass)) return false;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pass));
    const digest = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
    if (digest !== expected) return false;
    if (link) {
      try {
        localStorage.setItem(key, pass);
      } catch {
        // Storage may be disabled. This visit still has a valid pass.
      }
    }
    return true;
  } catch {
    return false;
  }
}
