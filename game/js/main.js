// main.js — Ring Runner boot and game loop: menu of three dawn sorties,
// fixed-step flight, mission events into sound and banners, and the
// screenshot poses (#shot1..#shot4) that freeze real gameplay frames.

import { createInput } from './input.js';
import { createAircraft } from './aircraft.js';
import { stepFlight, stepParcel, createWind } from './physics.js';
import {
  createMissionState, placePlaneForMission, currentObjective,
  dropParcel, updateMission,
} from './missions.js';
import { createScenery, renderScene, drawObjectiveMarker } from './render.js';
import { drawHud, drawMenu, menuCardRects, drawStateBanner, drawScoreCard, drawToast } from './hud.js';
import { createAudio } from './audio.js';
import { RUNWAY, riverCenterX, terrainHeight } from './world.js';

const canvas = document.getElementById('sky-canvas');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const bootNote = document.getElementById('boot-note');

const input = createInput(canvas);
const audio = createAudio();
const scenery = createScenery();
const plane = createAircraft();

let mode = 'menu';                       // 'menu' | 'flying'
let state = createMissionState(1);
let wind = createWind(state.mission.wind.east, state.mission.wind.north);
let banner = null;                       // {kind, headline, subline, until}
let startTime = performance.now() / 1000;
const shotPose = readShotPose();

function nowSec() { return performance.now() / 1000 - startTime; }

function startMission(missionId) {
  state = createMissionState(missionId);
  wind = createWind(state.mission.wind.east, state.mission.wind.north);
  placePlaneForMission(plane, missionId);
  plane.view = missionId === 1 ? 'cockpit' : 'chase';
  banner = null;
  mode = 'flying';
  bootNote.style.display = 'none';
  audio.unlock();
}

function backToMenu() {
  mode = 'menu';
  banner = null;
  state = createMissionState(1);
  placeScenicMenuFlight();
  bootNote.style.display = '';
}

// Behind the menu she cruises the valley on her own, dawn patrol style.
function placeScenicMenuFlight() {
  plane.x = -420; plane.z = -1500; plane.y = 300;
  plane.heading = 0.10; plane.pitch = 0.02; plane.roll = -0.10;
  plane.speed = 46; plane.throttle = 0.62;
  plane.fuel = 88; plane.damage = 0;
  plane.onGround = false; plane.crashed = false; plane.landed = false;
  plane.view = 'chase';
}

function handleMenuInput() {
  for (const id of [1, 2, 3]) {
    if (input.consumePress(`Digit${id}`)) { startMission(id); return; }
  }
  const click = input.consumeClick();
  if (click) {
    audio.unlock();
    for (const card of menuCardRects(W, H)) {
      if (click.x >= card.x && click.x <= card.x + card.w &&
          click.y >= card.y - 6 && click.y <= card.y + card.h + 6) {
        startMission(card.mission.id);
        return;
      }
    }
  }
}

function handleFlightKeys() {
  if (input.consumePress('KeyC')) {
    plane.view = plane.view === 'cockpit' ? 'chase' : 'cockpit';
  }
  if (input.consumePress('KeyM')) {
    const muted = audio.toggleMute();
    state.message = muted ? 'Sound off.' : 'Sound on.';
    state.messageUntil = nowSec() + 1.6;
  }
  if (input.consumePress('Space')) {
    const parcel = dropParcel(state, plane);
    if (parcel) audio.parcelAway();
    else if (state.mission.id !== 2) {
      state.message = 'No parcels on this sortie — the mail hatch stays shut.';
      state.messageUntil = nowSec() + 2.2;
    }
  }
  if (input.consumePress('KeyR')) startMission(state.mission.id);
  else if (input.consumePress('Escape')) backToMenu();
  else if (input.consumePress('KeyN') && state.complete) {
    startMission(state.mission.id % 3 + 1);
  }
  input.consumeClick();                  // clicks only look around in flight
}

function reactToFlightEvents(events, missionEvent) {
  if (events.touchdown) {
    audio.touchdownThud(events.touchdown.hard);
    const words = {
      greased: 'Greased it on — the postmaster felt nothing.',
      firm: 'Firm arrival. She can take it.',
      heavy: 'Heavy landing — check the gear, mind the sink rate.',
      'rough field': 'Rough field landing. She is bent but whole.',
    };
    banner = {
      kind: 'landed', headline: 'LANDED',
      subline: words[events.touchdown.quality] || 'Down safe.',
      until: nowSec() + 3.6,
    };
  }
  if (events.crashed) {
    audio.crashCrunch();
    banner = {
      kind: 'crashed', headline: 'CRASHED',
      subline: 'R to fly the sortie again · ESC for the menu',
      until: Infinity,
    };
  }
  if (missionEvent === 'ring') audio.ringChime();
  else if (missionEvent === 'miss') audio.missBuzz();
  else if (missionEvent === 'drop-hit') audio.parcelThump(true);
  else if (missionEvent === 'drop-miss') audio.parcelThump(false);
  else if (missionEvent === 'complete') audio.fanfare();
}

