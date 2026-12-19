// aircraft.js — the mail plane herself: her state, her chase-view body with
// spinning prop and mail sacks, and the lit cockpit you fly her from.

import { RUNWAY } from './world.js';

export const KNOTS_PER_MS = 1.94384;
export const FEET_PER_M = 3.28084;
export const STALL_KNOTS = 58;
export const OVERSPEED_KNOTS = 182;

export function createAircraft() {
  return {
    x: RUNWAY.x, y: RUNWAY.elevation + 2, z: RUNWAY.zNear + 90,
    heading: 0, pitch: 0, roll: 0,          // radians; heading 0 = north
    speed: 0, throttle: 0,                   // speed m/s, throttle 0..1
    fuel: 100, damage: 0,                    // percent
    vy: 0, onGround: true, crashed: false, landed: false,
    propAngle: 0, stickX: 0, stickY: 0, shake: 0,
    view: 'cockpit',                         // 'cockpit' | 'chase'
    airborneSeconds: 0,
  };
}

export function airspeedKnots(plane) { return plane.speed * KNOTS_PER_MS; }
export function altitudeFeet(plane) { return Math.max(0, plane.y * FEET_PER_M); }
export function headingDegrees(plane) {
  const deg = plane.heading * 180 / Math.PI;
  return ((deg % 360) + 360) % 360;
}

