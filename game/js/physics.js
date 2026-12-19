// physics.js — how the mail plane flies: throttle and energy, stall and
// overspeed discipline, coordinated turns, crosswind drift, fuel burn,
// and what counts as a landing, a rough arrival, or a crash.

import { terrainHeight, isOverRunway, isOverWater, WORLD_EDGE } from './world.js';
import { airspeedKnots, STALL_KNOTS, OVERSPEED_KNOTS } from './aircraft.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const approach = (v, target, rate, dt) => v + clamp(target - v, -rate * dt, rate * dt);

export function createWind(eastMs, northMs) {
  return { east: eastMs, north: northMs };
}

// One fixed step of flight. Returns the events the HUD and audio react to.
export function stepFlight(plane, input, dt, wind) {
  const events = { stalled: false, overspeed: false, touchdown: null, crashed: false };
  if (plane.crashed) {
    plane.speed = approach(plane.speed, 0, 14, dt);
    plane.propAngle += dt * 2;
    return events;
  }

  plane.throttle = clamp(plane.throttle + input.throttleDelta, 0, 1);
  const enginePower = plane.fuel > 0 ? plane.throttle : 0;
  if (!plane.onGround || enginePower > 0.05) {
    plane.fuel = clamp(plane.fuel - enginePower * dt * 0.34, 0, 100);
  }
  plane.propAngle += dt * (3 + enginePower * 46);
  plane.stickX = approach(plane.stickX, input.rollInput, 6, dt);
  plane.stickY = approach(plane.stickY, input.pitchInput, 6, dt);

  const knots = airspeedKnots(plane);
  const authority = clamp((plane.speed - 14) / 34, 0.12, 1);   // mushy when slow

  // Roll: bank toward the stick, ease back to level hands-off (kind, not arcade).
  const targetRoll = input.rollInput * 1.02;
  const rollRate = input.rollInput !== 0 ? 2.5 : 1.15;
  plane.roll = approach(plane.roll, targetRoll, rollRate * (0.35 + authority), dt);

  // Pitch: stick commands attitude; hands-off she trims for a gentle climb.
  if (input.pitchInput !== 0) {
    plane.pitch = clamp(plane.pitch + input.pitchInput * 0.62 * authority * dt, -0.68, 0.62);
  } else if (!plane.onGround) {
    const trimPitch = (enginePower - 0.42) * 0.20;
    plane.pitch = approach(plane.pitch, trimPitch, 0.16, dt);
  }

  // Stall: below 58 kt the nose drops, she buffets and sinks until speed returns.
  events.stalled = !plane.onGround && knots < STALL_KNOTS;
  if (events.stalled) {
    plane.pitch = approach(plane.pitch, -0.34, 0.85, dt);
    plane.shake = Math.min(1, plane.shake + dt * 3);
  } else {
    plane.shake = Math.max(0, plane.shake - dt * 2.2);
  }
  events.overspeed = knots > OVERSPEED_KNOTS;
  if (events.overspeed) {
    plane.damage = clamp(plane.damage + dt * 2.4, 0, 100);   // airframe complains
    plane.shake = Math.min(1, plane.shake + dt * 2);
  }

  // Energy: throttle sets the speed she seeks, gravity trades height for knots.
  const seekSpeed = 13 + enginePower * 78;
  const spoolRate = plane.onGround ? 0.17 : 0.30;   // she rolls, then she flies
  plane.speed += (seekSpeed - plane.speed) * Math.min(1, dt * spoolRate);
  plane.speed = clamp(plane.speed - Math.sin(plane.pitch) * 8.6 * dt, 0, 112);

  // Coordinated turn from bank; the valley edge nudges her back in.
  if (!plane.onGround && plane.speed > 8) {
    plane.heading += Math.tan(plane.roll) * 9.81 / Math.max(plane.speed, 18) * dt;
  }
  if (Math.abs(plane.x) > WORLD_EDGE || Math.abs(plane.z) > WORLD_EDGE) {
    const home = Math.atan2(-plane.x, -plane.z);
    let diff = home - plane.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    plane.heading += clamp(diff, -0.5 * dt, 0.5 * dt);
  }

  const groundY = terrainHeight(plane.x, plane.z);
  if (plane.onGround) {
    plane.y = groundY + 2.0;
    plane.vy = 0;
    plane.roll = approach(plane.roll, 0, 2.2, dt);
    plane.pitch = approach(plane.pitch, 0, 1.6, dt);
    // Steering on the ground is gentle; brakes bite when the throttle closes.
    plane.heading += input.rollInput * dt * clamp(plane.speed / 60, 0, 0.45);
    if (enginePower < 0.08) plane.speed = approach(plane.speed, 0, 7, dt);
    const forward = plane.speed;
    plane.x += Math.sin(plane.heading) * forward * dt;
    plane.z += Math.cos(plane.heading) * forward * dt;
    // Refuel and patch up only parked on the home strip — plan your sortie.
    if (isOverRunway(plane.x, plane.z) && plane.speed < 3) {
      plane.fuel = clamp(plane.fuel + dt * 7, 0, 100);
      plane.damage = clamp(plane.damage - dt * 2.5, 0, 100);
      plane.landed = true;
    }
    // Liftoff: flying speed plus a pulled stick, or sheer speed alone.
    const wantsUp = input.pitchInput > 0.2 && plane.speed > 33;
    if (wantsUp || plane.speed > 47) {
      plane.onGround = false;
      plane.landed = false;
      plane.pitch = Math.max(plane.pitch, 0.10);
      plane.y += 1.2;
    }
    return events;
  }

  plane.airborneSeconds += dt;
  const lift = clamp((plane.speed - 20) / 18, 0, 1);
  const stallSink = events.stalled ? (STALL_KNOTS - knots) * 0.16 : 0;
  plane.vy = plane.speed * Math.sin(plane.pitch) * (0.35 + 0.65 * lift) - stallSink - 0.7;
  const horizontal = plane.speed * Math.cos(plane.pitch);
  plane.x += (Math.sin(plane.heading) * horizontal + wind.east) * dt;
  plane.z += (Math.cos(plane.heading) * horizontal + wind.north) * dt;
  plane.y += plane.vy * dt;

  // Ground contact: judge the arrival the way the valley would.
  const newGroundY = terrainHeight(plane.x, plane.z);
  if (plane.y <= newGroundY + 2.0) {
    plane.y = newGroundY + 2.0;
    const sinkRate = plane.vy;
    const aligned = Math.abs(Math.cos(plane.heading)) > 0.82;
    if (isOverWater(plane.x, plane.z)) {
      crash(plane, events, 'splash');
    } else if (isOverRunway(plane.x, plane.z) && aligned &&
               Math.abs(plane.roll) < 0.38 && sinkRate > -6.5 && plane.speed < 58) {
      plane.onGround = true;
      plane.landed = true;
      const hard = clamp((-sinkRate - 2.2) * 3.2, 0, 22);
      plane.damage = clamp(plane.damage + hard, 0, 100);
      events.touchdown = { quality: hard < 3 ? 'greased' : hard < 11 ? 'firm' : 'heavy', hard };
    } else if (plane.speed < 44 && sinkRate > -4.5 && Math.abs(plane.roll) < 0.5 &&
               newGroundY < 90) {
      plane.onGround = true;
      plane.damage = clamp(plane.damage + 26, 0, 100);
      events.touchdown = { quality: 'rough field', hard: 26 };
    } else {
      crash(plane, events, sinkRate <= -6.5 ? 'hard impact' : 'terrain');
    }
    plane.vy = 0;
  }
  if (plane.damage >= 100 && !plane.crashed) crash(plane, events, 'airframe');
  return events;
}

function crash(plane, events, kind) {
  plane.crashed = true;
  plane.onGround = true;
  plane.damage = Math.max(plane.damage, 88);
  plane.throttle = 0;
  events.crashed = true;
  events.crashKind = kind;
}

// Parcel dropped from the mail hatch: inherits her speed, then gravity.
export function stepParcel(parcel, dt, wind) {
  parcel.vy -= 9.81 * dt;
  parcel.vx += (wind.east - parcel.vx) * dt * 0.35;
  parcel.vz += (wind.north - parcel.vz) * dt * 0.35;
  parcel.x += parcel.vx * dt;
  parcel.y += parcel.vy * dt;
  parcel.z += parcel.vz * dt;
  parcel.spin += dt * 3.2;
  const groundY = terrainHeight(parcel.x, parcel.z);
  if (parcel.y <= groundY + 1) {
    parcel.y = groundY + 1;
    parcel.landed = true;
  }
  return parcel.landed;
}
