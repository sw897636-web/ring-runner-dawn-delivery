// hud.js — everything the pilot reads at a glance: big altitude and speed,
// a compass tape, fuel and hull bars, mission banner, stall and overspeed
// warnings, landed/crashed banners, and the dawn menu of three sorties.

import { airspeedKnots, altitudeFeet, headingDegrees, STALL_KNOTS, OVERSPEED_KNOTS } from './aircraft.js';
import { MISSIONS, formatClock } from './missions.js';

const INK = '#fff3da';
const PANEL = 'rgba(18,20,32,0.62)';
const GOLD = '#ffc44d';

function panelBox(ctx, x, y, w, h, radius = 12) {
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

export function drawHud(ctx, w, h, plane, state, timeSec) {
  drawSpeedAltitude(ctx, plane);
  drawCompassTape(ctx, w, plane);
  drawFuelHull(ctx, w, plane, state);
  drawMissionBanner(ctx, w, plane, state);
  drawWarnings(ctx, w, h, plane, timeSec);
  if (state.message && timeSec < state.messageUntil) {
    drawToast(ctx, w, h, state.message, plane.view === 'chase' ? 0.80 : 0.665);
  }
  // Key hints teach the first seconds, then get out of the sky's way.
  if (state.elapsed < 20) drawKeyHints(ctx, w, h, plane);
}

function drawSpeedAltitude(ctx, plane) {
  panelBox(ctx, 22, 22, 218, 134);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,226,174,0.85)';
  ctx.font = '700 14px "Trebuchet MS", sans-serif';
  ctx.fillText('ALTITUDE', 40, 47);
  ctx.fillText('AIRSPEED', 40, 111);
  ctx.fillStyle = INK;
  ctx.font = '800 38px "Trebuchet MS", sans-serif';
  ctx.fillText(`${Math.round(altitudeFeet(plane)).toLocaleString('en-US')}`, 40, 86);
  const knots = Math.round(airspeedKnots(plane));
  ctx.fillStyle = knots < STALL_KNOTS && !plane.onGround ? '#ff7a5c'
    : knots > OVERSPEED_KNOTS ? '#ff7a5c' : INK;
  ctx.fillText(`${knots}`, 40, 148);
  ctx.font = '700 16px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(255,226,174,0.9)';
  ctx.fillText('FT', 182, 86);
  ctx.fillText('KT', 128, 148);
  // Vertical speed arrow, small but honest.
  const vs = plane.vy * 196.85;   // ft/min
  ctx.fillStyle = Math.abs(vs) < 60 ? 'rgba(255,243,218,0.6)' : vs > 0 ? '#8fe3a8' : '#ffb08a';
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  ctx.fillText(`${vs >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(vs / 10) * 10)}`, 164, 148);
}

function drawCompassTape(ctx, w, plane) {
  const tapeW = Math.min(460, w * 0.4), x0 = w / 2 - tapeW / 2, y0 = 22;
  panelBox(ctx, x0, y0, tapeW, 62);
  const heading = headingDegrees(plane);
  const pxPerDeg = tapeW / 110;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0 + 4, y0 + 4, tapeW - 8, 54, 9);
  ctx.clip();
  ctx.textAlign = 'center';
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(heading / 5) * 5 + d) % 360 + 360) % 360;
    const offset = ((deg - heading + 540) % 360) - 180;
    const x = w / 2 + offset * pxPerDeg;
    if (x < x0 + 8 || x > x0 + tapeW - 8) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? GOLD : 'rgba(255,243,218,0.65)';
    ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y0 + 40);
    ctx.lineTo(x, y0 + (major ? 22 : 30));
    ctx.stroke();
    if (major) {
      ctx.fillStyle = deg === 0 ? GOLD : INK;
      ctx.font = '800 21px "Trebuchet MS", sans-serif';
      ctx.fillText(names[deg], x, y0 + 20);
    } else if (deg % 30 === 0) {
      ctx.fillStyle = 'rgba(255,243,218,0.75)';
      ctx.font = '700 13px "Trebuchet MS", sans-serif';
      ctx.fillText(String(deg / 10).padStart(2, '0'), x, y0 + 20);
    }
  }
  ctx.restore();
  // Centre lubber line and the numeric heading under it.
  ctx.fillStyle = '#d84a35';
  ctx.beginPath();
  ctx.moveTo(w / 2, y0 + 58); ctx.lineTo(w / 2 - 8, y0 + 44); ctx.lineTo(w / 2 + 8, y0 + 44);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = '800 24px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(heading)).padStart(3, '0')}°`, w / 2, y0 + 86);
}