// --- Chase view: the whole aeroplane, banked with the turn -----------------
export function drawChasePlane(ctx, plane, cx, cy, scale, timeSec) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.92);
  const s = scale;
  const cream = '#f4e3c2', red = '#c84b38', teal = '#2e6f73', dark = '#3a2c28';

  // Tailplane and fin first, so the fuselage overlaps them honestly.
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-0.62 * s, 0.34 * s); ctx.lineTo(0.62 * s, 0.34 * s);
  ctx.lineTo(0.46 * s, 0.52 * s); ctx.lineTo(-0.46 * s, 0.52 * s);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.075 * s, 0.52 * s); ctx.lineTo(0.075 * s, 0.52 * s);
  ctx.lineTo(0.045 * s, 0.10 * s); ctx.lineTo(-0.045 * s, 0.10 * s);
  ctx.closePath(); ctx.fillStyle = red; ctx.fill();
  ctx.fillStyle = cream;
  ctx.fillRect(-0.055 * s, 0.20 * s, 0.11 * s, 0.07 * s);

  // Main wing: long, slightly tapered, red tips — a dawn post plane.
  const wingGrad = ctx.createLinearGradient(-1.9 * s, 0, 1.9 * s, 0);
  wingGrad.addColorStop(0, red); wingGrad.addColorStop(0.14, cream);
  wingGrad.addColorStop(0.5, '#fbf0d8'); wingGrad.addColorStop(0.86, cream);
  wingGrad.addColorStop(1, red);
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-1.92 * s, -0.02 * s); ctx.lineTo(-0.30 * s, -0.20 * s);
  ctx.lineTo(0.30 * s, -0.20 * s); ctx.lineTo(1.92 * s, -0.02 * s);
  ctx.lineTo(1.80 * s, 0.16 * s); ctx.lineTo(-1.80 * s, 0.16 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,58,40,0.55)'; ctx.lineWidth = Math.max(1, 0.02 * s); ctx.stroke();
  // Wing struts down to the fuselage.
  ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.4, 0.035 * s);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 0.95 * s, 0.02 * s); ctx.lineTo(side * 0.16 * s, 0.42 * s);
    ctx.stroke();
  }

  // Fuselage: rounded body tapering to the tail, teal cheatline.
  const bodyGrad = ctx.createLinearGradient(0, -0.3 * s, 0, 0.62 * s);
  bodyGrad.addColorStop(0, '#fdf3dc'); bodyGrad.addColorStop(0.55, cream);
  bodyGrad.addColorStop(1, '#d9bd8f');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-0.30 * s, -0.18 * s);
  ctx.quadraticCurveTo(-0.34 * s, 0.34 * s, -0.13 * s, 0.56 * s);
  ctx.lineTo(0.13 * s, 0.56 * s);
  ctx.quadraticCurveTo(0.34 * s, 0.34 * s, 0.30 * s, -0.18 * s);
  ctx.quadraticCurveTo(0, -0.34 * s, -0.30 * s, -0.18 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = teal;
  ctx.fillRect(-0.315 * s, 0.16 * s, 0.63 * s, 0.09 * s);

  // Canopy glass with a dawn glint, and the pilot's scarf streaming.
  ctx.fillStyle = '#274b63';
  ctx.beginPath();
  ctx.ellipse(0, -0.10 * s, 0.20 * s, 0.17 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,214,160,0.85)';
  ctx.beginPath();
  ctx.ellipse(-0.07 * s, -0.16 * s, 0.09 * s, 0.05 * s, -0.5, 0, Math.PI * 2); ctx.fill();
  const scarfWave = Math.sin(timeSec * 9) * 0.04 * s;
  ctx.strokeStyle = red; ctx.lineWidth = 0.06 * s; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0.10 * s, -0.02 * s);
  ctx.quadraticCurveTo(0.26 * s, 0.06 * s + scarfWave, 0.38 * s, 0.20 * s - scarfWave);
  ctx.stroke();

  // Mail sacks slung under the wing roots.
  ctx.fillStyle = '#a97c50';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 0.44 * s, 0.27 * s, 0.115 * s, 0.145 * s, side * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,44,24,0.6)'; ctx.lineWidth = Math.max(1, 0.018 * s); ctx.stroke();
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(side * 0.44 * s - 0.07 * s, 0.24 * s, 0.14 * s, 0.035 * s);
    ctx.fillStyle = '#a97c50';
  }

  // Fixed gear with spats, and DAWN POST lettered on the tail band.
  ctx.strokeStyle = dark; ctx.lineWidth = Math.max(2, 0.05 * s);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 0.14 * s, 0.46 * s); ctx.lineTo(side * 0.32 * s, 0.68 * s); ctx.stroke();
    ctx.fillStyle = '#2b2320';
    ctx.beginPath(); ctx.ellipse(side * 0.34 * s, 0.74 * s, 0.095 * s, 0.145 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = red;
    ctx.beginPath(); ctx.ellipse(side * 0.34 * s, 0.69 * s, 0.105 * s, 0.09 * s, 0, Math.PI, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#5a3a28';
  ctx.font = `700 ${Math.max(9, 0.13 * s)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('DAWN POST', 0, 0.46 * s);
  ctx.restore();
}

// --- Cockpit: windshield frame, cowling, prop blur, lit panel, stick -----
export function drawCockpit(ctx, plane, w, h, timeSec) {
  const horizonDip = plane.pitch * h * 0.55;
  // Engine cowling hump and spinning prop disc low in the windscreen.
  const cowlY = h * 0.665 + horizonDip * 0.25;
  const propR = w * 0.098;
  ctx.save();
  ctx.translate(w / 2, cowlY - propR * 0.55);
  ctx.rotate(plane.propAngle);
  ctx.fillStyle = 'rgba(40,30,26,0.10)';
  ctx.beginPath(); ctx.ellipse(0, 0, propR, propR, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(60,44,34,0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, propR, propR, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(52,38,30,0.34)';
  for (const a of [0, Math.PI / 2]) {
    ctx.save(); ctx.rotate(a);
    ctx.beginPath(); ctx.ellipse(0, -propR * 0.55, propR * 0.10, propR * 0.58, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  const cowlGrad = ctx.createLinearGradient(0, cowlY - 40, 0, h * 0.78);
  cowlGrad.addColorStop(0, '#b8432f'); cowlGrad.addColorStop(1, '#7e2c20');
  ctx.fillStyle = cowlGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.36, h * 0.80);
  ctx.quadraticCurveTo(w * 0.40, cowlY, w * 0.5, cowlY - h * 0.012);
  ctx.quadraticCurveTo(w * 0.60, cowlY, w * 0.64, h * 0.80);
  ctx.closePath(); ctx.fill();

  // Windshield pillars and top frame: you are inside something built.
  ctx.fillStyle = '#2c211c';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w * 0.085, 0); ctx.lineTo(w * 0.16, h * 0.78); ctx.lineTo(0, h * 0.86);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(w * 0.915, 0); ctx.lineTo(w * 0.84, h * 0.78); ctx.lineTo(w, h * 0.86);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, w, h * 0.045);
  ctx.fillStyle = 'rgba(255,205,150,0.16)';
  ctx.fillRect(w * 0.085, h * 0.045, 3, h * 0.72);
  ctx.fillRect(w * 0.912, h * 0.045, 3, h * 0.72);

  // Instrument panel across the bottom, warmly lit against the dawn.
  const panelY = h * 0.735;
  const panelGrad = ctx.createLinearGradient(0, panelY, 0, h);
  panelGrad.addColorStop(0, '#4a3628'); panelGrad.addColorStop(0.12, '#38281e');
  panelGrad.addColorStop(1, '#211712');
  ctx.fillStyle = panelGrad;
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, panelY + h * 0.05);
  ctx.quadraticCurveTo(w * 0.5, panelY - h * 0.045, w, panelY + h * 0.05);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,130,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, panelY + h * 0.05);
  ctx.quadraticCurveTo(w * 0.5, panelY - h * 0.045, w, panelY + h * 0.05);
  ctx.stroke();

  // The stick moves with your hand; the red button drops the mail. It is
  // painted before the gauges so it never hides the attitude ball.
  const stickBaseX = w * 0.5, stickBaseY = h * 1.005;
  const stickTopX = stickBaseX + plane.stickX * w * 0.045;
  const stickTopY = h * 0.862 - plane.stickY * h * 0.030;
  ctx.strokeStyle = '#191008'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(stickBaseX, stickBaseY); ctx.lineTo(stickTopX, stickTopY); ctx.stroke();
  ctx.strokeStyle = '#4d3520'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(stickBaseX, stickBaseY); ctx.lineTo(stickTopX, stickTopY); ctx.stroke();
  ctx.fillStyle = '#2a1c12';
  ctx.beginPath(); ctx.ellipse(stickTopX, stickTopY, 17, 12, plane.stickX * 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d84a35';
  ctx.beginPath(); ctx.arc(stickTopX, stickTopY - 8, 6, 0, Math.PI * 2); ctx.fill();

  const gaugeY = h * 0.885, gaugeR = h * 0.082;
  drawRoundGauge(ctx, w * 0.315, gaugeY, gaugeR, 'KNOTS',
    airspeedKnots(plane), 0, 200, [58, 182]);
  drawAttitudeBall(ctx, plane, w * 0.5, gaugeY, gaugeR * 1.12);
  drawRoundGauge(ctx, w * 0.685, gaugeY, gaugeR, 'ALT ×100 FT',
    altitudeFeet(plane) / 100, 0, 60, null);
  drawCompassCard(ctx, plane, w * 0.845, gaugeY, gaugeR * 0.92);
  drawThrottleQuadrant(ctx, plane, w * 0.155, gaugeY, gaugeR);

  // Panel placard, worn brass.
  ctx.fillStyle = 'rgba(216,178,110,0.9)';
  ctx.font = `700 ${Math.round(h * 0.02)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('RING RUNNER · DAWN POST No.3', w * 0.5, h * 0.775);
  void timeSec;
}

function gaugeFace(ctx, x, y, r, label) {
  const glow = ctx.createRadialGradient(x, y, r * 0.1, x, y, r * 1.25);
  glow.addColorStop(0, 'rgba(255,214,150,0.30)');
  glow.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14100d';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9a35f'; ctx.lineWidth = Math.max(2, r * 0.055); ctx.stroke();
  ctx.fillStyle = '#f2dfba';
  ctx.font = `700 ${Math.max(8, r * 0.175)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.66);
}

export function drawRoundGauge(ctx, x, y, r, label, value, min, max, warnBand) {
  gaugeFace(ctx, x, y, r, label);
  const startA = Math.PI * 0.75, sweep = Math.PI * 1.5;
  if (warnBand) {
    ctx.strokeStyle = 'rgba(216,74,53,0.85)'; ctx.lineWidth = r * 0.10;
    for (const [lo, hi] of [[min, warnBand[0]], [warnBand[1], max]]) {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.80, startA + sweep * (lo - min) / (max - min),
        startA + sweep * (hi - min) / (max - min));
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#f2dfba';
  ctx.font = `700 ${Math.max(8, r * 0.20)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i <= 10; i++) {
    const a = startA + sweep * i / 10;
    const tick = i % 5 === 0 ? r * 0.20 : r * 0.11;
    ctx.strokeStyle = '#e8d5ae'; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r * 0.88 - tick), y + Math.sin(a) * (r * 0.88 - tick));
    ctx.lineTo(x + Math.cos(a) * r * 0.88, y + Math.sin(a) * r * 0.88);
    ctx.stroke();
    if (i % 2 === 0) {
      const shown = Math.round(min + (max - min) * i / 10);
      ctx.fillText(String(shown), x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56);
    }
  }
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const na = startA + sweep * t;
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = Math.max(2.4, r * 0.05); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(na) * r * 0.16, y - Math.sin(na) * r * 0.16);
  ctx.lineTo(x + Math.cos(na) * r * 0.80, y + Math.sin(na) * r * 0.80);
  ctx.stroke();
  ctx.fillStyle = '#c9a35f';
  ctx.beginPath(); ctx.arc(x, y, r * 0.10, 0, Math.PI * 2); ctx.fill();
  ctx.textBaseline = 'alphabetic';
}

