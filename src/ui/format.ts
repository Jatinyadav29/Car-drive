/** Display formatters for scores, distances and speeds. */
export const formatScore = (n: number) => Math.round(n).toLocaleString('en-US');
export const formatKm = (m: number) => (m / 1000).toFixed(2);
export const formatKmh = (ms: number) => Math.round(ms * 3.6).toString();
