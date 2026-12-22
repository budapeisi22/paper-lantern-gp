// Paper Lantern Grand Prix — race logic.
// The player kart is a small physics body (velocity, grip, drift charge);
// rivals follow the centreline with curvature-aware braking, racing-line
// offsets and mild rubber-banding so the pack stays worth racing.

import { RACERS, GRID_ORDER, ITEMS, DIFFICULTIES, WORLD } from './config.js';
import { Track } from './track.js';
import { Renderer, ordinal } from './render.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const track = new Track();
const renderer = new Renderer(canvas, track);
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const keys = new Set();
let touchControls = { left: false, right: false, gas: false, brake: false, drift: false };

const state = {
  phase: 'menu', // menu | countdown | racing | paused | finished
  karts: [],
  itemBoxes: [],
  slicks: [],
  rockets: [],
  particles: [],
  camera: { x: 0, y: -980, zoom: 0.72 },
  raceTime: 0,
  countdown: 0,
  position: 6,
  finalPosition: null,
  message: '',
  messageUntil: 0,
  toast: '',
  toastUntil: 0,
  difficulty: DIFFICULTIES[1],
  menuButtons: [],
  touch: false,
  topSpeed: 0,
  shake: 0,
};

function makeKart(def, index, gridSlot) {
  const col = gridSlot % 2;
  // Staggered grid: each slot a kart-length behind the one ahead, so
  // race order at lights-out is unambiguous.
  const s = -70 - gridSlot * 52;
  const lat = col === 0 ? -56 : 56;
  const pos = track.at(s, lat);
  return {
    index,
    name: def.name,
    color: def.color,
    accent: def.accent,
    skill: def.skill,
    isPlayer: index === 0,
    x: pos.x, y: pos.y, angle: pos.angle,
    vx: 0, vy: 0, speed: 0,
    s, lat, progress: s, sampleIndex: pos.index,
    lap: 1, lapStart: 0, bestLap: null, finishTime: null,
    item: null, shield: 0, star: 0, boost: 0, spin: 0, spinAngle: 0,
    drifting: false, driftCharge: 0, driftDir: 0, driftAnnounced: 0,
    aiSpeed: 0, aiLat: lat, aiPhase: index * 1.7, itemTimer: 4 + index,
    offroad: false, finished: false,
  };
}

function resetRace() {
  state.karts = GRID_ORDER.map((racerIndex, slot) => makeKart(RACERS[racerIndex], racerIndex, slot));
  // Keep karts[0] as the player for every other system; grid slot is
  // already baked into its position.
  state.karts.sort((a, b) => a.index - b.index);
  state.itemBoxes = [];
  for (const rowS of track.itemRows) {
    for (const lat of [-64, 0, 64]) {
      const pos = track.at(rowS, lat);
      state.itemBoxes.push({ x: pos.x, y: pos.y, s: rowS, lat, active: true, timer: 0, phase: rowS * 0.01 + lat });
    }
  }
  state.slicks = [0.22, 0.51, 0.76].map((f, i) => {
    const pos = track.at(f * track.length, i % 2 ? 44 : -44);
    return { x: pos.x, y: pos.y, angle: pos.angle, owner: -1, age: 99 };
  });
  state.rockets = [];
  state.particles = [];
  state.raceTime = 0;
  state.position = 6;
  state.finalPosition = null;
  state.topSpeed = 0;
  state.message = '';
  state.toast = '';
  const player = state.karts[0];
  state.camera.x = player.x;
  state.camera.y = player.y;
}

function toast(text, seconds = 2.4) {
  state.toast = text;
  state.toastUntil = performance.now() / 1000 + seconds;
}

function banner(text, seconds = 1.6) {
  state.message = text;
  state.messageUntil = performance.now() / 1000 + seconds;
}

