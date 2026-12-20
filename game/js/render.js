// render.js — painting the dawn valley on a 2D canvas: a real 3D camera
// projection, painter-sorted low-poly terrain with patchwork fields and
// snow peaks, the river ribbon, runway, glowing rings, village and pines.

import {
  terrainHeight, groundColor, riverCenterX, RUNWAY,
  buildPineForest, buildVillageHouses, buildCloudBanks,
} from './world.js';
import { drawChasePlane, drawCockpit } from './aircraft.js';

const HORIZON = [240, 186, 142];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createScenery() {
  return { trees: buildPineForest(), houses: buildVillageHouses(), clouds: buildCloudBanks() };
}

// Camera sits in the cockpit or trails behind the tail, never fighting you.
export function makeCamera(plane, look, w, h, timeSec) {
  let cam;
  if (plane.view === 'chase') {
    const back = 30, up = 10.5;
    cam = {
      x: plane.x - Math.sin(plane.heading) * back,
      y: plane.y + up - plane.pitch * 12,
      z: plane.z - Math.cos(plane.heading) * back,
      yaw: plane.heading + look.yaw * 0.7,
      pitch: plane.pitch * 0.55 - 0.10 + look.pitch,
      roll: plane.roll * 0.55,
    };
  } else {
    cam = {
      x: plane.x, y: plane.y + 2.1, z: plane.z,
      yaw: plane.heading + look.yaw,
      pitch: plane.pitch * 0.92 + look.pitch,
      roll: plane.roll * 0.88,
    };
  }
  if (plane.shake > 0.02) {
    cam.yaw += Math.sin(timeSec * 47) * 0.006 * plane.shake;
    cam.pitch += Math.cos(timeSec * 53) * 0.005 * plane.shake;
  }
  const cp = Math.cos(cam.pitch);
  cam.forward = { x: Math.sin(cam.yaw) * cp, y: Math.sin(cam.pitch), z: Math.cos(cam.yaw) * cp };
  const right0 = norm(cross({ x: 0, y: 1, z: 0 }, cam.forward));
  const up0 = cross(cam.forward, right0);
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  cam.right = {
    x: right0.x * cr - up0.x * sr, y: right0.y * cr - up0.y * sr, z: right0.z * cr - up0.z * sr,
  };
  cam.up = {
    x: right0.x * sr + up0.x * cr, y: right0.y * sr + up0.y * cr, z: right0.z * sr + up0.z * cr,
  };
  cam.focal = h * 0.94;
  cam.cx = w / 2; cam.cy = h / 2;
  return cam;
}

function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}
function norm(v) {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

// Project a world point; null when behind the near plane.
export function projectPoint(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cz = dx * cam.forward.x + dy * cam.forward.y + dz * cam.forward.z;
  if (cz < 1.2) return null;
  const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  return { x: cam.cx + cx / cz * cam.focal, y: cam.cy - cy / cz * cam.focal, depth: cz };
}

// Clip a world polygon against the near plane, then project what remains.
// Without this, the runway and the ground under the camera vanish whole
// whenever one corner slips behind you.
export function clipProjectPolygon(cam, points) {
  const NEAR = 1.1;
  let poly = points.map(([x, y, z]) => {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    return {
      cx: dx * cam.right.x + dy * cam.right.y + dz * cam.right.z,
      cy: dx * cam.up.x + dy * cam.up.y + dz * cam.up.z,
      cz: dx * cam.forward.x + dy * cam.forward.y + dz * cam.forward.z,
    };
  });
  const clipped = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (a.cz >= NEAR) clipped.push(a);
    if ((a.cz >= NEAR) !== (b.cz >= NEAR)) {
      const t = (NEAR - a.cz) / (b.cz - a.cz);
      clipped.push({
        cx: a.cx + (b.cx - a.cx) * t,
        cy: a.cy + (b.cy - a.cy) * t,
        cz: NEAR,
      });
    }
  }
  poly = clipped;
  if (poly.length < 3) return null;
  return poly.map((p) => ({
    x: cam.cx + p.cx / p.cz * cam.focal,
    y: cam.cy - p.cy / p.cz * cam.focal,
    depth: p.cz,
  }));
}

