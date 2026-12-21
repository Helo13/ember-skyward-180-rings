// The lit cockpit: altitude, speed and heading big enough to read at a
// glance, plus the mission checklist, minimap, radio log of remembered
// deeds, fuel/damage/throttle and the scope footer on every frame.

import { AIRFIELDS, GAME_TAGLINE, GAME_TITLE, PHYSICS, SCOPE_FOOTER, TOTAL_AIRFIELDS, TOTAL_RINGS, TOTAL_SORTIES } from './config.js';
import { clamp, compassPoint, headingDegrees } from './random.js';
import { terrainHeight } from './world.js';
import { chapterOf } from './missions.js';

const INK = '#eef6ff';
const DIM = '#9fc3dd';
const AMBER = '#ffb43c';
const CYAN = '#54dcff';
const GREEN = '#6dff9e';
const RED = '#ff6b5e';

function panel(ctx, x, y, w, h, accent = AMBER) {
  ctx.fillStyle = 'rgba(7,15,25,0.80)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillRect(x, y, w, 3);
}

function text(ctx, value, x, y, size = 14, colour = INK, weight = 600, align = 'left') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y);
}

function bar(ctx, x, y, w, fraction, colour, label, value) {
  text(ctx, label, x, y - 4, 11, DIM, 700);
  text(ctx, value, x + w, y - 4, 11, INK, 800, 'right');
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 9, 4); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x, y, w * clamp(fraction, 0, 1), 9, 4); ctx.fill();
}

function drawCompassTape(ctx, width, plane) {
  const w = 430;
  const x = width / 2 - w / 2;
  const y = 10;
  panel(ctx, x, y, w, 46, CYAN);
  const heading = headingDegrees(plane.heading);
  for (let raw = Math.ceil((heading - 60) / 10) * 10; raw <= heading + 60; raw += 10) {
    const deg = ((raw % 360) + 360) % 360;
    const tx = width / 2 + (raw - heading) * 3.4;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, y + 30);
    ctx.lineTo(tx, y + (major ? 18 : 24));
    ctx.stroke();
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10);
      text(ctx, label, tx, y + 15, 12, deg === 0 ? AMBER : INK, 800, 'center');
    }
  }
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, y + 46);
  ctx.lineTo(width / 2 + 8, y + 46);
  ctx.lineTo(width / 2, y + 34);
  ctx.closePath(); ctx.fill();
  text(ctx, `HDG ${String(heading).padStart(3, '0')}° ${compassPoint(heading)}`, width / 2, y + 68, 15, AMBER, 900, 'center');
}

function drawTopBar(ctx, width, view) {
  const { state, campaign, weather } = view;
  const sortie = state.sortie;
  panel(ctx, 12, 10, 356, 64, AMBER);
  text(ctx, GAME_TITLE, 26, 38, 25, '#ffffff', 900);
  text(ctx, `${chapterOf(sortie).name}`, 26, 60, 12.5, AMBER, 700);
  panel(ctx, width - 368, 10, 356, 64, CYAN);
  text(ctx, `SCORE ${campaign.score.toLocaleString('en-US')}   ·   ${campaign.coins} EMBER COINS`, width - 26, 36, 16, INK, 900, 'right');
  text(ctx, `${weather.label.toUpperCase()} · WIND ${weather.windKt} KT FROM ${weather.windFromDeg}° · VIS ${weather.visibilityKm} KM`,
    width - 26, 59, 12, CYAN, 700, 'right');
  drawCompassTape(ctx, width, view.plane);
}