function spawnParticles(x, y, color, count, speed = 160, size = 4, life = 0.6) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      color, size: size * (0.6 + Math.random() * 0.8),
      life: life * (0.6 + Math.random() * 0.7), maxLife: life,
    });
  }
}

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  sound.ensure();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space' || e.code === 'KeyE') useItem(state.karts[0]);
  if (e.code === 'KeyM') toast(sound.toggleMute() ? 'Sound off' : 'Sound on');
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyR' && state.phase !== 'menu') startRace();
  if (e.code === 'Enter') {
    if (state.phase === 'menu' || state.phase === 'finished') startRace();
  }
  if (state.phase === 'menu' && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
    state.difficulty = DIFFICULTIES[Number(e.code.slice(-1)) - 1];
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('pointerdown', (e) => {
  sound.ensure();
  if (e.pointerType === 'touch') state.touch = true;
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  if (state.phase === 'menu' || state.phase === 'finished') {
    for (const b of state.menuButtons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (b.action === 'start' || b.action === 'restart') startRace();
        if (b.action === 'difficulty') {
          state.difficulty = DIFFICULTIES.find((d) => d.id === b.id);
          sound.pickup();
        }
        return;
      }
    }
  }
  updateTouch(x, y, true);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'touch' || e.buttons === 0) return;
  const rect = canvas.getBoundingClientRect();
  updateTouch(e.clientX - rect.left, e.clientY - rect.top, true);
});
const endTouch = () => { touchControls = { left: false, right: false, gas: false, brake: false, drift: false }; };
canvas.addEventListener('pointerup', endTouch);
canvas.addEventListener('pointercancel', endTouch);

function updateTouch(x, y, down) {
  const h = window.innerHeight, w = window.innerWidth;
  const inBox = (bx, by) => x >= bx && x <= bx + 80 && y >= by && y <= by + 80;
  touchControls.left = down && inBox(26, h - 250);
  touchControls.right = down && inBox(116, h - 250);
  touchControls.drift = down && inBox(26, h - 340);
  touchControls.gas = down && inBox(w - 116, h - 250);
  touchControls.brake = down && inBox(w - 116, h - 340);
  if (down && inBox(116, h - 340)) useItem(state.karts[0]);
}

function input() {
  return {
    gas: keys.has('KeyW') || keys.has('ArrowUp') || touchControls.gas,
    brake: keys.has('KeyS') || keys.has('ArrowDown') || touchControls.brake,
    left: keys.has('KeyA') || keys.has('ArrowLeft') || touchControls.left,
    right: keys.has('KeyD') || keys.has('ArrowRight') || touchControls.right,
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || touchControls.drift,
  };
}

function togglePause() {
  if (state.phase === 'racing' || state.phase === 'countdown') state.phase = 'paused';
  else if (state.phase === 'paused') state.phase = state.raceTime > 0 ? 'racing' : 'countdown';
}

function startRace() {
  sound.ensure();
  resetRace();
  state.phase = 'countdown';
  state.countdown = 3.999;
  banner('3', 0.9);
  sound.count(false);
}

// ---------- items ----------
function rollItem(position) {
  // Comeback weighting: leaders get defence, trailers get fireworks.
  const table = position <= 2
    ? ['oil', 'shield', 'boost', 'oil', 'shield']
    : position >= 6
      ? ['rocket', 'star', 'boost', 'rocket', 'boost']
      : ['boost', 'rocket', 'shield', 'oil', 'boost'];
  return table[Math.floor(Math.random() * table.length)];
}

