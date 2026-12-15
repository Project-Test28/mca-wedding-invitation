/** Small drawing helpers: every botanical ornament on the site is computed from these, so leaves always match. */
export type Point = readonly [number, number];
export type Curve = readonly [Point, Point, Point, Point];

const f = (n: number) => Math.round(n * 100) / 100;

export function pointOn([a, b, c, d]: Curve, t: number): Point {
  const u = 1 - t;
  const mix = (i: 0 | 1) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i];
  return [mix(0), mix(1)];
}

export function angleOn([a, b, c, d]: Curve, t: number): number {
  const u = 1 - t;
  const slope = (i: 0 | 1) => 3 * u * u * (b[i] - a[i]) + 6 * u * t * (c[i] - b[i]) + 3 * t * t * (d[i] - c[i]);
  return Math.atan2(slope(1), slope(0));
}

export const curvePath = ([a, b, c, d]: Curve) =>
  `M${f(a[0])} ${f(a[1])}C${f(b[0])} ${f(b[1])} ${f(c[0])} ${f(c[1])} ${f(d[0])} ${f(d[1])}`;

/** Almond leaf with a slight bend, starting at (x, y) and growing along `angle`. */
export function leafPath(
  [x, y]: Point,
  angle: number,
  length: number,
  width: number,
  bend = 0.12,
): { outline: string; vein: string } {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const at = (along: number, across: number) =>
    `${f(x + cos * along - sin * across)} ${f(y + sin * along + cos * across)}`;
  const tip = at(length, bend * length);
  return {
    outline: `M${at(0, 0)}C${at(length * 0.22, -width * 0.72)} ${at(length * 0.68, -width * 0.6)} ${tip}C${at(length * 0.78, width * 0.62)} ${at(length * 0.3, width * 0.7)} ${at(0, 0)}Z`,
    vein: `M${at(length * 0.08, 0)}Q${at(length * 0.5, 0)} ${at(length * 0.82, bend * length * 0.7)}`,
  };
}

export interface Sprig {
  stem: string;
  leaves: { outline: string; vein: string }[];
  buds: { x: number; y: number; r: number }[];
}

export function growSprig(
  curve: Curve,
  options: { pairs: number; length: number; width: number; from?: number; budEvery?: number },
): Sprig {
  const { pairs, length, width, from = 0.1, budEvery = 3 } = options;
  const leaves: Sprig['leaves'] = [];
  const buds: Sprig['buds'] = [];
  for (let i = 0; i < pairs; i++) {
    const t = from + ((1 - from) * i) / pairs;
    const taper = 1 - 0.5 * (i / pairs);
    for (const side of [-1, 1] as const) {
      const ts = Math.min(0.98, t + (side === 1 ? 0.45 / pairs : 0));
      const angle = angleOn(curve, ts) + side * (0.62 - 0.14 * (i / pairs));
      leaves.push(leafPath(pointOn(curve, ts), angle, length * taper, width * taper, side * 0.1));
    }
    if (budEvery && i % budEvery === 1) {
      const side = i % 2 ? 1 : -1;
      const [x, y] = pointOn(curve, t + 0.2 / pairs);
      const angle = angleOn(curve, t) + side * 1.25;
      buds.push({
        x: f(x + Math.cos(angle) * length * 0.42),
        y: f(y + Math.sin(angle) * length * 0.42),
        r: f(width * 0.24 * taper),
      });
    }
  }
  const tip = leafPath(curve[3], angleOn(curve, 1), length * 0.55, width * 0.5, 0);
  leaves.push(tip);
  return { stem: curvePath(curve), leaves, buds };
}

/** One jasmine petal pointing up from the origin; rotate it five times for a flower. */
export const PETAL = 'M0 0C-4.6 -3.4 -5.4 -10.2 0 -14C5.4 -10.2 4.6 -3.4 0 0Z';

/** Soft irregular disc used by the wax seal. */
export function waxOutline(cx: number, cy: number, radius: number, points = 14): string {
  const wobble = [1.02, 0.95, 1.05, 0.98, 1.0, 0.94, 1.04, 1.0, 0.96, 1.05, 0.97, 1.03, 0.95, 1.01];
  const ring = Array.from({ length: points }, (_, i): Point => {
    const angle = (i / points) * Math.PI * 2;
    const r = radius * (wobble[i % wobble.length] ?? 1);
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  });
  const get = (i: number) => ring[(i + points) % points] as Point;
  let path = `M${f(get(0)[0])} ${f(get(0)[1])}`;
  for (let i = 0; i < points; i++) {
    const [p0, p1, p2, p3] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    path += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${path}Z`;
}

export function starPath(cx: number, cy: number, outer: number, inner: number, points = 5): string {
  return (
    Array.from({ length: points * 2 }, (_, i) => {
      const r = i % 2 ? inner : outer;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      return `${i ? 'L' : 'M'}${f(cx + Math.cos(angle) * r)} ${f(cy + Math.sin(angle) * r)}`;
    }).join('') + 'Z'
  );
}
