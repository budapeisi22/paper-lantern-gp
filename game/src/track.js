// Track geometry: a closed Catmull-Rom spline through the festival grounds.
// Everything else in the game (AI, laps, minimap, rendering) reads the
// sampled centreline built here, so the road the player sees is exactly
// the road the race logic measures.

import { WORLD } from './config.js';

// Control points, counter-clockwise from the start/finish straight.
// The layout mixes a fast sweep, a tight lantern-market hairpin, a
// riverside esses and a shortcut-tempting infield kink.
const CONTROL = [
  [0, -980], [560, -900], [940, -560], [800, -160], [1020, 220],
  [740, 580], [280, 470], [80, 820], [-460, 900], [-880, 600],
  [-640, 160], [-980, -200], [-740, -680], [-340, -820],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor() {
    const n = WORLD.samples;
    this.points = [];
    const per = n / CONTROL.length;
    for (let i = 0; i < n; i++) {
      const seg = Math.floor(i / per);
      const t = (i - seg * per) / per;
      const p = catmull(
        CONTROL[(seg - 1 + CONTROL.length) % CONTROL.length],
        CONTROL[seg % CONTROL.length],
        CONTROL[(seg + 1) % CONTROL.length],
        CONTROL[(seg + 2) % CONTROL.length],
        t,
      );
      this.points.push({ x: p[0], y: p[1], s: 0, tx: 0, ty: 0, nx: 0, ny: 0, curve: 0 });
    }
    // Tangents, normals, cumulative arc length and a curvature estimate
    // the AI uses to brake for corners instead of discovering them.
    let length = 0;
    for (let i = 0; i < n; i++) {
      const a = this.points[(i - 1 + n) % n];
      const b = this.points[(i + 1) % n];
      const p = this.points[i];
      const dx = b.x - a.x, dy = b.y - a.y;
      const m = Math.hypot(dx, dy) || 1;
      p.tx = dx / m; p.ty = dy / m;
      p.nx = -p.ty; p.ny = p.tx;
      const prev = this.points[(i - 1 + n) % n];
      if (i > 0) length += Math.hypot(p.x - prev.x, p.y - prev.y);
      p.s = length;
    }
    const last = this.points[n - 1], first = this.points[0];
    this.length = length + Math.hypot(first.x - last.x, first.y - last.y);
    for (let i = 0; i < n; i++) {
      const a = this.points[(i - 14 + n) % n];
      const b = this.points[(i + 14) % n];
      const dot = Math.max(-1, Math.min(1, a.tx * b.tx + a.ty * b.ty));
      this.points[i].curve = Math.acos(dot); // radians of turn over ~28 samples
    }
    this.width = WORLD.trackWidth;
    this.decor = this.buildDecor();
    this.itemRows = [0.14, 0.36, 0.58, 0.82].map((f) => f * this.length);
    this.boostPads = [0.055, 0.27, 0.47, 0.69, 0.92].map((f) => f * this.length);
  }

  // Position on the centreline at arc distance s, offset sideways by lat.
  at(s, lat = 0) {
    const n = this.points.length;
    const wrapped = ((s % this.length) + this.length) % this.length;
    // Binary search the sample whose s brackets the target.
    let lo = 0, hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.points[mid].s <= wrapped) lo = mid; else hi = mid - 1;
    }
    const a = this.points[lo];
    const b = this.points[(lo + 1) % n];
    const span = ((b.s - a.s) + this.length) % this.length || 1;
    const t = Math.min(1, (wrapped - a.s) / span);
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const tx = a.tx + (b.tx - a.tx) * t;
    const ty = a.ty + (b.ty - a.ty) * t;
    const m = Math.hypot(tx, ty) || 1;
    return {
      x: x + (-ty / m) * lat,
      y: y + (tx / m) * lat,
      angle: Math.atan2(ty, tx),
      curve: a.curve + (b.curve - a.curve) * t,
      index: lo,
    };
  }

  // Nearest centreline sample to a world position, searching a window
  // around the last known index so progress never teleports across the
  // infield when two straights pass near each other.
  nearest(x, y, hintIndex = 0, window = 90) {
    const n = this.points.length;
    let best = hintIndex, bestD = Infinity;
    for (let k = -window; k <= window; k++) {
      const i = ((hintIndex + k) % n + n) % n;
      const p = this.points[i];
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    const p = this.points[best];
    const lat = (x - p.x) * p.nx + (y - p.y) * p.ny;
    return { index: best, s: p.s, lat, dist: Math.sqrt(bestD), curve: p.curve };
  }

  // Deterministic festival dressing placed clear of the racing surface:
  // paper lanterns on poles, bamboo clumps, ponds and market stalls.
  buildDecor() {
    let seed = 20261223;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const decor = [];
    for (let i = 0; i < this.points.length; i += 9) {
      const p = this.points[i];
      const side = i % 18 === 0 ? 1 : -1;
      const off = this.width / 2 + 46 + rand() * 30;
      decor.push({
        kind: 'lantern', x: p.x + p.nx * off * side, y: p.y + p.ny * off * side,
        hue: [8, 38, 48, 340, 160][Math.floor(rand() * 5)], phase: rand() * 6.28,
      });
    }
    const scatter = (kind, count, clear) => {
      let placed = 0, guard = 0;
      while (placed < count && guard++ < count * 40) {
        const x = -1250 + rand() * 2500;
        const y = -1250 + rand() * 2500;
        let ok = true;
        for (let i = 0; i < this.points.length; i += 6) {
          const p = this.points[i];
          if ((p.x - x) ** 2 + (p.y - y) ** 2 < clear * clear) { ok = false; break; }
        }
        if (!ok) continue;
        decor.push({ kind, x, y, r: 26 + rand() * 46, phase: rand() * 6.28 });
        placed++;
      }
    };
    scatter('bamboo', 90, this.width / 2 + 70);
    scatter('pond', 9, this.width / 2 + 150);
    scatter('stall', 16, this.width / 2 + 110);
    scatter('pine', 60, this.width / 2 + 80);
    return decor;
  }
}
