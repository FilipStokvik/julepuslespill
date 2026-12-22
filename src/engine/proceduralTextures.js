import * as THREE from 'three';

const textureCache = new Map();

function makeNoise2D(seed = 1337) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = seed >>> 0;
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function grad(hash, x, y) {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2 * v : 2 * v);
  }

  return function noise(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);
    const aa = perm[perm[X] + Y];
    const ab = perm[perm[X] + Y + 1];
    const ba = perm[perm[X + 1] + Y];
    const bb = perm[perm[X + 1] + Y + 1];
    const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
    const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
    return lerp(x1, x2, v) * 0.5 + 0.5;
  };
}

function fbm(noise, x, y, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += noise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function configureTexture(tex, repeatX = 1, repeatY = 1, isColor = true) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const WOOD_PALETTES = {
  'cabin-timber': {
    base: [72, 46, 30],
    dark: [40, 24, 15],
    light: [108, 72, 46],
    planks: 5,
    roughMin: 118,
    roughMax: 182,
    seed: 101,
  },
  walnut: {
    base: [108, 73, 47],
    dark: [64, 41, 25],
    light: [148, 106, 70],
    planks: 6,
    roughMin: 94,
    roughMax: 158,
    seed: 202,
  },
  'pale-oak': {
    base: [198, 169, 132],
    dark: [152, 122, 86],
    light: [226, 203, 168],
    planks: 6,
    roughMin: 116,
    roughMax: 175,
    seed: 303,
  },
  cedar: {
    base: [142, 97, 66],
    dark: [92, 60, 40],
    light: [182, 134, 96],
    planks: 7,
    roughMin: 140,
    roughMax: 215,
    seed: 404,
  },
};

export function getWoodPBR(variant = 'walnut') {
  const key = `wood:${variant}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const cfg = WOOD_PALETTES[variant] || WOOD_PALETTES.walnut;
  const size = 512;
  const colorCanvas = createCanvas(size, size);
  const bumpCanvas = createCanvas(size, size);
  const roughCanvas = createCanvas(size, size);

  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  const noise = makeNoise2D(cfg.seed);
  const plankH = size / cfg.planks;

  for (let y = 0; y < size; y++) {
    const plankIdx = Math.floor(y / plankH);
    const localY = (y % plankH) / plankH;
    const plankShiftX = plankIdx * 17.3;
    const plankShiftY = plankIdx * 31.7;
    const plankTone = ((plankIdx * 37) % 11) / 11 - 0.5; // slight tone shift per board

    const distToSeam = Math.min(localY, 1 - localY) * plankH;
    const seamMask = distToSeam < 2.4 ? distToSeam / 2.4 : 1.0;

    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const ny = y / size;

      const warp = fbm(noise, nx * 2.2 + plankShiftX, ny * 4.5 + plankShiftY, 3) * 0.42;
      const ringVal = Math.sin((ny * 10 + warp * 5.2 + plankShiftY) * Math.PI);
      const ring = ringVal * 0.5 + 0.5;
      const fineFiber = fbm(noise, nx * 46 + plankShiftX, ny * 10 + plankShiftY, 4);
      const pores = noise(nx * 120 + plankShiftX, ny * 22);

      let grain = 0.22 + ring * 0.34 + fineFiber * 0.38 + (pores > 0.78 ? -0.11 : 0.03);
      grain = Math.max(0.06, Math.min(0.95, grain + plankTone * 0.1));

      // Mix dark -> base -> light
      let r, g, b;
      if (grain < 0.5) {
        const t = grain * 2;
        r = cfg.dark[0] + (cfg.base[0] - cfg.dark[0]) * t;
        g = cfg.dark[1] + (cfg.base[1] - cfg.dark[1]) * t;
        b = cfg.dark[2] + (cfg.base[2] - cfg.dark[2]) * t;
      } else {
        const t = (grain - 0.5) * 2;
        r = cfg.base[0] + (cfg.light[0] - cfg.base[0]) * t;
        g = cfg.base[1] + (cfg.light[1] - cfg.base[1]) * t;
        b = cfg.base[2] + (cfg.light[2] - cfg.base[2]) * t;
      }

      // Darken plank groove seam
      const seamFactor = 0.45 + 0.55 * seamMask;
      r *= seamFactor;
      g *= seamFactor;
      b *= seamFactor;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.min(255, Math.max(0, r));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      cImg.data[idx + 3] = 255;

      const bumpVal = Math.floor((grain * 0.65 + (pores > 0.75 ? 0.15 : 0.35)) * seamMask * 255);
      bImg.data[idx] = bumpVal;
      bImg.data[idx + 1] = bumpVal;
      bImg.data[idx + 2] = bumpVal;
      bImg.data[idx + 3] = 255;

      const roughVal = Math.floor(
        cfg.roughMin + (cfg.roughMax - cfg.roughMin) * (1 - grain * 0.65 + (1 - seamMask) * 0.35)
      );
      const rc = Math.min(255, Math.max(0, roughVal));
      rImg.data[idx] = rc;
      rImg.data[idx + 1] = rc;
      rImg.data[idx + 2] = rc;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const result = {
    map: configureTexture(new THREE.CanvasTexture(colorCanvas), 2, 2, true),
    bumpMap: configureTexture(new THREE.CanvasTexture(bumpCanvas), 2, 2, false),
    roughnessMap: configureTexture(new THREE.CanvasTexture(roughCanvas), 2, 2, false),
  };
  textureCache.set(key, result);
  return result;
}

export function getWoolRugPBR() {
  const key = 'wool-rug';
  if (textureCache.has(key)) return textureCache.get(key);

  const size = 512;
  const colorCanvas = createCanvas(size, size);
  const bumpCanvas = createCanvas(size, size);
  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const noise = makeNoise2D(707);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Chunky woven Scandinavian wool pattern
      const cellX = (x % 16) / 16;
      const cellY = (y % 8) / 8;
      const rowAlt = Math.floor(y / 8) % 2;
      const shiftedX = ((x + rowAlt * 8) % 16) / 16;
      const braid = Math.sin(shiftedX * Math.PI) * Math.sin(cellY * Math.PI);
      const woolFuzz = fbm(noise, x * 0.14, y * 0.14, 3);
      const macroVar = fbm(noise, x * 0.015, y * 0.015, 2);

      // Subtle Scandinavian geometric woven diamond accent
      const diagA = Math.abs(((x + y) % 128) - 64) / 64;
      const diagB = Math.abs(((x - y + 512) % 128) - 64) / 64;
      const diamond = diagA < 0.055 || diagB < 0.055 ? 0.14 : 0;

      const shade = 0.78 + braid * 0.22 + (woolFuzz - 0.5) * 0.14 + (macroVar - 0.5) * 0.08 - diamond;
      const r = Math.min(255, Math.max(0, 224 * shade));
      const g = Math.min(255, Math.max(0, 214 * shade));
      const b = Math.min(255, Math.max(0, 196 * shade));

      const idx = (y * size + x) * 4;
      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = b;
      cImg.data[idx + 3] = 255;

      const bump = Math.min(255, Math.max(0, Math.floor((braid * 0.72 + woolFuzz * 0.28) * 255)));
      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const result = {
    map: configureTexture(new THREE.CanvasTexture(colorCanvas), 4.5, 3.6, true),
    bumpMap: configureTexture(new THREE.CanvasTexture(bumpCanvas), 4.5, 3.6, false),
  };
  textureCache.set(key, result);
  return result;
}

export function getFeltMatPBR(hexColor = '#ded6c7') {
  const key = `felt:${hexColor}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const baseColor = new THREE.Color(hexColor);
  const br = baseColor.r * 255;
  const bg = baseColor.g * 255;
  const bb = baseColor.b * 255;

  const size = 256;
  const cCanvas = createCanvas(size, size);
  const bCanvas = createCanvas(size, size);
  const cCtx = cCanvas.getContext('2d');
  const bCtx = bCanvas.getContext('2d');
  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const noise = makeNoise2D(909);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const f1 = noise(x * 0.35, y * 0.35);
      const f2 = fbm(noise, x * 0.08, y * 0.08, 3);
      const v = 0.91 + (f1 - 0.5) * 0.12 + (f2 - 0.5) * 0.1;
      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.min(255, Math.max(0, br * v));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, bg * v));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, bb * v));
      cImg.data[idx + 3] = 255;

      const bv = Math.floor((f1 * 0.6 + f2 * 0.4) * 255);
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const result = {
    map: configureTexture(new THREE.CanvasTexture(cCanvas), 3, 2, true),
    bumpMap: configureTexture(new THREE.CanvasTexture(bCanvas), 3, 2, false),
  };
  textureCache.set(key, result);
  return result;
}

