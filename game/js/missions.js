// missions.js — three different dawn sorties over the same valley:
// a ring slalom, low mail drops onto farm targets, and a crosswind
// landing back on the home strip. Scoring rewards time, accuracy,
// fuel left in the tank and an unbent aeroplane.

import { RUNWAY, riverCenterX, terrainHeight } from './world.js';

export const MISSIONS = [
  {
    id: 1, name: 'Ring Slalom', tagline: 'Thread six dawn rings up the valley',
    briefing: 'Take off north, then fly through each glowing ring in order. ' +
      'Bank early, mind your throttle in the climbs, and keep her above 58 kt.',
    wind: { east: 1.5, north: 0 },
  },
  {
    id: 2, name: 'Mail Drop', tagline: 'Drop parcels on three farm targets',
    briefing: 'You start airborne over the village with four parcels. Line up low ' +
      'over each painted target and press SPACE — parcels carry your speed forward.',
    wind: { east: 2.5, north: -1 },
  },
  {
    id: 3, name: 'Crosswind Home', tagline: 'Bring her home in a west wind',
    briefing: 'A stiff west wind is pushing you off the strip. Crab into it on ' +
      'final, touch down on the runway and roll to a stop to finish.',
    wind: { east: 5.2, north: 0 },
  },
];

function ringCourse() {
  // Six rings climbing and weaving with the river, then home over the fields.
  const spots = [
    { z: -80, lift: 95 }, { z: 520, lift: 130 }, { z: 1120, lift: 105 },
    { z: 1720, lift: 165 }, { z: 2320, lift: 140 }, { z: 2920, lift: 195 },
  ];
  return spots.map((spot, i) => {
    const x = i === 0 ? RUNWAY.x + 190 : riverCenterX(spot.z) + (i % 2 ? -150 : 150);
    return {
      x, z: spot.z, y: terrainHeight(x, spot.z) + spot.lift,
      radius: 46, passed: false, normal: { x: 0, z: 1 },
    };
  });
}

function dropTargets() {
  const spots = [
    { x: -260, z: -260 }, { x: 330, z: 620 }, { x: -120, z: 1480 },
  ];
  return spots.map((spot) => ({
    x: spot.x, z: spot.z, y: terrainHeight(spot.x, spot.z),
    radius: 58, hit: false, bestDistance: null,
  }));
}

export function createMissionState(missionId) {
  return {
    mission: MISSIONS[missionId - 1],
    rings: missionId === 1 ? ringCourse() : [],
    targets: missionId === 2 ? dropTargets() : [],
    parcels: [], parcelsLeft: missionId === 2 ? 4 : 0,
    ringIndex: 0, elapsed: 0, started: false,
    complete: false, failed: false, score: 0, scoreLines: [],
    message: '', messageUntil: 0, prevX: 0, prevY: 0, prevZ: 0,
  };
}

// Where each sortie begins: runway for the slalom, already flying for the rest.
export function placePlaneForMission(plane, missionId) {
  plane.fuel = 100; plane.damage = 0; plane.crashed = false;
  plane.roll = 0; plane.pitch = 0; plane.vy = 0; plane.shake = 0;
  plane.airborneSeconds = 0;
  if (missionId === 1) {
    plane.x = RUNWAY.x; plane.z = RUNWAY.zNear + 90; plane.y = RUNWAY.elevation + 2;
    plane.heading = 0; plane.speed = 0; plane.throttle = 0;
    plane.onGround = true; plane.landed = true;
  } else if (missionId === 2) {
    plane.x = -430; plane.z = -1180; plane.y = 215;
    plane.heading = 0.06; plane.speed = 49; plane.throttle = 0.62;
    plane.onGround = false; plane.landed = false;
  } else {
    plane.x = RUNWAY.x + 620; plane.z = -2350; plane.y = 330;
    plane.heading = -0.32; plane.speed = 52; plane.throttle = 0.55;
    plane.onGround = false; plane.landed = false;
  }
}

export function currentObjective(state, plane) {
  if (state.mission.id === 1) {
    const ring = state.rings[state.ringIndex];
    if (ring) return { x: ring.x, y: ring.y, z: ring.z, label: `RING ${state.ringIndex + 1} / ${state.rings.length}` };
    return null;
  }
  if (state.mission.id === 2) {
    const target = state.targets.find((t) => !t.hit);
    if (target) return { x: target.x, y: target.y + 30, z: target.z, label: `DROP TARGET · ${state.parcelsLeft} PARCELS LEFT` };
    return null;
  }
  return {
    x: RUNWAY.x, y: RUNWAY.elevation + 26, z: (RUNWAY.zNear + RUNWAY.zFar) / 2,
    label: plane.onGround ? 'ROLL TO A STOP ON THE STRIP' : 'LAND ON THE HOME STRIP',
  };
}

export function dropParcel(state, plane) {
  if (state.parcelsLeft <= 0 || plane.onGround || plane.crashed) return null;
  state.parcelsLeft -= 1;
  const parcel = {
    x: plane.x, y: plane.y - 3, z: plane.z,
    vx: Math.sin(plane.heading) * plane.speed,
    vz: Math.cos(plane.heading) * plane.speed,
    vy: plane.vy - 1, spin: 0, landed: false, scored: false,
  };
  state.parcels.push(parcel);
  return parcel;
}

