/** Include a fast starter in the initial shader pass. A slow one must wait until compilation releases the scene. */
export async function starterSurface<T extends object | null>(
  starter: Promise<T>,
  warmup: Promise<void>,
): Promise<T | (() => Promise<T>)> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<undefined>((resolve) => {
    timeout = setTimeout(() => resolve(undefined), 650);
  });
  try {
    const loaded = await Promise.race([starter, budget]);
    if (loaded !== undefined) return loaded;
    return async () => (await Promise.all([starter, warmup]))[0];
  } finally {
    clearTimeout(timeout);
  }
}
