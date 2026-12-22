// Paper Lantern Grand Prix — shared configuration.
// A night festival kart race: eight karts, three laps, drift-boosts,
// item boxes and one very smug cat on the winner's podium.

export const WORLD = {
  trackWidth: 238,
  laps: 3,
  samples: 720,
};

export const RACERS = [
  { name: 'YOU',   color: '#ffd23f', accent: '#e63946', skill: 1.0 },
  { name: 'MISO',  color: '#ff8fab', accent: '#5a189a', skill: 0.985 },
  { name: 'BAMBOO',color: '#52b788', accent: '#1b4332', skill: 0.975 },
  { name: 'RIVER', color: '#4cc9f0', accent: '#023e8a', skill: 0.965 },
  { name: 'EMBER', color: '#fb8500', accent: '#7f1d1d', skill: 0.955 },
  { name: 'PLUM',  color: '#b5179e', accent: '#3a0ca3', skill: 0.945 },
  { name: 'MOCHI', color: '#f1fa8c', accent: '#bc6c25', skill: 0.935 },
  { name: 'INK',   color: '#adb5bd', accent: '#212529', skill: 0.925 },
];

// Grid order at lights-out. The player starts sixth so there is always
// somebody to chase into the first corner.
export const GRID_ORDER = [1, 2, 3, 4, 5, 0, 6, 7];

export const ITEMS = {
  boost:  { label: 'EMBER BOOST', icon: '🔥', hint: 'SPACE — burst of speed' },
  rocket: { label: 'PAPER ROCKET', icon: '🚀', hint: 'SPACE — spins the kart ahead' },
  shield: { label: 'LANTERN SHIELD', icon: '🏮', hint: 'SPACE — blocks one hit' },
  oil:    { label: 'SESAME OIL', icon: '🫗', hint: 'SPACE — drop a slick behind you' },
  star:   { label: 'FESTIVAL STAR', icon: '⭐', hint: 'SPACE — brief invincible speed' },
};

export const DIFFICULTIES = [
  { id: 'stroll', label: 'Lantern Stroll', aiSpeed: 0.9, note: 'a gentle festival cruise' },
  { id: 'grand', label: 'Grand Prix', aiSpeed: 0.985, note: 'the race as intended' },
  { id: 'midnight', label: 'Midnight Final', aiSpeed: 1.045, note: 'Miso is not playing around' },
];

export const CONTROLS_TEXT = [
  ['W / ↑', 'accelerate'],
  ['S / ↓', 'brake & reverse'],
  ['A D / ← →', 'steer'],
  ['SHIFT', 'hold in a corner to drift, release for boost'],
  ['SPACE / E', 'use item'],
  ['P', 'pause'],
  ['M', 'mute'],
];
