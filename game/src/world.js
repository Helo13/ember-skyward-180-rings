// The archipelago: island terrain height, the 180-ring routes between the
// 12 airfields, landmarks (volcano, lighthouse, windmills, towns) and weather.

import { AIRFIELDS, SORTIES, PHYSICS } from './config.js';
import { hash2, clamp, lerp, makeRandom } from './random.js';

// Island peaks: [x, y, height m, radius m]. Mount Serein is the volcano.
const PEAKS = [
  [0, 0, 420, 5200], [5200, 3400, 300, 3800], [-6100, 8300, 1180, 4600],
  [8800, -2600, 360, 4200], [-8200, -1800, 520, 4800], [3100, -7400, 280, 3600],
  [-2400, 11200, 760, 5000], [11200, 6200, 640, 4400], [-10800, 4200, 880, 5200],
  [6400, 11800, 240, 4000], [-5600, -8200, 700, 4600], [900, 15600, 480, 5200],
  [1800, 5200, 380, 3000], [-1800, -4200, 340, 3200], [7600, 8600, 420, 3400],
];

export function terrainHeight(x, y) {
  let height = -26; // sea floor, so the coast falls away cleanly
  for (const [px, py, peak, radius] of PEAKS) {
    const dx = x - px;
    const dy = y - py;
    const d2 = (dx * dx + dy * dy) / (radius * radius);
    if (d2 < 4) height += peak * Math.exp(-d2 * 1.55);
  }
  // Rolling hills, strongest inland so beaches stay readable from the air.
  const inland = clamp(height / 220, 0, 1);
  height += inland * (26 * Math.sin(x * 0.0011 + y * 0.0007) + 18 * Math.sin(x * 0.0023 - y * 0.0017));
  // Flatten a shelf around every airfield so a runway can sit on it.
  for (const field of AIRFIELDS) {
    const dx = x - field.x;
    const dy = y - field.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1500) {
      const t = clamp((dist - 620) / 880, 0, 1);
      height = lerp(field.elev, height, t * t);
    }
  }
  return height;
}

export function isWater(x, y) {
  return terrainHeight(x, y) < 1.5;
}

// One sortie's rings: an arc from departure to destination that climbs,
// banks through a slalom, and lines up with the destination runway.
export function buildRings(sortie) {
  const rings = [];
  const { from, to } = sortie;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;
  const rand = makeRandom(1000 + sortie.index * 77);
  for (let i = 0; i < sortie.rings; i++) {
    const t = (i + 1) / (sortie.rings + 1);
    const slalom = Math.sin(t * Math.PI * (2 + (sortie.index % 3))) * 620 * Math.sin(t * Math.PI);
    const x = from.x + dx * t + px * slalom;
    const y = from.y + dy * t + py * slalom;
    const cruise = Math.max(from.elev, to.elev) + 430 + Math.sin(t * Math.PI) * 260;
    const alt = Math.max(cruise + (rand() - 0.5) * 90, terrainHeight(x, y) + 190);
    rings.push({
      x, y, alt,
      radius: PHYSICS.ringRadiusM,
      index: i,
      heading: Math.atan2(ux, uy),
      taken: false,
      perfect: false,
    });
  }
  return rings;
}

export function buildAllRings() {
  return SORTIES.map((sortie) => buildRings(sortie));
}

// Landmarks the pilot can navigate by: each is drawn in the chase view and
// named on the minimap, so the terrain reads as a place, not a texture.
export function buildLandmarks() {
  const marks = [
    { kind: 'volcano', name: 'Mount Serein', x: -6100, y: 8300 },
    { kind: 'lighthouse', name: 'Tern Light', x: 5850, y: 2750 },
    { kind: 'lighthouse', name: 'Lantern Light', x: 9450, y: -3250 },
    { kind: 'town', name: 'Kite Bay Town', x: 620, y: -520 },
    { kind: 'town', name: 'Ember Port Town', x: -1750, y: 10550 },
    { kind: 'town', name: 'Coral Step Village', x: 3650, y: -6850 },
  ];
  for (let i = 0; i < 14; i++) {
    marks.push({ kind: 'windmill', name: 'Windmill Flats', x: -8600 + (i % 7) * 260, y: -2350 + Math.floor(i / 7) * 420 });
  }
  for (let i = 0; i < 40; i++) {
    const field = AIRFIELDS[i % AIRFIELDS.length];
    const a = hash2(i, 31) * Math.PI * 2;
    const r = 900 + hash2(i, 47) * 1600;
    marks.push({ kind: 'trees', name: '', x: field.x + Math.cos(a) * r, y: field.y + Math.sin(a) * r });
  }
  for (const mark of marks) mark.alt = Math.max(terrainHeight(mark.x, mark.y), 0);
  return marks;
}

export function weatherFor(sortie, elapsedSeconds) {
  const gust = Math.sin(elapsedSeconds * 0.7 + sortie.index) * 0.5 + Math.sin(elapsedSeconds * 1.9) * 0.3;
  return {
    label: sortie.weather,
    windKt: sortie.windKt,
    windFromDeg: sortie.windFrom,
    gustKt: Math.round(sortie.windKt * (0.35 + Math.abs(gust) * 0.4)),
    visibilityKm: sortie.weather.includes('fog') ? 3 : sortie.weather.includes('rain') ? 6 : 18,
    turbulence: sortie.weather.includes('storm') || sortie.weather.includes('squall') ? 0.8
      : sortie.weather.includes('thermal') ? 0.5 : 0.18,
  };
}

export function runwayCorners(field) {
  const fx = Math.sin(field.heading);
  const fy = Math.cos(field.heading);
  const rx = Math.cos(field.heading);
  const ry = -Math.sin(field.heading);
  const halfL = PHYSICS.runwayLengthM / 2;
  const halfW = PHYSICS.runwayWidthM / 2;
  const corner = (along, side) => ({
    x: field.x + fx * along + rx * side,
    y: field.y + fy * along + ry * side,
    alt: field.elev,
  });
  return {
    threshold: corner(-halfL, 0),
    farEnd: corner(halfL, 0),
    corners: [corner(-halfL, -halfW), corner(-halfL, halfW), corner(halfL, halfW), corner(halfL, -halfW)],
    forward: { x: fx, y: fy },
    right: { x: rx, y: ry },
  };
}