function stepGame(dt) {
  input.sampleAxes(dt);
  if (mode === 'menu') {
    handleMenuInput();
    // Scenic cruise: drift north up the valley, wrap around far away.
    plane.z += Math.cos(plane.heading) * plane.speed * dt;
    plane.x += Math.sin(plane.heading) * plane.speed * dt;
    plane.y = 300 + Math.sin(nowSec() * 0.24) * 26;
    plane.roll = Math.sin(nowSec() * 0.31) * 0.16;
    plane.propAngle += dt * 34;
    if (plane.z > 2600) placeScenicMenuFlight();
    return;
  }
  handleFlightKeys();
  const subSteps = Math.max(1, Math.round(dt / (1 / 120)));
  const subDt = dt / subSteps;
  let lastEvents = null, missionEvent = null;
  for (let i = 0; i < subSteps; i++) {
    lastEvents = stepFlight(plane, input, subDt, wind);
    for (const parcel of state.parcels) {
      if (!parcel.landed) stepParcel(parcel, subDt, wind);
    }
    const event = updateMission(state, plane, subDt, nowSec());
    if (event) missionEvent = event;
    input.throttleDelta = 0;             // throttle keys apply once per frame
  }
  reactToFlightEvents(lastEvents, missionEvent);
  audio.updateEngine(plane);
}

function drawFrame() {
  const timeSec = shotPose ? 14.25 : nowSec();
  const look = { yaw: input.lookYaw, pitch: input.lookPitch };
  const cam = renderScene(ctx, W, H, plane, state, scenery, look, timeSec);
  if (mode === 'menu') {
    drawMenu(ctx, W, H, timeSec);
    return;
  }
  drawObjectiveMarker(ctx, W, H, cam, plane,
    state.complete || state.failed ? null : currentObjective(state, plane));
  drawHud(ctx, W, H, plane, state, timeSec);
  if (state.complete) {
    drawScoreCard(ctx, W, H, state);
  } else if (banner && timeSec < banner.until) {
    drawStateBanner(ctx, W, H, banner.kind, banner.headline, banner.subline);
  } else if (plane.landed && plane.onGround && plane.speed < 3 &&
             state.mission.id !== 3 && !state.complete) {
    drawToast(ctx, W, H, 'Parked on the strip — refuelling and patching up. Throttle up to go again.');
  }
}

// Screenshot poses: the game's own code rendering frozen, honest moments.
function readShotPose() {
  const match = /shot([1-4])/.exec(window.location.hash || '');
  return match ? Number(match[1]) : 0;
}

function applyShotPose(pose) {
  bootNote.style.display = 'none';
  mode = 'flying';
  if (pose === 1) {
    // Cover: cockpit climb-out, gauges lit, centreline running ahead.
    state = createMissionState(1);
    Object.assign(plane, {
      x: RUNWAY.x, z: -838, y: RUNWAY.elevation + 30,
      heading: 0.015, pitch: 0.038, roll: -0.045,
      speed: 44, throttle: 0.88, fuel: 93, damage: 0,
      onGround: false, crashed: false, landed: false, view: 'cockpit',
      stickX: -0.1, stickY: 0.55, vy: 4.2,
    });
    state.elapsed = 24; state.started = true;
  } else if (pose === 2) {
    // Chase over patchwork and river, snow peaks beyond, ring ahead.
    state = createMissionState(1);
    state.rings[0].passed = true; state.ringIndex = 1;
    const z = 150, x = riverCenterX(z) - 60;
    Object.assign(plane, {
      x, z, y: terrainHeight(x, z) + 218,
      heading: -0.14, pitch: 0.03, roll: -0.30,
      speed: 52, throttle: 0.70, fuel: 84, damage: 4,
      onGround: false, crashed: false, landed: false, view: 'chase', vy: 1.4,
    });
    state.elapsed = 71; state.started = true;
  } else if (pose === 3) {
    // Mail drop over the village farm target, parcel away under its chute.
    state = createMissionState(2);
    state.parcelsLeft = 3;
    const target = state.targets[0];
    state.parcels.push({
      x: target.x + 158, y: target.y + 78, z: target.z + 252,
      vx: -6, vz: -32, vy: -7, spin: 0.4, landed: false, scored: false,
    });
    Object.assign(plane, {
      x: target.x + 248, z: target.z + 372, y: target.y + 138,
      heading: Math.PI + 0.14, pitch: -0.01, roll: 0.16,
      speed: 38, throttle: 0.52, fuel: 78, damage: 3,
      onGround: false, crashed: false, landed: false, view: 'chase', vy: -0.8,
    });
    state.elapsed = 96; state.started = true;
    state.message = 'Parcel away — low and slow does it.';
    state.messageUntil = 99;
  } else if (pose === 4) {
    // Touchdown on the home strip after the crosswind final.
    state = createMissionState(3);
    Object.assign(plane, {
      x: RUNWAY.x + 5, z: -735, y: RUNWAY.elevation + 2,
      heading: 0.02, pitch: 0.01, roll: 0.03,
      speed: 15, throttle: 0.06, fuel: 63, damage: 6,
      onGround: true, crashed: false, landed: true, view: 'chase', vy: 0,
    });
    state.elapsed = 154; state.started = true;
    banner = {
      kind: 'landed', headline: 'LANDED',
      subline: 'Greased it on — the postmaster felt nothing.',
      until: Infinity,
    };
  }
  wind = createWind(state.mission.wind.east, state.mission.wind.north);
  plane.propAngle = 0.7;
}

let lastStamp = performance.now();
function frame(stamp) {
  const dt = Math.min(0.05, Math.max(0.001, (stamp - lastStamp) / 1000));
  lastStamp = stamp;
  if (!shotPose) stepGame(dt);
  drawFrame();
  input.endFrame();
  requestAnimationFrame(frame);
}

if (shotPose) applyShotPose(shotPose);
else placeScenicMenuFlight();
drawFrame();                             // first paint even before rAF ticks
requestAnimationFrame(frame);