function fogged(rgb, dist) {
  const t = Math.min(0.78, 1 - Math.exp(-dist / 2400));
  const r = Math.round(rgb[0] + (HORIZON[0] - rgb[0]) * t);
  const g = Math.round(rgb[1] + (HORIZON[1] - rgb[1]) * t);
  const b = Math.round(rgb[2] + (HORIZON[2] - rgb[2]) * t);
  return `rgb(${r},${g},${b})`;
}

export function renderScene(ctx, w, h, plane, state, scenery, look, timeSec) {
  const cam = makeCamera(plane, look, w, h, timeSec);
  drawDawnSky(ctx, w, h, cam, timeSec);

  const drawables = [];
  collectTerrain(drawables, cam);
  collectRiver(drawables, cam, timeSec);
  collectRunway(drawables, cam, timeSec);
  collectVillage(drawables, cam, scenery.houses);
  collectForest(drawables, cam, scenery.trees);
  collectClouds(drawables, cam, scenery.clouds);
  for (const ring of state.rings) collectRing(drawables, cam, ring, state, timeSec);
  for (const target of state.targets) collectDropTarget(drawables, cam, target, timeSec);
  for (const parcel of state.parcels) collectParcel(drawables, cam, parcel);

  drawables.sort((a, b) => b.depth - a.depth);
  for (const item of drawables) item.paint(ctx);

  if (plane.view === 'chase') {
    const bob = Math.sin(timeSec * 2.1) * 3;
    drawChasePlane(ctx, plane, w / 2, h * 0.60 + bob, h * 0.145, timeSec);
  } else {
    drawCockpit(ctx, plane, w, h, timeSec);
  }
  return cam;
}

function drawDawnSky(ctx, w, h, cam, timeSec) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#1d2a52');
  grad.addColorStop(0.34, '#46538a');
  grad.addColorStop(0.55, '#a06a8c');
  grad.addColorStop(0.72, '#e8907a');
  grad.addColorStop(0.86, '#f7bd8a');
  grad.addColorStop(1, '#f2c491');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Last stars overhead, deterministic so they never twinkle-cheat.
  ctx.fillStyle = 'rgba(255,244,220,0.8)';
  for (let i = 0; i < 90; i++) {
    const az = (i * 137.5) % 360, el = 18 + ((i * 53) % 62);
    const dir = {
      x: Math.sin(az * Math.PI / 180) * Math.cos(el * Math.PI / 180),
      y: Math.sin(el * Math.PI / 180),
      z: Math.cos(az * Math.PI / 180) * Math.cos(el * Math.PI / 180),
    };
    const cz = dir.x * cam.forward.x + dir.y * cam.forward.y + dir.z * cam.forward.z;
    if (cz < 0.25) continue;
    const cx = dir.x * cam.right.x + dir.y * cam.right.y + dir.z * cam.right.z;
    const cy = dir.x * cam.up.x + dir.y * cam.up.y + dir.z * cam.up.z;
    const sx = cam.cx + cx / cz * cam.focal, sy = cam.cy - cy / cz * cam.focal;
    if (sx < 0 || sx > w || sy < 0 || sy > h * 0.55) continue;
    ctx.globalAlpha = clamp((el - 14) / 60, 0, 0.85);
    ctx.fillRect(sx, sy, i % 7 === 0 ? 2.4 : 1.4, i % 7 === 0 ? 2.4 : 1.4);
  }
  ctx.globalAlpha = 1;

  // The sun just clearing the eastern ridge: disc plus a wide warm halo.
  const sunAz = 68 * Math.PI / 180, sunEl = 6.5 * Math.PI / 180;
  const sunDir = {
    x: Math.sin(sunAz) * Math.cos(sunEl), y: Math.sin(sunEl),
    z: Math.cos(sunAz) * Math.cos(sunEl),
  };
  const scz = sunDir.x * cam.forward.x + sunDir.y * cam.forward.y + sunDir.z * cam.forward.z;
  if (scz > 0.08) {
    const scx = sunDir.x * cam.right.x + sunDir.y * cam.right.y + sunDir.z * cam.right.z;
    const scy = sunDir.x * cam.up.x + sunDir.y * cam.up.y + sunDir.z * cam.up.z;
    const sx = cam.cx + scx / scz * cam.focal, sy = cam.cy - scy / scz * cam.focal;
    const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, h * 0.62);
    halo.addColorStop(0, 'rgba(255,214,150,0.85)');
    halo.addColorStop(0.18, 'rgba(255,176,110,0.42)');
    halo.addColorStop(1, 'rgba(255,160,100,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffe9bd';
    ctx.beginPath(); ctx.arc(sx, sy, h * 0.035, 0, Math.PI * 2); ctx.fill();
  }
  void timeSec;
}