function drawMissionPanel(ctx, view) {
  const { state, campaign } = view;
  const sortie = state.sortie;
  const x = 12;
  const y = 86;
  const w = 322;
  panel(ctx, x, y, w, 252, AMBER);
  text(ctx, `SORTIE ${sortie.index + 1} OF ${TOTAL_SORTIES} — ${sortie.kind}`, x + 14, y + 28, 14, AMBER, 900);
  text(ctx, sortie.name, x + 14, y + 52, 19, '#ffffff', 900);
  text(ctx, `${sortie.from.name} → ${sortie.to.name} · reward ${sortie.reward} coins`, x + 14, y + 73, 12.5, DIM, 600);
  text(ctx, sortie.verb, x + 14, y + 92, 12.5, INK, 600);
  let oy = y + 120;
  for (const objective of state.objectives) {
    text(ctx, objective.done ? '☑' : '☐', x + 14, oy, 15, objective.done ? GREEN : AMBER, 900);
    text(ctx, objective.label, x + 38, oy, 12.5, objective.done ? GREEN : INK, 650);
    oy += 24;
  }
  const elapsed = Math.floor(state.elapsed);
  text(ctx, `RINGS ${campaign.ringsTakenTotal}/${TOTAL_RINGS} · PERFECT ${campaign.perfectTotal} · ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')} / PAR ${Math.floor(sortie.parSeconds / 60)}:${String(sortie.parSeconds % 60).padStart(2, '0')}`,
    x + 14, y + 240, 12.5, CYAN, 800);
}

function drawMinimap(ctx, width, view) {
  const w = 322;
  const x = width - w - 12;
  const y = 86;
  const h = 252;
  panel(ctx, x, y, w, h, CYAN);
  text(ctx, `ARCHIPELAGO — ${TOTAL_AIRFIELDS} AIRFIELDS`, x + 14, y + 26, 13, CYAN, 900);
  const mapX = x + 14;
  const mapY = y + 36;
  const mapW = w - 28;
  const mapH = 168;
  const worldToMap = (wx, wy) => [
    mapX + ((wx + 16500) / 33000) * mapW,
    mapY + mapH - ((wy + 13500) / 36000) * mapH,
  ];
  // Landmass sampled from the same terrain the pilot flies over, cached once
  // on an offscreen canvas so the frame loop never re-samples the island.
  if (!drawMinimap.landmass) {
    const cache = document.createElement('canvas');
    cache.width = mapW;
    cache.height = mapH;
    const cctx = cache.getContext('2d');
    const cells = 44;
    for (let i = 0; i < cells; i++) {
      for (let j = 0; j < 30; j++) {
        const wx = -16500 + (i / cells) * 33000;
        const wy = -13500 + (j / 30) * 36000;
        const height = terrainHeight(wx, wy);
        cctx.fillStyle = height < 1.5 ? '#14507e' : height > 560 ? '#8d857c' : height > 260 ? '#3f7a4a' : '#69a854';
        cctx.fillRect((i / cells) * mapW, mapH - ((j + 1) / 30) * mapH, mapW / cells + 1, mapH / 30 + 1);
      }
    }
    drawMinimap.landmass = cache;
  }
  ctx.drawImage(drawMinimap.landmass, mapX, mapY);
  ctx.strokeStyle = 'rgba(84,220,255,0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  view.state.rings.forEach((ring, i) => {
    const [rx, ry] = worldToMap(ring.x, ring.y);
    if (i === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
  });
  ctx.stroke();
  for (const ring of view.state.rings) {
    const [rx, ry] = worldToMap(ring.x, ring.y);
    ctx.fillStyle = ring.taken ? GREEN : AMBER;
    ctx.beginPath(); ctx.arc(rx, ry, 3, 0, Math.PI * 2); ctx.fill();
  }
  for (const field of AIRFIELDS) {
    const [fx, fy] = worldToMap(field.x, field.y);
    const isDest = field.code === view.state.sortie.to.code;
    ctx.fillStyle = isDest ? AMBER : '#ffffff';
    ctx.beginPath(); ctx.arc(fx, fy, isDest ? 4.5 : 2.6, 0, Math.PI * 2); ctx.fill();
    if (isDest || field.code === view.state.sortie.from.code) {
      text(ctx, field.code, fx + 7, fy + 4, 10, isDest ? AMBER : INK, 800);
    }
  }
  const [px, py] = worldToMap(view.plane.x, view.plane.y);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(view.plane.heading);
  ctx.fillStyle = '#ff7847';
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, `NEXT: ${view.nextLabel}`, x + 14, y + 228, 12.5, AMBER, 800);
}