export function drawAttitudeBall(ctx, plane, x, y, r) {
  gaugeFace(ctx, x, y, r, 'HORIZON');
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.5;
  ctx.fillStyle = '#7fb2d9'; ctx.fillRect(-r, -r + pitchPx, r * 2, r);
  ctx.fillStyle = '#8a6238'; ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.fillStyle = '#f6e7c8'; ctx.fillRect(-r, pitchPx - 1.5, r * 2, 3);
  ctx.restore();
  // Fixed aeroplane symbol over the ball.
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = Math.max(2.6, r * 0.06); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.16, y);
  ctx.lineTo(x - r * 0.16, y + r * 0.14);
  ctx.moveTo(x + r * 0.55, y); ctx.lineTo(x + r * 0.16, y);
  ctx.lineTo(x + r * 0.16, y + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.arc(x, y, r * 0.06, 0, Math.PI * 2); ctx.fill();
}

export function drawCompassCard(ctx, plane, x, y, r) {
  gaugeFace(ctx, x, y, r, '');
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 4 - plane.heading;
    ctx.fillStyle = i === 0 ? '#ffb347' : '#e8d5ae';
    ctx.font = `700 ${Math.max(9, r * (i % 2 ? 0.19 : 0.26))}px "Trebuchet MS", sans-serif`;
    ctx.fillText(points[i], x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66);
  }
  ctx.fillStyle = '#d84a35';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.92); ctx.lineTo(x - r * 0.11, y - r * 0.70);
  ctx.lineTo(x + r * 0.11, y - r * 0.70); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2dfba';
  ctx.font = `700 ${Math.max(11, r * 0.30)}px "Trebuchet MS", sans-serif`;
  ctx.fillText(String(Math.round(headingDegrees(plane))).padStart(3, '0') + '°', x, y + r * 0.02);
  ctx.textBaseline = 'alphabetic';
}

