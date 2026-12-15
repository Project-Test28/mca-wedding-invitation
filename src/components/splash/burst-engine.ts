import { BUTTERFLY_UNITS, HEART_UNITS, type Atlas, type ButterflySprite, type Shard, type Sprite } from './sprites';

/** Timeline in milliseconds from the tap. */
export const TIMELINE = {
  shatter: 120,
  morphFrom: 250,
  morphTo: 430,
  morphFor: 170,
  emitFrom: 200,
  emitTo: 900,
  revealFrom: 700,
  revealTo: 1600,
  end: 3500,
} as const;

export const LIMITS = { hearts: 36, butterflies: 14, glitter: 30, desktopFactor: 1.6 } as const;

export interface BurstOptions {
  atlas: Atlas;
  shards: Shard[];
  origin: { x: number; y: number };
  desktop: boolean;
  dpr: number;
  /** The logo has just broken apart: hide the real one. */
  onShatter: () => void;
  /** Circle that uncovers the invitation, or null once it is fully open. */
  onReveal: (clipPath: string | null) => void;
  onInteractive: () => void;
  onDone?: () => void;
}

interface Particle {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  size: number;
  angle: number;
  spin: number;
  phase: number;
  sway: number;
  swayRate: number;
  rise: number;
  drift: number;
  flap: number;
  variant: number;
}

interface FlyingShard {
  shard: Shard;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  morphAt: number;
  butterfly: boolean;
  morphed: boolean;
}

const TAU = Math.PI * 2;
const MAX_TILT = (25 * Math.PI) / 180;
const MAX_HEART_TURN = (30 * Math.PI) / 180;

const random = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => (value < min ? min : value > max ? max : value);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** CSS cubic-bezier(), solved on the same clock as the particles so ring and reveal never separate. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const axis = (a: number, b: number, t: number) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let low = 0;
    let high = 1;
    for (let i = 0; i < 22; i++) {
      const mid = (low + high) / 2;
      if (axis(x1, x2, mid) < x) low = mid;
      else high = mid;
    }
    return axis(y1, y2, (low + high) / 2);
  };
}
const revealEase = cubicBezier(0.7, 0, 0.2, 1);

const emptyParticle = (): Particle => ({
  alive: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  born: 0,
  life: 0,
  size: 0,
  angle: 0,
  spin: 0,
  phase: 0,
  sway: 0,
  swayRate: 0,
  rise: 0,
  drift: 0,
  flap: 0,
  variant: 0,
});

export interface Burst {
  stop: () => void;
}