function drawRadioLog(ctx, width, height, view) {
  const w = 322;
  const x = width - w - 12;
  const y = height - 292;
  panel(ctx, x, y, w, 168, GREEN);
  text(ctx, `TOWER REMEMBERS ${view.campaign.deeds.length} DEEDS`, x + 14, y + 26, 13.5, GREEN, 900);
  let ly = y + 48;
  for (const call of view.state.radio.slice(-3)) {
    // Speaker inline, call wrapped to two lines: three deeds always fit.
    const words = `${call.speaker.toUpperCase()}: ${call.text}`.split(' ');
    const lines = [''];
    for (const word of words) {
      if ((lines[lines.length - 1] + word).length > 46 && lines.length < 2) lines.push('');
      lines[lines.length - 1] += `${word} `;
    }
    lines.forEach((line, i) => text(ctx, line.trim(), x + 14, ly + i * 15, 11.5, i === 0 ? '#ffe1ae' : INK, 650));
    ly += lines.length * 15 + 9;
    if (ly > y + 156) break;
  }
}

function drawGauge(ctx, cx, cy, radius, fraction, label, value, unit, colour) {
  ctx.fillStyle = 'rgba(10,20,32,0.92)';
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i % 5 === 0 ? INK : DIM;
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * radius * 0.8, cy + Math.sin(a) * radius * 0.8);
    ctx.lineTo(cx + Math.cos(a) * radius * 0.93, cy + Math.sin(a) * radius * 0.93);
    ctx.stroke();
  }
  const needle = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needle) * radius * 0.74, cy + Math.sin(needle) * radius * 0.74);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  text(ctx, value, cx, cy + radius * 0.52, 17, '#ffffff', 900, 'center');
  text(ctx, `${label} ${unit}`, cx, cy + radius + 15, 10.5, DIM, 800, 'center');
}

function drawInstruments(ctx, width, height, view) {
  const plane = view.plane;
  const w = 600;
  const x = width / 2 - w / 2;
  const y = height - 136;
  panel(ctx, x, y, w, 106, AMBER);
  const altFt = Math.round(plane.alt * 3.281);
  drawGauge(ctx, x + 76, y + 44, 37, plane.speedKt / 240, 'SPEED', String(Math.round(plane.speedKt)), 'KT', CYAN);
  drawGauge(ctx, x + 196, y + 44, 37, plane.alt / 3200, 'ALTITUDE', altFt.toLocaleString('en-US'), 'FT', AMBER);
  // Artificial horizon: the instrument that tells the truth in cloud.
  const hx = x + 316;
  const hy = y + 44;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, 37, 0, Math.PI * 2); ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-plane.roll);
  const pitchOffset = clamp(plane.pitch * 90, -34, 34);
  ctx.fillStyle = '#2f7fc4';
  ctx.fillRect(-46, -46 + pitchOffset, 92, 46);
  ctx.fillStyle = '#8a5a34';
  ctx.fillRect(-46, pitchOffset, 92, 46);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-46, pitchOffset); ctx.lineTo(46, pitchOffset); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(hx, hy, 37, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(hx - 24, hy); ctx.lineTo(hx - 7, hy); ctx.lineTo(hx, hy + 6); ctx.lineTo(hx + 7, hy); ctx.lineTo(hx + 24, hy);
  ctx.stroke();
  text(ctx, `VSI ${plane.verticalSpeed >= 0 ? '+' : ''}${Math.round(plane.verticalSpeed * 197)} FPM`, hx, hy + 52, 10.5, DIM, 800, 'center');
  const bx = x + 386;
  bar(ctx, bx, y + 22, 188, plane.throttle, AMBER, 'THROTTLE', `${Math.round(plane.throttle * 100)}%`);
  bar(ctx, bx, y + 46, 188, plane.fuelL / PHYSICS.fuelCapacityL, plane.fuelL < 45 ? RED : GREEN, 'FUEL', `${Math.round(plane.fuelL)} L`);
  bar(ctx, bx, y + 70, 188, 1 - plane.damage / 100, plane.damage > 55 ? RED : CYAN, 'AIRFRAME', `${100 - Math.round(plane.damage)}%`);
  // Gear / flaps / stall annunciators, lit like a real panel.
  const lights = [
    ['GEAR', plane.gearDown ? GREEN : DIM, plane.gearDown ? 'DN' : 'UP'],
    ['FLAP', plane.flaps ? AMBER : DIM, String(plane.flaps)],
    ['STALL', plane.stalled ? RED : DIM, plane.stalled ? '!' : '—'],
    ['G', plane.gForce > 2.4 ? RED : CYAN, plane.gForce.toFixed(1)],
  ];
  lights.forEach(([label, colour, value], i) => {
    text(ctx, `${label} ${value}`, bx + i * 50, y + 98, 10, colour, 900);
  });
}

