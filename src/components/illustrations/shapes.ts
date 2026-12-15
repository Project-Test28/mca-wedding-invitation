/** Hand-drawn SVG paths shared by the page ornaments (JSX) and the burst canvas (Path2D). */

/** Heart centred on (0, 0), about 24 units wide. */
export const HEART =
  'M0 10.6C-1.6 9.4 -4.6 7.2 -7.3 4.5C-10.4 1.4 -12 -1.6 -12 -4.7C-12 -8.4 -9.3 -11 -6 -11C-3.5 -11 -1.3 -9.6 0 -7.2C1.3 -9.6 3.5 -11 6 -11C9.3 -11 12 -8.4 12 -4.7C12 -1.6 10.4 1.4 7.3 4.5C4.6 7.2 1.6 9.4 0 10.6Z';
export const HEART_GLOSS =
  'M-8.9 -4.4C-8.9 -6.7 -7.5 -8.4 -5.5 -8.5C-6.8 -7.4 -7.6 -5.9 -7.6 -3.9C-7.6 -2.6 -8.9 -2.9 -8.9 -4.4Z';

/** Right half of the butterfly; the left half is the mirror image. Body runs along x = 0. */
export const WING_UPPER =
  'M1 -3C4 -15 14 -27 27 -28C33 -28.4 35 -24 33.4 -18C31.4 -10.6 25 -4 16 -1.4C10 0.3 4 0.6 1 0Z';
export const WING_LOWER =
  'M1 0C7 -0.6 17 0.4 22 5C26.6 9.4 26 16.4 21.6 20.6C20 22.2 20.4 25.4 17.6 27C14.6 28.6 11.4 24.6 8.4 18.6C5.4 12.8 2.2 7 1 4Z';
export const WING_VEINS =
  'M2 -3C9 -11 17 -19 27 -25M2.4 -2.6C11 -8 21 -13 31 -17M2.6 -1.6C11 -4 18 -5.6 24 -7.6M2 1C9 4 17 8 22 13M2 2C7 8 13 15 17 23';
export const WING_SPOTS: readonly (readonly [number, number, number])[] = [
  [28.2, -22.6, 1.5],
  [28.6, -16.6, 1.25],
  [24.6, -10.6, 1.1],
  [21.8, 10.2, 1.3],
  [18.6, 17.2, 1.15],
];
export const BUTTERFLY_BODY =
  'M0 -8.6C1.5 -8.6 1.9 -6.6 1.6 -4.6C2.3 -1.6 1.9 5 0 14.6C-1.9 5 -2.3 -1.6 -1.6 -4.6C-1.9 -6.6 -1.5 -8.6 0 -8.6Z';
export const BUTTERFLY_ANTENNAE = 'M0.5 -8.2C1.6 -13 4.6 -17.6 9 -19.6M-0.5 -8.2C-1.6 -13 -4.6 -17.6 -9 -19.6';

export const SPARKLE =
  'M0 -10C0.9 -2.6 2.6 -0.9 10 0C2.6 0.9 0.9 2.6 0 10C-0.9 2.6 -2.6 0.9 -10 0C-2.6 -0.9 -0.9 -2.6 0 -10Z';
export const LOOSE_PETAL = 'M0 -10C6 -8 8 0 4.4 7C2.8 10 -2.8 10 -4.4 7C-8 0 -6 -8 0 -10Z';
export const RIBBON = 'M7 2C13 5 13 9 7 12C1 15 1 19 7 22C13 25 13 29 7 32';
