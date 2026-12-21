// Chase-view renderer: sky, island terrain mesh, runways, the 180 rings,
// landmarks and a built-looking aircraft, all projected from one camera
// that sits behind and above the plane and never fights the pilot.

import { AIRFIELDS } from './config.js';
import { clamp, hash2, lerp } from './random.js';
import { runwayCorners, terrainHeight } from './world.js';

export const PALETTES = {
  dawn: { skyTop: [38, 74, 138], skyMid: [112, 164, 214], horizon: [252, 196, 128], sun: [255, 214, 140], fog: [214, 190, 158] },
  day: { skyTop: [36, 96, 176], skyMid: [96, 168, 226], horizon: [196, 228, 246], sun: [255, 246, 200], fog: [188, 216, 236] },
  rain: { skyTop: [44, 58, 78], skyMid: [88, 108, 128], horizon: [168, 182, 190], sun: [210, 218, 224], fog: [150, 166, 176] },
  ash: { skyTop: [62, 52, 66], skyMid: [128, 96, 92], horizon: [232, 150, 96], sun: [255, 150, 80], fog: [196, 140, 110] },
  dusk: { skyTop: [30, 34, 84], skyMid: [104, 78, 138], horizon: [250, 140, 92], sun: [255, 166, 96], fog: [188, 132, 128] },
  night: { skyTop: [8, 14, 38], skyMid: [24, 40, 78], horizon: [72, 92, 130], sun: [230, 238, 255], fog: [52, 68, 96] },
};

function rgb(c, a = 1) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

export function makeProjector(plane, width, height) {
  const fx = Math.sin(plane.heading);
  const fy = Math.cos(plane.heading);
  const rx = Math.cos(plane.heading);
  const ry = -Math.sin(plane.heading);
  const camX = plane.x - fx * 42;
  const camY = plane.y - fy * 42;
  const camAlt = plane.alt + 13;
  const pitch = plane.pitch * 0.55 - 0.055;
  const focal = height * 0.92;
  const cx = width / 2;
  const cy = height * 0.46;
  const rollCos = Math.cos(-plane.roll * 0.55);
  const rollSin = Math.sin(-plane.roll * 0.55);
  return function project(x, y, alt) {
    const dx = x - camX;
    const dy = y - camY;
    const forward = dx * fx + dy * fy;
    const right = dx * rx + dy * ry;
    const up = alt - camAlt;
    const camForward = forward * Math.cos(pitch) + up * Math.sin(pitch);
    const camUp = -forward * Math.sin(pitch) + up * Math.cos(pitch);
    if (camForward < 8) return null;
    let sx = (right / camForward) * focal;
    let sy = -(camUp / camForward) * focal;
    const rotatedX = sx * rollCos - sy * rollSin;
    const rotatedY = sx * rollSin + sy * rollCos;
    return { x: cx + rotatedX, y: cy + rotatedY, dist: camForward, scale: focal / camForward };
  };
}

function terrainColour(x, y, height, palette) {
  let colour;
  if (height < 1.5) colour = height > -8 ? [44, 148, 168] : [22, 92, 140]; // shallows, deep sea
  else if (height < 7) colour = [232, 210, 156]; // beach sand
  else if (height > 950) colour = [238, 240, 244]; // snow cap
  else if (height > 720) colour = [128, 118, 112]; // bare rock
  else if (height > 540) colour = [72, 116, 72]; // high forest
  else {
    // Patchwork fields up the hillsides: the farmland a pilot navigates by.
    const cell = hash2(Math.floor(x / 270), Math.floor(y / 270));
    colour = cell < 0.3 ? [196, 178, 92] : cell < 0.58 ? [104, 168, 84] : cell < 0.82 ? [76, 142, 76] : [146, 184, 96];
  }
  // Ash dusting around Mount Serein.
  const ashDist = Math.hypot(x + 6100, y - 8300);
  if (ashDist < 2600 && height > 40) colour = mix(colour, [96, 84, 82], clamp(1 - ashDist / 2600, 0, 0.75));
  return colour;
}

