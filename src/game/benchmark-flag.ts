/** Only the Vite development entry may opt into the GPU benchmark. */
export function benchmarkEnabled(dev: boolean, search: string): boolean {
  return dev && new URLSearchParams(search).get('perf') === '1';
}