export function getCardboardSidePBR() {
  const key = 'cardboard-side';
  if (textureCache.has(key)) return textureCache.get(key);

  const w = 256;
  const h = 64;
  const cCanvas = createCanvas(w, h);
  const bCanvas = createCanvas(w, h);
  const cCtx = cCanvas.getContext('2d');
  const bCtx = bCanvas.getContext('2d');
  const cImg = cCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);
  const noise = makeNoise2D(555);

  for (let y = 0; y < h; y++) {
    const layerWave = Math.sin((y / h) * Math.PI * 10) * 0.08;
    // Slight lighter paper cap near top edge, rich compressed recycled grey-kraft core
    const topCap = y > h * 0.84 ? 0.12 : 0;
    for (let x = 0; x < w; x++) {
      const fibers = fbm(noise, x * 0.12, y * 0.48, 3);
      const speck = noise(x * 0.65, y * 0.9);
      const tone = 0.74 + layerWave + (fibers - 0.5) * 0.24 + (speck > 0.78 ? -0.14 : 0) + topCap;

      const idx = (y * w + x) * 4;
      cImg.data[idx] = Math.min(255, Math.max(0, 178 * tone));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, 165 * tone));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, 146 * tone));
      cImg.data[idx + 3] = 255;

      const bv = Math.min(255, Math.max(0, Math.floor((0.5 + layerWave * 2 + (fibers - 0.5) * 0.6) * 255)));
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const result = {
    map: configureTexture(new THREE.CanvasTexture(cCanvas), 2, 1, true),
    bumpMap: configureTexture(new THREE.CanvasTexture(bCanvas), 2, 1, false),
  };
  textureCache.set(key, result);
  return result;
}