function drawFuelHull(ctx, w, plane, state) {
  const boxW = 228, x0 = w - boxW - 22;
  panelBox(ctx, x0, 22, boxW, 134);
  ctx.textAlign = 'left';
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(255,226,174,0.85)';
  ctx.fillText('FUEL', x0 + 18, 50);
  ctx.fillText('HULL', x0 + 18, 92);
  ctx.fillStyle = INK;
  ctx.font = '800 19px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(plane.fuel)}%`, x0 + boxW - 18, 50);
  ctx.fillText(`${Math.round(100 - plane.damage)}%`, x0 + boxW - 18, 92);
  drawBar(ctx, x0 + 18, 58, boxW - 36, 13, plane.fuel / 100,
    plane.fuel < 22 ? '#ff7a5c' : '#ffc44d');
  drawBar(ctx, x0 + 18, 100, boxW - 36, 13, (100 - plane.damage) / 100,
    plane.damage > 55 ? '#ff7a5c' : '#7fd6a4');
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,243,218,0.85)';
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  ctx.fillText(`TIME ${formatClock(state.elapsed)}`, x0 + 18, 146);
  const wind = state.mission.wind;
  const windKt = Math.round(Math.hypot(wind.east, wind.north) * 1.944);
  ctx.textAlign = 'right';
  ctx.fillText(windKt > 2 ? `WIND ${windKt} KT` : 'CALM DAWN', x0 + boxW - 18, 146);
}

function drawBar(ctx, x, y, w, h, fraction, colour) {
  ctx.fillStyle = 'rgba(255,243,218,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  const filled = Math.max(0, Math.min(1, fraction)) * w;
  if (filled > 2) {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.roundRect(x, y, filled, h, h / 2); ctx.fill();
  }
}

function drawMissionBanner(ctx, w, plane, state) {
  const title = `MISSION ${state.mission.id} · ${state.mission.name.toUpperCase()}`;
  ctx.font = '800 21px "Trebuchet MS", sans-serif';
  const tw = ctx.measureText(title).width;
  panelBox(ctx, w / 2 - tw / 2 - 22, 118, tw + 44, 40, 20);
  ctx.fillStyle = GOLD;
  ctx.textAlign = 'center';
  ctx.fillText(title, w / 2, 146);
  if (plane.onGround && !state.complete && state.mission.id === 1 && state.elapsed < 1) {
    drawToast(ctx, w, 800, 'Throttle up with SHIFT or +, pull back with S at 65 kt');
  }
}

function drawWarnings(ctx, w, h, plane, timeSec) {
  const knots = airspeedKnots(plane);
  const flashing = Math.sin(timeSec * 9) > -0.25;
  let warning = null;
  if (!plane.onGround && knots < STALL_KNOTS) warning = 'STALL — NOSE DOWN, ADD POWER';
  else if (knots > OVERSPEED_KNOTS) warning = 'OVERSPEED — EASE THE THROTTLE';
  else if (plane.fuel < 14 && plane.fuel > 0) warning = 'LOW FUEL — LAND TO REFUEL';
  else if (plane.fuel <= 0 && !plane.onGround) warning = 'ENGINE STARVED — GLIDE HER HOME';
  if (!warning || !flashing) return;
  ctx.font = '800 27px "Trebuchet MS", sans-serif';
  const tw = ctx.measureText(warning).width;
  ctx.fillStyle = 'rgba(150,32,20,0.82)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - tw / 2 - 24, h * 0.20, tw + 48, 48, 12);
  ctx.fill();
  ctx.fillStyle = '#ffe9d8';
  ctx.textAlign = 'center';
  ctx.fillText(warning, w / 2, h * 0.20 + 33);
}

export function drawToast(ctx, w, h, text, yFrac = 0.665) {
  ctx.font = '700 21px "Trebuchet MS", sans-serif';
  const tw = ctx.measureText(text).width;
  panelBox(ctx, w / 2 - tw / 2 - 22, h * yFrac, tw + 44, 44, 12);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, h * yFrac + 30);
}

// Big readable state banners: green for landed, red for crashed, gold done.
export function drawStateBanner(ctx, w, h, kind, headline, subline) {
  const colours = {
    landed: ['rgba(24,96,52,0.88)', '#d8ffe2'],
    crashed: ['rgba(150,32,20,0.90)', '#ffe3d8'],
    complete: ['rgba(146,96,14,0.90)', '#fff0cd'],
  };
  const [bg, fg] = colours[kind] || colours.complete;
  const boxW = Math.min(680, w * 0.72), boxH = subline ? 128 : 96;
  const x0 = w / 2 - boxW / 2, y0 = h * 0.30;
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(x0, y0, boxW, boxH, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,210,0.65)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = '900 54px "Trebuchet MS", sans-serif';
  ctx.fillText(headline, w / 2, y0 + 64);
  if (subline) {
    ctx.font = '700 21px "Trebuchet MS", sans-serif';
    ctx.fillText(subline, w / 2, y0 + 100);
  }
}