function useItem(kart) {
  if (!kart || !kart.item || state.phase !== 'racing' || kart.spin > 0) return;
  const item = kart.item;
  kart.item = null;
  if (item === 'boost') {
    kart.boost = Math.max(kart.boost, 1.5);
    if (kart.isPlayer) { sound.boost(); toast('🔥 Ember boost!'); }
  } else if (item === 'star') {
    kart.star = 4.5;
    kart.boost = Math.max(kart.boost, 4.5);
    if (kart.isPlayer) { sound.boost(); toast('⭐ Festival star — invincible!'); }
  } else if (item === 'shield') {
    kart.shield = 9;
    if (kart.isPlayer) { sound.pickup(); toast('🏮 Lantern shield up'); }
  } else if (item === 'oil') {
    state.slicks.push({
      x: kart.x - Math.cos(kart.angle) * 44,
      y: kart.y - Math.sin(kart.angle) * 44,
      angle: kart.angle, owner: kart.index, age: 0,
    });
    if (kart.isPlayer) toast('🫗 Sesame oil dropped');
  } else if (item === 'rocket') {
    const ahead = state.karts
      .filter((k) => k !== kart && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    state.rockets.push({
      x: kart.x + Math.cos(kart.angle) * 40,
      y: kart.y + Math.sin(kart.angle) * 40,
      angle: kart.angle, speed: 620, owner: kart.index,
      target: ahead || null, life: 5,
    });
    if (kart.isPlayer) { sound.rocket(); toast('🚀 Paper rocket away!'); }
  }
  spawnParticles(kart.x, kart.y, '#fbbf24', 12, 130, 4, 0.5);
}

function hitKart(kart, cause) {
  if (kart.star > 0) return false;
  if (kart.shield > 0) {
    kart.shield = 0;
    spawnParticles(kart.x, kart.y, '#fbbf24', 22, 220, 5, 0.7);
    if (kart.isPlayer) { sound.pickup(); toast('🏮 Shield blocked it!'); }
    return false;
  }
  if (kart.spin > 0) return false;
  kart.spin = 1.25;
  kart.spinAngle = 0;
  kart.boost = 0;
  spawnParticles(kart.x, kart.y, '#f8fafc', 18, 200, 4, 0.6);
  if (kart.isPlayer) {
    sound.hit();
    state.shake = 9;
    toast(cause === 'oil' ? '🫗 Oil! You spun out' : '💥 Rocket hit — spun out!');
  }
  return true;
}

// ---------- player physics ----------
function updatePlayer(dt) {
  const kart = state.karts[0];
  const inp = input();
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let forward = kart.vx * fx + kart.vy * fy;
  let lateral = -kart.vx * fy + kart.vy * fx;

  const near = track.nearest(kart.x, kart.y, kart.sampleIndex);
  kart.sampleIndex = near.index;
  kart.offroad = Math.abs(near.lat) > track.width / 2;
  // Unwrap arc position into continuous race progress.
  let delta = near.s - ((kart.progress % track.length) + track.length) % track.length;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  kart.progress += delta;
  kart.s = near.s;
  kart.lat = near.lat;

  const maxSpeed = kart.boost > 0 ? 640 : 470;
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.spinAngle += dt * 11;
    forward *= Math.pow(0.12, dt);
    lateral *= Math.pow(0.12, dt);
  } else {
    const steer = (inp.left ? -1 : 0) + (inp.right ? 1 : 0);
    const speedRatio = Math.min(1, Math.abs(forward) / 300);
    const wantDrift = inp.drift && steer !== 0 && forward > 215;
    if (wantDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftDir = steer;
      kart.driftCharge = 0;
      kart.driftAnnounced = 0;
    }
    if (kart.drifting) {
      if (!inp.drift || forward < 130) {
        // Release: cash the charge in for boost.
        if (kart.driftCharge >= 1.6) { kart.boost = Math.max(kart.boost, 1.7); sound.boost(); toast('💜 Purple drift boost!'); }
        else if (kart.driftCharge >= 0.85) { kart.boost = Math.max(kart.boost, 1.05); sound.boost(); toast('🧡 Drift boost!'); }
        else if (kart.driftCharge >= 0.35) { kart.boost = Math.max(kart.boost, 0.55); sound.boost(); }
        kart.drifting = false;
        kart.driftCharge = 0;
      } else {
        kart.driftCharge += dt * (steer === kart.driftDir ? 1 : 0.45);
        const tier = kart.driftCharge >= 1.6 ? 2 : kart.driftCharge >= 0.85 ? 1 : 0;
        if (tier > kart.driftAnnounced) { kart.driftAnnounced = tier; sound.driftReady(); }
        const sparkColor = tier === 2 ? '#c084fc' : tier === 1 ? '#fb923c' : '#38bdf8';
        spawnParticles(kart.x - fx * 24, kart.y - fy * 24, sparkColor, 2, 90, 3.5, 0.4);
        kart.angle += kart.driftDir * dt * (1.55 + (steer === kart.driftDir ? 0.55 : -0.3)) * speedRatio;
      }
    } else if (steer !== 0) {
      kart.angle += steer * dt * 2.35 * speedRatio * (forward < 0 ? -1 : 1);
    }

    if (inp.gas) forward += (kart.boost > 0 ? 430 : 330) * dt;
    if (inp.brake) forward -= (forward > 20 ? 520 : 210) * dt;
    if (kart.boost > 0) forward += 260 * dt;
  }

  // Grip: lateral velocity bleeds off fast on asphalt, slowly in a
  // drift, and the festival lawn is draggy on purpose.
  const grip = kart.drifting ? 2.1 : 9.5;
  lateral *= Math.exp(-grip * dt);
  const drag = kart.offroad && kart.boost <= 0 ? 1.15 : 0.32;
  forward *= Math.exp(-drag * dt * (Math.abs(forward) > maxSpeed ? 2.4 : 1));
  forward = Math.max(-170, Math.min(680, forward));

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * forward - nfy * lateral;
  kart.vy = nfy * forward + nfx * lateral;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = forward;
  state.topSpeed = Math.max(state.topSpeed, Math.abs(forward));
  if (kart.offroad && Math.abs(forward) > 120 && Math.random() < 0.5) {
    spawnParticles(kart.x, kart.y, '#65a30d', 1, 70, 4, 0.5);
  }
  sound.setEngine(forward / 560, state.phase === 'racing');
}

