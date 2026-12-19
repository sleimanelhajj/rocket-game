/** Frame the ground footprint instead of the full-height smoke plume. */
export function surveyRange(reach: number, framingSize: number, aspect: number) {
  return Math.max(11, reach * 0.95, framingSize * 0.62) / Math.min(1, aspect);
}

/** Copy the presented frames immediately. The WebGL drawing buffer is transient. */
export function captureSurvey(
  source: HTMLCanvasElement,
  render: (before: boolean) => void,
  create = () => document.createElement('canvas'),
) {
  const pair = [create(), create()] as const;
  let index = 0;
  return (): typeof pair | null | undefined => {
    const size = Math.min(source.width, source.height);
    const canvas = pair[index++];
    if (!size || !canvas) return null;
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return null;
    render(canvas === pair[0]);
    try {
      context.drawImage(
        source,
        (source.width - size) / 2,
        (source.height - size) / 2,
        size,
        size,
        0,
        0,
        256,
        256,
      );
    } catch {
      return null;
    }
    return index === 2 ? pair : undefined;
  };
}