export function drawScoreCard(ctx, w, h, state) {
  const boxW = 520, boxH = 64 + state.scoreLines.length * 34 + 58;
  const x0 = w / 2 - boxW / 2, y0 = h * 0.24;
  panelBox(ctx, x0, y0, boxW, boxH, 18);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = '900 40px "Trebuchet MS", sans-serif';
  ctx.fillText('MISSION COMPLETE', w / 2, y0 + 52);
  ctx.fillStyle = INK;
  state.scoreLines.forEach((line, i) => {
    const isTotal = line.startsWith('TOTAL');
    ctx.font = isTotal ? '900 30px "Trebuchet MS", sans-serif'
      : '700 20px "Trebuchet MS", sans-serif';
    ctx.fillStyle = isTotal ? GOLD : INK;
    ctx.fillText(line, w / 2, y0 + 96 + i * 34);
  });
  ctx.fillStyle = 'rgba(255,243,218,0.85)';
  ctx.font = '700 18px "Trebuchet MS", sans-serif';
  ctx.fillText('N next sortie · R fly it again · ESC menu', w / 2, y0 + boxH - 24);
}

function drawKeyHints(ctx, w, h, plane) {
  const hints = plane.view === 'cockpit'
    ? 'W/S pitch · A/D bank · SHIFT throttle · C chase · SPACE drop · drag to look · R reset'
    : 'W/S pitch · A/D bank · SHIFT throttle · C cockpit · SPACE drop · drag to look · R reset';
  ctx.font = '600 15px "Trebuchet MS", sans-serif';
  const tw = ctx.measureText(hints).width;
  const y = plane.view === 'cockpit' ? h * 0.705 : h - 34;
  ctx.fillStyle = 'rgba(14,16,28,0.55)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - tw / 2 - 16, y - 21, tw + 32, 30, 9);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,240,214,0.92)';
  ctx.textAlign = 'center';
  ctx.fillText(hints, w / 2, y);
}

// --- The dawn menu ----------------------------------------------------------
export function menuCardRects(w, h) {
  const cardW = Math.min(356, w * 0.30), cardH = h * 0.40, gap = 26;
  const totalW = cardW * 3 + gap * 2;
  const x0 = w / 2 - totalW / 2, y0 = h * 0.40;
  return MISSIONS.map((mission, i) => ({
    mission, x: x0 + i * (cardW + gap), y: y0, w: cardW, h: cardH,
  }));
}

export function drawMenu(ctx, w, h, timeSec) {
  ctx.fillStyle = 'rgba(16,18,36,0.34)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,14,10,0.45)';
  ctx.font = '900 76px "Trebuchet MS", sans-serif';
  ctx.fillText('RING RUNNER', w / 2 + 3, h * 0.175 + 3);
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText('RING RUNNER', w / 2, h * 0.175);
  ctx.font = '800 30px "Trebuchet MS", sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText('— DAWN DELIVERY —', w / 2, h * 0.235);
  ctx.font = '600 20px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(255,243,218,0.94)';
  ctx.fillText('One little mail plane, one river valley, three sorties before breakfast.', w / 2, h * 0.285);
  ctx.fillText('Pick a mission card (or press 1 / 2 / 3). Sound starts on your first key or click.', w / 2, h * 0.322);

  for (const card of menuCardRects(w, h)) {
    const lift = Math.sin(timeSec * 1.6 + card.mission.id * 2.1) * 3;
    const y = card.y + lift;
    panelBox(ctx, card.x, y, card.w, card.h, 18);
    ctx.fillStyle = GOLD;
    ctx.font = '900 26px "Trebuchet MS", sans-serif';
    ctx.fillText(`${card.mission.id}`, card.x + card.w / 2, y + 44);
    ctx.fillStyle = INK;
    ctx.font = '900 31px "Trebuchet MS", sans-serif';
    ctx.fillText(card.mission.name, card.x + card.w / 2, y + 84);
    ctx.font = '700 18px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffd98f';
    wrapText(ctx, card.mission.tagline, card.x + card.w / 2, y + 116, card.w - 40, 23);
    ctx.font = '600 16.5px "Trebuchet MS", sans-serif';
    ctx.fillStyle = 'rgba(255,243,218,0.9)';
    wrapText(ctx, card.mission.briefing, card.x + card.w / 2, y + 176, card.w - 44, 22);
    ctx.fillStyle = GOLD;
    ctx.font = '800 19px "Trebuchet MS", sans-serif';
    ctx.fillText('CLICK TO FLY', card.x + card.w / 2, y + card.h - 24);
  }
  ctx.font = '600 16px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(255,243,218,0.88)';
  ctx.fillText('W/S pitch · A/D bank · SHIFT/CTRL throttle · C cockpit/chase · SPACE drop · R reset · drag mouse to look around',
    w / 2, h * 0.90);
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, cx, yy);
      line = word; yy += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) ctx.fillText(line, cx, yy);
  return yy;
}