// ---------- rival AI ----------
function updateAI(kart, dt) {
  const player = state.karts[0];
  // Look ahead: brake for curvature, pick a racing line that opens the
  // corner, and weave a little so the pack feels alive.
  const ahead = track.at(kart.progress + 260, 0);
  const cornerSpeed = 500 - Math.min(250, ahead.curve * 430);
  let target = Math.min(492, cornerSpeed) * kart.skill * state.difficulty.aiSpeed;
  const gap = kart.progress - player.progress;
  if (gap > 700) target *= 0.965;       // leaders ease off a touch
  if (gap < -900) target *= 1.035;      // trailers find some courage
  if (kart.boost > 0) target += 150;
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.spinAngle += dt * 11;
    target = 30;
  }
  const accel = kart.aiSpeed < target ? 300 : 620;
  kart.aiSpeed += Math.max(-accel * dt, Math.min(accel * dt, target - kart.aiSpeed));

  const lineTarget = Math.sin(kart.progress * 0.0016 + kart.aiPhase) * 58
    + Math.sin(state.raceTime * 0.7 + kart.aiPhase * 3) * 16;
  kart.aiLat += (lineTarget - kart.aiLat) * Math.min(1, dt * 1.6);
  kart.progress += kart.aiSpeed * dt;
  const pos = track.at(kart.progress, kart.aiLat);
  kart.x = pos.x; kart.y = pos.y;
  kart.angle = pos.angle + Math.cos(kart.progress * 0.0016 + kart.aiPhase) * 0.06;
  kart.speed = kart.aiSpeed;
  kart.s = ((kart.progress % track.length) + track.length) % track.length;
  kart.lat = kart.aiLat;

  // Rivals use items too: boosts and the odd oil slick keep you honest.
  kart.itemTimer -= dt;
  if (kart.item && kart.itemTimer <= 0) {
    useItem(kart);
    kart.itemTimer = 5 + Math.random() * 6;
  }
}