function collectTerrain(drawables, cam) {
  const CELL = 78, RADIUS = 2550;
  const gx0 = Math.floor((cam.x - RADIUS) / CELL), gx1 = Math.ceil((cam.x + RADIUS) / CELL);
  const gz0 = Math.floor((cam.z - RADIUS) / CELL), gz1 = Math.ceil((cam.z + RADIUS) / CELL);
  const nx = gx1 - gx0 + 1, nz = gz1 - gz0 + 1;
  const heights = new Float32Array(nx * nz);
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      heights[iz * nx + ix] = terrainHeight((gx0 + ix) * CELL, (gz0 + iz) * CELL);
    }
  }
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const x = (gx0 + ix) * CELL, z = (gz0 + iz) * CELL;
      const cxm = x + CELL / 2, czm = z + CELL / 2;
      const dist = Math.hypot(cxm - cam.x, czm - cam.z);
      if (dist > RADIUS) continue;
      const h00 = heights[iz * nx + ix], h10 = heights[iz * nx + ix + 1];
      const h01 = heights[(iz + 1) * nx + ix], h11 = heights[(iz + 1) * nx + ix + 1];
      const hMid = (h00 + h10 + h01 + h11) / 4;
      const centre = projectPoint(cam, cxm, hMid, czm);
      const corners = clipProjectPolygon(cam, [
        [x, h00, z], [x + CELL, h10, z], [x + CELL, h11, z + CELL], [x, h01, z + CELL],
      ]);
      if (!corners) continue;
      const depth = centre ? centre.depth
        : Math.min(...corners.map((c) => c.depth));
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / CELL;
      // Dawn light rakes in from the east: east-facing slopes glow.
      const eastLight = clamp(1 + (h00 - h10) / CELL * 0.55, 0.72, 1.28);
      const base = groundColor(cxm, czm, hMid, slope);
      const lit = [base[0] * eastLight, base[1] * eastLight, base[2] * eastLight];
      const fill = fogged(lit, dist);
      drawables.push({
        depth,
        paint(ctx) {
          ctx.fillStyle = fill;
          ctx.strokeStyle = fill;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(corners[0].x, corners[0].y);
          for (let i = 1; i < corners.length; i++) ctx.lineTo(corners[i].x, corners[i].y);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        },
      });
    }
  }
}

function collectRiver(drawables, cam, timeSec) {
  const STEP = 25, HALF = 40;
  const z0 = Math.floor((cam.z - 2600) / STEP) * STEP;
  for (let z = z0; z < cam.z + 2600; z += STEP) {
    const cxA = riverCenterX(z), cxB = riverCenterX(z + STEP);
    const midX = (cxA + cxB) / 2, midZ = z + STEP / 2;
    if (Math.hypot(midX - cam.x, midZ - cam.z) > 2650) continue;
    const corners = clipProjectPolygon(cam, [
      [cxA - HALF, 0.9, z], [cxA + HALF, 0.9, z],
      [cxB + HALF, 0.9, z + STEP], [cxB - HALF, 0.9, z + STEP],
    ]);
    if (!corners) continue;
    const centre = projectPoint(cam, midX, 0.9, midZ);
    const shimmer = 0.5 + 0.5 * Math.sin(timeSec * 1.4 + z * 0.01);
    const dist = Math.hypot(midX - cam.x, midZ - cam.z);
    const fill = fogged([70 + shimmer * 9, 132 + shimmer * 8, 160], dist);
    drawables.push({
      depth: (centre ? centre.depth : Math.min(...corners.map((c) => c.depth))) - 20,
      paint(ctx) {
        ctx.fillStyle = fill;
        ctx.strokeStyle = fill;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        for (let i = 1; i < corners.length; i++) ctx.lineTo(corners[i].x, corners[i].y);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      },
    });
  }
}

