// Ember Skyward — entry point: canvas, game modes (title, flying, debrief),
// the sortie loop, ring threading, landings and the tower's memory.

import { SORTIES } from './config.js';
import { bearingTo, distanceTo, landingGrade, makeAircraft, ringResult, stepAircraft } from './aircraft.js';
import { makeAudio } from './audio.js';
import { drawDebriefOverlay, drawHud, drawPauseOverlay, drawTitleOverlay } from './hud.js';
import { makeInput, readControls } from './input.js';
import { completeSortie, makeCampaign, makeSortieState, radioCall, scoreRing } from './missions.js';
import { drawScene } from './render.js';
import { stagedShot } from './shots.js';
import { buildLandmarks, buildRings, weatherFor } from './world.js';
import { headingDegrees } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = makeInput(canvas);
const audio = makeAudio();
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

let width = 1280;
let height = 720;
function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
}
window.addEventListener('resize', resize);
resize();

const landmarks = buildLandmarks();
let campaign = makeCampaign();
let view = null;
let paused = false;
let messageUntil = 0;
let lastStallBeep = 0;

function moodForSortie(sortie) {
  return ['dawn', 'rain', 'ash', 'dusk'][sortie.chapter];
}

function startSortie(index) {
  const sortie = SORTIES[index];
  const rings = buildRings(sortie);
  const state = makeSortieState(sortie, rings);
  const plane = makeAircraft(sortie);
  radioCall(state, campaign, sortie.from.tower,
    `Ember-1, ${sortie.from.name} tower. ${sortie.verb}. Wind ${sortie.windKt} kt from ${sortie.windFrom}°.`);
  if (campaign.deeds.length > 3) {
    radioCall(state, campaign, sortie.to.tower,
      `${sortie.to.name} tower. We remember ${campaign.deeds.length} of your deeds, Ember-1.`);
  }
  view = {
    mode: 'flying',
    mood: moodForSortie(sortie),
    plane,
    state,
    campaign,
    landmarks,
    weather: weatherFor(sortie, 0),
    message: `SORTIE ${index + 1} — ${sortie.name.toUpperCase()}`,
    nextLabel: '',
    debrief: null,
    nextSortie: sortie,
    time: 0,
  };
  messageUntil = performance.now() + 2600;
  statusLine.textContent = `Sortie ${index + 1}: ${sortie.name}. Thread ${sortie.rings} rings and land at ${sortie.to.name}.`;
}

function titleView() {
  const sortie = SORTIES[0];
  const rings = buildRings(sortie);
  const state = makeSortieState(sortie, rings);
  const plane = makeAircraft(sortie);
  plane.alt = sortie.from.elev + 520;
  plane.speedKt = 132;
  radioCall(state, campaign, 'Mara', 'Ember-1, Kite Bay tower. The archipelago is awake. 180 rings wait.');
  view = {
    mode: 'title', mood: 'dawn', plane, state, campaign, landmarks,
    weather: weatherFor(sortie, 0), message: null, nextLabel: 'SORTIE 1 — FIRST LIGHT MAIL',
    debrief: null, nextSortie: sortie, time: 0,
  };
}

function updateNextLabel() {
  const { state, plane } = view;
  if (state.nextRing < state.rings.length) {
    const ring = state.rings[state.nextRing];
    const dist = Math.round(distanceTo(plane, ring));
    const bearing = headingDegrees(bearingTo(plane, ring));
    view.nextLabel = `RING ${state.nextRing + 1} OF ${state.rings.length} · ${dist} M · BRG ${String(bearing).padStart(3, '0')}°`;
  } else {
    const dist = (distanceTo(plane, state.sortie.to) / 1000).toFixed(1);
    view.nextLabel = `LAND AT ${state.sortie.to.name.toUpperCase()} (${state.sortie.to.code}) · ${dist} KM`;
  }
}

function finishSortie(grade) {
  const { state, plane } = view;
  const debrief = completeSortie(campaign, state, grade, plane.fuelL, plane.damage);
  view.debrief = debrief;
  view.nextSortie = SORTIES[Math.min(campaign.sortieIndex, SORTIES.length - 1)];
  view.mode = 'debrief';
  radioCall(state, campaign, state.sortie.to.tower,
    `Wheels down at ${state.sortie.to.name}. Deed ${campaign.deeds.length + 1} written in the tower book.`);
  statusLine.textContent = `Sortie complete. ${grade}. Score ${campaign.score}.`;
}