// ---------- shared race systems ----------
function updateKartCommon(kart, dt) {
  for (const key of ['boost', 'shield', 'star']) {
    if (kart[key] > 0) kart[key] = Math.max(0, kart[key] - dt);
  }
  // Lap bookkeeping from continuous progress.
  const lapNow = Math.floor(kart.progress / track.length) + 1;
  if (lapNow > kart.lap && kart.progress > 0) {
    const lapTime = state.raceTime - kart.lapStart;
    if (kart.lap >= 1 && lapTime > 20) {
      if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    }
    kart.lapStart = state.raceTime;
    kart.lap = lapNow;
    if (kart.isPlayer && !kart.finished) {
      if (lapNow === WORLD.laps) { banner('FINAL LAP!', 1.8); sound.lap(); }
      else if (lapNow <= WORLD.laps) { banner('LAP ' + lapNow, 1.4); sound.lap(); }
    }
  }
  if (!kart.finished && kart.progress >= WORLD.laps * track.length) {
    kart.finished = true;
    kart.finishTime = state.raceTime;
    if (kart.isPlayer) finishRace();
  }
  // Item boxes.
  if (!kart.item && kart.spin <= 0) {
    for (const box of state.itemBoxes) {
      if (!box.active) continue;
      const dx = kart.x - box.x, dy = kart.y - box.y;
      if (dx * dx + dy * dy < 46 * 46) {
        box.active = false;
        box.timer = 6;
        const pos = 1 + state.karts.filter((k) => k.progress > kart.progress).length;
        kart.item = rollItem(pos);
        if (kart.isPlayer) {
          sound.pickup();
          toast(ITEMS[kart.item].icon + ' ' + ITEMS[kart.item].label + ' — ' + ITEMS[kart.item].hint);
          spawnParticles(box.x, box.y, '#fbbf24', 16, 180, 4, 0.6);
        } else {
          kart.itemTimer = 1.5 + Math.random() * 4;
        }
        break;
      }
    }
  }
  // Boost pads.
  for (const padS of track.boostPads) {
    let d = Math.abs(((kart.s - padS) % track.length + track.length) % track.length);
    d = Math.min(d, track.length - d);
    if (d < 42 && Math.abs(kart.lat) < 62 && kart.spin <= 0) {
      if (kart.boost < 0.4 && kart.isPlayer) sound.boost();
      kart.boost = Math.max(kart.boost, 0.85);
    }
  }
  // Oil slicks (your own fresh one does not bite you).
  for (const slick of state.slicks) {
    if (slick.owner === kart.index && slick.age < 2.5) continue;
    const dx = kart.x - slick.x, dy = kart.y - slick.y;
    if (dx * dx + dy * dy < 36 * 36 && Math.abs(kart.speed) > 90) {
      if (hitKart(kart, 'oil') && kart.isPlayer) sound.slip();
    }
  }
}

function updateCollisions() {
  for (let i = 0; i < state.karts.length; i++) {
    for (let j = i + 1; j < state.karts.length; j++) {
      const a = state.karts[i], b = state.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 52 * 52 || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (52 - d) / 2;
      const ux = dx / d, uy = dy / d;
      // The player is a physics body; rivals hold their line and the
      // player gets shoved, which keeps contact readable.
      if (a.isPlayer || b.isPlayer) {
        const player = a.isPlayer ? a : b;
        const sign = a.isPlayer ? -1 : 1;
        player.x += ux * push * 1.6 * sign;
        player.y += uy * push * 1.6 * sign;
        player.vx += ux * 60 * sign;
        player.vy += uy * 60 * sign;
        const other = a.isPlayer ? b : a;
        if (player.star > 0) hitKart(other, 'star');
        else if (other.star > 0) hitKart(player, 'star');
        spawnParticles((a.x + b.x) / 2, (a.y + b.y) / 2, '#fde68a', 4, 120, 3, 0.35);
      }
    }
  }
}