function quadDrawable(drawables, cam, points, fill, depthBias = 0) {
  const projected = clipProjectPolygon(cam, points);
  if (!projected) return;
  const depth = projected.reduce((sum, p) => sum + p.depth, 0) / projected.length + depthBias;
  drawables.push({
    depth,
    paint(ctx) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(projected[0].x, projected[0].y);
      for (let i = 1; i < projected.length; i++) ctx.lineTo(projected[i].x, projected[i].y);
      ctx.closePath(); ctx.fill();
    },
  });
}

function collectRunway(drawables, cam, timeSec) {
  const { x, zNear, zFar, width, elevation } = RUNWAY;
  const y = elevation + 0.35, hw = width / 2;
  if (Math.hypot(x - cam.x, (zNear + zFar) / 2 - cam.z) > 3200) return;
  // Apron and asphalt in short segments with a firm depth bias, so painter
  // sorting stays local and a foreground meadow cell can never paint a
  // green band across the strip it sits in.
  for (let z = zNear - 26; z < zFar + 26; z += 30) {
    const z2 = Math.min(z + 30, zFar + 26);
    quadDrawable(drawables, cam,
      [[x - hw - 7, y - 0.1, z], [x + hw + 7, y - 0.1, z],
       [x + hw + 7, y - 0.1, z2], [x - hw - 7, y - 0.1, z2]],
      'rgba(96,110,66,0.9)', -78);
    const az = Math.max(z, zNear), az2 = Math.min(z2, zFar);
    if (az2 > az) {
      quadDrawable(drawables, cam,
        [[x - hw, y, az], [x + hw, y, az], [x + hw, y, az2], [x - hw, y, az2]],
        '#3d4148', -82);
      for (const side of [-1, 1]) {
        quadDrawable(drawables, cam,
          [[x + side * (hw - 1.6), y + 0.1, az], [x + side * hw, y + 0.1, az],
           [x + side * hw, y + 0.1, az2], [x + side * (hw - 1.6), y + 0.1, az2]],
          '#e9e4d2', -86);
      }
    }
  }
  // Threshold piano keys at both ends.
  for (const endZ of [zNear + 26, zFar - 26]) {
    for (let i = -2; i <= 2; i++) {
      quadDrawable(drawables, cam,
        [[x + i * 8 - 2.4, y + 0.12, endZ - 17], [x + i * 8 + 2.4, y + 0.12, endZ - 17],
         [x + i * 8 + 2.4, y + 0.12, endZ + 17], [x + i * 8 - 2.4, y + 0.12, endZ + 17]],
        '#e9e4d2', -38);
    }
  }
  // Centreline dashes marching away from you.
  for (let z = zNear + 70; z < zFar - 60; z += 74) {
    quadDrawable(drawables, cam,
      [[x - 1.5, y + 0.12, z], [x + 1.5, y + 0.12, z],
       [x + 1.5, y + 0.12, z + 38], [x - 1.5, y + 0.12, z + 38]],
      '#f4ecd4', -38);
  }
  // Edge lights still burning at dawn, and a windsock by the threshold.
  for (let z = zNear; z <= zFar; z += 108) {
    for (const side of [-1, 1]) {
      const p = projectPoint(cam, x + side * (hw + 4), y + 1.6, z);
      if (!p) continue;
      const r = clamp(260 / p.depth, 1.2, 5);
      drawables.push({
        depth: p.depth - 6,
        paint(ctx) {
          ctx.fillStyle = 'rgba(255,196,110,0.35)';
          ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffd98f';
          ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        },
      });
    }
  }
  const sockBase = projectPoint(cam, x + hw + 26, y, zNear + 120);
  const sockTop = projectPoint(cam, x + hw + 26, y + 17, zNear + 120);
  if (sockBase && sockTop) {
    const flutter = Math.sin(timeSec * 6) * 2.2;
    drawables.push({
      depth: sockBase.depth - 6,
      paint(ctx) {
        ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
        ctx.fillStyle = '#e07b39';
        ctx.beginPath();
        ctx.moveTo(sockTop.x, sockTop.y);
        ctx.lineTo(sockTop.x + 30, sockTop.y + 4 + flutter);
        ctx.lineTo(sockTop.x, sockTop.y + 9);
        ctx.closePath(); ctx.fill();
      },
    });
  }
}