export function getCardboardBackTexture() {
  const key = 'cardboard-back';
  if (textureCache.has(key)) return textureCache.get(key);

  const size = 256;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const noise = makeNoise2D(818);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const f = fbm(noise, x * 0.08, y * 0.08, 3);
      const speck = noise(x * 0.45, y * 0.45);
      const v = 0.88 + (f - 0.5) * 0.16 + (speck > 0.8 ? -0.14 : 0);
      const idx = (y * size + x) * 4;
      // Classic European matte blue-grey puzzle backing board
      img.data[idx] = Math.min(255, Math.max(0, 126 * v));
      img.data[idx + 1] = Math.min(255, Math.max(0, 142 * v));
      img.data[idx + 2] = Math.min(255, Math.max(0, 148 * v));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = configureTexture(new THREE.CanvasTexture(canvas), 2, 2, true);
  textureCache.set(key, tex);
  return tex;
}

export function getPaperMicroGrainPBR() {
  const key = 'paper-micro-grain';
  if (textureCache.has(key)) return textureCache.get(key);

  const size = 256;
  const bCanvas = createCanvas(size, size);
  const rCanvas = createCanvas(size, size);
  const bCtx = bCanvas.getContext('2d');
  const rCtx = rCanvas.getContext('2d');
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const noise = makeNoise2D(1234);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Fine satin linen cardstock embossing
      const linenH = Math.sin(x * 0.75) * 0.5 + 0.5;
      const linenV = Math.sin(y * 0.75) * 0.5 + 0.5;
      const linen = (linenH * 0.5 + linenV * 0.5) * 0.42;
      const micro = noise(x * 0.32, y * 0.32) * 0.58;
      const val = linen + micro;

      const idx = (y * size + x) * 4;
      const bVal = Math.floor(val * 255);
      bImg.data[idx] = bVal;
      bImg.data[idx + 1] = bVal;
      bImg.data[idx + 2] = bVal;
      bImg.data[idx + 3] = 255;

      // Satin-matte paper roughness (0.34 - 0.54) so warm lights kiss the pieces gently
      const rVal = Math.floor((0.36 + (1 - val) * 0.22) * 255);
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const result = {
    bumpMap: configureTexture(new THREE.CanvasTexture(bCanvas), 5, 3.5, false),
    roughnessMap: configureTexture(new THREE.CanvasTexture(rCanvas), 5, 3.5, false),
  };
  textureCache.set(key, result);
  return result;
}

export function getSoftShadowTexture() {
  const key = 'soft-shadow';
  if (textureCache.has(key)) return textureCache.get(key);

  const size = 128;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(18, 12, 8, 0.52)');
  grad.addColorStop(0.5, 'rgba(18, 12, 8, 0.24)');
  grad.addColorStop(0.8, 'rgba(18, 12, 8, 0.06)');
  grad.addColorStop(1, 'rgba(18, 12, 8, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getSparkleTexture() {
  const key = 'sparkle';
  if (textureCache.has(key)) return textureCache.get(key);

  const size = 64;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
  grad.addColorStop(0, 'rgba(255, 252, 240, 1)');
  grad.addColorStop(0.28, 'rgba(255, 232, 178, 0.78)');
  grad.addColorStop(0.65, 'rgba(255, 210, 130, 0.16)');
  grad.addColorStop(1, 'rgba(255, 210, 130, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}