function drawSky(ctx, width, height, palette, plane, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.72);
  grad.addColorStop(0, rgb(palette.skyTop));
  grad.addColorStop(0.55, rgb(palette.skyMid));
  grad.addColorStop(1, rgb(palette.horizon));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  // Sun low over the archipelago, sliding with heading so turns read instantly.
  const sunX = width * (0.68 - Math.sin(plane.heading) * 0.07);
  const sunY = height * 0.2 + plane.pitch * height * 0.35;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  glow.addColorStop(0, rgb(palette.sun, 0.95));
  glow.addColorStop(0.18, rgb(palette.sun, 0.55));
  glow.addColorStop(1, rgb(palette.sun, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = rgb(palette.sun);
  ctx.beginPath();
  ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
  ctx.fill();
  void time;
}

function drawClouds(ctx, project, plane, palette, time) {
  ctx.save();
  for (let i = 0; i < 26; i++) {
    const cellX = Math.floor(plane.x / 2600) + (i % 6) - 2;
    const cellY = Math.floor(plane.y / 2600) + Math.floor(i / 6) - 1;
    const x = cellX * 2600 + hash2(cellX, cellY) * 1800;
    const y = cellY * 2600 + hash2(cellY, cellX + 9) * 1800;
    const alt = 980 + hash2(cellX + 3, cellY) * 520;
    const p = project(x, y, alt);
    if (!p || p.dist > 15000) continue;
    const w = clamp(340 * p.scale, 8, 420);
    const alpha = clamp(0.5 - p.dist / 30000, 0.08, 0.42);
    ctx.fillStyle = rgb(mix([255, 255, 255], palette.horizon, 0.35), alpha);
    for (let puff = 0; puff < 4; puff++) {
      ctx.beginPath();
      ctx.ellipse(p.x + (puff - 1.5) * w * 0.32, p.y + Math.sin(time * 0.1 + puff) * 2, w * (0.34 - puff * 0.03), w * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawTerrain(ctx, project, plane, palette) {
  const fx = Math.sin(plane.heading);
  const fy = Math.cos(plane.heading);
  const rx = Math.cos(plane.heading);
  const ry = -Math.sin(plane.heading);
  const distances = [70, 110, 160, 230, 330, 470, 660, 920, 1280, 1750, 2400, 3300, 4500, 6100, 8300, 11300, 15500];
  const cols = 33;
  const rows = distances.map((dist) => {
    const row = [];
    for (let c = 0; c < cols; c++) {
      const side = ((c / (cols - 1)) * 2 - 1) * dist * 1.25;
      const x = plane.x + fx * dist + rx * side;
      const y = plane.y + fy * dist + ry * side;
      const h = terrainHeight(x, y);
      row.push({ x, y, h, p: project(x, y, Math.max(h, 0)) });
    }
    return row;
  });
  // Far rows first, so nearer ground paints over the horizon haze.
  for (let r = rows.length - 2; r >= 0; r--) {
    const dist = distances[r];
    const fogT = clamp(dist / 15000, 0, 0.82);
    for (let c = 0; c < cols - 1; c++) {
      const a = rows[r][c];
      const b = rows[r][c + 1];
      const d = rows[r + 1][c + 1];
      const e = rows[r + 1][c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const midH = (a.h + b.h + d.h + e.h) / 4;
      const midX = (a.x + d.x) / 2;
      const midY = (a.y + d.y) / 2;
      let colour = terrainColour(midX, midY, midH, palette);
      // Slope shading: faces tilted toward the sun catch the light.
      const slope = clamp((e.h - a.h) / 260, -0.22, 0.22);
      colour = mix(colour, slope > 0 ? [255, 244, 210] : [18, 30, 44], Math.abs(slope));
      colour = mix(colour, palette.fog, fogT);
      ctx.fillStyle = rgb(colour);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y);
      ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(d.p.x, d.p.y);
      ctx.lineTo(e.p.x, e.p.y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawRunway(ctx, project, field, isDestination, time) {
  const strip = runwayCorners(field);
  const pts = strip.corners.map((c) => project(c.x, c.y, c.alt));
  if (pts.some((p) => !p)) return;
  const centre = project(field.x, field.y, field.elev);
  if (!centre || centre.dist > 9000) return;
  ctx.fillStyle = '#2c3138';
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = isDestination ? 'rgba(255,190,70,0.95)' : 'rgba(240,244,248,0.8)';
  ctx.lineWidth = Math.max(1, centre.scale * 1.4);
  ctx.stroke();
  // Centreline dashes, threshold piano keys, edge lights: a runway that reads as a runway.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  for (let along = -400; along <= 400; along += 90) {
    const a = project(field.x + strip.forward.x * along, field.y + strip.forward.y * along, field.elev + 1);
    const b = project(field.x + strip.forward.x * (along + 42), field.y + strip.forward.y * (along + 42), field.elev + 1);
    if (a && b) {
      ctx.lineWidth = Math.max(1, a.scale * 1.1);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  for (let side = -12; side <= 12; side += 6) {
    const a = project(strip.threshold.x + strip.right.x * side, strip.threshold.y + strip.right.y * side, field.elev + 1);
    const b = project(strip.threshold.x + strip.forward.x * 46 + strip.right.x * side,
      strip.threshold.y + strip.forward.y * 46 + strip.right.y * side, field.elev + 1);
    if (a && b) {
      ctx.lineWidth = Math.max(1, a.scale * 2.2);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  for (let along = -450; along <= 450; along += 75) {
    for (const side of [-19, 19]) {
      const p = project(field.x + strip.forward.x * along + strip.right.x * side,
        field.y + strip.forward.y * along + strip.right.y * side, field.elev + 2);
      if (!p) continue;
      const blink = 0.65 + 0.35 * Math.sin(time * 3 + along * 0.05);
      ctx.fillStyle = `rgba(255,214,110,${blink})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(p.scale * 1.7, 1, 5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Hangars and a lit tower beside the strip.
  const hangar = project(field.x + strip.right.x * 95, field.y + strip.right.y * 95, field.elev);
  if (hangar && hangar.dist < 5200) {
    const w = clamp(hangar.scale * 52, 3, 120);
    const h = w * 0.42;
    ctx.fillStyle = '#8a4a34';
    ctx.fillRect(hangar.x - w / 2, hangar.y - h, w, h);
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.moveTo(hangar.x - w / 2 - 3, hangar.y - h);
    ctx.lineTo(hangar.x, hangar.y - h * 1.5);
    ctx.lineTo(hangar.x + w / 2 + 3, hangar.y - h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a4656';
    ctx.fillRect(hangar.x + w * 0.62, hangar.y - h * 1.9, w * 0.16, h * 1.9);
    ctx.fillStyle = 'rgba(150,230,255,0.95)';
    ctx.fillRect(hangar.x + w * 0.62, hangar.y - h * 1.9, w * 0.16, h * 0.34);
  }
  if (isDestination && centre.dist < 3200) {
    ctx.font = `700 ${clamp(centre.scale * 15, 11, 20)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,18,28,0.72)';
    const label = `${field.code} · ${field.name.toUpperCase()}`;
    const tw = ctx.measureText(label).width + 16;
    ctx.fillRect(centre.x - tw / 2, centre.y - 44, tw, 24);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(label, centre.x, centre.y - 27);
  }
}

function drawLandmarks(ctx, project, landmarks, time) {
  const visible = landmarks
    .map((mark) => ({ mark, p: project(mark.x, mark.y, mark.alt) }))
    .filter((entry) => entry.p && entry.p.dist < 11000)
    .sort((a, b) => b.p.dist - a.p.dist);
  for (const { mark, p } of visible) {
    const s = p.scale;
    if (mark.kind === 'trees') {
      const h = clamp(s * 26, 2, 44);
      ctx.fillStyle = 'rgba(34,92,52,0.92)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h);
      ctx.lineTo(p.x - h * 0.34, p.y);
      ctx.lineTo(p.x + h * 0.34, p.y);
      ctx.closePath(); ctx.fill();
    } else if (mark.kind === 'town') {
      for (let i = 0; i < 9; i++) {
        const bx = p.x + (hash2(i, 7) - 0.5) * clamp(s * 260, 6, 190);
        const bw = clamp(s * (16 + hash2(i, 11) * 20), 2, 34);
        const bh = bw * (0.7 + hash2(i, 13) * 1.1);
        ctx.fillStyle = ['#d8c8a8', '#b87a52', '#9aa4ae', '#e4ddcc'][i % 4];
        ctx.fillRect(bx - bw / 2, p.y - bh, bw, bh);
        ctx.fillStyle = '#7a3f2a';
        ctx.beginPath();
        ctx.moveTo(bx - bw / 2 - 2, p.y - bh);
        ctx.lineTo(bx, p.y - bh - bw * 0.34);
        ctx.lineTo(bx + bw / 2 + 2, p.y - bh);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,214,120,0.95)';
        ctx.fillRect(bx - bw * 0.18, p.y - bh * 0.62, Math.max(1.4, bw * 0.14), Math.max(1.4, bh * 0.16));
      }
    } else if (mark.kind === 'lighthouse') {
      const h = clamp(s * 74, 6, 150);
      const w = h * 0.17;
      for (let band = 0; band < 5; band++) {
        ctx.fillStyle = band % 2 ? '#e8e2d4' : '#c33d2e';
        const y0 = p.y - (h / 5) * (band + 1);
        ctx.fillRect(p.x - w / 2 + band * w * 0.05, y0, w - band * w * 0.1, h / 5);
      }
      const beam = 0.35 + 0.3 * Math.sin(time * 1.4);
      ctx.fillStyle = `rgba(255,240,180,${beam})`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h);
      ctx.lineTo(p.x + h * 1.7, p.y - h - h * 0.22);
      ctx.lineTo(p.x + h * 1.7, p.y - h + h * 0.3);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(p.x, p.y - h, Math.max(2, w * 0.4), 0, Math.PI * 2); ctx.fill();
    } else if (mark.kind === 'windmill') {
      const h = clamp(s * 58, 4, 110);
      ctx.strokeStyle = 'rgba(236,240,244,0.95)';
      ctx.lineWidth = Math.max(1, h * 0.045);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - h); ctx.stroke();
      for (let blade = 0; blade < 3; blade++) {
        const a = time * 1.8 + blade * ((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - h);
        ctx.lineTo(p.x + Math.cos(a) * h * 0.42, p.y - h + Math.sin(a) * h * 0.42);
        ctx.stroke();
      }
    } else if (mark.kind === 'volcano') {
      // Smoke column over Mount Serein: the landmark every pilot steers by.
      for (let puff = 0; puff < 7; puff++) {
        const rise = puff * clamp(s * 90, 4, 66);
        const drift = Math.sin(time * 0.4 + puff) * 8 + puff * 7;
        ctx.fillStyle = `rgba(88,78,80,${0.42 - puff * 0.045})`;
        ctx.beginPath();
        ctx.ellipse(p.x + drift, p.y - rise - clamp(s * 60, 4, 50), clamp(s * (70 + puff * 34), 5, 130), clamp(s * 34, 3, 46), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,110,50,0.9)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - clamp(s * 44, 3, 36), clamp(s * 40, 3, 52), clamp(s * 11, 1.5, 13), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRings(ctx, project, state, time) {
  const rings = state.rings
    .map((ring, i) => ({ ring, i, p: project(ring.x, ring.y, ring.alt) }))
    .filter((entry) => entry.p && entry.p.dist < 12000)
    .sort((a, b) => b.p.dist - a.p.dist);
  for (const { ring, i, p } of rings) {
    const isNext = i === state.nextRing;
    const radiusPx = clamp(ring.radius * p.scale, 3, 340);
    const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
    ctx.save();
    if (ring.taken) {
      ctx.strokeStyle = 'rgba(120,255,170,0.35)';
      ctx.lineWidth = Math.max(1.5, radiusPx * 0.05);
    } else if (isNext) {
      ctx.shadowColor = 'rgba(255,180,60,0.95)';
      ctx.shadowBlur = 26;
      ctx.strokeStyle = '#ffb43c';
      ctx.lineWidth = Math.max(3, radiusPx * 0.11);
    } else {
      ctx.strokeStyle = 'rgba(84,220,255,0.78)';
      ctx.lineWidth = Math.max(2, radiusPx * 0.07);
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, radiusPx * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (!ring.taken) {
      ctx.strokeStyle = isNext ? 'rgba(255,240,200,0.95)' : 'rgba(210,248,255,0.55)';
      ctx.lineWidth = Math.max(1, radiusPx * 0.03);
      ctx.beginPath();
      ctx.arc(p.x, p.y, radiusPx * pulse * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      // Chevrons on the next ring point the way through.
      if (isNext && radiusPx > 26) {
        ctx.fillStyle = '#ffd166';
        for (const side of [-1, 1]) {
          const cxp = p.x + side * radiusPx * 1.14;
          ctx.beginPath();
          ctx.moveTo(cxp - side * 10, p.y - 13);
          ctx.lineTo(cxp + side * 6, p.y);
          ctx.lineTo(cxp - side * 10, p.y + 13);
          ctx.closePath(); ctx.fill();
        }
        ctx.font = '800 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(10,18,28,0.78)';
        const label = `RING ${i + 1} OF ${state.rings.length} · ${Math.max(0, Math.round(p.dist - 42))} m`;
        const tw = ctx.measureText(label).width + 18;
        ctx.fillRect(p.x - tw / 2, p.y - radiusPx - 40, tw, 25);
        ctx.fillStyle = '#ffd166';
        ctx.fillText(label, p.x, p.y - radiusPx - 22);
      }
    }
    ctx.restore();
  }
}

function drawAircraftShadow(ctx, project, plane) {
  const ground = Math.max(terrainHeight(plane.x, plane.y), 0);
  const p = project(plane.x + 60, plane.y + 30, ground);
  if (!p) return;
  const heightAbove = plane.alt - ground;
  const w = clamp(5200 / Math.max(90, heightAbove), 14, 130);
  ctx.fillStyle = `rgba(8,20,30,${clamp(0.4 - heightAbove / 2600, 0.05, 0.36)})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w, w * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
}

// The aircraft itself, seen from behind and above: ember-orange wings,
// lit canopy, spinning prop disc, nav lights and vapour off the wingtips.
export function drawAircraft(ctx, width, height, plane, time) {
  const cx = width / 2;
  const cy = height * 0.685 + plane.pitch * 40;
  const size = Math.min(width, height) * 0.46;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.72);
  // Vapour trails streaming back from both wingtips.
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(side * size * 0.52, size * 0.02, side * size * 0.34, size * 0.52);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side * size * 0.52, size * 0.02);
    ctx.quadraticCurveTo(side * size * 0.46, size * 0.3, side * size * 0.3, size * 0.54);
    ctx.stroke();
  }
  // Main wing with ember tips and aileron lines.
  const wingGrad = ctx.createLinearGradient(-size * 0.55, 0, size * 0.55, 0);
  wingGrad.addColorStop(0, '#e85d04');
  wingGrad.addColorStop(0.16, '#f4f1e8');
  wingGrad.addColorStop(0.5, '#e8e2d2');
  wingGrad.addColorStop(0.84, '#f4f1e8');
  wingGrad.addColorStop(1, '#e85d04');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-size * 0.55, size * 0.1);
  ctx.lineTo(-size * 0.1, -size * 0.07);
  ctx.lineTo(size * 0.1, -size * 0.07);
  ctx.lineTo(size * 0.55, size * 0.1);
  ctx.lineTo(size * 0.5, size * 0.17);
  ctx.lineTo(-size * 0.5, size * 0.17);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,52,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(40,44,52,0.35)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * size * 0.2, size * 0.135);
    ctx.lineTo(side * size * 0.48, size * 0.145);
    ctx.stroke();
  }
  // Fuselage, nose up-screen, tail toward the camera.
  const bodyGrad = ctx.createLinearGradient(-size * 0.09, 0, size * 0.09, 0);
  bodyGrad.addColorStop(0, '#b9b2a0');
  bodyGrad.addColorStop(0.5, '#fbf7ea');
  bodyGrad.addColorStop(1, '#a89f8c');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.34);
  ctx.quadraticCurveTo(size * 0.085, -size * 0.2, size * 0.075, size * 0.05);
  ctx.quadraticCurveTo(size * 0.06, size * 0.24, size * 0.035, size * 0.34);
  ctx.lineTo(-size * 0.035, size * 0.34);
  ctx.quadraticCurveTo(-size * 0.06, size * 0.24, -size * 0.075, size * 0.05);
  ctx.quadraticCurveTo(-size * 0.085, -size * 0.2, 0, -size * 0.34);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,52,0.5)';
  ctx.stroke();
  // Ember cheatline and registration.
  ctx.fillStyle = '#e85d04';
  ctx.fillRect(-size * 0.012, -size * 0.3, size * 0.024, size * 0.58);
  ctx.font = `800 ${Math.round(size * 0.045)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#26303c';
  ctx.fillText('EMBER-1', 0, size * 0.26);
  // Lit canopy with the pilot's helmet inside.
  const canopy = ctx.createLinearGradient(0, -size * 0.24, 0, size * 0.02);
  canopy.addColorStop(0, '#bfe9ff');
  canopy.addColorStop(0.55, '#3d7ea6');
  canopy.addColorStop(1, '#17384e');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.11, size * 0.052, size * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.arc(0, -size * 0.06, size * 0.03, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-size * 0.02, -size * 0.17, size * 0.014, size * 0.05, 0.4, 0, Math.PI * 2);
  ctx.fill();
  // Propeller disc at the nose.
  ctx.fillStyle = 'rgba(30,36,44,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.35, size * 0.17, size * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,36,44,0.65)';
  ctx.lineWidth = 4;
  for (let blade = 0; blade < 2; blade++) {
    const a = plane.propAngle + blade * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -size * 0.16, -size * 0.35 + Math.sin(a) * size * 0.03);
    ctx.lineTo(Math.cos(a) * size * 0.16, -size * 0.35 - Math.sin(a) * size * 0.03);
    ctx.stroke();
  }
  ctx.fillStyle = '#e85d04';
  ctx.beginPath();
  ctx.arc(0, -size * 0.35, size * 0.028, 0, Math.PI * 2);
  ctx.fill();
  // Tailplane and fin.
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath();
  ctx.moveTo(-size * 0.21, size * 0.36);
  ctx.lineTo(-size * 0.04, size * 0.3);
  ctx.lineTo(size * 0.04, size * 0.3);
  ctx.lineTo(size * 0.21, size * 0.36);
  ctx.lineTo(size * 0.18, size * 0.41);
  ctx.lineTo(-size * 0.18, size * 0.41);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,52,0.5)';
  ctx.stroke();
  ctx.fillStyle = '#e85d04';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.18);
  ctx.lineTo(size * 0.035, size * 0.38);
  ctx.lineTo(-size * 0.035, size * 0.38);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff7e0';
  ctx.font = `900 ${Math.round(size * 0.05)}px system-ui, sans-serif`;
  ctx.fillText('E', 0, size * 0.35);
  // Landing gear legs when down, nav lights always lit.
  if (plane.gearDown) {
    ctx.strokeStyle = '#2c3138';
    ctx.lineWidth = 5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * size * 0.16, size * 0.14);
      ctx.lineTo(side * size * 0.19, size * 0.3);
      ctx.stroke();
      ctx.fillStyle = '#161a20';
      ctx.beginPath();
      ctx.ellipse(side * size * 0.19, size * 0.32, size * 0.028, size * 0.045, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const strobe = Math.sin(time * 7) > 0.86 ? 1 : 0.35;
  ctx.fillStyle = `rgba(255,60,60,${0.55 + strobe * 0.45})`;
  ctx.beginPath(); ctx.arc(-size * 0.545, size * 0.12, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(60,255,130,${0.55 + strobe * 0.45})`;
  ctx.beginPath(); ctx.arc(size * 0.545, size * 0.12, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255,255,255,${strobe})`;
  ctx.beginPath(); ctx.arc(0, size * 0.4, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawWeather(ctx, width, height, weatherLabel, time) {
  if (weatherLabel.includes('rain') || weatherLabel.includes('squall')) {
    ctx.strokeStyle = 'rgba(200,226,245,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = ((hash2(i, 3) * width + time * 260) % (width + 80)) - 40;
      const y = (hash2(i, 5) * height + time * 720) % height;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 22);
    }
    ctx.stroke();
  }
  if (weatherLabel.includes('ash')) {
    ctx.fillStyle = 'rgba(70,60,58,0.5)';
    for (let i = 0; i < 90; i++) {
      const x = (hash2(i, 8) * width + time * 40) % width;
      const y = (hash2(i, 9) * height + time * 55) % height;
      ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function drawScene(ctx, width, height, view) {
  const palette = PALETTES[view.mood] ?? PALETTES.dawn;
  const project = makeProjector(view.plane, width, height);
  drawSky(ctx, width, height, palette, view.plane, view.time);
  // Ground base below the horizon: near terrain behind the camera is not in
  // the mesh, and the lower frame must read as land/sea, never as sky.
  const below = terrainColour(view.plane.x, view.plane.y, terrainHeight(view.plane.x, view.plane.y), palette);
  const groundGrad = ctx.createLinearGradient(0, height * 0.42, 0, height);
  groundGrad.addColorStop(0, rgb(mix(below, palette.fog, 0.72)));
  groundGrad.addColorStop(1, rgb(mix(below, [10, 24, 20], 0.25)));
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, height * 0.42, width, height * 0.58);
  drawClouds(ctx, project, view.plane, palette, view.time);
  drawTerrain(ctx, project, view.plane, palette);
  for (const field of AIRFIELDS) {
    drawRunway(ctx, project, field, field.code === view.state.sortie.to.code, view.time);
  }
  drawLandmarks(ctx, project, view.landmarks, view.time);
  drawRings(ctx, project, view.state, view.time);
  drawAircraftShadow(ctx, project, view.plane);
  drawAircraft(ctx, width, height, view.plane, view.time);
  drawWeather(ctx, width, height, view.weather.label, view.time);
  return project;
}
