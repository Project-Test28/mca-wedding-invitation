import {
  BUTTERFLY_ANTENNAE,
  BUTTERFLY_BODY,
  HEART,
  HEART_GLOSS,
  LOOSE_PETAL,
  SPARKLE,
  WING_LOWER,
  WING_SPOTS,
  WING_UPPER,
  WING_VEINS,
} from '../illustrations/shapes';

type Surface = HTMLCanvasElement | OffscreenCanvas;
type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface Sprite {
  image: Surface;
  /** Size and origin in drawing units (before the dpr scale). */
  width: number;
  height: number;
  originX: number;
  originY: number;
}

export interface ButterflySprite {
  wing: Sprite;
  body: Sprite;
}

export interface Atlas {
  hearts: Sprite[];
  butterflies: ButterflySprite[];
  sparkle: Sprite;
  petals: Sprite[];
  flash: Sprite;
}

/** Wingspan of the butterfly drawing, in path units. */
export const BUTTERFLY_UNITS = 68;
export const HEART_UNITS = 24;

function createSurface(width: number, height: number): { image: Surface; ctx: Context } | null {
  const w = Math.max(1, Math.ceil(width));
  const h = Math.max(1, Math.ceil(height));
  if (typeof OffscreenCanvas !== 'undefined') {
    const image = new OffscreenCanvas(w, h);
    const ctx = image.getContext('2d') as OffscreenCanvasRenderingContext2D | null; // null on Safari < 16.4
    if (ctx) return { image, ctx };
  }
  const image = document.createElement('canvas');
  image.width = w;
  image.height = h;
  const ctx = image.getContext('2d');
  return ctx && { image, ctx };
}

export function paintSprite(
  box: { left: number; top: number; right: number; bottom: number },
  scale: number,
  paint: (ctx: Context) => void,
): Sprite {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const surface = createSurface(width * scale, height * scale);
  if (!surface) throw new Error('canvas-unavailable');
  surface.ctx.scale(scale, scale);
  surface.ctx.translate(-box.left, -box.top);
  surface.ctx.lineJoin = 'round';
  surface.ctx.lineCap = 'round';
  paint(surface.ctx);
  return { image: surface.image, width, height, originX: -box.left, originY: -box.top };
}

const path = (d: string) => new Path2D(d);

interface WingPalette {
  inner: string;
  middle: string;
  outer: string;
  edge: string;
  vein: string;
  spot: string;
}

const WINGS: WingPalette[] = [
  {
    inner: '#FFF6DC',
    middle: '#F0D27C',
    outer: '#C99A34',
    edge: '#8A661C',
    vein: 'rgba(122,88,20,.55)',
    spot: '#FFFBEF',
  },
  { inner: '#F9868A', middle: '#DE1A21', outer: '#8E0A11', edge: '#E7C670', vein: 'rgba(90,4,8,.5)', spot: '#FBE7B4' },
  { inner: '#8BE0B6', middle: '#0E9560', outer: '#01502F', edge: '#E7C670', vein: 'rgba(0,50,32,.5)', spot: '#FBE7B4' },
];

