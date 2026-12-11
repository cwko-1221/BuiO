export type DeviceTier = 'phone' | 'tablet' | 'desktop';

export function detectDeviceTier(): DeviceTier {
  if (typeof window === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPod|Android.*Mobile|Mobile Safari/i.test(ua)) return 'phone';
  const coarsePrimary = matchMedia('(pointer: coarse)').matches;
  const finePrimary = matchMedia('(pointer: fine)').matches && matchMedia('(hover: hover)').matches;
  const ipadLike = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1 && !finePrimary);
  const shortScreen = Math.min(window.screen?.width || 9999, window.screen?.height || 9999);
  const shortView = Math.min(window.innerWidth || 9999, window.innerHeight || 9999);
  const shortSide = Math.min(shortScreen, shortView);
  if ((coarsePrimary || /Android/i.test(ua)) && shortSide < 600) return 'phone';
  if (ipadLike || /Android/i.test(ua) || (coarsePrimary && !finePrimary)) return 'tablet';
  return 'desktop';
}