export function startBurst(options: BurstOptions): Burst {
  const { atlas, origin, dpr, desktop } = options;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const reach = desktop ? clamp(Math.min(width, height) / 480, 1.25, 1.9) : clamp(width / 390, 0.9, 1.25);
  const factor = desktop ? LIMITS.desktopFactor : 1;
  const maxHearts = Math.floor(LIMITS.hearts * factor);
  const maxButterflies = Math.floor(LIMITS.butterflies * factor);
  const maxGlitter = Math.floor(LIMITS.glitter * factor);

  const canvas = document.createElement('canvas');
  canvas.className = 'burst-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  document.body.append(canvas);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

  // Everything below is allocated once; the frame loop only writes into it.
  const hearts = Array.from({ length: maxHearts }, emptyParticle);
  const butterflies = Array.from({ length: maxButterflies }, emptyParticle);
  const sparkles = Array.from({ length: Math.ceil(maxGlitter * 0.6) }, emptyParticle);
  const petals = Array.from({ length: maxGlitter - sparkles.length }, emptyParticle);
  const used = { hearts: 0, butterflies: 0, sparkles: 0, petals: 0 };

  const butterfliesFromShards = Math.min(Math.round(options.shards.length * 0.42), maxButterflies - 4);
  const order = options.shards.map((_, i) => i).sort(() => Math.random() - 0.5);
  const flying: FlyingShard[] = options.shards.map((shard, i) => {
    const direction = Math.atan2(shard.y, shard.x) + random(-0.3, 0.3);
    const speed = random(250, 520) * reach;
    return {
      shard,
      x: origin.x + shard.x * 0.92,
      y: origin.y + shard.y * 0.92,
      vx: Math.cos(direction) * speed,
      vy: Math.sin(direction) * speed - 60,
      angle: 0,
      spin: random(-6.5, 6.5),
      morphAt: random(TIMELINE.morphFrom, TIMELINE.morphTo),
      butterfly: order.indexOf(i) < butterfliesFromShards,
      morphed: false,
    };
  });

  const spawnButterfly = (now: number, x: number, y: number, vx: number, vy: number) => {
    const p = butterflies[used.butterflies];
    if (!p) return;
    used.butterflies += 1;
    p.alive = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.born = now;
    p.life = random(2350, 3150);
    p.size = desktop ? random(40, 64) : random(33, 48);
    p.phase = random(0, TAU);
    p.flap = random(6, 10);
    p.sway = random(45, 90) * reach;
    p.swayRate = random(0.55, 1.05);
    p.rise = random(95, 185) * reach;
    p.drift = Math.sign(vx || random(-1, 1)) * random(10, 55) * reach;
    p.angle = 0;
    p.variant = used.butterflies % atlas.butterflies.length;
  };

  const spawnHeart = (now: number, x: number, y: number, vx: number, vy: number) => {
    const p = hearts[used.hearts];
    if (!p) return;
    used.hearts += 1;
    p.alive = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.born = now;
    p.life = random(1300, 2300);
    p.size = used.hearts % 3 === 0 ? random(24, 34) : random(12, 25);
    p.phase = random(0, TAU);
    p.sway = random(18, 48) * reach;
    p.swayRate = random(0.5, 1.1);
    p.rise = random(60, 150) * reach;
    p.drift = random(-18, 18);
    p.spin = random(0.6, 1.3);
    // Red leads, gold and ivory accompany.
    p.variant = used.hearts % 5 < 3 ? 0 : used.hearts % 5 === 3 ? 1 : 2;
  };

  const spawnGlitter = (now: number, petal: boolean) => {
    const pool = petal ? petals : sparkles;
    const p = pool[petal ? used.petals : used.sparkles];
    if (!p) return;
    if (petal) used.petals += 1;
    else used.sparkles += 1;
    const direction = random(0, TAU);
    const speed = random(petal ? 200 : 260, petal ? 420 : 640) * reach;
    p.alive = true;
    p.x = origin.x + Math.cos(direction) * 24;
    p.y = origin.y + Math.sin(direction) * 30;
    p.vx = Math.cos(direction) * speed;
    p.vy = Math.sin(direction) * speed;
    p.born = now;
    p.life = petal ? random(1500, 2300) : random(480, 950);
    p.size = petal ? random(0.6, 1) : random(0.45, 1.05);
    p.phase = random(0, TAU);
    p.spin = random(2.5, 5.5);
    p.angle = random(0, TAU);
    p.sway = random(20, 50);
    p.variant = petal ? used.petals % 2 : 0;
  };

  const spawnFromCentre = (now: number, butterfly: boolean) => {
    const direction = random(0, TAU);
    const speed = random(butterfly ? 280 : 190, butterfly ? 560 : 520) * reach;
    const vx = Math.cos(direction) * speed;
    const vy = Math.sin(direction) * speed - (butterfly ? 70 : 40);
    const x = origin.x + Math.cos(direction) * 18;
    const y = origin.y + Math.sin(direction) * 26;
    if (butterfly) spawnButterfly(now, x, y, vx, vy);
    else spawnHeart(now, x, y, vx, vy);
  };

  const centreHearts = Math.max(0, maxHearts - (flying.length - butterfliesFromShards));
  const centreButterflies = maxButterflies - butterfliesFromShards;
  const emitted = { hearts: 0, butterflies: 0, sparkles: 0, petals: 0 };

  const put = (sprite: Sprite, x: number, y: number, angle: number, sx: number, sy: number, alpha: number) => {
    const cos = Math.cos(angle) * dpr;
    const sin = Math.sin(angle) * dpr;
    ctx.globalAlpha = alpha;
    ctx.setTransform(cos * sx, sin * sx, -sin * sy, cos * sy, x * dpr, y * dpr);
    ctx.drawImage(sprite.image, -sprite.originX, -sprite.originY, sprite.width, sprite.height);
  };

  const putButterfly = (sprite: ButterflySprite, p: Particle, scale: number, alpha: number, now: number) => {
    // |cos| gives `flap` full beats per second. The root keeps wings open longer than closed, so each
    // butterfly stays recognisable in every frame; wings also lift a little as they close.
    const open = Math.max(0.34, Math.sqrt(Math.abs(Math.cos(Math.PI * p.flap * (now / 1000) + p.phase))));
    const lift = 0.3 * (1 - open);
    const cos = Math.cos(p.angle) * dpr * scale;
    const sin = Math.sin(p.angle) * dpr * scale;
    const { wing, body } = sprite;
    const bob = (1 - open) * 3 * scale;
    const tx = p.x * dpr;
    const ty = (p.y + bob) * dpr;
    ctx.globalAlpha = alpha;
    for (let side = -1; side <= 1; side += 2) {
      const a = side * open;
      ctx.setTransform(cos * a + sin * lift, sin * a - cos * lift, -sin, cos, tx, ty);
      ctx.drawImage(wing.image, -wing.originX, -wing.originY, wing.width, wing.height);
    }
    ctx.setTransform(cos, sin, -sin, cos, tx, ty);
    ctx.drawImage(body.image, -body.originX, -body.originY, body.width, body.height);
  };

  const alive = (p: Particle, now: number) => {
    if (p.alive && now - p.born >= p.life) p.alive = false;
    return p.alive;
  };

  const drawLight = (now: number) => {
    const flash = (now - TIMELINE.shatter) / 250;
    if (flash > 0 && flash < 1) {
      const strength = flash < 0.3 ? flash / 0.3 : 1 - (flash - 0.3) / 0.7;
      const scale = ((Math.max(width, height) * 1.25) / 256) * (0.7 + flash * 0.5);
      put(atlas.flash, origin.x, origin.y, 0, scale, scale, 0.55 * strength);
    }
    const ring = (now - TIMELINE.shatter) / 600;
    if (ring > 0 && ring < 1) {
      const grown = easeOut(ring);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = (1 - ring) ** 1.5 * 0.95;
      ctx.strokeStyle = '#F6E09A';
      ctx.lineWidth = 7 * (1 - grown) + 1;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, 50 + grown * 250 * reach, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha *= 0.35;
      ctx.lineWidth = 20 * (1 - grown) + 2;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, 38 + grown * 215 * reach, 0, TAU);
      ctx.stroke();
    }
  };

  const drawShards = (now: number, dt: number) => {
    const drag = Math.exp(-1.6 * dt);
    for (const s of flying) {
      if (now < TIMELINE.shatter || now > s.morphAt + TIMELINE.morphFor) continue;
      s.vx *= drag;
      s.vy *= drag;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.angle += s.spin * dt;
      if (!s.morphed && now >= s.morphAt) {
        s.morphed = true;
        if (s.butterfly) spawnButterfly(now, s.x, s.y, s.vx * 0.8, s.vy * 0.8);
        else spawnHeart(now, s.x, s.y, s.vx * 0.8, s.vy * 0.8);
      }
      const morph = clamp((now - s.morphAt) / TIMELINE.morphFor, 0, 1);
      const scale = (0.92 + 0.1 * Math.min(1, (now - TIMELINE.shatter) / 140)) * (1 - 0.75 * morph);
      put(s.shard.sprite, s.x, s.y, s.angle, scale, scale, 1 - morph);
    }
  };

  const emit = (now: number) => {
    const progress = clamp((now - TIMELINE.emitFrom) / (TIMELINE.emitTo - TIMELINE.emitFrom), 0, 1);
    if (progress <= 0) return;
    const eased = 1 - (1 - progress) ** 1.6; // denser at the start
    for (; emitted.hearts < centreHearts * eased; emitted.hearts++) spawnFromCentre(now, false);
    for (; emitted.butterflies < centreButterflies * eased; emitted.butterflies++) spawnFromCentre(now, true);
    for (; emitted.sparkles < sparkles.length * eased; emitted.sparkles++) spawnGlitter(now, false);
    for (; emitted.petals < petals.length * eased; emitted.petals++) spawnGlitter(now, true);
  };

  const drawParticles = (now: number, dt: number) => {
    const seconds = now / 1000;
    for (const p of petals) {
      if (!alive(p, now)) continue;
      const age = now - p.born;
      const drag = Math.exp(-2 * dt);
      p.vx *= drag;
      p.vy = p.vy * drag + 95 * dt;
      p.x += (p.vx + Math.sin(seconds * 3 + p.phase) * p.sway) * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * 0.4 * dt;
      const tumble = 0.35 + 0.65 * Math.abs(Math.cos(seconds * p.spin + p.phase));
      put(
        atlas.petals[p.variant] as Sprite,
        p.x,
        p.y,
        p.angle,
        p.size * tumble,
        p.size,
        Math.min(1, age / 120, (p.life - age) / 500),
      );
    }
    for (const p of hearts) {
      if (!alive(p, now)) continue;
      const age = now - p.born;
      const follow = 1 - Math.exp(-2.6 * dt);
      p.vx += (p.drift + Math.sin(seconds * TAU * p.swayRate + p.phase) * p.sway - p.vx) * follow;
      p.vy += (-p.rise - p.vy) * follow;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const turn = Math.sin(seconds * TAU * p.spin * 0.5 + p.phase) * MAX_HEART_TURN;
      const fade = clamp((p.life - age) / 420, 0, 1);
      const scale = (p.size / HEART_UNITS) * easeOutBack(Math.min(1, age / 240)) * (1 + 0.2 * (1 - fade));
      put(atlas.hearts[p.variant] as Sprite, p.x, p.y, turn, scale, scale, Math.min(1, age / 90) * fade);
    }
    for (const p of butterflies) {
      if (!alive(p, now)) continue;
      const age = now - p.born;
      const follow = 1 - Math.exp(-2.3 * dt);
      p.vx += (p.drift + Math.sin(seconds * TAU * p.swayRate + p.phase) * p.sway - p.vx) * follow;
      p.vy += (-p.rise * (0.75 + 0.25 * Math.sin(seconds * 5 + p.phase)) - p.vy) * follow;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const tilt = clamp(p.vx / (170 * reach), -1, 1) * MAX_TILT;
      p.angle += (tilt - p.angle) * (1 - Math.exp(-9 * dt));
      if (p.y < -60 || p.x < -60 || p.x > width + 60) p.alive = false;
      const scale = (p.size / BUTTERFLY_UNITS) * easeOutBack(Math.min(1, age / 260));
      const fade = clamp((Math.min(p.life, TIMELINE.end - p.born) - age) / 480, 0, 1);
      putButterfly(atlas.butterflies[p.variant] as ButterflySprite, p, scale, Math.min(1, age / 90) * fade, now);
    }
    for (const p of sparkles) {
      if (!alive(p, now)) continue;
      const age = now - p.born;
      const drag = Math.exp(-2.8 * dt);
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const left = 1 - age / p.life;
      const twinkle = p.size * (0.65 + 0.35 * Math.sin(seconds * 22 + p.phase)) * Math.min(1, left * 2);
      put(atlas.sparkle, p.x, p.y, p.phase, twinkle, twinkle, Math.min(1, left * 1.8));
    }
  };

  let opened = false;
  const reveal = (now: number) => {
    if (opened || now < TIMELINE.revealFrom) return;
    if (now >= TIMELINE.revealTo) {
      opened = true;
      options.onReveal(null);
      options.onInteractive();
      return;
    }
    const radius =
      revealEase((now - TIMELINE.revealFrom) / (TIMELINE.revealTo - TIMELINE.revealFrom)) *
      1.5 *
      Math.max(width, height);
    options.onReveal(`circle(${radius.toFixed(1)}px at ${origin.x.toFixed(1)}px ${origin.y.toFixed(1)}px)`);
    if (radius < Math.hypot(width, height)) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = '#E8C766';
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, radius, 0, TAU);
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  };

  let frame = 0;
  let last = 0;
  let clock = 0;
  let shattered = false;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.remove();
    canvas.width = canvas.height = 0; // releases the bitmap at once on iOS
    options.onDone?.();
  };

  const tick = (time: number) => {
    // Real time, so a slow phone drops frames instead of opening the invitation late.
    const elapsed = last ? Math.min(time - last, 200) : 16;
    last = time;
    clock += elapsed;
    const dt = elapsed / 1000;
    if (!shattered && clock >= TIMELINE.shatter) {
      shattered = true;
      options.onShatter();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    reveal(clock);
    drawLight(clock);
    drawShards(clock, dt);
    emit(clock);
    drawParticles(clock, dt);
    if (clock >= TIMELINE.end) finish();
    else frame = requestAnimationFrame(tick);
  };

  const onVisibility = () => {
    cancelAnimationFrame(frame);
    if (document.hidden || finished) return;
    last = 0;
    frame = requestAnimationFrame(tick);
  };
  document.addEventListener('visibilitychange', onVisibility);
  frame = requestAnimationFrame(tick);

  return { stop: finish };
}
