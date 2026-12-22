// Rendering: the whole festival is drawn with canvas paths — road ribbon,
// glowing paper lanterns, karts with drivers, and a HUD that keeps lap,
// position, item and speed readable at thumbnail size.

import { ITEMS, CONTROLS_TEXT, DIFFICULTIES } from './config.js';

const TAU = Math.PI * 2;

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || n + 'th';
}

export function formatTime(sec) {
  if (!isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    this.dpr = dpr;
  }

  draw(state, time) {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const player = state.karts[0];
    const cam = state.camera;
    // Night sky wash behind everything, then the world.
    const sky = ctx.createLinearGradient(0, 0, 0, this.h);
    sky.addColorStop(0, '#0b1026');
    sky.addColorStop(1, '#123524');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.w, this.h);

    ctx.save();
    ctx.translate(this.w / 2, this.h / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    this.drawGround(cam, time);
    this.drawRoad(time);
    this.drawPickups(state, time);
    this.drawSlicks(state);
    for (const rocket of state.rockets) this.drawRocket(rocket, time);
    const sorted = [...state.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) this.drawKart(kart, time, state);
    this.drawParticles(state);
    ctx.restore();

    this.drawVignette();
    if (state.phase === 'menu') this.drawMenu(state, time);
    else if (state.phase === 'finished') { this.drawHud(state, time); this.drawResults(state); }
    else this.drawHud(state, time);
    if (state.phase === 'paused') this.drawPaused();
    if (state.touch) this.drawTouch(state);
  }

  drawGround(cam, time) {
    const { ctx, track } = this;
    // Festival lawn with mowing stripes that give speed a reference.
    ctx.fillStyle = '#14532d';
    ctx.fillRect(cam.x - 1600, cam.y - 1200, 3200, 2400);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = -8; i < 8; i++) {
      if (i % 2 === 0) ctx.fillRect(cam.x - 1600, Math.floor((cam.y - 1200) / 180) * 180 + i * 180, 3200, 90);
    }
    for (const d of track.decor) {
      if (Math.abs(d.x - cam.x) > 1500 || Math.abs(d.y - cam.y) > 1100) continue;
      if (d.kind === 'pond') {
        ctx.fillStyle = '#155e75';
        ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r * 1.7, d.r, d.phase, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(165,243,252,0.35)';
        for (let i = 0; i < 5; i++) {
          const a = d.phase + i * 1.7 + Math.sin(time * 0.7 + i) * 0.1;
          ctx.beginPath();
          ctx.ellipse(d.x + Math.cos(a) * d.r, d.y + Math.sin(a) * d.r * 0.5, 12, 4, a, 0, TAU);
          ctx.fill();
        }
      } else if (d.kind === 'bamboo') {
        ctx.strokeStyle = '#2d6a4f';
        ctx.lineWidth = 5;
        for (let i = 0; i < 6; i++) {
          const ox = Math.cos(d.phase + i * 2.4) * d.r * 0.5;
          const oy = Math.sin(d.phase + i * 2.4) * d.r * 0.5;
          ctx.beginPath(); ctx.moveTo(d.x + ox, d.y + oy); ctx.lineTo(d.x + ox + 8, d.y + oy - d.r); ctx.stroke();
          ctx.fillStyle = 'rgba(82,183,136,0.8)';
          ctx.beginPath(); ctx.ellipse(d.x + ox + 10, d.y + oy - d.r, 20, 9, 0.6, 0, TAU); ctx.fill();
        }
      } else if (d.kind === 'pine') {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath(); ctx.ellipse(d.x + 8, d.y + 10, d.r, d.r * 0.8, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#1b4332';
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#2d6a4f';
        ctx.beginPath(); ctx.arc(d.x - d.r * 0.25, d.y - d.r * 0.25, d.r * 0.62, 0, TAU); ctx.fill();
      } else if (d.kind === 'stall') {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.phase);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(-42, -24, 92, 60);
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(-46, -30, 92, 58);
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = i % 2 ? '#fef3c7' : '#dc2626';
          ctx.fillRect(-46 + i * 18.4, -30, 18.4, 20);
        }
        ctx.fillStyle = '#fbbf24';
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-30 + i * 20, 12, 7, 0, TAU); ctx.fill(); }
        ctx.restore();
      } else if (d.kind === 'lantern') {
        const flicker = 0.82 + Math.sin(time * 3 + d.phase * 7) * 0.18;
        const glow = ctx.createRadialGradient(d.x, d.y, 2, d.x, d.y, 74);
        glow.addColorStop(0, `hsla(${d.hue}, 95%, 68%, ${0.5 * flicker})`);
        glow.addColorStop(1, `hsla(${d.hue}, 95%, 60%, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(d.x, d.y, 74, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#3f2d20';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(d.x, d.y + 26); ctx.lineTo(d.x, d.y - 8); ctx.stroke();
        ctx.fillStyle = `hsl(${d.hue}, 92%, ${62 * flicker + 12}%)`;
        ctx.beginPath(); ctx.ellipse(d.x, d.y - 16, 13, 16, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(120,53,15,0.7)';
        ctx.lineWidth = 1.5;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath(); ctx.ellipse(d.x, d.y - 16, Math.abs(i) * 6 + 3, 16, 0, 0, TAU); ctx.stroke();
        }
      }
    }
  }

  roadPath() {
    const { ctx, track } = this;
    ctx.beginPath();
    track.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
  }

  drawRoad(time) {
    const { ctx, track } = this;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Kerbs: a wide white ribbon with red dashes over it.
    this.roadPath();
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = track.width + 26;
    ctx.stroke();
    this.roadPath();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = track.width + 26;
    ctx.setLineDash([54, 54]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Asphalt with a subtle two-tone racing surface.
    this.roadPath();
    ctx.strokeStyle = '#2b3245';
    ctx.lineWidth = track.width;
    ctx.stroke();
    this.roadPath();
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = track.width * 0.62;
    ctx.stroke();
    // Edge lines and centre dashes.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      track.points.forEach((p, i) => {
        const x = p.x + p.nx * side * (track.width / 2 - 7);
        const y = p.y + p.ny * side * (track.width / 2 - 7);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.strokeStyle = 'rgba(254,243,199,0.85)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    this.roadPath();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 5;
    ctx.setLineDash([34, 44]);
    ctx.stroke();
    ctx.setLineDash([]);
    this.drawStartLine();
    this.drawBoostPads(time);
  }

  drawStartLine() {
    const { ctx, track } = this;
    const p = track.points[0];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    const cols = 8, rows = 3, cw = track.width / cols, ch = 16;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#111827' : '#f9fafb';
        ctx.fillRect(-ch * rows / 2 + r * ch, -track.width / 2 + c * cw, ch, cw);
      }
    }
    // Start gantry: two posts, a banner and a string of lanterns.
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(-14, -track.width / 2 - 64, 28, 34);
    ctx.fillRect(-14, track.width / 2 + 30, 28, 34);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(-20, -track.width / 2 - 52, 40, track.width + 104);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.rotate(Math.PI / 2);
    ctx.fillText('🏮 PAPER LANTERN GRAND PRIX 🏮', 0, 0);
    ctx.restore();
    ctx.restore();
  }

  drawBoostPads(time) {
    const { ctx, track } = this;
    for (const s of track.boostPads) {
      const p = track.at(s, 0);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const pulse = 0.75 + Math.sin(time * 6 + s) * 0.25;
      ctx.fillStyle = `rgba(251,191,36,${0.85 * pulse})`;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-34 + i * 30, -52);
        ctx.lineTo(-6 + i * 30, 0);
        ctx.lineTo(-34 + i * 30, 52);
        ctx.lineTo(-52 + i * 30, 52);
        ctx.lineTo(-24 + i * 30, 0);
        ctx.lineTo(-52 + i * 30, -52);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawPickups(state, time) {
    const { ctx } = this;
    for (const box of state.itemBoxes) {
      if (!box.active) continue;
      const bob = Math.sin(time * 3.2 + box.phase) * 6;
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      ctx.rotate(Math.sin(time * 2 + box.phase) * 0.18);
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 56);
      glow.addColorStop(0, 'rgba(251,191,36,0.55)');
      glow.addColorStop(1, 'rgba(251,191,36,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 56, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f59e0b';
      roundRect(ctx, -24, -24, 48, 48, 10); ctx.fill();
      ctx.fillStyle = '#fff7ed';
      roundRect(ctx, -18, -18, 36, 36, 8); ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 2);
      ctx.restore();
    }
  }

  drawSlicks(state) {
    const { ctx } = this;
    for (const slick of state.slicks) {
      ctx.fillStyle = 'rgba(17,24,39,0.82)';
      ctx.beginPath(); ctx.ellipse(slick.x, slick.y, 34, 22, slick.angle, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(147,197,253,0.5)';
      ctx.beginPath(); ctx.ellipse(slick.x - 8, slick.y - 6, 14, 6, slick.angle, 0, TAU); ctx.fill();
    }
  }

  drawRocket(rocket, time) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(rocket.x, rocket.y);
    ctx.rotate(rocket.angle);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(8, -8); ctx.lineTo(8, 8); ctx.closePath(); ctx.fill();
    ctx.fillRect(-18, -12, 8, 7);
    ctx.fillRect(-18, 5, 8, 7);
    const flame = 14 + Math.sin(time * 40) * 6;
    ctx.fillStyle = '#fb923c';
    ctx.beginPath(); ctx.moveTo(-18, -5); ctx.lineTo(-18 - flame, 0); ctx.lineTo(-18, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawKart(kart, time, state) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(kart.x, kart.y);
    // Shadow first, unrotated so it reads as height.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(4, 9, 30, 17, kart.angle, 0, TAU); ctx.fill();
    ctx.rotate(kart.angle + (kart.spin > 0 ? kart.spinAngle : 0));
    if (kart.boost > 0) {
      const flame = 26 + Math.sin(time * 34 + kart.index) * 9;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.moveTo(-26, -8); ctx.lineTo(-26 - flame, 0); ctx.lineTo(-26, 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.moveTo(-26, -4); ctx.lineTo(-26 - flame * 0.6, 0); ctx.lineTo(-26, 4); ctx.closePath(); ctx.fill();
    }
    // Wheels.
    ctx.fillStyle = '#111827';
    for (const [wx, wy] of [[16, -17], [16, 17], [-16, -18], [-16, 18]]) {
      roundRect(ctx, wx - 8, wy - 6, 17, 12, 5); ctx.fill();
    }
    // Body: nose, side pods, seat and rear wing in team colours.
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.moveTo(32, 0); ctx.quadraticCurveTo(30, -15, 12, -16);
    ctx.lineTo(-20, -15); ctx.quadraticCurveTo(-30, 0, -20, 15);
    ctx.lineTo(12, 16); ctx.quadraticCurveTo(30, 15, 32, 0);
    ctx.fill();
    ctx.fillStyle = kart.accent;
    roundRect(ctx, -4, -19, 22, 8, 4); ctx.fill();
    roundRect(ctx, -4, 11, 22, 8, 4); ctx.fill();
    roundRect(ctx, -30, -20, 9, 40, 4); ctx.fill(); // rear wing
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(17, 0, 10, 7, 0, 0, TAU); ctx.fill();
    // Driver: suit, helmet with visor, little scarf that flaps with speed.
    ctx.fillStyle = kart.accent;
    ctx.beginPath(); ctx.arc(-4, 0, 11, 0, TAU); ctx.fill();
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(2, 0, 10, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath(); ctx.ellipse(7, 0, 5.5, 7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(-18, Math.sin(time * 9 + kart.index) * 6, -27, Math.sin(time * 9 + kart.index + 1) * 9);
    ctx.stroke();
    // Number roundel.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-14, 0, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(kart.index + 1), -14, 0.5);
    ctx.restore();

    if (kart.shield > 0) {
      ctx.strokeStyle = 'rgba(251,191,36,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(kart.x, kart.y, 40 + Math.sin(time * 5) * 3, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(251,191,36,0.13)';
      ctx.beginPath(); ctx.arc(kart.x, kart.y, 40, 0, TAU); ctx.fill();
    }
    if (kart.star > 0) {
      ctx.fillStyle = `hsla(${(time * 360 + kart.index * 60) % 360}, 95%, 65%, 0.35)`;
      ctx.beginPath(); ctx.arc(kart.x, kart.y, 44, 0, TAU); ctx.fill();
    }
    if (kart.spin > 0) {
      ctx.font = '20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const a = time * 7 + i * TAU / 3;
        ctx.fillText('✦', kart.x + Math.cos(a) * 26, kart.y - 26 + Math.sin(a) * 8);
      }
    }
    // Name plate, and a bouncing arrow over the player.
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = kart.name;
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = kart.isPlayer ? 'rgba(220,38,38,0.92)' : 'rgba(17,24,39,0.72)';
    roundRect(ctx, kart.x - w / 2, kart.y - 56, w, 19, 9); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, kart.x, kart.y - 42);
    if (kart.isPlayer && state.phase === 'racing') {
      const bob = Math.sin(time * 5) * 4;
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(kart.x, kart.y - 62 + bob);
      ctx.lineTo(kart.x - 9, kart.y - 76 + bob);
      ctx.lineTo(kart.x + 9, kart.y - 76 + bob);
      ctx.closePath(); ctx.fill();
    }
  }

  drawParticles(state) {
    const { ctx } = this;
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawVignette() {
    const { ctx } = this;
    const g = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.42, this.w / 2, this.h / 2, this.h * 0.95);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(2,6,23,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);
  }

  panel(x, y, w, h, alpha = 0.78) {
    const { ctx } = this;
    ctx.fillStyle = `rgba(8,15,35,${alpha})`;
    roundRect(ctx, x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.45)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 16); ctx.stroke();
  }

  drawHud(state, time) {
    const { ctx } = this;
    const player = state.karts[0];
    // Position + lap, top-left, huge.
    this.panel(18, 16, 252, 108);
    ctx.fillStyle = '#ffd23f';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(ordinal(state.position), 34, 72);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('of 8', 138, 72);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`LAP ${Math.min(player.lap, 3)}/3`, 34, 108);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#a5b4fc';
    ctx.fillText(formatTime(state.raceTime), 158, 108);
    if (player.bestLap) {
      ctx.fillStyle = '#86efac';
      ctx.fillText('best ' + formatTime(player.bestLap), 158, 44);
    }

    this.drawMinimap(state);

    // Item slot, bottom-left.
    this.panel(18, this.h - 128, 196, 110);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('ITEM', 34, this.h - 102);
    if (player.item) {
      const item = ITEMS[player.item];
      ctx.font = '44px system-ui, sans-serif';
      ctx.fillText(item.icon, 34, this.h - 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(item.label, 88, this.h - 62);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText('SPACE to use', 88, this.h - 42);
    } else if (player.shield > 0) {
      ctx.font = '44px system-ui, sans-serif';
      ctx.fillText('🏮', 34, this.h - 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText('SHIELD UP', 88, this.h - 52);
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText('grab a ? box', 34, this.h - 56);
    }

    // Speed + drift meter, bottom-right.
    this.panel(this.w - 232, this.h - 128, 214, 110);
    const kmh = Math.round(Math.abs(player.speed) * 0.42);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh), this.w - 86, this.h - 58);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#a5b4fc';
    ctx.fillText('km/h', this.w - 34, this.h - 58);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(player.drifting ? 'DRIFT BOOST — RELEASE!' : 'DRIFT', this.w - 214, this.h - 96);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, this.w - 214, this.h - 40, 178, 12, 6); ctx.fill();
    const charge = Math.min(1, player.driftCharge / 1.6);
    ctx.fillStyle = charge >= 1 ? '#c084fc' : charge >= 0.55 ? '#fb923c' : '#38bdf8';
    if (charge > 0) { roundRect(ctx, this.w - 214, this.h - 40, 178 * charge, 12, 6); ctx.fill(); }

    // Centre messages: countdown, lap calls, item toasts.
    if (state.message && time < state.messageUntil) {
      ctx.textAlign = 'center';
      ctx.font = '900 64px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(state.message, this.w / 2 + 3, this.h * 0.3 + 3);
      ctx.fillStyle = '#ffd23f';
      ctx.fillText(state.message, this.w / 2, this.h * 0.3);
    }
    if (state.toast && time < state.toastUntil) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 21px system-ui, sans-serif';
      const w = ctx.measureText(state.toast).width + 36;
      this.panel(this.w / 2 - w / 2, this.h - 176, w, 40, 0.72);
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(state.toast, this.w / 2, this.h - 149);
    }
    // Live standings ticker under the minimap.
    const order = [...state.karts].sort((a, b) => b.progress - a.progress);
    this.panel(this.w - 196, 196, 178, 8 * 21 + 14, 0.62);
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px system-ui, sans-serif';
    order.forEach((kart, i) => {
      ctx.fillStyle = kart.color;
      ctx.beginPath(); ctx.arc(this.w - 176, 222 + i * 21, 6, 0, TAU); ctx.fill();
      ctx.fillStyle = kart.isPlayer ? '#ffd23f' : '#e5e7eb';
      ctx.fillText(`${i + 1}  ${kart.name}`, this.w - 162, 227 + i * 21);
    });
    ctx.textAlign = 'left';
  }

  drawMinimap(state) {
    const { ctx, track } = this;
    const size = 164, x0 = this.w - size - 18, y0 = 16;
    this.panel(x0, y0, size, size, 0.66);
    const scale = (size - 26) / 2300;
    const cx = x0 + size / 2, cy = y0 + size / 2;
    ctx.beginPath();
    track.points.forEach((p, i) => {
      const x = cx + p.x * scale, y = cy + p.y * scale;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.stroke();
    for (const kart of state.karts) {
      ctx.fillStyle = kart.color;
      ctx.beginPath();
      ctx.arc(cx + kart.x * scale, cy + kart.y * scale, kart.isPlayer ? 6 : 4.5, 0, TAU);
      ctx.fill();
      if (kart.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  drawMenu(state, time) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(2,6,23,0.45)';
    ctx.fillRect(0, 0, this.w, this.h);
    const pw = Math.min(760, this.w - 40);
    const ph = Math.min(600, this.h - 40);
    const x = (this.w - pw) / 2, y = (this.h - ph) / 2;
    this.panel(x, y, pw, ph, 0.9);
    ctx.textAlign = 'center';
    ctx.font = '52px system-ui, sans-serif';
    ctx.fillText('🏮', this.w / 2, y + 74);
    ctx.fillStyle = '#ffd23f';
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillText('PAPER LANTERN', this.w / 2, y + 128);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('GRAND PRIX', this.w / 2, y + 178);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Eight karts · three laps · drift the hairpins, steal the item boxes,', this.w / 2, y + 212);
    ctx.fillText('and cross the finish line before Miso the cat does.', this.w / 2, y + 236);

    // Difficulty choices (also clickable; main.js hit-tests these rects).
    state.menuButtons = [];
    DIFFICULTIES.forEach((d, i) => {
      const bw = (pw - 80) / 3;
      const bx = x + 24 + i * (bw + 16);
      const by = y + 262;
      const active = state.difficulty.id === d.id;
      ctx.fillStyle = active ? '#b45309' : 'rgba(255,255,255,0.09)';
      roundRect(ctx, bx, by, bw, 64, 12); ctx.fill();
      ctx.strokeStyle = active ? '#ffd23f' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = active ? 2.5 : 1;
      roundRect(ctx, bx, by, bw, 64, 12); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(d.label, bx + bw / 2, by + 27);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(d.note, bx + bw / 2, by + 47);
      state.menuButtons.push({ x: bx, y: by, w: bw, h: 64, action: 'difficulty', id: d.id });
    });

    const startY = y + 348;
    const pulse = 1 + Math.sin(time * 4) * 0.02;
    ctx.save();
    ctx.translate(this.w / 2, startY + 30);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#dc2626';
    roundRect(ctx, -150, -30, 300, 60, 16); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillText('🏁  START RACE', 0, 9);
    ctx.restore();
    state.menuButtons.push({ x: this.w / 2 - 150, y: startY, w: 300, h: 60, action: 'start' });

    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px system-ui, sans-serif';
    const lines = CONTROLS_TEXT.map(([k, v]) => `${k}  ${v}`);
    ctx.fillText(lines.slice(0, 3).join('     '), this.w / 2, startY + 96);
    ctx.fillText(lines.slice(3).join('     '), this.w / 2, startY + 120);
    ctx.fillStyle = '#64748b';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('Golden chevrons are boost pads. Oil is rude. The star is glorious.', this.w / 2, y + ph - 22);
    ctx.textAlign = 'left';
  }

  drawResults(state) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(2,6,23,0.5)';
    ctx.fillRect(0, 0, this.w, this.h);
    const pw = Math.min(560, this.w - 40);
    const ph = 520;
    const x = (this.w - pw) / 2, y = (this.h - ph) / 2;
    this.panel(x, y, pw, ph, 0.92);
    ctx.textAlign = 'center';
    const place = state.finalPosition;
    ctx.font = '54px system-ui, sans-serif';
    ctx.fillText(place === 1 ? '🏆' : place <= 3 ? '🎉' : '🏮', this.w / 2, y + 76);
    ctx.fillStyle = '#ffd23f';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillText(place === 1 ? 'YOU WIN THE GRAND PRIX!' : `FINISHED ${ordinal(place).toUpperCase()}`, this.w / 2, y + 128);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '16px system-ui, sans-serif';
    const player = state.karts[0];
    ctx.fillText(
      `Race time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)} · top speed ${Math.round(state.topSpeed * 0.42)} km/h`,
      this.w / 2, y + 158,
    );
    const order = [...state.karts].sort((a, b) => b.progress - a.progress);
    ctx.textAlign = 'left';
    order.forEach((kart, i) => {
      const ry = y + 196 + i * 34;
      if (kart.isPlayer) {
        ctx.fillStyle = 'rgba(251,191,36,0.18)';
        roundRect(ctx, x + 28, ry - 23, pw - 56, 31, 8); ctx.fill();
      }
      ctx.fillStyle = kart.color;
      ctx.beginPath(); ctx.arc(x + 56, ry - 7, 9, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText(`${i + 1}.  ${kart.name}`, x + 78, ry);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#a5b4fc';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(kart.finishTime ? formatTime(kart.finishTime) : 'still racing…', x + pw - 44, ry);
      ctx.textAlign = 'left';
    });
    state.menuButtons = [{ x: this.w / 2 - 140, y: y + ph - 72, w: 280, h: 52, action: 'restart' }];
    ctx.fillStyle = '#dc2626';
    roundRect(ctx, this.w / 2 - 140, y + ph - 72, 280, 52, 14); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↻  RACE AGAIN', this.w / 2, y + ph - 38);
    ctx.textAlign = 'left';
  }

  drawPaused() {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(2,6,23,0.55)';
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.fillText('PAUSED', this.w / 2, this.h / 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press P to keep racing · R to restart', this.w / 2, this.h / 2 + 42);
    ctx.textAlign = 'left';
  }

  drawTouch(state) {
    const { ctx } = this;
    const buttons = [
      ['◀', 26, this.h - 250], ['▶', 116, this.h - 250],
      ['DRIFT', 26, this.h - 340], ['ITEM', 116, this.h - 340],
      ['GAS', this.w - 116, this.h - 250], ['BRAKE', this.w - 116, this.h - 340],
    ];
    ctx.textAlign = 'center';
    for (const [label, x, y] of buttons) {
      ctx.fillStyle = 'rgba(8,15,35,0.55)';
      roundRect(ctx, x, y, 80, 80, 18); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      roundRect(ctx, x, y, 80, 80, 18); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText(label, x + 40, y + 47);
    }
    ctx.textAlign = 'left';
  }
}
