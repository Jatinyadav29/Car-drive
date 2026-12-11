import { useEffect, useState } from 'react';

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export const useIsTouch = () => useMediaQuery('(pointer: coarse)');

export const formatScore = (n: number) => Math.round(n).toLocaleString('en-US');
export const formatKm = (m: number) => (m / 1000).toFixed(2);
export const formatKmh = (ms: number) => Math.round(ms * 3.6).toString();