export function drawThrottleQuadrant(ctx, plane, x, y, r) {
  ctx.fillStyle = '#241a12';
  ctx.beginPath();
  ctx.roundRect(x - r * 0.42, y - r * 1.05, r * 0.84, r * 2.1, r * 0.16);
  ctx.fill();
  ctx.strokeStyle = '#c9a35f'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#f2dfba';
  ctx.font = `700 ${Math.max(9, r * 0.20)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('THR', x, y - r * 1.18);
  const top = y - r * 0.82, bottom = y + r * 0.82;
  ctx.strokeStyle = 'rgba(242,223,186,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
  for (let i = 0; i <= 4; i++) {
    const ty = bottom - (bottom - top) * i / 4;
    ctx.strokeStyle = '#e8d5ae'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x - r * 0.22, ty); ctx.lineTo(x + r * 0.22, ty); ctx.stroke();
  }
  const leverY = bottom - (bottom - top) * plane.throttle;
  ctx.strokeStyle = '#191008'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, bottom + r * 0.1); ctx.lineTo(x, leverY); ctx.stroke();
  ctx.fillStyle = '#d84a35';
  ctx.beginPath(); ctx.arc(x, leverY, r * 0.20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,220,180,0.9)';
  ctx.beginPath(); ctx.arc(x - r * 0.06, leverY - r * 0.07, r * 0.07, 0, Math.PI * 2); ctx.fill();
}