function updateFlying(controls, dt, now) {
  const { state, plane } = view;
  state.elapsed += dt;
  view.weather = weatherFor(state.sortie, state.elapsed);
  const event = stepAircraft(plane, controls, view.weather, dt);
  audio.update(plane.throttle, plane.speedKt);
  if (plane.stalled && now - lastStallBeep > 900) {
    audio.stall();
    lastStallBeep = now;
  }

  // Thread the next ring: centre hits are perfect and the tower says so.
  if (state.nextRing < state.rings.length) {
    const ring = state.rings[state.nextRing];
    const result = ringResult(plane, ring);
    if (result.through) {
      ring.taken = true;
      ring.perfect = result.perfect;
      const points = scoreRing(campaign, state, result, plane.speedKt);
      state.nextRing += 1;
      audio.ring(result.perfect);
      view.message = result.perfect ? `PERFECT RING +${points}` : `RING ${state.nextRing} OF ${state.rings.length} +${points}`;
      messageUntil = now + 1900;
      if (state.nextRing === state.rings.length) {
        state.objectives[1].done = true;
        state.objectives[2].done = true;
        radioCall(state, campaign, state.sortie.to.tower,
          `All rings threaded, Ember-1. ${state.sortie.to.name} is yours to land on.`);
        audio.radio();
      } else if (result.perfect) {
        radioCall(state, campaign, state.sortie.from.tower,
          `Dead centre at ${Math.round(plane.speedKt)} kt. That one goes in the book.`);
      }
      statusLine.textContent = view.message;
    }
  }

  if (event === 'touchdown' || event === 'hard-landing') {
    audio.thud();
    const nearDestination = distanceTo(plane, state.sortie.to) < 850;
    const ringsDone = state.nextRing >= state.rings.length;
    if (nearDestination && ringsDone) {
      finishSortie(landingGrade(plane, state.sortie.to));
    } else if (nearDestination) {
      radioCall(state, campaign, state.sortie.to.tower, 'Down early, Ember-1 — the rings still wait. Take off and finish it.');
      view.message = 'RINGS FIRST — TAKE OFF AGAIN';
      messageUntil = now + 2400;
    } else {
      radioCall(state, campaign, state.sortie.from.tower, 'That is not the strip, Ember-1. The tower saw that too.');
      view.message = 'NOT THE DESTINATION STRIP';
      messageUntil = now + 2400;
    }
  }
  if (event === 'crashed' || plane.damage >= 100) {
    audio.thud();
    view.debrief = { grade: 'CRASHED — THE TOWER SAW IT ALL', reward: 0, timeBonus: 0, fuelBonus: 0, damagePenalty: 600 };
    view.nextSortie = state.sortie;
    view.mode = 'crashed';
    statusLine.textContent = 'Crashed. Press Enter to refly the sortie.';
  }
  updateNextLabel();
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const controls = readControls(input);
  if (input.anyKey) audio.unlock();
  if (controls.mute) audio.toggleMute();
  if (controls.pause && view.mode === 'flying') paused = !paused;

  if (!shotName) {
    if (view.mode === 'title') {
      // Gentle autopilot behind the title: the game is already flying.
      view.time += dt;
      view.plane.roll = Math.sin(view.time * 0.35) * 0.32;
      view.plane.heading += Math.sin(view.time * 0.35) * dt * 0.05;
      view.plane.propAngle += dt * 34;
      const speedMs = view.plane.speedKt * 0.514;
      view.plane.x += Math.sin(view.plane.heading) * speedMs * dt;
      view.plane.y += Math.cos(view.plane.heading) * speedMs * dt;
      if (controls.confirm || input.mouseHeld) {
        campaign = makeCampaign();
        startSortie(0);
      }
    } else if (view.mode === 'flying' && !paused) {
      view.time += dt;
      updateFlying(controls, dt, now);
      if (controls.restart) startSortie(view.state.sortie.index);
    } else if (view.mode === 'debrief') {
      view.time += dt;
      view.plane.propAngle += dt * 8;
      if (controls.confirm || controls.nextSortie) {
        if (campaign.finished) {
          campaign = makeCampaign();
          titleView();
        } else {
          startSortie(campaign.sortieIndex);
        }
      }
      if (controls.restart) startSortie(view.state.sortie.index);
    } else if (view.mode === 'crashed') {
      view.time += dt;
      if (controls.confirm || controls.restart) startSortie(view.state.sortie.index);
    }
  } else {
    view.time = 12.5; // frozen golden moment for the staged screenshots
  }

  if (view.message && now > messageUntil && !shotName) view.message = null;
  drawScene(ctx, width, height, view);
  drawHud(ctx, width, height, view);
  if (view.mode === 'title') drawTitleOverlay(ctx, width, height, view);
  if (view.mode === 'debrief' || view.mode === 'crashed') drawDebriefOverlay(ctx, width, height, view);
  if (paused) drawPauseOverlay(ctx, width, height);
  if (shotName) window.__shotReady = true;
  requestAnimationFrame(frame);
}

if (shotName) {
  view = stagedShot(shotName);
  view.time = 12.5;
} else {
  titleView();
}
requestAnimationFrame(frame);