function drawControlsHint(ctx, height) {
  const x = 12;
  const y = height - 292;
  panel(ctx, x, y, 322, 168, CYAN);
  text(ctx, 'FLY EMBER-1', x + 14, y + 26, 13.5, CYAN, 900);
  const lines = [
    'LEFT/RIGHT or A/D — bank and turn',
    'UP/DOWN — climb / descend (speed = altitude)',
    'W / S or Shift/Ctrl — throttle',
    'Hold mouse — steer toward cursor',
    'G gear · F flaps · P pause · M mute · R refly',
    'Thread gold rings, then land on the strip.',
    'Slow + steep = stall. Fuel is a decision.',
  ];
  lines.forEach((line, i) => text(ctx, line, x + 14, y + 50 + i * 17, 12, i > 4 ? AMBER : INK, 600));
}

function drawReticle(ctx, width, height, view) {
  const cx = width / 2;
  const cy = height * 0.46;
  ctx.strokeStyle = 'rgba(255,214,120,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 21, cy);
  ctx.moveTo(cx + 21, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 30); ctx.lineTo(cx, cy - 21);
  ctx.stroke();
  if (view.plane.stalled) {
    text(ctx, '⚠ STALL — NOSE DOWN, ADD POWER', cx, cy - 52, 19, RED, 900, 'center');
  }
  if (view.message) {
    ctx.font = '900 27px system-ui, sans-serif';
    const tw = ctx.measureText(view.message).width + 42;
    ctx.fillStyle = 'rgba(7,15,25,0.82)';
    ctx.beginPath(); ctx.roundRect(cx - tw / 2, height * 0.3, tw, 46, 10); ctx.fill();
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, view.message, cx, height * 0.3 + 32, 27, '#ffd166', 900, 'center');
  }
}

function drawFooter(ctx, width, height) {
  ctx.fillStyle = 'rgba(5,10,17,0.92)';
  ctx.fillRect(0, height - 26, width, 26);
  ctx.fillStyle = AMBER;
  ctx.fillRect(0, height - 26, width, 2);
  text(ctx, SCOPE_FOOTER, width / 2, height - 8, 13.5, '#ffd9a0', 800, 'center');
}

export function drawHud(ctx, width, height, view) {
  drawTopBar(ctx, width, view);
  drawMissionPanel(ctx, view);
  drawMinimap(ctx, width, view);
  drawControlsHint(ctx, height);
  drawRadioLog(ctx, width, height, view);
  drawInstruments(ctx, width, height, view);
  drawReticle(ctx, width, height, view);
  drawFooter(ctx, width, height);
}