function updateRockets(dt) {
  for (const rocket of state.rockets) {
    rocket.life -= dt;
    if (rocket.target && !rocket.target.finished) {
      const want = Math.atan2(rocket.target.y - rocket.y, rocket.target.x - rocket.x);
      let turn = want - rocket.angle;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      rocket.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, turn));
    }
    rocket.speed = Math.min(780, rocket.speed + 420 * dt);
    rocket.x += Math.cos(rocket.angle) * rocket.speed * dt;
    rocket.y += Math.sin(rocket.angle) * rocket.speed * dt;
    spawnParticles(rocket.x, rocket.y, '#fdba74', 1, 30, 3.5, 0.4);
    for (const kart of state.karts) {
      if (kart.index === rocket.owner) continue;
      const dx = kart.x - rocket.x, dy = kart.y - rocket.y;
      if (dx * dx + dy * dy < 40 * 40) {
        hitKart(kart, 'rocket');
        rocket.life = 0;
        spawnParticles(rocket.x, rocket.y, '#fca5a5', 20, 240, 5, 0.6);
        break;
      }
    }
  }
  state.rockets = state.rockets.filter((r) => r.life > 0);
}

function finishRace() {
  state.phase = 'finished';
  state.finalPosition = 1 + state.karts.filter((k) => k.progress > state.karts[0].progress).length;
  sound.fanfare();
  sound.setEngine(0, false);
  const player = state.karts[0];
  for (let i = 0; i < 5; i++) {
    spawnParticles(player.x + (Math.random() - 0.5) * 300, player.y - 80 - Math.random() * 120,
      ['#ffd23f', '#ff8fab', '#4cc9f0', '#52b788'][i % 4], 26, 260, 5, 1.2);
  }
}

// ---------- screenshot staging ----------
// ?shot=grid|action|items|finish freezes a real race moment so the
// entry screenshots are honest renders of this code.
function stageShot(kind) {
  resetRace();
  state.phase = 'racing';
  state.raceTime = 83.4;
  const place = (kart, s, lat, speed) => {
    kart.progress = s;
    kart.aiSpeed = speed;
    kart.speed = speed;
    kart.aiLat = lat;
    const pos = track.at(s, lat);
    kart.x = pos.x; kart.y = pos.y; kart.angle = pos.angle;
    kart.sampleIndex = pos.index;
    kart.s = ((s % track.length) + track.length) % track.length;
    kart.lat = lat;
    kart.lap = Math.floor(s / track.length) + 1;
  };
  if (kind === 'grid') {
    state.phase = 'countdown';
    state.raceTime = 0;
    banner('3', 99);
    state.camera.zoom = 0.62;
  } else if (kind === 'action') {
    // Mid-drift in the market hairpin, rivals alongside, item row ahead.
    const base = track.length * 1.36;
    const order = [2, 1, 0, 3, 4, 5, 6, 7];
    order.forEach((idx, i) => {
      place(state.karts[idx], base + (3 - i) * 95, [-52, 48, -18, 58, -60, 30, -34, 62][i], 430);
    });
    const player = state.karts[0];
    player.drifting = true;
    player.driftCharge = 1.25;
    player.boost = 0.6;
    player.item = 'rocket';
    player.bestLap = 41.2;
    player.angle += 0.42;
    state.position = 3;
    toast('🧡 Drift boost charged — release SHIFT!', 99);
    state.camera.zoom = 0.78;
  } else if (kind === 'items') {
    const base = track.length * 2.58;
    const order = [1, 0, 2, 3, 5, 4, 7, 6];
    order.forEach((idx, i) => {
      place(state.karts[idx], base + (2 - i) * 110, [40, -30, 62, -58, 20, -44, 55, -20][i], 460);
    });
    const player = state.karts[0];
    player.item = 'star';
    player.shield = 5;
    player.bestLap = 40.6;
    state.rockets.push({
      x: player.x + Math.cos(player.angle) * 150, y: player.y + Math.sin(player.angle) * 150,
      angle: player.angle, speed: 700, owner: 0, target: state.karts[1], life: 5,
    });
    banner('FINAL LAP!', 99);
    state.position = 2;
    state.camera.zoom = 0.78;
  } else if (kind === 'finish') {
    const base = track.length * 3;
    const order = [0, 1, 2, 3, 4, 5, 6, 7];
    order.forEach((idx, i) => {
      place(state.karts[idx], base - i * 130, [0, -52, 52, -30, 34, -58, 58, 0][i], 470);
      state.karts[idx].finishTime = 128.4 + i * 1.7;
      state.karts[idx].finished = i < 4;
    });
    const player = state.karts[0];
    player.finishTime = 128.4;
    player.bestLap = 40.9;
    player.boost = 1;
    state.raceTime = 128.4;
    state.topSpeed = 612;
    state.phase = 'finished';
    state.finalPosition = 1;
    state.position = 1;
    state.camera.zoom = 0.72;
  }
  const player = state.karts[0];
  state.camera.x = player.x;
  state.camera.y = player.y;
}