function finishMission(state, plane, accuracyPoints, verdict) {
  const timePoints = Math.max(0, Math.round(420 - state.elapsed * 1.6));
  const fuelPoints = Math.round(plane.fuel * 2.4);
  const hullPoints = Math.round((100 - plane.damage) * 2.2);
  state.score = Math.max(60, timePoints + accuracyPoints + fuelPoints + hullPoints);
  state.scoreLines = [
    verdict,
    `Time ${formatClock(state.elapsed)}  ·  ${timePoints} pts`,
    `Accuracy  ·  ${accuracyPoints} pts`,
    `Fuel left ${Math.round(plane.fuel)}%  ·  ${fuelPoints} pts`,
    `Airframe ${Math.round(100 - plane.damage)}%  ·  ${hullPoints} pts`,
    `TOTAL  ${state.score} pts`,
  ];
  state.complete = true;
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Advance objectives; returns a short event word for audio ('ring', 'drop'…).
export function updateMission(state, plane, dt, nowSec) {
  if (state.complete || state.failed) return null;
  if (!plane.onGround || plane.speed > 4) state.started = true;
  if (state.started) state.elapsed += dt;
  let event = null;

  if (plane.crashed) {
    state.failed = true;
    state.message = 'The mail will be late today.';
    return 'crash';
  }

  if (state.mission.id === 1) {
    const ring = state.rings[state.ringIndex];
    if (ring && !plane.onGround) {
      const before = (state.prevZ - ring.z) * ring.normal.z + (state.prevX - ring.x) * ring.normal.x;
      const after = (plane.z - ring.z) * ring.normal.z + (plane.x - ring.x) * ring.normal.x;
      const radial = Math.hypot(plane.x - ring.x, plane.y - ring.y);
      const centreDist = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
      if ((before < 0 && after >= 0 && radial < ring.radius) || centreDist < ring.radius * 0.7) {
        ring.passed = true;
        state.ringIndex += 1;
        event = 'ring';
        if (state.ringIndex >= state.rings.length) {
          finishMission(state, plane, 360, 'All six rings threaded — dawn post delivered!');
          event = 'complete';
        } else {
          state.message = `Ring ${state.ringIndex} clear! Next ring ahead.`;
          state.messageUntil = nowSec + 2.6;
        }
      } else if (before < 0 && after >= 0 && radial >= ring.radius && radial < ring.radius * 2.6) {
        state.message = 'Missed the ring — circle back through the glow.';
        state.messageUntil = nowSec + 2.6;
        event = 'miss';
      }
    }
  }

  if (state.mission.id === 2) {
    for (const parcel of state.parcels) {
      if (!parcel.landed || parcel.scored) continue;
      parcel.scored = true;
      let nearest = null, nearestDist = Infinity;
      for (const target of state.targets) {
        const d = Math.hypot(parcel.x - target.x, parcel.z - target.z);
        if (d < nearestDist) { nearestDist = d; nearest = target; }
      }
      if (nearest && nearestDist <= nearest.radius) {
        nearest.hit = true;
        nearest.bestDistance = Math.round(nearestDist);
        state.message = nearestDist < 18
          ? `Bullseye! Parcel ${Math.round(nearestDist)} m from the post box.`
          : `Delivered — ${Math.round(nearestDist)} m from the mark.`;
        event = 'drop-hit';
      } else {
        state.message = `Parcel down ${Math.round(nearestDist)} m wide. Lower and slower helps.`;
        event = 'drop-miss';
      }
      state.messageUntil = nowSec + 3.2;
    }
    const hits = state.targets.filter((t) => t.hit).length;
    const parcelsFlying = state.parcels.some((p) => !p.landed);
    if (hits === state.targets.length) {
      const accuracy = state.targets.reduce(
        (sum, t) => sum + Math.max(60, 190 - (t.bestDistance || 58) * 2), 0);
      finishMission(state, plane, accuracy, 'Every farm got its mail before breakfast.');
      event = 'complete';
    } else if (state.parcelsLeft === 0 && !parcelsFlying && state.parcels.length > 0) {
      finishMission(state, plane, hits * 130,
        hits ? `${hits} of 3 farms served — the rest wait for tomorrow.` : 'No farm served. The valley forgives; try again.');
      event = 'complete';
    }
  }

  if (state.mission.id === 3) {
    const onStrip = Math.abs(plane.x - RUNWAY.x) <= RUNWAY.width / 2 + 4 &&
      plane.z >= RUNWAY.zNear && plane.z <= RUNWAY.zFar;
    if (plane.onGround && onStrip && plane.speed < 2.5 && state.elapsed > 6) {
      const centreOffset = Math.abs(plane.x - RUNWAY.x);
      const accuracy = Math.max(80, 380 - Math.round(centreOffset) * 6 - Math.round(plane.damage) * 2);
      finishMission(state, plane, accuracy, 'Home through the crosswind, mail dry and safe.');
      event = 'complete';
    }
  }

  state.prevX = plane.x; state.prevY = plane.y; state.prevZ = plane.z;
  return event;
}