function collectVillage(drawables, cam, houses) {
  for (const house of houses) {
    const dist = Math.hypot(house.x - cam.x, house.z - cam.z);
    if (dist > 2400) continue;
    const hw = house.w / 2, hd = house.d / 2, y0 = house.y, y1 = house.y + house.h;
    const corners = {
      sw: [house.x - hw, y0, house.z - hd], se: [house.x + hw, y0, house.z - hd],
      ne: [house.x + hw, y0, house.z + hd], nw: [house.x - hw, y0, house.z + hd],
      swT: [house.x - hw, y1, house.z - hd], seT: [house.x + hw, y1, house.z - hd],
      neT: [house.x + hw, y1, house.z + hd], nwT: [house.x - hw, y1, house.z + hd],
      ridgeS: [house.x, y1 + house.h * 0.42, house.z - hd],
      ridgeN: [house.x, y1 + house.h * 0.42, house.z + hd],
    };
    const shade = (rgb, f) => fogged([rgb[0] * f, rgb[1] * f, rgb[2] * f], dist);
    quadDrawable(drawables, cam, [corners.sw, corners.se, corners.seT, corners.swT], shade(house.wall, 0.82));
    quadDrawable(drawables, cam, [corners.se, corners.ne, corners.neT, corners.seT], shade(house.wall, 1.05));
    quadDrawable(drawables, cam, [corners.ne, corners.nw, corners.nwT, corners.neT], shade(house.wall, 0.92));
    quadDrawable(drawables, cam, [corners.nw, corners.sw, corners.swT, corners.nwT], shade(house.wall, 0.7));
    quadDrawable(drawables, cam, [corners.swT, corners.ridgeS, corners.ridgeN, corners.nwT], shade(house.roof, 0.78), -1);
    quadDrawable(drawables, cam, [corners.seT, corners.neT, corners.ridgeN, corners.ridgeS], shade(house.roof, 1.08), -1);
    if (house.litWindow && dist < 1500) {
      const win = projectPoint(cam, house.x + hw + 0.3, y0 + house.h * 0.55, house.z);
      if (win) {
        const r = clamp(150 / win.depth, 1, 4.5);
        drawables.push({
          depth: win.depth - 2,
          paint(ctx) {
            ctx.fillStyle = 'rgba(255,206,120,0.95)';
            ctx.fillRect(win.x - r, win.y - r, r * 2, r * 2.4);
          },
        });
      }
    }
  }
}

function collectForest(drawables, cam, trees) {
  for (const tree of trees) {
    const dist = Math.hypot(tree.x - cam.x, tree.z - cam.z);
    if (dist > 1700) continue;
    const base = projectPoint(cam, tree.x, tree.y, tree.z);
    const tip = projectPoint(cam, tree.x, tree.y + tree.size, tree.z);
    if (!base || !tip) continue;
    const halfW = clamp(tree.size * 0.34 * cam.focal / base.depth, 1, 60);
    const green = fogged([34 + tree.tint * 26, 74 + tree.tint * 30, 46], dist);
    const greenDark = fogged([24, 56, 36], dist);
    drawables.push({
      depth: base.depth,
      paint(ctx) {
        ctx.fillStyle = greenDark;
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y + (base.y - tip.y) * 0.34);
        ctx.lineTo(base.x + halfW, base.y);
        ctx.lineTo(base.x - halfW, base.y);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = green;
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(base.x + halfW * 0.72, tip.y + (base.y - tip.y) * 0.72);
        ctx.lineTo(base.x - halfW * 0.72, tip.y + (base.y - tip.y) * 0.72);
        ctx.closePath(); ctx.fill();
      },
    });
  }
}

