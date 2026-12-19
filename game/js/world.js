// world.js — the dawn valley itself: terrain height, the river, patchwork
// fields, the home runway, the mail village, pines and low cloud banks.
// Coordinates are metres: x east, z north, y up. Everything here is a pure
// function of position, so the valley is identical on every flight.

export const WORLD_EDGE = 3300;          // flyable square is ±WORLD_EDGE
export const RUNWAY = {
  x: -640, zNear: -1500, zFar: -420,    // strip runs north from zNear to zFar
  width: 46, elevation: 14, headingDeg: 0,
};
export const VILLAGE = { x: -470, z: -980 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Small deterministic hash noise: same hills every run, no stored map.
export function hashNoise(ix, iz) {
  let n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
export function valueNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hashNoise(ix, iz), b = hashNoise(ix + 1, iz);
  const c = hashNoise(ix, iz + 1), d = hashNoise(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// The river S-curves down the middle of the valley.
export function riverCenterX(z) {
  return 430 * Math.sin(z * 0.00052) + 190 * Math.sin(z * 0.00155 + 1.3);
}
export function distanceToRiver(x, z) {
  return Math.abs(x - riverCenterX(z));
}

function runwayFlatten(x, z) {
  const dx = Math.abs(x - RUNWAY.x);
  const dz = z < RUNWAY.zNear ? RUNWAY.zNear - z : z > RUNWAY.zFar ? z - RUNWAY.zFar : 0;
  const d = Math.hypot(Math.max(0, dx - 90), dz);
  return 1 - smoothstep(0, 340, d);      // 1 on the strip, fading outwards
}

export function terrainHeight(x, z) {
  const riverDist = distanceToRiver(x, z);
  const valleyFloor = 10 + 14 * valueNoise(x, z, 620);
  const ridge = 0.55 + 0.75 * valueNoise(x + 900, z - 400, 780);
  const mountains = Math.pow(smoothstep(430, 2500, riverDist), 1.55) * 470 * ridge;
  const endWalls = Math.pow(smoothstep(2350, 3300, Math.abs(z)), 2) * 340;
  const foothills = smoothstep(260, 900, riverDist) * 46 * valueNoise(x, z, 300);
  let h = valleyFloor + mountains + endWalls + foothills;
  // Carve the river channel below its banks.
  const channel = 1 - smoothstep(26, 120, riverDist);
  h = h * (1 - channel) + (-3) * channel;
  // Keep the home strip and village meadow flat and honest.
  const flat = runwayFlatten(x, z);
  h = h * (1 - flat) + RUNWAY.elevation * flat;
  return h;
}

export function isOverRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + 4 &&
    z >= RUNWAY.zNear - 6 && z <= RUNWAY.zFar + 6;
}
export function isOverWater(x, z) {
  return distanceToRiver(x, z) < 34 && terrainHeight(x, z) < 2;
}

// --- Colour: one dawn palette shared by fields, slopes and snow -----------
const FIELD_PALETTE = [
  [106, 160, 68], [128, 176, 76], [172, 168, 84], [196, 182, 102],
  [92, 144, 64], [150, 138, 80], [118, 166, 88], [206, 192, 118],
];
function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function groundColor(x, z, height, slope) {
  const jitter = 0.92 + 0.16 * hashNoise(Math.floor(x / 80), Math.floor(z / 80));
  let rgb;
  if (height > 292) {
    rgb = mixRgb([198, 208, 228], [246, 248, 255], smoothstep(292, 470, height));
  } else if (height > 150 || slope > 0.85) {
    rgb = mixRgb([86, 100, 84], [116, 114, 112], smoothstep(150, 320, height));
  } else if (height > 58) {
    rgb = mixRgb([84, 128, 66], [110, 138, 78], valueNoise(x, z, 420));
  } else {
    // Patchwork mail-country fields: big rectangles, hedgerow-dark edges.
    const fx = Math.floor((x + 4000) / 260), fz = Math.floor((z + 4000) / 210);
    const pick = Math.floor(hashNoise(fx * 3 + 11, fz * 7 + 5) * FIELD_PALETTE.length);
    rgb = FIELD_PALETTE[pick].slice();
    const edgeX = Math.abs(((x + 4000) % 260) - 130) > 122;
    const edgeZ = Math.abs(((z + 4000) % 210) - 105) > 97;
    if (edgeX || edgeZ) rgb = mixRgb(rgb, [62, 96, 52], 0.55);
  }
  if (distanceToRiver(x, z) < 60 && height < 6) {
    rgb = mixRgb([196, 178, 128], rgb, smoothstep(30, 60, distanceToRiver(x, z)));
  }
  return [rgb[0] * jitter, rgb[1] * jitter, rgb[2] * jitter];
}

// --- Set dressing, generated once from the same deterministic hash --------
export function buildPineForest(count = 520) {
  const trees = [];
  for (let i = 0; i < count * 3 && trees.length < count; i++) {
    const x = (hashNoise(i, 41) * 2 - 1) * 2900;
    const z = (hashNoise(i, 97) * 2 - 1) * 2900;
    const h = terrainHeight(x, z);
    if (h < 26 || h > 230) continue;                    // pines like the slopes
    if (distanceToRiver(x, z) < 90) continue;
    if (Math.abs(x - RUNWAY.x) < 170 && z > RUNWAY.zNear - 200 && z < RUNWAY.zFar + 200) continue;
    trees.push({ x, z, y: h, size: 13 + hashNoise(i, 7) * 15, tint: hashNoise(i, 13) });
  }
  return trees;
}

export function buildVillageHouses() {
  const houses = [];
  const wallTones = [[238, 226, 204], [232, 204, 178], [222, 214, 196], [240, 216, 190]];
  for (let i = 0; i < 26; i++) {
    const lane = i % 3;
    const x = VILLAGE.x + (lane - 1) * 86 + (hashNoise(i, 21) - 0.5) * 34;
    const z = VILLAGE.z - 260 + Math.floor(i / 3) * 62 + (hashNoise(i, 33) - 0.5) * 22;
    houses.push({
      x, z, y: terrainHeight(x, z),
      w: 20 + hashNoise(i, 3) * 12, d: 16 + hashNoise(i, 5) * 10,
      h: 9 + hashNoise(i, 9) * 6,
      wall: wallTones[i % wallTones.length],
      roof: i % 4 === 0 ? [150, 74, 58] : [116, 78, 66],
      litWindow: hashNoise(i, 17) > 0.35,
    });
  }
  // The little mail tower the whole valley navigates by.
  houses.push({
    x: VILLAGE.x + 40, z: VILLAGE.z + 40, y: terrainHeight(VILLAGE.x + 40, VILLAGE.z + 40),
    w: 16, d: 16, h: 44, wall: [236, 220, 196], roof: [150, 74, 58], litWindow: true, tower: true,
  });
  return houses;
}

export function buildCloudBanks(count = 22) {
  const clouds = [];
  for (let i = 0; i < count; i++) {
    clouds.push({
      x: (hashNoise(i, 51) * 2 - 1) * 3000,
      z: (hashNoise(i, 67) * 2 - 1) * 3000,
      y: 540 + hashNoise(i, 71) * 260,
      radius: 120 + hashNoise(i, 73) * 170,
      warmth: hashNoise(i, 79),
    });
  }
  return clouds;
}
