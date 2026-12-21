// The aircraft: throttle-and-turn discipline. Speed is bought with pitch,
// turns are bought with bank, fuel and damage turn a sortie into decisions.

import { PHYSICS } from './config.js';
import { clamp, wrapAngle } from './random.js';
import { terrainHeight } from './world.js';

export function makeAircraft(sortie) {
  const from = sortie.from;
  return {
    x: from.x - Math.sin(from.heading) * 1400,
    y: from.y - Math.cos(from.heading) * 1400,
    alt: from.elev + 320,
    heading: from.heading,
    pitch: 0.04,
    roll: 0,
    speedKt: 118,
    throttle: 0.72,
    verticalSpeed: 2.4,
    fuelL: PHYSICS.fuelCapacityL * 0.86,
    damage: 0,
    gearDown: false,
    flaps: 0,
    onGround: false,
    stalled: false,
    gForce: 1,
    propAngle: 0,
  };
}

export function stepAircraft(plane, controls, weather, dt) {
  // Throttle answers slowly; the engine spools, it does not teleport.
  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  if (controls.toggleGear) plane.gearDown = !plane.gearDown;
  if (controls.cycleFlaps) plane.flaps = (plane.flaps + 1) % 3;

  // Bank turns the aircraft; pitch trades speed for altitude.
  const targetRoll = clamp(controls.rollInput, -1, 1) * 0.95;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 3.2);
  const targetPitch = clamp(controls.pitchInput, -1, 1) * 0.42;
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 2.4);

  const turnRate = (Math.tan(plane.roll) * 9.81) / Math.max(28, plane.speedKt * 0.514);
  plane.heading = wrapAngle(plane.heading + turnRate * dt);
  plane.gForce = 1 / Math.max(0.35, Math.cos(plane.roll));

  // Energy: thrust minus drag minus the climb bill. Gear and flaps cost speed.
  const drag = 0.00042 * plane.speedKt * plane.speedKt
    + (plane.gearDown ? 1.9 : 0) + plane.flaps * 1.15 + Math.abs(plane.roll) * 0.8;
  const thrust = plane.throttle * 15.5 * (plane.fuelL > 0 ? 1 : 0);
  const climbBill = Math.sin(plane.pitch) * 21;
  plane.speedKt = clamp(plane.speedKt + (thrust - drag - climbBill) * dt, 0, PHYSICS.maxSpeedKt + 30);

  plane.stalled = plane.speedKt < PHYSICS.stallSpeedKt - plane.flaps * 5 && !plane.onGround;
  const lift = plane.stalled ? -9.5 : Math.sin(plane.pitch) * plane.speedKt * 0.514 * 0.92;
  plane.verticalSpeed += (lift - plane.verticalSpeed) * Math.min(1, dt * 1.8);

  const speedMs = plane.speedKt * 0.514;
  const windRad = (weather.windFromDeg * Math.PI) / 180;
  const windMs = weather.windKt * 0.514;
  plane.x += (Math.sin(plane.heading) * speedMs - Math.sin(windRad) * windMs * 0.35) * dt;
  plane.y += (Math.cos(plane.heading) * speedMs - Math.cos(windRad) * windMs * 0.35) * dt;
  plane.alt += plane.verticalSpeed * dt;
  plane.alt = Math.min(plane.alt, PHYSICS.ceilingM);
  plane.propAngle += dt * (6 + plane.throttle * 46);
  plane.fuelL = Math.max(0, plane.fuelL - dt * (0.55 + plane.throttle * 1.9));

  // Ground contact: a landing is judged, a crash is named as what happened.
  const ground = Math.max(terrainHeight(plane.x, plane.y), 0);
  let event = null;
  if (plane.alt <= ground + 2) {
    plane.alt = ground + 2;
    if (!plane.onGround && plane.verticalSpeed < -3.2) {
      plane.damage = clamp(plane.damage + (-plane.verticalSpeed - 3.2) * 9, 0, 100);
      event = plane.damage >= 100 ? 'crashed' : 'hard-landing';
    } else if (!plane.onGround) {
      event = 'touchdown';
    }
    plane.onGround = true;
    plane.verticalSpeed = 0;
    if (plane.throttle < 0.25) plane.speedKt = Math.max(0, plane.speedKt - dt * 26);
  } else if (plane.alt > ground + 14) {
    plane.onGround = false;
  }
  return event;
}

export function distanceTo(plane, point) {
  return Math.hypot(point.x - plane.x, point.y - plane.y);
}

export function bearingTo(plane, point) {
  return Math.atan2(point.x - plane.x, point.y - plane.y);
}

// Did the aircraft thread the ring, and how cleanly? Centre hits pay double.
export function ringResult(plane, ring) {
  const along = (plane.x - ring.x) * Math.sin(ring.heading) + (plane.y - ring.y) * Math.cos(ring.heading);
  const side = (plane.x - ring.x) * Math.cos(ring.heading) - (plane.y - ring.y) * Math.sin(ring.heading);
  const up = plane.alt - ring.alt;
  const offset = Math.hypot(side, up);
  if (Math.abs(along) < 60 && offset < ring.radius) {
    return { through: true, perfect: offset < ring.radius * 0.38, offset };
  }
  return { through: false, perfect: false, offset };
}

export function landingGrade(plane, field) {
  const headingError = Math.abs(wrapAngle(plane.heading - field.heading));
  const sink = Math.abs(Math.min(0, plane.verticalSpeed));
  if (plane.damage >= 100) return 'CRASHED — THE TOWER SAW IT ALL';
  if (sink < 1.2 && headingError < 0.12 && plane.speedKt < 86) return 'GREASED IT — MARA APPLAUDS ON RADIO';
  if (sink < 2.4 && headingError < 0.3) return 'FIRM BUT HONEST TOUCHDOWN';
  return 'ARRIVED, EVENTUALLY — THE GEAR REMEMBERS';
}
