// config.js — game data for the racing game: cars, tracks, modes, scoring.
// Pure data + tiny lookups. No DOM, no canvas, no network, no imports.

export const CARS = [
  {
    id: 'ember',
    name: 'Ember GT',
    color: '#e8442e',
    // Balanced all-rounder: quick off the line, forgiving in corners.
    accel: 0.82,
    topSpeed: 0.84,
    grip: 0.78,
    drift: 0.55,
  },
  {
    id: 'volt',
    name: 'Volt Striker',
    color: '#2e9be8',
    // Fastest in a straight line, but loose: low grip, big drift.
    accel: 0.70,
    topSpeed: 1.0,
    grip: 0.58,
    drift: 0.92,
  },
  {
    id: 'moss',
    name: 'Moss Racer',
    color: '#3fae5a',
    // Cornering specialist: high grip, modest top speed.
    accel: 0.74,
    topSpeed: 0.72,
    grip: 0.97,
    drift: 0.30,
  },
  {
    id: 'solar',
    name: 'Solar Comet',
    color: '#f2b705',
    // Launch monster: best acceleration, average everything else.
    accel: 1.0,
    topSpeed: 0.78,
    grip: 0.70,
    drift: 0.62,
  },
  {
    id: 'violet',
    name: 'Violet Phantom',
    color: '#8a4fd8',
    // Drift king: slides through hairpins, weakest launch.
    accel: 0.62,
    topSpeed: 0.80,
    grip: 0.50,
    drift: 1.0,
  },
  {
    id: 'steel',
    name: 'Steel Falcon',
    color: '#9aa5b1',
    // Steady veteran: no weakness, no standout — easy to learn.
    accel: 0.76,
    topSpeed: 0.76,
    grip: 0.76,
    drift: 0.48,
  },
];

export const TRACKS = [
  {
    id: 'ember-coast',
    name: 'Ember Coast',
    day: 'day',
    width: 340,
    laps: 3,
    difficulty: 1,
    features: ['s-curves', 'hairpin'],
    // Sunny coastal loop: flowing S-curves through the middle, one tight
    // hairpin at the far end, then a long straight home.
    points: [
      [200, 1300],
      [700, 900],
      [1400, 700],
      [2100, 950],
      [2600, 1450],
      [3300, 1500],
      [3700, 1100],
      [3800, 600],
      [3400, 350],
      [2700, 300],
      [2200, 550],
      [1900, 1050],
      [1500, 1500],
      [900, 1700],
      [400, 1600],
    ],
  },
  {
    id: 'harbour-lights',
    name: 'Harbour Lights',
    day: 'dusk',
    width: 320,
    laps: 3,
    difficulty: 2,
    features: ['chicane', 'bridge-straight'],
    // Dusk harbour circuit: a tight chicane by the docks, then a long flat
    // bridge straight where top speed wins.
    points: [
      [300, 1400],
      [900, 1000],
      [1500, 1150],
      [1900, 800],
      [2300, 1150],
      [2700, 800],
      [3100, 1150],
      [3600, 900],
      [3750, 1400],
      [3300, 1900],
      [2600, 2100],
      [1900, 2000],
      [1300, 2200],
      [700, 2000],
      [350, 1750],
    ],
  },
  {
    id: 'neon-ridge',
    name: 'Neon Ridge',
    day: 'night',
    width: 300,
    laps: 3,
    difficulty: 3,
    features: ['hairpin', 'tunnel'],
    // Night mountain run: a hairpin over the ridge, then a tunnel section
    // (narrow-feeling, low light) before the descent home.
    points: [
      [400, 1200],
      [1000, 700],
      [1700, 600],
      [2300, 900],
      [2900, 600],
      [3500, 800],
      [3750, 1300],
      [3400, 1750],
      [2800, 1950],
      [2300, 1700],
      [1900, 2100],
      [1300, 2250],
      [800, 2000],
      [500, 1650],
    ],
  },
];

export const MODES = [
  {
    id: 'race',
    label: 'Grand Race',
    desc: '3 laps against 5 rivals. First across the line wins.',
  },
  {
    id: 'time',
    label: 'Time Trial',
    desc: 'Just you and the clock. 3 laps, chase your best time.',
  },
  {
    id: 'champ',
    label: 'Championship',
    desc: 'Race all 3 tracks. Points after every race decide the champion.',
  },
];

export const POINTS_TABLE = [25, 18, 15, 12, 10, 8];

export const SCORE = {
  win: 1000,
  perLap: 150,
  driftPoint: 1,
  cleanLapBonus: 200,
};

export function getCar(id) {
  return CARS.find((c) => c.id === id) || CARS[0];
}

export function getTrack(id) {
  return TRACKS.find((t) => t.id === id) || TRACKS[0];
}

export function getMode(id) {
  return MODES.find((m) => m.id === id) || MODES[0];
}