// ---------- main loop ----------
resetRace();
if (shotMode) stageShot(shotMode);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  const time = now / 1000;

  if (!shotMode) {
    if (state.phase === 'countdown') {
      const before = Math.ceil(state.countdown);
      state.countdown -= dt;
      const after = Math.ceil(state.countdown);
      if (after !== before && after >= 1) { banner(String(after), 0.9); sound.count(false); }
      if (state.countdown <= 0) {
        state.phase = 'racing';
        banner('GO!', 1.1);
        sound.count(true);
        for (const kart of state.karts) kart.lapStart = 0;
      }
    } else if (state.phase === 'racing') {
      state.raceTime += dt;
      updatePlayer(dt);
      for (const kart of state.karts) {
        if (!kart.isPlayer) updateAI(kart, dt);
        updateKartCommon(kart, dt);
      }
      updateCollisions();
      updateRockets(dt);
      for (const box of state.itemBoxes) {
        if (!box.active) { box.timer -= dt; if (box.timer <= 0) box.active = true; }
      }
      for (const slick of state.slicks) slick.age += dt;
      state.position = 1 + state.karts.filter((k) => k.progress > state.karts[0].progress).length;
    } else if (state.phase === 'menu') {
      // Slow orbit over the grid behind the menu panel.
      const p = track.at(Math.sin(time * 0.05) * 300 - 160, 0);
      state.camera.x = p.x;
      state.camera.y = p.y;
      state.camera.zoom = 0.55;
    }
    if (state.phase === 'racing' || state.phase === 'countdown' || state.phase === 'finished') {
      const player = state.karts[0];
      const lookX = player.x + Math.cos(player.angle) * 90;
      const lookY = player.y + Math.sin(player.angle) * 90;
      state.camera.x += (lookX - state.camera.x) * Math.min(1, dt * 4.5);
      state.camera.y += (lookY - state.camera.y) * Math.min(1, dt * 4.5);
      const targetZoom = Math.max(0.58, Math.min(0.86, Math.min(window.innerWidth, window.innerHeight) / 1050));
      state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 2);
      if (state.shake > 0) {
        state.camera.x += (Math.random() - 0.5) * state.shake;
        state.camera.y += (Math.random() - 0.5) * state.shake;
        state.shake *= Math.pow(0.001, dt);
        if (state.shake < 0.2) state.shake = 0;
      }
    }
  }

  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-2.2 * dt);
    p.vy *= Math.exp(-2.2 * dt);
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  renderer.draw(state, time);
}
requestAnimationFrame(frame);

// A tiny handle for automated play-testing; harmless in the browser.
window.__lanternGP = { state, track, startRace, ordinal };