function paintWing(ctx: Context, palette: WingPalette) {
  const fill = ctx.createRadialGradient(2, 0, 1, 2, 0, 38);
  fill.addColorStop(0, palette.inner);
  fill.addColorStop(0.42, palette.middle);
  fill.addColorStop(1, palette.outer);
  const upper = path(WING_UPPER);
  const lower = path(WING_LOWER);

  // Soft shadow first: keeps the butterfly readable on dark green and on ivory alike.
  ctx.save();
  ctx.shadowColor = 'rgba(8,28,20,.42)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = palette.outer;
  ctx.fill(lower);
  ctx.fill(upper);
  ctx.restore();

  for (const wing of [lower, upper]) {
    ctx.fillStyle = fill;
    ctx.fill(wing);
    ctx.strokeStyle = palette.edge;
    ctx.lineWidth = 1.5;
    ctx.stroke(wing);
  }
  ctx.strokeStyle = palette.vein;
  ctx.lineWidth = 0.8;
  ctx.stroke(path(WING_VEINS));
  ctx.fillStyle = palette.spot;
  for (const [x, y, r] of WING_SPOTS) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintBody(ctx: Context) {
  const gold = ctx.createLinearGradient(-2, 0, 2, 0);
  gold.addColorStop(0, '#6B4C12');
  gold.addColorStop(0.5, '#C79A3A');
  gold.addColorStop(1, '#5E420E');
  ctx.strokeStyle = '#8A661C';
  ctx.lineWidth = 1.1;
  ctx.stroke(path(BUTTERFLY_ANTENNAE));
  ctx.fillStyle = '#8A661C';
  for (const x of [-9, 9]) {
    ctx.beginPath();
    ctx.arc(x, -19.6, 1.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = gold;
  ctx.fill(path(BUTTERFLY_BODY));
}

interface HeartPalette {
  stops: [string, string, string];
  edge: string | null;
  gloss: string;
}

const HEARTS: HeartPalette[] = [
  { stops: ['#F7686D', '#DE1A21', '#970B12'], edge: null, gloss: 'rgba(255,255,255,.62)' },
  { stops: ['#FFF0B8', '#DEBF63', '#97711F'], edge: '#8A661C', gloss: 'rgba(255,255,255,.75)' },
  { stops: ['#FFFFFF', '#FBF3DF', '#E9D7AE'], edge: '#C79A3A', gloss: 'rgba(255,255,255,.9)' },
];

function paintHeart(ctx: Context, palette: HeartPalette) {
  const shape = path(HEART);
  const fill = ctx.createRadialGradient(-4, -6, 1, 0, 0, 17);
  fill.addColorStop(0, palette.stops[0]);
  fill.addColorStop(0.5, palette.stops[1]);
  fill.addColorStop(1, palette.stops[2]);
  ctx.save();
  ctx.shadowColor = 'rgba(8,28,20,.36)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = fill;
  ctx.fill(shape);
  ctx.restore();
  if (palette.edge) {
    ctx.strokeStyle = palette.edge;
    ctx.lineWidth = 1;
    ctx.stroke(shape);
  }
  ctx.fillStyle = palette.gloss;
  ctx.fill(path(HEART_GLOSS));
}

/** Draws every particle once, ahead of the tap. `dpr` is already capped by the caller. */
export function buildAtlas(dpr: number): Atlas {
  const butterflyScale = (64 / BUTTERFLY_UNITS) * dpr;
  const heartScale = (34 / HEART_UNITS) * dpr;
  const body = paintSprite({ left: -11, top: -22, right: 11, bottom: 16 }, butterflyScale, paintBody);
  return {
    hearts: HEARTS.map((p) =>
      paintSprite({ left: -17, top: -16, right: 17, bottom: 17 }, heartScale, (ctx) => paintHeart(ctx, p)),
    ),
    butterflies: WINGS.map((p) => ({
      wing: paintSprite({ left: 0, top: -35, right: 41, bottom: 36 }, butterflyScale, (ctx) => paintWing(ctx, p)),
      body,
    })),
    sparkle: paintSprite({ left: -14, top: -14, right: 14, bottom: 14 }, dpr, (ctx) => {
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 13);
      glow.addColorStop(0, 'rgba(255,236,170,.6)');
      glow.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-14, -14, 28, 28);
      ctx.fillStyle = '#E8C766';
      ctx.fill(path(SPARKLE));
      ctx.scale(0.55, 0.55);
      ctx.fillStyle = '#FFFBEA';
      ctx.fill(path(SPARKLE));
    }),
    petals: [
      ['#FFFDF6', '#EBD9B0', '#C9A24A'],
      ['#F27B80', '#C3141B', '#8E0A11'],
    ].map(([light, dark, edge]) =>
      paintSprite({ left: -10, top: -12, right: 10, bottom: 12 }, dpr, (ctx) => {
        const fill = ctx.createLinearGradient(0, -10, 0, 10);
        fill.addColorStop(0, light as string);
        fill.addColorStop(1, dark as string);
        ctx.fillStyle = fill;
        ctx.fill(path(LOOSE_PETAL));
        ctx.strokeStyle = edge as string;
        ctx.lineWidth = 0.6;
        ctx.stroke(path(LOOSE_PETAL));
      }),
    ),
    flash: paintSprite({ left: -128, top: -128, right: 128, bottom: 128 }, 1, (ctx) => {
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 128);
      glow.addColorStop(0, 'rgba(255,255,250,1)');
      glow.addColorStop(0.25, 'rgba(255,240,190,.85)');
      glow.addColorStop(0.6, 'rgba(232,199,102,.32)');
      glow.addColorStop(1, 'rgba(232,199,102,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-128, -128, 256, 256);
    }),
  };
}

export interface Shard {
  sprite: Sprite;
  /** Centre of the piece relative to the logo centre, in CSS pixels. */
  x: number;
  y: number;
}

type Vertex = [number, number];

/** Keeps the part of a convex polygon that is closer to `a` than to `b`. */
function clipToSite(polygon: Vertex[], a: Vertex, b: Vertex): Vertex[] {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const nx = b[0] - a[0];
  const ny = b[1] - a[1];
  const side = ([x, y]: Vertex) => (x - mx) * nx + (y - my) * ny;
  const result: Vertex[] = [];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length] as Vertex;
    const [sp, sq] = [side(p), side(q)];
    if (sp <= 0) result.push(p);
    if (sp * sq < 0) {
      const t = sp / (sp - sq);
      result.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return result;
}

/** Cuts the real logo image into Voronoi pieces (18 to 26), ready to fly. */
export function shatter(image: HTMLImageElement, width: number, height: number, dpr: number, count = 24): Shard[] {
  // A small copy tells us where the logo is opaque, so no piece is wasted on empty corners.
  const probeW = 48;
  const probeH = Math.round((probeW * height) / width);
  const probe = document.createElement('canvas');
  probe.width = probeW;
  probe.height = probeH;
  const probeCtx = probe.getContext('2d', { willReadFrequently: true });
  if (!probeCtx) return [];
  probeCtx.drawImage(image, 0, 0, probeW, probeH);
  const pixels = probeCtx.getImageData(0, 0, probeW, probeH).data;
  const opaque = (x: number, y: number) =>
    (pixels[
      (Math.min(probeH - 1, Math.floor((y / height) * probeH)) * probeW +
        Math.min(probeW - 1, Math.floor((x / width) * probeW))) *
        4 +
        3
    ] ?? 0) > 128;

  const sites: Vertex[] = [];
  let gap = Math.sqrt((width * height) / count) * 0.86;
  for (let tries = 0; sites.length < count && tries < 4000; tries++) {
    if (tries % 400 === 399) gap *= 0.88;
    const site: Vertex = [Math.random() * width, Math.random() * height];
    if (opaque(...site) && sites.every(([x, y]) => Math.hypot(x - site[0], y - site[1]) > gap)) sites.push(site);
  }

  return sites.map((site) => {
    let cell: Vertex[] = [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ];
    for (const other of sites) if (other !== site) cell = clipToSite(cell, site, other);
    const xs = cell.map((v) => v[0]);
    const ys = cell.map((v) => v[1]);
    const box = {
      left: Math.min(...xs) - 1,
      top: Math.min(...ys) - 1,
      right: Math.max(...xs) + 1,
      bottom: Math.max(...ys) + 1,
    };
    const sprite = paintSprite(box, dpr, (ctx) => {
      ctx.beginPath();
      cell.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(image, 0, 0, width, height);
      // A thin bevel along the cut, painted only where there is logo.
      ctx.globalCompositeOperation = 'source-atop';
      ctx.strokeStyle = 'rgba(255,244,208,.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });
    sprite.originX = site[0] - box.left;
    sprite.originY = site[1] - box.top;
    return { sprite, x: site[0] - width / 2, y: site[1] - height / 2 };
  });
}