function collectClouds(drawables, cam, clouds) {
  for (const cloud of clouds) {
    const p = projectPoint(cam, cloud.x, cloud.y, cloud.z);
    if (!p || p.depth > 5200) continue;
    const r = clamp(cloud.radius * cam.focal / p.depth, 8, 420);
    if (p.x < -r * 2 || p.x > cam.cx * 2 + r * 2 || p.y < -r || p.y > cam.cy * 2 + r) continue;
    const warm = cloud.warmth;
    drawables.push({
      depth: p.depth + 4000,      // cloud banks sit behind the peaks they crown
      paint(ctx) {
        for (let i = 0; i < 5; i++) {
          const ox = (i - 2) * r * 0.42;
          const oy = Math.sin(i * 2.3 + cloud.x) * r * 0.10;
          const rr = r * (0.42 + 0.16 * Math.cos(i * 1.7));
          const grad = ctx.createRadialGradient(p.x + ox, p.y + oy - rr * 0.3, 0, p.x + ox, p.y + oy, rr);
          grad.addColorStop(0, `rgba(255,${226 + Math.round(warm * 18)},${196 + Math.round(warm * 30)},0.34)`);
          grad.addColorStop(1, 'rgba(246,190,170,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(p.x + ox, p.y + oy, rr * 1.5, rr * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    });
  }
}

function collectRing(drawables, cam, ring, state, timeSec) {
  const isNext = state.rings[state.ringIndex] === ring;
  const centre = projectPoint(cam, ring.x, ring.y, ring.z);
  if (!centre || centre.depth > 4200) return;
  const pulse = isNext ? 1 + Math.sin(timeSec * 3.4) * 0.045 : 1;
  const points = [];
  for (let i = 0; i <= 44; i++) {
    const a = i / 44 * Math.PI * 2;
    const p = projectPoint(cam,
      ring.x + Math.cos(a) * ring.radius * pulse,
      ring.y + Math.sin(a) * ring.radius * pulse, ring.z);
    if (!p) return;
    points.push(p);
  }
  const ground = projectPoint(cam, ring.x, terrainHeight(ring.x, ring.z), ring.z);
  const colour = ring.passed ? 'rgba(120,220,150,0.45)'
    : isNext ? '#ffc44d' : 'rgba(94,209,196,0.55)';
  const lineWidth = clamp(1500 / centre.depth, 2.2, 15);
  drawables.push({
    depth: centre.depth - 4,
    paint(ctx) {
      if (isNext && ground) {
        const beam = ctx.createLinearGradient(0, centre.y, 0, ground.y);
        beam.addColorStop(0, 'rgba(255,196,77,0.30)');
        beam.addColorStop(1, 'rgba(255,196,77,0)');
        ctx.fillStyle = beam;
        const bw = clamp(900 / centre.depth, 2, 26);
        ctx.fillRect(centre.x - bw / 2, centre.y, bw, Math.max(0, ground.y - centre.y));
      }
      ctx.save();
      ctx.strokeStyle = colour;
      ctx.lineWidth = lineWidth;
      ctx.shadowColor = colour;
      ctx.shadowBlur = isNext ? 22 : 8;
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (const p of points) ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,246,220,0.9)';
      ctx.lineWidth = Math.max(1.2, lineWidth * 0.34);
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.restore();
      if (isNext) {
        ctx.fillStyle = 'rgba(255,196,77,0.10)';
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (const p of points) ctx.lineTo(p.x, p.y);
        ctx.closePath(); ctx.fill();
      }
    },
  });
}

function collectDropTarget(drawables, cam, target, timeSec) {
  const centre = projectPoint(cam, target.x, target.y + 1, target.z);
  if (!centre || centre.depth > 3600) return;
  for (const [radius, colour] of [
    [target.radius, target.hit ? 'rgba(120,220,150,0.75)' : 'rgba(216,74,53,0.85)'],
    [target.radius * 0.62, 'rgba(246,238,218,0.9)'],
    [target.radius * 0.30, target.hit ? 'rgba(120,220,150,0.9)' : 'rgba(216,74,53,0.95)'],
  ]) {
    const points = [];
    let ok = true;
    for (let i = 0; i <= 36; i++) {
      const a = i / 36 * Math.PI * 2;
      const px = target.x + Math.cos(a) * radius, pz = target.z + Math.sin(a) * radius;
      const p = projectPoint(cam, px, terrainHeight(px, pz) + 1.2, pz);
      if (!p) { ok = false; break; }
      points.push(p);
    }
    if (!ok) continue;
    drawables.push({
      depth: centre.depth - 20,
      paint(ctx) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = clamp(700 / centre.depth, 1.6, 8);
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (const p of points) ctx.lineTo(p.x, p.y);
        ctx.stroke();
      },
    });
  }
  // A little flag so the farm reads from altitude.
  const poleTop = projectPoint(cam, target.x, target.y + 26, target.z);
  if (poleTop) {
    const wave = Math.sin(timeSec * 5 + target.x) * 3;
    drawables.push({
      depth: centre.depth - 5,
      paint(ctx) {
        ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
        ctx.fillStyle = target.hit ? '#5ec878' : '#d84a35';
        ctx.beginPath();
        ctx.moveTo(poleTop.x, poleTop.y);
        ctx.lineTo(poleTop.x + clamp(2600 / centre.depth, 8, 34), poleTop.y + 5 + wave);
        ctx.lineTo(poleTop.x, poleTop.y + 11);
        ctx.closePath(); ctx.fill();
      },
    });
  }
}

function collectParcel(drawables, cam, parcel) {
  const p = projectPoint(cam, parcel.x, parcel.y, parcel.z);
  if (!p) return;
  const s = clamp(900 / p.depth, 2, 26);
  drawables.push({
    depth: p.depth - 6,
    paint(ctx) {
      if (!parcel.landed) {
        ctx.fillStyle = '#e8eef2';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - s * 1.15, s * 1.25, s * 0.55, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(60,50,40,0.7)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p.x - s * 1.2, p.y - s * 1.15); ctx.lineTo(p.x, p.y - s * 0.2);
        ctx.moveTo(p.x + s * 1.2, p.y - s * 1.15); ctx.lineTo(p.x, p.y - s * 0.2);
        ctx.stroke();
      }
      ctx.fillStyle = '#a97c50';
      ctx.fillRect(p.x - s * 0.55, p.y - s * 0.4, s * 1.1, s * 0.85);
      ctx.strokeStyle = '#6e4c2a'; ctx.lineWidth = 1.4;
      ctx.strokeRect(p.x - s * 0.55, p.y - s * 0.4, s * 1.1, s * 0.85);
      ctx.beginPath();
      ctx.moveTo(p.x - s * 0.55, p.y); ctx.lineTo(p.x + s * 0.55, p.y);
      ctx.stroke();
    },
  });
}

// Objective diamond pinned to the screen edge when the goal is out of view.
export function drawObjectiveMarker(ctx, w, h, cam, plane, objective) {
  if (!objective) return;
  const dist = Math.hypot(objective.x - plane.x, objective.y - plane.y, objective.z - plane.z);
  const p = projectPoint(cam, objective.x, objective.y, objective.z);
  let mx, my, onScreen = false;
  if (p && p.x > 40 && p.x < w - 40 && p.y > 70 && p.y < h - 120) {
    mx = p.x; my = p.y; onScreen = true;
  } else {
    const dx = objective.x - cam.x, dy = objective.y - cam.y, dz = objective.z - cam.z;
    let cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
    let cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
    const cz = dx * cam.forward.x + dy * cam.forward.y + dz * cam.forward.z;
    if (cz < 0) { cx = -cx; cy = -cy; }
    const angle = Math.atan2(-cy, cx);
    mx = w / 2 + Math.cos(angle) * w * 0.40;
    my = h / 2 + Math.sin(angle) * h * 0.34;
    mx = clamp(mx, 56, w - 56); my = clamp(my, 96, h - 150);
  }
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(255,196,77,0.92)';
  ctx.strokeStyle = '#5a3a10'; ctx.lineWidth = 2;
  const r = onScreen ? 11 : 13;
  ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
  ctx.strokeRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
  ctx.restore();
  ctx.fillStyle = 'rgba(20,16,12,0.72)';
  const label = `${objective.label} · ${Math.round(dist)} m`;
  ctx.font = '700 17px "Trebuchet MS", sans-serif';
  const tw = ctx.measureText(label).width;
  ctx.beginPath();
  ctx.roundRect(mx - tw / 2 - 10, my + 18, tw + 20, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#ffe2ae';
  ctx.textAlign = 'center';
  ctx.fillText(label, mx, my + 38);
}