export function drawTitleOverlay(ctx, width, height, view) {
  ctx.fillStyle = 'rgba(5,12,22,0.42)';
  ctx.fillRect(0, 0, width, height);
  const w = 680;
  const x = width / 2 - w / 2;
  const y = height * 0.16;
  panel(ctx, x, y, w, 330, AMBER);
  text(ctx, GAME_TITLE, width / 2, y + 72, 58, '#ffffff', 900, 'center');
  text(ctx, GAME_TAGLINE, width / 2, y + 104, 16, AMBER, 800, 'center');
  const lines = [
    'Fly the mail, the medicine and the storm reports across one archipelago.',
    '24 sorties in 4 chapters · 180 rings · 12 airfields · 6 endings.',
    'Every ring, landing and deed is remembered by the tower — and read back.',
    '',
    '←→↑↓ / WASD + mouse to fly · W/S throttle · G gear · F flaps',
    'Thread the gold ring. Mind the fuel. Grease the landing.',
  ];
  lines.forEach((line, i) => text(ctx, line, width / 2, y + 146 + i * 26, 15.5, INK, 600, 'center'));
  const pulse = 0.72 + Math.sin(view.time * 3.4) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  PRESS ENTER OR CLICK TO FLY SORTIE 1', width / 2, y + 302, 20, GREEN, 900, 'center');
  ctx.globalAlpha = 1;
}

export function drawDebriefOverlay(ctx, width, height, view) {
  const { campaign, state, debrief } = view;
  const w = 620;
  const x = width / 2 - w / 2;
  const y = height * 0.13;
  panel(ctx, x, y, w, 408, GREEN);
  text(ctx, campaign.finished ? 'CAMPAIGN COMPLETE' : `SORTIE ${state.sortie.index + 1} COMPLETE`, width / 2, y + 44, 30, '#ffffff', 900, 'center');
  text(ctx, debrief.grade, width / 2, y + 74, 16, AMBER, 900, 'center');
  const rows = [
    [`Rings threaded`, `${state.ringsTaken} of ${state.sortie.rings} (${state.perfect} perfect)`],
    [`Campaign rings`, `${campaign.ringsTakenTotal} of ${TOTAL_RINGS}`],
    [`Sortie reward`, `${debrief.reward} coins`],
    [`Time bonus / fuel bonus`, `+${debrief.timeBonus} / +${debrief.fuelBonus}`],
    [`Damage penalty`, `-${debrief.damagePenalty}`],
    [`Score`, campaign.score.toLocaleString('en-US')],
    [`Deeds the tower remembers`, String(campaign.deeds.length)],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, x + 44, y + 116 + i * 27, 15, DIM, 650);
    text(ctx, value, x + w - 44, y + 116 + i * 27, 15, INK, 850, 'right');
  });
  if (campaign.finished && campaign.ending) {
    text(ctx, `ENDING: ${campaign.ending}`, width / 2, y + 336, 17, GREEN, 900, 'center');
  } else {
    const next = view.nextSortie;
    text(ctx, `NEXT: SORTIE ${next.index + 2} — ${next.name.toUpperCase()}`, width / 2, y + 336, 16, CYAN, 900, 'center');
  }
  text(ctx, campaign.finished ? 'PRESS ENTER TO FLY THE CAMPAIGN AGAIN' : 'PRESS ENTER FOR THE NEXT SORTIE · R TO REFLY',
    width / 2, y + 378, 15, AMBER, 900, 'center');
}

export function drawPauseOverlay(ctx, width, height) {
  ctx.fillStyle = 'rgba(5,12,22,0.55)';
  ctx.fillRect(0, 0, width, height);
  text(ctx, 'PAUSED — THE ARCHIPELAGO WAITS', width / 2, height / 2, 34, '#ffffff', 900, 'center');
  text(ctx, 'P to resume · M mute · R restart sortie', width / 2, height / 2 + 40, 16, AMBER, 700, 'center');
}
