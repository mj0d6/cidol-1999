import * as THREE from 'three';

export interface TextureLibrary {
  marbleFloor: THREE.CanvasTexture;
  marbleNormal: THREE.CanvasTexture;
  marbleRoughness: THREE.CanvasTexture;
  marbleAo: THREE.CanvasTexture;
  marbleBump: THREE.CanvasTexture;
  marbleWall: THREE.CanvasTexture;
  marbleWallNormal: THREE.CanvasTexture;
  marbleWallRoughness: THREE.CanvasTexture;
  marbleWallAo: THREE.CanvasTexture;
  marbleBackWallVray: THREE.CanvasTexture;
  ceilingVray: THREE.CanvasTexture;
  ceilingNormal: THREE.CanvasTexture;
  ceilingRoughness: THREE.CanvasTexture;
  woodWalnut: THREE.CanvasTexture;
  woodFlutedVertical: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  woodRoughness: THREE.CanvasTexture;
  woodAo: THREE.CanvasTexture;
  woodFlutedNormal: THREE.CanvasTexture;
  woodFlutedRoughness: THREE.CanvasTexture;
  woodFlutedAo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  plazaStone: THREE.CanvasTexture;
  plazaNormal: THREE.CanvasTexture;
  plazaRoughness: THREE.CanvasTexture;
  plazaAo: THREE.CanvasTexture;
  entranceCanopySign: THREE.CanvasTexture;
  rugWoven: THREE.CanvasTexture;
  rugNormal: THREE.CanvasTexture;
  rugRoughness: THREE.CanvasTexture;
  leatherNormal: THREE.CanvasTexture;
  leatherRoughness: THREE.CanvasTexture;
  metalBrushedNormal: THREE.CanvasTexture;
  metalBrushedRoughness: THREE.CanvasTexture;
  metalBrushedMetalness: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  fabricRoughness: THREE.CanvasTexture;
  glowHalo: THREE.CanvasTexture;
  amberWallHalo: THREE.CanvasTexture;
  floorLightStreak: THREE.CanvasTexture;
  shelfBackGlow: THREE.CanvasTexture;
  glassSheen: THREE.CanvasTexture;
  palmFrondAlpha: THREE.CanvasTexture;
  palmFrondNormal: THREE.CanvasTexture;
  palmFrondRoughness: THREE.CanvasTexture;
  ivyLeafAlpha: THREE.CanvasTexture;
  barkColor: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  barkRoughness: THREE.CanvasTexture;
  gardenFoliageAlpha: THREE.CanvasTexture;
  skyBackdrop: THREE.CanvasTexture;
  citySkyline: THREE.CanvasTexture;
  screenDashboard: THREE.CanvasTexture;
  meetingScreen: THREE.CanvasTexture;
  blueWaveScreen: THREE.CanvasTexture;
  cityscapeArt: THREE.CanvasTexture;
  abstractGoldArt: THREE.CanvasTexture;
  qualityPoster1: THREE.CanvasTexture;
  qualityPoster2: THREE.CanvasTexture;
  techCloudNeon: THREE.CanvasTexture;
  digitalKiosk: THREE.CanvasTexture;
  greeneryHedge: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  faceMaleBeard: THREE.CanvasTexture;
  faceMaleClean: THREE.CanvasTexture;
  faceFemale: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  skinRoughness: THREE.CanvasTexture;
  shemaghWeave: THREE.CanvasTexture;
  shemaghNormal: THREE.CanvasTexture;
  suitDarkTwill: THREE.CanvasTexture;
  suitNavyTwill: THREE.CanvasTexture;
  suitCreamTwill: THREE.CanvasTexture;
  pavilionSigns: Record<string, THREE.CanvasTexture>;
  transomSigns: Record<string, THREE.CanvasTexture>;
  wallIcons: Record<string, THREE.CanvasTexture>;
  doorPlaques: Record<string, THREE.CanvasTexture>;
  sideTransomSigns: Record<string, THREE.CanvasTexture>;
  turnstileArrow: THREE.CanvasTexture;
  travertineNiche: THREE.CanvasTexture;
  travertineNormal: THREE.CanvasTexture;
  travertineRoughness: THREE.CanvasTexture;
  travertineAo: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function makeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor = true,
  repeatX = 1,
  repeatY = 1,
  channel = 0
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(anisotropy, 16);
  tex.channel = channel;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function heightCanvasToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hctx = heightCanvas.getContext('2d')!;
  const src = hctx.getImageData(0, 0, w, h).data;
  const [outCanvas, octx] = makeCanvas(w, h);
  const outImg = octx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  octx.putImageData(outImg, 0, 0);
  return outCanvas;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawVein(
  ctx: CanvasRenderingContext2D,
  rand: () => number,
  startX: number,
  startY: number,
  angle: number,
  steps: number,
  color: string,
  width: number
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  let x = startX;
  let y = startY;
  let a = angle;
  ctx.moveTo(x, y);
  for (let i = 0; i < steps; i++) {
    a += (rand() - 0.5) * 0.56;
    const len = 14 + rand() * 24;
    x += Math.cos(a) * len;
    y += Math.sin(a) * len;
    ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

function buildMarblePbrSet(
  anisotropy: number,
  repeat: number,
  size: number
): {
  color: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  ao: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [ac, actx] = makeCanvas(size, size);
  const rand = seededRand(90210);

  // Warm luxury Crema-Calacatta architectural marble with deeper natural mineral tonal contrast
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#ddd0be');
  bg.addColorStop(0.45, '#e8dfd1');
  bg.addColorStop(1, '#d3c2ab');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Calibrated micro-roughness (0.09..0.22 across polished stone vs matte mineral veins)
  rctx.fillStyle = '#202020';
  rctx.fillRect(0, 0, size, size);

  hctx.fillStyle = '#dadada';
  hctx.fillRect(0, 0, size, size);

  actx.fillStyle = '#ffffff';
  actx.fillRect(0, 0, size, size);

  for (let i = 0; i < 82; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (size / 1024) * (65 + rand() * 175);
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, rand() > 0.45 ? 'rgba(168, 140, 108, 0.24)' : 'rgba(250, 244, 236, 0.24)');
    g.addColorStop(1, 'rgba(224, 212, 196, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    const rg = rctx.createRadialGradient(x, y, 4, x, y, r);
    rg.addColorStop(0, 'rgba(54, 54, 54, 0.28)');
    rg.addColorStop(1, 'rgba(28, 28, 28, 0)');
    rctx.fillStyle = rg;
    rctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 48; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const ang = rand() * Math.PI * 2;
    const isGold = i % 3 === 0;
    const scale = size / 1024;
    drawVein(
      ctx,
      rand,
      sx,
      sy,
      ang,
      26,
      isGold ? 'rgba(164, 118, 62, 0.46)' : 'rgba(112, 98, 86, 0.34)',
      (isGold ? 2.5 : 1.5) * scale
    );
    drawVein(ctx, rand, sx + 4, sy + 2, ang + 0.14, 16, 'rgba(84, 72, 62, 0.18)', 0.95 * scale);
    drawVein(rctx, rand, sx, sy, ang, 20, 'rgba(82, 82, 82, 0.42)', 2.0 * scale);
    drawVein(hctx, rand, sx, sy, ang, 20, 'rgba(160, 160, 160, 0.28)', 1.8 * scale);
  }

  // Fine mineral grain pores for photoreal close-ups
  for (let i = 0; i < 1600; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const alpha = 0.04 + rand() * 0.06;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,250,242,${alpha})` : `rgba(112,96,78,${alpha})`;
    ctx.fillRect(px, py, 2, 2);
  }

  // Rectified architectural slab grout joints (2x2 tiles per UV repeat) with beveled AO + recessed height
  const jointPx = Math.max(2, Math.round(size / 512));
  ctx.strokeStyle = 'rgba(116, 100, 82, 0.34)';
  ctx.lineWidth = jointPx;
  rctx.strokeStyle = '#929292';
  rctx.lineWidth = jointPx * 1.5;
  hctx.strokeStyle = '#525252';
  hctx.lineWidth = jointPx * 1.8;
  actx.strokeStyle = '#8d8d8d';
  actx.lineWidth = jointPx * 3;

  for (let p = 0; p <= size; p += size / 2) {
    for (const targetCtx of [ctx, rctx, hctx, actx]) {
      targetCtx.beginPath();
      targetCtx.moveTo(p, 0);
      targetCtx.lineTo(p, size);
      targetCtx.moveTo(0, p);
      targetCtx.lineTo(size, p);
      targetCtx.stroke();
    }
  }

  const normalCanvas = heightCanvasToNormalCanvas(hc, 1.8);
  return {
    color: makeTexture(c, anisotropy, true, repeat, repeat),
    normal: makeTexture(normalCanvas, anisotropy, false, repeat, repeat),
    roughness: makeTexture(rc, anisotropy, false, repeat, repeat),
    ao: makeTexture(ac, anisotropy, false, repeat, repeat, 0),
  };
}

function buildMarbleWallPbrSet(anisotropy: number, size: number): {
  color: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  ao: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const [ac, actx] = makeCanvas(size, size);
  const rand = seededRand(44123);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#ddd2c4');
  grad.addColorStop(0.5, '#eae2d6');
  grad.addColorStop(1, '#d6c8b6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  hctx.fillStyle = '#dcdcdc';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#444444';
  rctx.fillRect(0, 0, size, size);
  actx.fillStyle = '#ffffff';
  actx.fillRect(0, 0, size, size);

  for (let i = 0; i < 40; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (size / 1024) * (65 + rand() * 145);
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(176, 152, 122, 0.22)');
    g.addColorStop(1, 'rgba(235, 226, 214, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 32; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const ang = rand() * Math.PI * 2;
    drawVein(
      ctx,
      rand,
      sx,
      sy,
      ang,
      20,
      i % 2 === 0 ? 'rgba(168, 124, 68, 0.38)' : 'rgba(116, 104, 92, 0.3)',
      2.1 * (size / 1024)
    );
    drawVein(hctx, rand, sx, sy, ang, 18, 'rgba(168,168,168,0.28)', 1.5);
    drawVein(rctx, rand, sx, sy, ang, 18, 'rgba(92,92,92,0.34)', 1.8);
  }

  // Vertical & horizontal precision stone reveal joints
  ctx.strokeStyle = 'rgba(112, 98, 82, 0.28)';
  ctx.lineWidth = 2;
  hctx.strokeStyle = '#606060';
  hctx.lineWidth = 3;
  actx.strokeStyle = '#9a9a9a';
  actx.lineWidth = 5;
  for (const p of [size * 0.5]) {
    for (const tctx of [ctx, hctx, actx]) {
      tctx.beginPath();
      tctx.moveTo(p, 0);
      tctx.lineTo(p, size);
      tctx.moveTo(0, p);
      tctx.lineTo(size, p);
      tctx.stroke();
    }
  }

  return {
    color: makeTexture(c, anisotropy, true, 1, 1),
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 1.9), anisotropy, false, 1, 1),
    roughness: makeTexture(rc, anisotropy, false, 1, 1),
    ao: makeTexture(ac, anisotropy, false, 1, 1, 0),
  };
}

// V-Ray Baked Architectural Lightmap + AO Texture for Pavilion Marble Back Walls
function buildMarbleBackWallVrayTexture(anisotropy: number, scale = 1): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [c, ctx] = makeCanvas(Math.round(w * scale), Math.round(h * scale));
  ctx.save();
  ctx.scale(scale, scale);
  const rand = seededRand(55129);

  // Richer mid-tone crema marble base so warm highlights and spotlights truly POP
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#c8b8a4');
  base.addColorStop(0.16, '#dfd2c0');
  base.addColorStop(0.65, '#d5c7b4');
  base.addColorStop(1, '#b6a591');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Subtle marble clouds + golden-taupe mineral veining
  for (let i = 0; i < 42; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 55 + rand() * 130;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(164, 140, 112, 0.22)' : 'rgba(246, 238, 226, 0.2)');
    g.addColorStop(1, 'rgba(216, 202, 184, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 32; i++) {
    drawVein(
      ctx,
      rand,
      rand() * w,
      rand() * h,
      rand() * Math.PI * 2,
      20,
      i % 2 === 0 ? 'rgba(168, 124, 68, 0.34)' : 'rgba(112, 98, 86, 0.26)',
      1.9
    );
  }

  // Subtle architectural stone slab seam grid (1px crisp joints)
  ctx.strokeStyle = 'rgba(104, 88, 70, 0.28)';
  ctx.lineWidth = 1.5;
  for (const sx of [w * 0.25, w * 0.5, w * 0.75]) {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, h);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, h * 0.5);
  ctx.lineTo(w, h * 0.5);
  ctx.stroke();

  // Top-down scalloped IES warm architectural wall-wash spotlight cones
  for (let si = 0; si < 6; si++) {
    const lx = ((si + 0.5) / 6) * w;
    const cone = ctx.createRadialGradient(lx, 12, 8, lx, 155, 195);
    cone.addColorStop(0, 'rgba(255, 244, 218, 0.72)');
    cone.addColorStop(0.35, 'rgba(255, 218, 158, 0.34)');
    cone.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = cone;
    ctx.fillRect(lx - 195, 0, 390, 360);
  }

  // Warm golden edge-grazing wash from left & right fluted walnut LED strips
  for (const gx of [w * 0.22, w * 0.78]) {
    const wg = ctx.createLinearGradient(gx - 90, 0, gx + 90, 0);
    wg.addColorStop(0, 'rgba(255, 192, 102, 0)');
    wg.addColorStop(0.5, 'rgba(255, 216, 146, 0.42)');
    wg.addColorStop(1, 'rgba(255, 192, 102, 0)');
    ctx.fillStyle = wg;
    ctx.fillRect(gx - 90, 0, 180, h);
  }

  // Soft Ambient Occlusion shadows at top cove recess, floor baseboard, and corners
  const topAo = ctx.createLinearGradient(0, 0, 0, 38);
  topAo.addColorStop(0, 'rgba(46, 36, 26, 0.42)');
  topAo.addColorStop(1, 'rgba(46, 36, 26, 0)');
  ctx.fillStyle = topAo;
  ctx.fillRect(0, 0, w, 38);

  const botAo = ctx.createLinearGradient(0, h - 55, 0, h);
  botAo.addColorStop(0, 'rgba(46, 36, 26, 0)');
  botAo.addColorStop(1, 'rgba(46, 36, 26, 0.38)');
  ctx.fillStyle = botAo;
  ctx.fillRect(0, h - 55, w, 55);
  ctx.restore();

  return makeTexture(c, anisotropy, true, 1, 1);
}

// Smooth V-Ray Plaster Ceiling Texture with Subtle Recessed Cove Shading
function buildCeilingPbrSet(anisotropy: number, size = 512): {
  color: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);

  const bg = ctx.createLinearGradient(0, 0, size, 0);
  bg.addColorStop(0, '#c6b9a8');
  bg.addColorStop(0.18, '#e0d5c8');
  bg.addColorStop(0.5, '#eae2d7');
  bg.addColorStop(0.82, '#e0d5c8');
  bg.addColorStop(1, '#c6b9a8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  hctx.fillStyle = '#c8c8c8';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#b4b4b4';
  rctx.fillRect(0, 0, size, size);

  const rand = seededRand(12841);
  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const isLight = rand() > 0.5;
    ctx.fillStyle = isLight ? 'rgba(255,252,245,0.06)' : 'rgba(116,102,88,0.06)';
    ctx.fillRect(x, y, 2, 2);
    hctx.fillStyle = isLight ? 'rgba(220,220,220,0.3)' : 'rgba(155,155,155,0.3)';
    hctx.fillRect(x, y, 2, 2);
  }

  return {
    color: makeTexture(c, anisotropy, true, 1, 4),
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 1.3), anisotropy, false, 1, 4),
    roughness: makeTexture(rc, anisotropy, false, 1, 4),
  };
}

function buildWoodWalnutPbrSet(anisotropy: number, vertical: boolean, size = 1024): {
  color: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  ao: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const [ac, actx] = makeCanvas(size, size);
  const rand = seededRand(vertical ? 8834 : 7721);

  const bg = ctx.createLinearGradient(0, 0, size, 0);
  bg.addColorStop(0, '#50321d');
  bg.addColorStop(0.5, '#654126');
  bg.addColorStop(1, '#482c18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  hctx.fillStyle = '#909090';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#6c6c6c';
  rctx.fillRect(0, 0, size, size);
  actx.fillStyle = '#f2f2f2';
  actx.fillRect(0, 0, size, size);

  const scale = size / 512;
  for (let i = 0; i < 320; i++) {
    const p = rand() * size;
    const isDark = i % 2 === 0;
    ctx.strokeStyle = isDark ? 'rgba(30, 16, 8, 0.48)' : 'rgba(154, 106, 66, 0.28)';
    ctx.lineWidth = (1.0 + rand() * 3.0) * scale;
    hctx.strokeStyle = isDark ? 'rgba(84, 84, 84, 0.45)' : 'rgba(192, 192, 192, 0.35)';
    hctx.lineWidth = (1.0 + rand() * 2.2) * scale;
    rctx.strokeStyle = isDark ? 'rgba(142, 142, 142, 0.34)' : 'rgba(84, 84, 84, 0.28)';
    rctx.lineWidth = (1.0 + rand() * 2.4) * scale;

    for (const tctx of [ctx, hctx, rctx]) {
      tctx.beginPath();
      if (vertical) {
        tctx.moveTo(p, 0);
        tctx.bezierCurveTo(p + (rand() - 0.5) * 14 * scale, size * 0.33, p + (rand() - 0.5) * 14 * scale, size * 0.66, p, size);
      } else {
        tctx.moveTo(0, p);
        tctx.bezierCurveTo(size * 0.33, p + (rand() - 0.5) * 16 * scale, size * 0.66, p + (rand() - 0.5) * 16 * scale, size, p);
      }
      tctx.stroke();
    }
  }

  // Subtle plank/flute shadow occlusion seams
  const seamStep = vertical ? size / 12 : size / 6;
  actx.strokeStyle = 'rgba(128, 128, 128, 0.45)';
  actx.lineWidth = 4 * scale;
  hctx.strokeStyle = 'rgba(54, 54, 54, 0.5)';
  hctx.lineWidth = 2.5 * scale;
  for (let p = 0; p <= size; p += seamStep) {
    for (const tctx of [actx, hctx]) {
      tctx.beginPath();
      if (vertical) {
        tctx.moveTo(p, 0);
        tctx.lineTo(p, size);
      } else {
        tctx.moveTo(0, p);
        tctx.lineTo(size, p);
      }
      tctx.stroke();
    }
  }

  const rep = vertical ? 1 : 2;
  return {
    color: makeTexture(c, anisotropy, true, rep, rep),
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 2.2), anisotropy, false, rep, rep),
    roughness: makeTexture(rc, anisotropy, false, rep, rep),
    ao: makeTexture(ac, anisotropy, false, rep, rep, 0),
  };
}

function buildWovenRugPbrSet(anisotropy: number, scale = 1): {
  color: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 512;
  const outSize = Math.round(size * scale);
  const [c, ctx] = makeCanvas(outSize, outSize);
  const [hc, hctx] = makeCanvas(outSize, outSize);
  const [rc, rctx] = makeCanvas(outSize, outSize);
  ctx.save();
  hctx.save();
  rctx.save();
  ctx.scale(scale, scale);
  hctx.scale(scale, scale);
  rctx.scale(scale, scale);
  const rand = seededRand(3344);

  ctx.fillStyle = '#5e564d';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#e8e8e8';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 280; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 36;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const light = rand() > 0.48;
    g.addColorStop(0, light ? 'rgba(168, 158, 144, 0.36)' : 'rgba(52, 46, 40, 0.42)');
    g.addColorStop(1, 'rgba(94, 86, 77, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  ctx.strokeStyle = 'rgba(220, 212, 198, 0.14)';
  hctx.strokeStyle = 'rgba(220, 220, 220, 0.35)';
  ctx.lineWidth = 1;
  hctx.lineWidth = 1.5;
  for (let p = 0; p < size; p += 4) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    hctx.beginPath();
    hctx.moveTo(p, 0);
    hctx.lineTo(p, size);
    hctx.stroke();
  }
  ctx.strokeStyle = 'rgba(34, 30, 26, 0.18)';
  hctx.strokeStyle = 'rgba(72, 72, 72, 0.38)';
  for (let p = 0; p < size; p += 4) {
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
    hctx.beginPath();
    hctx.moveTo(0, p);
    hctx.lineTo(size, p);
    hctx.stroke();
  }

  ctx.strokeStyle = 'rgba(34, 29, 24, 0.78)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);
  ctx.restore();
  hctx.restore();
  rctx.restore();

  return {
    color: makeTexture(c, anisotropy, true, 1, 1),
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 2.2), anisotropy, false, 2, 2),
    roughness: makeTexture(rc, anisotropy, false, 1, 1),
  };
}

function buildLeatherPbrSet(anisotropy: number, size = 512): {
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const rand = seededRand(51923);

  hctx.fillStyle = '#888888';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#686868';
  rctx.fillRect(0, 0, size, size);

  // Subtle organic full-grain leather pebble cells
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 2.2 + rand() * 3.8;
    const grad = hctx.createRadialGradient(x, y, 0.4, x, y, rad);
    grad.addColorStop(0, 'rgba(210, 210, 210, 0.55)');
    grad.addColorStop(0.75, 'rgba(130, 130, 130, 0.35)');
    grad.addColorStop(1, 'rgba(65, 65, 65, 0)');
    hctx.fillStyle = grad;
    hctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    rctx.fillStyle = rand() > 0.5 ? 'rgba(92,92,92,0.22)' : 'rgba(136,136,136,0.18)';
    rctx.fillRect(x, y, 2, 2);
  }

  return {
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 2.5), anisotropy, false, 3, 3),
    roughness: makeTexture(rc, anisotropy, false, 3, 3),
  };
}

function buildBrushedMetalPbrSet(anisotropy: number, size = 512): {
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  metalness: THREE.CanvasTexture;
} {
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const [mc, mctx] = makeCanvas(size, size);
  const rand = seededRand(72041);

  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#484848';
  rctx.fillRect(0, 0, size, size);
  mctx.fillStyle = '#e8e8e8';
  mctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    const y = rand() * size;
    const x = rand() * size;
    const len = 60 + rand() * 240;
    const shade = Math.floor(96 + rand() * 88);
    hctx.strokeStyle = `rgba(${shade},${shade},${shade},0.34)`;
    hctx.lineWidth = 1;
    hctx.beginPath();
    hctx.moveTo(x, y);
    hctx.lineTo(x + len, y);
    hctx.stroke();

    const rShade = Math.floor(48 + rand() * 58);
    rctx.strokeStyle = `rgba(${rShade},${rShade},${rShade},0.28)`;
    rctx.beginPath();
    rctx.moveTo(x, y);
    rctx.lineTo(x + len, y);
    rctx.stroke();
  }

  return {
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 1.5), anisotropy, false, 2, 2),
    roughness: makeTexture(rc, anisotropy, false, 2, 2),
    metalness: makeTexture(mc, anisotropy, false, 2, 2),
  };
}

function buildFabricPbrSet(anisotropy: number): {
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 256;
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);

  hctx.fillStyle = '#7e7e7e';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, size, size);

  for (let p = 0; p < size; p += 4) {
    hctx.fillStyle = p % 8 === 0 ? 'rgba(204,204,204,0.34)' : 'rgba(72,72,72,0.34)';
    hctx.fillRect(p, 0, 2, size);
    hctx.fillRect(0, p, size, 2);
  }

  return {
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 1.8), anisotropy, false, 6, 6),
    roughness: makeTexture(rc, anisotropy, false, 6, 6),
  };
}

function buildSkinPbrSet(anisotropy: number, size = 512): {
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const rand = seededRand(9142);

  hctx.fillStyle = '#828282';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#929292'; // natural matte-satin skin (~0.57)
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const light = rand() > 0.4;
    hctx.fillStyle = light ? 'rgba(155,155,155,0.22)' : 'rgba(92,92,92,0.22)';
    hctx.fillRect(x, y, 1.8, 1.8);
    rctx.fillStyle = light ? 'rgba(128,128,128,0.22)' : 'rgba(164,164,164,0.22)';
    rctx.fillRect(x, y, 2, 2);
  }

  return {
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 1.25), anisotropy, false, 1, 1),
    roughness: makeTexture(rc, anisotropy, false, 1, 1),
  };
}

function buildBarkAndFoliageAssets(anisotropy: number, scale = 1): {
  barkColor: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  barkRoughness: THREE.CanvasTexture;
  gardenFoliageAlpha: THREE.CanvasTexture;
} {
  const bSize = 512;
  const bOut = Math.round(bSize * scale);
  const [bc, bctx] = makeCanvas(bOut, bOut);
  const [bhc, bhctx] = makeCanvas(bOut, bOut);
  const [brc, brctx] = makeCanvas(bOut, bOut);
  bctx.save();
  bhctx.save();
  brctx.save();
  bctx.scale(scale, scale);
  bhctx.scale(scale, scale);
  brctx.scale(scale, scale);
  const rand = seededRand(33819);

  bctx.fillStyle = '#534031';
  bctx.fillRect(0, 0, bSize, bSize);
  bhctx.fillStyle = '#909090';
  bhctx.fillRect(0, 0, bSize, bSize);
  brctx.fillStyle = '#d8d8d8';
  brctx.fillRect(0, 0, bSize, bSize);

  for (let i = 0; i < 320; i++) {
    const x = rand() * bSize;
    const y = rand() * bSize;
    const h = 40 + rand() * 140;
    const w = 2 + rand() * 7;
    const dark = rand() > 0.45;
    bctx.fillStyle = dark ? 'rgba(42, 30, 21, 0.56)' : 'rgba(104, 82, 64, 0.4)';
    bctx.fillRect(x, y, w, h);
    bhctx.fillStyle = dark ? 'rgba(46, 46, 46, 0.65)' : 'rgba(196, 196, 196, 0.42)';
    bhctx.fillRect(x, y, w, h);
  }
  bctx.restore();
  bhctx.restore();
  brctx.restore();

  // Natural multi-leaf botanical tree canopy cluster alpha cutout (replaces icosahedron spheres!)
  const fSize = 512;
  const fOut = Math.round(fSize * scale);
  const [fc, fctx] = makeCanvas(fOut, fOut);
  fctx.clearRect(0, 0, fOut, fOut);
  fctx.save();
  fctx.scale(scale, scale);
  const frand = seededRand(44821);

  // Subtle branching twigs inside foliage card
  fctx.strokeStyle = '#473828';
  fctx.lineWidth = 4;
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + 0.3;
    fctx.beginPath();
    fctx.moveTo(fSize / 2, fSize / 2);
    fctx.lineTo(fSize / 2 + Math.cos(a) * 145, fSize / 2 + Math.sin(a) * 145);
    fctx.stroke();
  }

  for (let i = 0; i < 165; i++) {
    const ang = frand() * Math.PI * 2;
    const dist = Math.pow(frand(), 0.65) * 195;
    const lx = fSize / 2 + Math.cos(ang) * dist;
    const ly = fSize / 2 + Math.sin(ang) * dist;
    const rx = 18 + frand() * 18;
    const ry = 9 + frand() * 9;
    const rot = frand() * Math.PI * 2;
    const tone = frand();

    fctx.save();
    fctx.translate(lx, ly);
    fctx.rotate(rot);
    const lg = fctx.createLinearGradient(-rx, 0, rx, 0);
    lg.addColorStop(0, tone > 0.5 ? '#264d19' : '#1f4114');
    lg.addColorStop(0.55, tone > 0.5 ? '#42772b' : '#356623');
    lg.addColorStop(1, tone > 0.5 ? '#669b3d' : '#538632');
    fctx.fillStyle = lg;
    fctx.beginPath();
    fctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    fctx.fill();
    fctx.strokeStyle = 'rgba(138, 186, 86, 0.25)';
    fctx.lineWidth = 1;
    fctx.beginPath();
    fctx.moveTo(-rx * 0.75, 0);
    fctx.lineTo(rx * 0.75, 0);
    fctx.stroke();
    fctx.restore();
  }
  fctx.restore();

  return {
    barkColor: makeTexture(bc, anisotropy, true, 1, 2),
    barkNormal: makeTexture(heightCanvasToNormalCanvas(bhc, 3.0), anisotropy, false, 1, 2),
    barkRoughness: makeTexture(brc, anisotropy, false, 1, 2),
    gardenFoliageAlpha: makeTexture(fc, anisotropy, true, 1, 1),
  };
}

function buildGlowHaloTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 126);
  g.addColorStop(0, 'rgba(255, 224, 152, 0.92)');
  g.addColorStop(0.32, 'rgba(255, 198, 102, 0.45)');
  g.addColorStop(0.68, 'rgba(235, 160, 68, 0.14)');
  g.addColorStop(1, 'rgba(235, 160, 68, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return makeTexture(c, anisotropy, true, 1, 1);
}

// Rich Normal-Blended Amber Wall Backlight Halo (visible on bright marble walls!)
function buildAmberWallHaloTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const g = ctx.createRadialGradient(256, 128, 18, 256, 128, 250);
  g.addColorStop(0, 'rgba(255, 178, 72, 0.88)');
  g.addColorStop(0.45, 'rgba(245, 160, 62, 0.48)');
  g.addColorStop(0.78, 'rgba(222, 138, 54, 0.14)');
  g.addColorStop(1, 'rgba(222, 138, 54, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  return makeTexture(c, anisotropy, true, 1, 1);
}

function buildFloorLightStreakTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const v = ctx.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, 'rgba(255, 228, 168, 0.72)');
  v.addColorStop(0.28, 'rgba(255, 204, 120, 0.36)');
  v.addColorStop(0.7, 'rgba(236, 178, 92, 0.1)');
  v.addColorStop(1, 'rgba(236, 178, 92, 0)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, 256, 256);

  ctx.globalCompositeOperation = 'destination-in';
  const h = ctx.createLinearGradient(0, 0, 256, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)');
  h.addColorStop(0.18, 'rgba(0,0,0,1)');
  h.addColorStop(0.82, 'rgba(0,0,0,1)');
  h.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = h;
  ctx.fillRect(0, 0, 256, 256);

  return makeTexture(c, anisotropy, true, 1, 1);
}

function buildShelfBackGlowTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  // Warm golden top-down LED cubby wash transitioning to rich espresso walnut
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#ffe4ad');
  grad.addColorStop(0.16, '#cf8f48');
  grad.addColorStop(0.58, '#694427');
  grad.addColorStop(1, '#392313');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return makeTexture(c, anisotropy, true, 1, 1);
}

// Architectural Fresnel & Diagonal Reflection Sheen for Clear Tempered Glass Walls
function buildGlassSheenTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.clearRect(0, 0, 256, 512);

  // Subtle vertical specular reflection bands
  const bands = ctx.createLinearGradient(0, 0, 256, 512);
  bands.addColorStop(0, 'rgba(255, 250, 240, 0.06)');
  bands.addColorStop(0.28, 'rgba(255, 252, 246, 0.24)');
  bands.addColorStop(0.36, 'rgba(255, 250, 240, 0.04)');
  bands.addColorStop(0.66, 'rgba(232, 244, 252, 0.18)');
  bands.addColorStop(0.74, 'rgba(255, 255, 255, 0.03)');
  bands.addColorStop(1, 'rgba(255, 246, 226, 0.1)');
  ctx.fillStyle = bands;
  ctx.fillRect(0, 0, 256, 512);

  // Bright hairline glass edge glint
  ctx.fillStyle = 'rgba(255, 252, 245, 0.28)';
  ctx.fillRect(0, 0, 4, 512);
  ctx.fillRect(252, 0, 4, 512);

  return makeTexture(c, anisotropy, true, 1, 1);
}

// High-Detail Alpha-Cutout Botanical Pinnate Palm Frond + Vein Normal & Wax Specular Roughness
function buildPalmFrondPbrSet(anisotropy: number, scale = 1): {
  color: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const out = Math.round(512 * scale);
  const [c, ctx] = makeCanvas(out, out);
  const [hc, hctx] = makeCanvas(out, out);
  const [rc, rctx] = makeCanvas(out, out);
  ctx.clearRect(0, 0, out, out);
  ctx.save();
  hctx.save();
  rctx.save();
  ctx.scale(scale, scale);
  hctx.scale(scale, scale);
  rctx.scale(scale, scale);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, w, h);
  rctx.fillStyle = '#5a5a5a';
  rctx.fillRect(0, 0, w, h);

  const stemGrad = ctx.createLinearGradient(w / 2, h, w / 2, 16);
  stemGrad.addColorStop(0, '#365620');
  stemGrad.addColorStop(1, '#5d8a32');
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w / 2, h - 8);
  ctx.quadraticCurveTo(w / 2 + 4, h * 0.5, w / 2, 18);
  ctx.stroke();

  hctx.strokeStyle = '#d4d4d4';
  hctx.lineWidth = 5;
  hctx.beginPath();
  hctx.moveTo(w / 2, h - 8);
  hctx.quadraticCurveTo(w / 2 + 4, h * 0.5, w / 2, 18);
  hctx.stroke();

  const pairs = 24;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const baseY = h - 42 - t * (h - 74);
    const stemX = w / 2 + Math.sin(t * Math.PI) * 3;
    const envelope = Math.sin((0.12 + t * 0.85) * Math.PI);
    const leafLen = (68 + envelope * 158) * (1 - t * 0.18);
    const leafW = 8 + envelope * 7;

    for (const side of [-1, 1]) {
      const tipX = stemX + side * leafLen * (0.84 - t * 0.16);
      const tipY = baseY - leafLen * (0.48 + t * 0.42);
      const midX = (stemX + tipX) * 0.5 + side * 6;
      const midY = (baseY + tipY) * 0.5 - leafW * 1.1;

      const lg = ctx.createLinearGradient(stemX, baseY, tipX, tipY);
      lg.addColorStop(0, '#224416');
      lg.addColorStop(0.55, '#3b6d26');
      lg.addColorStop(1, '#68983b');

      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(stemX, baseY);
      ctx.quadraticCurveTo(midX, midY - leafW, tipX, tipY);
      ctx.quadraticCurveTo(midX - side * 2, midY + leafW, stemX, baseY + 3);
      ctx.closePath();
      ctx.fill();

      hctx.fillStyle = '#a4a4a4';
      hctx.beginPath();
      hctx.moveTo(stemX, baseY);
      hctx.quadraticCurveTo(midX, midY - leafW, tipX, tipY);
      hctx.quadraticCurveTo(midX - side * 2, midY + leafW, stemX, baseY + 3);
      hctx.closePath();
      hctx.fill();

      ctx.strokeStyle = 'rgba(154, 198, 96, 0.38)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(stemX, baseY);
      ctx.quadraticCurveTo(midX, midY, tipX, tipY);
      ctx.stroke();

      hctx.strokeStyle = '#ececec';
      hctx.lineWidth = 1.4;
      hctx.beginPath();
      hctx.moveTo(stemX, baseY);
      hctx.quadraticCurveTo(midX, midY, tipX, tipY);
      hctx.stroke();
    }
  }
  ctx.restore();
  hctx.restore();
  rctx.restore();

  return {
    color: makeTexture(c, anisotropy, true, 1, 1),
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 2.0), anisotropy, false, 1, 1),
    roughness: makeTexture(rc, anisotropy, false, 1, 1),
  };
}

// Trailing Shelf Ivy Vine Alpha-Cutout Texture
function buildIvyLeafAlphaTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  const rand = seededRand(8821);

  for (let vine = 0; vine < 4; vine++) {
    const vx = 44 + vine * 56;
    ctx.strokeStyle = '#385c22';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(vx, 6);
    ctx.bezierCurveTo(vx - 14, 90, vx + 14, 175, vx, 246);
    ctx.stroke();

    for (let li = 0; li < 7; li++) {
      const ly = 24 + li * 33;
      const side = li % 2 === 0 ? -1 : 1;
      const lx = vx + side * (12 + rand() * 8);
      const r = 13 + (1 - li / 9) * 8;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(side * 0.45);
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, '#4f8231');
      g.addColorStop(1, '#264918');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.bezierCurveTo(r * 1.1, -r * 0.4, r * 0.9, r * 0.6, 0, r);
      ctx.bezierCurveTo(-r * 0.9, r * 0.6, -r * 1.1, -r * 0.4, 0, -r);
      ctx.fill();
      ctx.restore();
    }
  }
  return makeTexture(c, anisotropy, true, 1, 1);
}

function buildSkyBackdropTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#74b2e6');
  g.addColorStop(0.38, '#b4d8f4');
  g.addColorStop(0.74, '#e6f1f8');
  g.addColorStop(1, '#ede7de');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  const rand = seededRand(818);
  for (let i = 0; i < 24; i++) {
    const x = rand() * 512;
    const y = 120 + rand() * 190;
    const rx = 50 + rand() * 110;
    const cg = ctx.createRadialGradient(x, y, 4, x, y, rx);
    cg.addColorStop(0, 'rgba(255, 252, 245, 0.34)');
    cg.addColorStop(1, 'rgba(255, 252, 245, 0)');
    ctx.fillStyle = cg;
    ctx.fillRect(x - rx, y - rx, rx * 2, rx * 2);
  }

  return makeTexture(c, anisotropy, true, 1, 1);
}

function buildCitySkylineTexture(anisotropy: number, scale = 1): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(Math.round(1024 * scale), Math.round(512 * scale));
  ctx.save();
  ctx.scale(scale, scale);
  const rand = seededRand(2026);
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#b9cee2');
  sky.addColorStop(0.55, '#dfe9f1');
  sky.addColorStop(1, '#e6dfd4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);

  let x = 0;
  while (x < 1024) {
    const w = 36 + rand() * 58;
    const h = 140 + rand() * 260;
    const y = 512 - h;
    const tone = 165 + Math.floor(rand() * 42);
    const tg = ctx.createLinearGradient(x, y, x + w, 512);
    tg.addColorStop(0, `rgb(${tone + 14}, ${tone + 18}, ${tone + 26})`);
    tg.addColorStop(1, `rgb(${tone - 18}, ${tone - 14}, ${tone - 6})`);
    ctx.fillStyle = tg;
    ctx.fillRect(x, y, w - 4, h);

    ctx.fillStyle = 'rgba(255, 245, 224, 0.25)';
    for (let wy = y + 12; wy < 500; wy += 16) {
      ctx.fillRect(x + 4, wy, w - 12, 5);
    }
    x += w + 4;
  }
  ctx.restore();

  return makeTexture(c, anisotropy, true, 2, 1);
}

function buildBlueWaveScreen(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);
  const g = ctx.createLinearGradient(0, 0, 512, 320);
  g.addColorStop(0, '#072462');
  g.addColorStop(0.45, '#1455c8');
  g.addColorStop(1, '#081b47');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 320);

  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(98, 194, 255, 0.44)' : 'rgba(56, 130, 255, 0.32)';
    ctx.lineWidth = 4 + i * 2;
    ctx.beginPath();
    ctx.moveTo(0, 210 - i * 16);
    ctx.bezierCurveTo(150, 110 + i * 12, 340, 270 - i * 18, 512, 140 + i * 10);
    ctx.stroke();
  }

  const rg = ctx.createRadialGradient(256, 155, 8, 256, 155, 165);
  rg.addColorStop(0, 'rgba(135, 214, 255, 0.48)');
  rg.addColorStop(1, 'rgba(12, 68, 190, 0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, 512, 320);

  return makeTexture(c, anisotropy, true);
}

function buildDashboardScreen(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);
  ctx.fillStyle = '#09152b';
  ctx.fillRect(0, 0, 512, 320);

  ctx.fillStyle = '#112549';
  ctx.fillRect(0, 0, 512, 36);
  ctx.fillStyle = '#53c8ff';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('DIGITAL COLLECTIONS CORE', 18, 23);

  for (let i = 0; i < 10; i++) {
    const bh = 38 + ((i * 29) % 130);
    ctx.fillStyle = i % 3 === 0 ? '#f59e0b' : '#2ea8ff';
    ctx.fillRect(28 + i * 24, 285 - bh, 14, bh);
  }

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(395, 165, 58, 0, Math.PI * 1.48);
  ctx.stroke();
  ctx.strokeStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(395, 165, 58, Math.PI * 1.54, Math.PI * 1.95);
  ctx.stroke();

  return makeTexture(c, anisotropy, true);
}

function buildMeetingWallScreen(anisotropy: number, scale = 1): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(Math.round(1024 * scale), Math.round(576 * scale));
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = '#07142b';
  ctx.fillRect(0, 0, 1024, 576);

  ctx.strokeStyle = '#1e3a6d';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 480, 260);
  ctx.strokeRect(526, 18, 480, 260);
  ctx.strokeRect(18, 298, 480, 260);
  ctx.strokeRect(526, 298, 480, 260);

  for (let i = 0; i < 12; i++) {
    const h = 34 + i * 14 + (i % 3) * 18;
    ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#0ea5e9';
    ctx.fillRect(46 + i * 36, 250 - h, 22, h);
  }
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(46, 220);
  ctx.lineTo(190, 175);
  ctx.lineTo(320, 118);
  ctx.lineTo(460, 52);
  ctx.stroke();

  ctx.lineWidth = 22;
  ctx.strokeStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(700, 150, 68, -Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.strokeStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(700, 150, 68, Math.PI, Math.PI * 1.44);
  ctx.stroke();

  ctx.fillStyle = '#1d4ed8';
  for (const [cx, cy, r] of [
    [130, 415, 42],
    [250, 395, 52],
    [380, 420, 44],
    [650, 410, 48],
    [790, 425, 58],
    [910, 395, 36],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  return makeTexture(c, anisotropy, true);
}

function buildCityscapeArtTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 360);
  const g = ctx.createLinearGradient(0, 0, 0, 360);
  g.addColorStop(0, '#efebe4');
  g.addColorStop(1, '#c4beb4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 360);

  const towers = [
    [40, 170, 38],
    [90, 130, 44],
    [150, 150, 34],
    [200, 95, 46],
    [256, 36, 42],
    [310, 110, 44],
    [370, 145, 38],
    [420, 165, 42],
  ];
  for (const [x, top, w] of towers) {
    ctx.fillStyle = '#332f2c';
    ctx.fillRect(x, top, w, 340 - top);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let ry = top + 14; ry < 330; ry += 14) {
      ctx.fillRect(x + 6, ry, w - 12, 3);
    }
  }
  ctx.fillStyle = '#3f3a34';
  ctx.beginPath();
  ctx.moveTo(277, 8);
  ctx.lineTo(270, 38);
  ctx.lineTo(284, 38);
  ctx.closePath();
  ctx.fill();

  return makeTexture(c, anisotropy, true);
}

function buildAbstractGoldArtTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(384, 512);
  ctx.fillStyle = '#f2ede4';
  ctx.fillRect(0, 0, 384, 512);

  ctx.fillStyle = '#201e1c';
  ctx.beginPath();
  ctx.moveTo(40, 460);
  ctx.bezierCurveTo(90, 260, 210, 170, 320, 55);
  ctx.lineTo(355, 160);
  ctx.bezierCurveTo(250, 310, 180, 400, 130, 480);
  ctx.closePath();
  ctx.fill();

  const gold = ctx.createLinearGradient(0, 40, 384, 480);
  gold.addColorStop(0, '#f3ca72');
  gold.addColorStop(0.5, '#c78a32');
  gold.addColorStop(1, '#7c511a');
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.moveTo(110, 440);
  ctx.bezierCurveTo(175, 290, 240, 210, 330, 180);
  ctx.lineTo(335, 340);
  ctx.bezierCurveTo(260, 390, 195, 445, 145, 470);
  ctx.closePath();
  ctx.fill();

  return makeTexture(c, anisotropy, true);
}

function buildQualityPoster(
  title: string,
  kind: 'shield' | 'medal',
  anisotropy: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(360, 480);
  ctx.fillStyle = '#f8f5ef';
  ctx.fillRect(0, 0, 360, 480);

  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 340, 460);

  ctx.strokeStyle = '#1f2329';
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  if (kind === 'shield') {
    ctx.beginPath();
    ctx.moveTo(180, 92);
    ctx.lineTo(246, 122);
    ctx.lineTo(246, 194);
    ctx.quadraticCurveTo(246, 255, 180, 286);
    ctx.quadraticCurveTo(114, 255, 114, 194);
    ctx.lineTo(114, 122);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(148, 192);
    ctx.lineTo(172, 218);
    ctx.lineTo(218, 160);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(180, 168, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(180, 168, 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(154, 218);
    ctx.lineTo(142, 294);
    ctx.lineTo(180, 272);
    ctx.lineTo(218, 294);
    ctx.lineTo(206, 218);
    ctx.stroke();
  }

  ctx.fillStyle = '#18181b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText(title, 180, 378);

  return makeTexture(c, anisotropy, true);
}

// Tech & AI Neon Cloud+Server Emblem matching 6a0e9bff
function buildTechCloudNeonTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.clearRect(0, 0, 512, 256);

  ctx.save();
  ctx.strokeStyle = '#ffe5ad';
  ctx.shadowColor = 'rgba(255, 184, 72, 0.95)';
  ctx.shadowBlur = 24;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Cloud outline
  ctx.beginPath();
  ctx.moveTo(150, 184);
  ctx.lineTo(364, 184);
  ctx.bezierCurveTo(412, 184, 418, 114, 366, 106);
  ctx.bezierCurveTo(360, 52, 285, 36, 248, 72);
  ctx.bezierCurveTo(210, 48, 152, 74, 154, 114);
  ctx.bezierCurveTo(106, 120, 108, 184, 150, 184);
  ctx.stroke();

  // Server bars inside cloud
  ctx.fillStyle = '#fff5dc';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(212, 104 + i * 24, 88, 14);
  }
  ctx.restore();

  return makeTexture(c, anisotropy, true);
}

// Realistic UV-Mapped Facial Portrait Texture (Soft Shading, Zero Toy Ball Eyes!)
function buildHumanFaceTexture(
  kind: 'male_beard' | 'male_clean' | 'female',
  anisotropy: number,
  scale = 1
): THREE.CanvasTexture {
  const size = 512;
  const out = Math.round(size * scale);
  const [c, ctx] = makeCanvas(out, out);
  ctx.save();
  ctx.scale(scale, scale);

  // Warm natural skin base with subtle ambient shading
  ctx.fillStyle = '#c48b66';
  ctx.fillRect(0, 0, size, size);

  // Face center lies around u=0.5 (x=256), v=0.5 (y=256)
  const faceGlow = ctx.createRadialGradient(256, 245, 22, 256, 256, 180);
  faceGlow.addColorStop(0, '#daa480');
  faceGlow.addColorStop(0.65, '#c68e6a');
  faceGlow.addColorStop(1, '#a97554');
  ctx.fillStyle = faceGlow;
  ctx.fillRect(0, 0, size, size);

  // Subtle cheekbone warmth & under-chin shadow
  const cheekL = ctx.createRadialGradient(212, 276, 4, 212, 276, 36);
  cheekL.addColorStop(0, 'rgba(182, 102, 84, 0.25)');
  cheekL.addColorStop(1, 'rgba(182, 102, 84, 0)');
  ctx.fillStyle = cheekL;
  ctx.fillRect(170, 230, 90, 90);

  const cheekR = ctx.createRadialGradient(300, 276, 4, 300, 276, 36);
  cheekR.addColorStop(0, 'rgba(182, 102, 84, 0.25)');
  cheekR.addColorStop(1, 'rgba(182, 102, 84, 0)');
  ctx.fillStyle = cheekR;
  ctx.fillRect(252, 230, 90, 90);

  // Soft orbital eye shadows
  for (const ex of [222, 290]) {
    const socket = ctx.createRadialGradient(ex, 236, 4, ex, 236, 28);
    socket.addColorStop(0, 'rgba(116, 74, 54, 0.36)');
    socket.addColorStop(1, 'rgba(116, 74, 54, 0)');
    ctx.fillStyle = socket;
    ctx.fillRect(ex - 28, 208, 56, 56);

    // Natural almond sclera + crisp dark iris + upper lash crease
    ctx.fillStyle = '#ece5de';
    ctx.beginPath();
    ctx.ellipse(ex, 236, 13.5, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#241813';
    ctx.beginPath();
    ctx.arc(ex, 236, 6.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1.8, 234.2, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Lash line
    ctx.strokeStyle = '#1d1410';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(ex, 235, 14, 6.8, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    // Soft feathered eyebrows
    ctx.strokeStyle = '#241b16';
    ctx.lineWidth = kind === 'female' ? 4.4 : 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 17, 218);
    ctx.quadraticCurveTo(ex, 212, ex + 17, 218);
    ctx.stroke();
  }

  // Soft nose bridge highlight & subtle nostril shadow (no sharp polygon cone!)
  const noseGrad = ctx.createLinearGradient(256, 232, 256, 286);
  noseGrad.addColorStop(0, 'rgba(238, 198, 170, 0.42)');
  noseGrad.addColorStop(1, 'rgba(154, 102, 78, 0.38)');
  ctx.fillStyle = noseGrad;
  ctx.beginPath();
  ctx.ellipse(256, 262, 7.5, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(104, 66, 48, 0.46)';
  ctx.beginPath();
  ctx.ellipse(249, 284, 4.2, 2.6, 0, 0, Math.PI * 2);
  ctx.ellipse(263, 284, 4.2, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Natural shaded lips
  ctx.fillStyle = kind === 'female' ? '#a05a52' : '#a46454';
  ctx.beginPath();
  ctx.ellipse(256, 312, 16, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(84, 42, 34, 0.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(240, 312);
  ctx.lineTo(272, 312);
  ctx.stroke();

  // Trimmed dark executive beard for Saudi male characters
  if (kind === 'male_beard') {
    const beardG = ctx.createLinearGradient(256, 294, 256, 390);
    beardG.addColorStop(0, 'rgba(34, 26, 22, 0.25)');
    beardG.addColorStop(0.28, 'rgba(34, 26, 22, 0.88)');
    beardG.addColorStop(1, 'rgba(24, 18, 16, 0.96)');
    ctx.fillStyle = beardG;
    ctx.beginPath();
    ctx.moveTo(192, 272);
    ctx.quadraticCurveTo(196, 376, 256, 392);
    ctx.quadraticCurveTo(316, 376, 320, 272);
    ctx.lineTo(306, 286);
    ctx.quadraticCurveTo(298, 342, 256, 346);
    ctx.quadraticCurveTo(214, 342, 206, 286);
    ctx.closePath();
    ctx.fill();

    // Mustache
    ctx.fillStyle = 'rgba(32, 24, 20, 0.86)';
    ctx.beginPath();
    ctx.ellipse(256, 298, 19, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Softly feathered hair across back, temples & crown of sphere
  const hairFade = ctx.createLinearGradient(0, 134, 0, 172);
  hairFade.addColorStop(0, '#1c1714');
  hairFade.addColorStop(1, 'rgba(28, 23, 20, 0)');
  ctx.fillStyle = '#1c1714';
  ctx.fillRect(0, 0, size, 138);
  ctx.fillStyle = hairFade;
  ctx.fillRect(0, 136, size, 36);
  ctx.fillStyle = '#1c1714';
  ctx.fillRect(0, 166, 146, 236);
  ctx.fillRect(366, 166, 146, 236);
  ctx.restore();

  return makeTexture(c, anisotropy, true, 1, 1);
}

// Authentic Woven Red-and-White Saudi Shemagh Texture + Normal Map
function buildShemaghWeavePbrSet(anisotropy: number, scale = 1): {
  color: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const size = 512;
  const out = Math.round(size * scale);
  const [c, ctx] = makeCanvas(out, out);
  const [hc, hctx] = makeCanvas(out, out);
  ctx.save();
  hctx.save();
  ctx.scale(scale, scale);
  hctx.scale(scale, scale);
  ctx.fillStyle = '#e6dfd5';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#848484';
  hctx.fillRect(0, 0, size, size);

  const step = 16;
  ctx.fillStyle = '#9c2326';
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      if ((x / step + y / step) % 2 === 0) {
        ctx.fillRect(x + 2, y + 2, 7, 7);
        ctx.fillRect(x + 9, y + 9, 5, 5);
        hctx.fillStyle = '#b4b4b4';
        hctx.fillRect(x + 2, y + 2, 7, 7);
      } else {
        ctx.fillStyle = 'rgba(156, 35, 38, 0.42)';
        ctx.fillRect(x + 4, y + 4, 6, 6);
        ctx.fillStyle = '#9c2326';
      }
    }
  }

  for (let i = 0; i < 6; i++) {
    const fx = i * 90 + 20;
    const fg = ctx.createLinearGradient(fx, 0, fx + 45, 0);
    fg.addColorStop(0, 'rgba(30, 20, 16, 0)');
    fg.addColorStop(0.5, 'rgba(30, 20, 16, 0.16)');
    fg.addColorStop(1, 'rgba(30, 20, 16, 0)');
    ctx.fillStyle = fg;
    ctx.fillRect(fx, 0, 45, size);

    const hfg = hctx.createLinearGradient(fx, 0, fx + 45, 0);
    hfg.addColorStop(0, 'rgba(80,80,80,0)');
    hfg.addColorStop(0.5, 'rgba(60,60,60,0.45)');
    hfg.addColorStop(1, 'rgba(80,80,80,0)');
    hctx.fillStyle = hfg;
    hctx.fillRect(fx, 0, 45, size);
  }
  ctx.restore();
  hctx.restore();

  return {
    color: makeTexture(c, anisotropy, true, 2, 2),
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 1.8), anisotropy, false, 2, 2),
  };
}

// Woven Suit & Abaya Micro-Twill Texture
function buildSuitFabricTexture(baseHex: string, weaveHex: string, anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = weaveHex;
  ctx.lineWidth = 1;
  for (let i = -size; i < size * 2; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }
  return makeTexture(c, anisotropy, true, 3, 3);
}

function drawDeptVectorIcon(
  ctx: CanvasRenderingContext2D,
  deptId: string,
  cx: number,
  cy: number,
  size: number,
  strokeColor: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 64;
  ctx.scale(s, s);
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (deptId === 'ceo') {
    ctx.beginPath();
    ctx.arc(0, -14, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-20, 22);
    ctx.quadraticCurveTo(-20, 3, 0, 3);
    ctx.quadraticCurveTo(20, 3, 20, 22);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-5, 4);
    ctx.lineTo(0, 16);
    ctx.lineTo(5, 4);
    ctx.stroke();
  } else if (deptId === 'planning' || deptId === 'analytics') {
    if (deptId === 'planning') {
      for (let i = 0; i < 4; i++) {
        const bh = 10 + i * 7;
        ctx.strokeRect(-22 + i * 12, 20 - bh, 8, bh);
      }
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(-4, -10);
      ctx.lineTo(6, -6);
      ctx.lineTo(22, -22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(13, -22);
      ctx.lineTo(22, -22);
      ctx.lineTo(22, -13);
      ctx.stroke();
    } else {
      for (const y of [-14, 0, 14]) {
        ctx.beginPath();
        ctx.ellipse(0, y, 20, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-20, -14);
      ctx.lineTo(-20, 14);
      ctx.moveTo(20, -14);
      ctx.lineTo(20, 14);
      ctx.stroke();
    }
  } else if (deptId === 'financial') {
    for (const y of [-14, -2, 10]) {
      ctx.beginPath();
      ctx.ellipse(0, y, 18, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-18, -14);
    ctx.lineTo(-18, 20);
    ctx.quadraticCurveTo(0, 27, 18, 20);
    ctx.lineTo(18, -14);
    ctx.stroke();
  } else if (deptId === 'legal') {
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(0, 22);
    ctx.moveTo(-14, 22);
    ctx.lineTo(14, 22);
    ctx.moveTo(-24, -14);
    ctx.lineTo(24, -14);
    ctx.stroke();
    for (const px of [-20, 20]) {
      ctx.beginPath();
      ctx.moveTo(px, -14);
      ctx.lineTo(px - 8, 4);
      ctx.lineTo(px + 8, 4);
      ctx.closePath();
      ctx.stroke();
    }
  } else if (deptId === 'quality') {
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(20, -14);
    ctx.lineTo(20, 4);
    ctx.quadraticCurveTo(20, 18, 0, 26);
    ctx.quadraticCurveTo(-20, 18, -20, 4);
    ctx.lineTo(-20, -14);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, 2);
    ctx.lineTo(-2, 9);
    ctx.lineTo(10, -6);
    ctx.stroke();
  } else if (deptId === 'cx') {
    ctx.beginPath();
    ctx.arc(0, 2, 18, Math.PI, 0);
    ctx.stroke();
    ctx.strokeRect(-22, 2, 7, 14);
    ctx.strokeRect(15, 2, 7, 14);
    ctx.beginPath();
    ctx.moveTo(18, 16);
    ctx.quadraticCurveTo(14, 24, 4, 24);
    ctx.stroke();
  } else if (deptId === 'tech_ai') {
    ctx.strokeRect(-16, -16, 32, 32);
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AI', 0, 1);
    for (const p of [-10, 0, 10]) {
      ctx.beginPath();
      ctx.moveTo(p, -24);
      ctx.lineTo(p, -16);
      ctx.moveTo(p, 16);
      ctx.lineTo(p, 24);
      ctx.moveTo(-24, p);
      ctx.lineTo(-16, p);
      ctx.moveTo(16, p);
      ctx.lineTo(24, p);
      ctx.stroke();
    }
  } else if (deptId === 'collections') {
    // Glowing coin hovering above outstretched hand matching «إدارة التحصيل»
    ctx.beginPath();
    ctx.arc(0, -10, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -10, 5.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-22, 12);
    ctx.lineTo(-10, 7);
    ctx.lineTo(14, 7);
    ctx.quadraticCurveTo(23, 7, 22, 13);
    ctx.lineTo(6, 20);
    ctx.lineTo(-22, 20);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.lineTo(24, 0);
    ctx.moveTo(0, -24);
    ctx.lineTo(0, 24);
    ctx.stroke();
  }

  ctx.restore();
}

function buildSignTexture(
  text: string,
  deptId: string,
  anisotropy: number,
  showIcon = true,
  w = 1024,
  h = 220,
  scale = 1
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(Math.round(w * scale), Math.round(h * scale));
  ctx.save();
  ctx.scale(scale, scale);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#100d0a');
  bg.addColorStop(0.5, '#1d1712');
  bg.addColorStop(1, '#100d0a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(247, 198, 118, 0.86)';
  ctx.lineWidth = Math.max(3, Math.round(h * 0.024));
  ctx.strokeRect(4, 4, w - 8, h - 8);

  const isWide = w / h > 7;
  if (showIcon) {
    ctx.shadowColor = 'rgba(255, 198, 104, 0.92)';
    ctx.shadowBlur = 16;
    const iconSize = isWide ? h * 0.56 : 76;
    const iconX = isWide ? 115 : 130;
    drawDeptVectorIcon(ctx, deptId, iconX, h / 2, iconSize, '#ffe2a6');
    ctx.shadowBlur = 0;
  }

  ctx.fillStyle = '#fff9ee';
  ctx.shadowColor = 'rgba(255, 206, 128, 0.72)';
  ctx.shadowBlur = 10;
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  const fontSize = isWide
    ? text.length > 26
      ? 52
      : text.length > 18
      ? 58
      : 66
    : text.length > 26
    ? 44
    : text.length > 18
    ? 50
    : 58;
  ctx.font = `bold ${fontSize}px "Cairo", "Segoe UI", Tahoma, sans-serif`;

  if (showIcon) {
    ctx.textAlign = 'right';
    ctx.fillText(text, w - (isWide ? 90 : 70), h / 2 + 2);
  } else {
    ctx.textAlign = 'center';
    ctx.fillText(text, w / 2, h / 2 + 2);
  }
  ctx.restore();

  return makeTexture(c, anisotropy, true);
}

function buildDigitalKioskTexture(anisotropy: number, scale = 1): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(Math.round(512 * scale), Math.round(880 * scale));
  ctx.save();
  ctx.scale(scale, scale);
  const bg = ctx.createLinearGradient(0, 0, 0, 880);
  bg.addColorStop(0, '#07358a');
  bg.addColorStop(0.5, '#1368e0');
  bg.addColorStop(1, '#082766');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 880);

  ctx.strokeStyle = 'rgba(138, 214, 255, 0.78)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 484, 852);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(34, 42, 444, 118);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.font = 'bold 34px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText('منظومة التحصيل الرقمي', 256, 86);
  ctx.fillStyle = '#bae6fd';
  ctx.font = '600 22px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText('الدليل التفاعلي للإدارات والخدمات', 256, 130);

  const cards = [
    ['D1 · إدارة التحصيل الرقمي', 'الجناح الأمامي يمين'],
    ['D6 · التقنية والذكاء الاصطناعي', 'الجناح الأمامي وسط'],
    ['D2 · إدارة البيانات والتحليل', 'الجناح الأمامي يسار'],
    ['D4 · إدارة تجربة العملاء', 'الجناح الأوسط يمين'],
    ['D7/D5 · الشؤون القانونية والجودة', 'الأجنحة الوسطى'],
    ['CEO · مكتب الرئيس التنفيذي الرقمي', 'الجناح الخلفي يسار'],
  ];
  cards.forEach(([title, sub], idx) => {
    const y = 192 + idx * 102;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(42, y, 428, 84);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(454, y, 16, 84);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.font = 'bold 24px "Cairo", "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(title, 434, y + 32);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 18px "Cairo", "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(sub, 434, y + 62);
  });
  ctx.restore();

  return makeTexture(c, anisotropy, true);
}

function buildGreeneryHedgeTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(71234);
  ctx.fillStyle = '#254a1a';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 20;
    const tone = rand();
    ctx.fillStyle =
      tone > 0.65 ? '#4e8332' : tone > 0.3 ? '#366422' : '#1d3c13';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return makeTexture(c, anisotropy, true, 3, 2);
}

function buildWallIconPlaque(deptId: string, anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#442f1e');
  bg.addColorStop(1, '#26190f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#ffcf7a';
  ctx.lineWidth = 7;
  ctx.shadowColor = 'rgba(255, 192, 92, 0.9)';
  ctx.shadowBlur = 18;
  ctx.strokeRect(14, 14, size - 28, size - 28);
  drawDeptVectorIcon(ctx, deptId, size / 2, size / 2, 118, '#ffe6b0');

  return makeTexture(c, anisotropy, true);
}

function buildDoorPlaqueTexture(text: string, anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 130);
  ctx.fillStyle = '#181512';
  ctx.fillRect(0, 0, 512, 130);
  ctx.strokeStyle = 'rgba(246, 198, 122, 0.78)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 122);

  ctx.fillStyle = '#fff5e2';
  ctx.shadowColor = 'rgba(255, 200, 112, 0.7)';
  ctx.shadowBlur = 10;
  ctx.font = 'bold 44px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillText(text, 256, 66);
  return makeTexture(c, anisotropy, true);
}

function buildMarbleBumpTexture(anisotropy: number, repeat: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(90512);
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 42; i++) {
    drawVein(ctx, rand, rand() * size, rand() * size, rand() * Math.PI * 2, 16, 'rgba(96,96,96,0.28)', 1.5);
  }
  ctx.strokeStyle = '#585858';
  ctx.lineWidth = 3;
  for (let p = 0; p <= size; p += size / 2) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  return makeTexture(c, anisotropy, false, repeat, repeat);
}

function buildWoodBumpTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(6182);
  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 160; i++) {
    const y = rand() * size;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(60,60,60,0.45)' : 'rgba(180,180,180,0.3)';
    ctx.lineWidth = 1 + rand() * 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  return makeTexture(c, anisotropy, false, 2, 2);
}

function buildPlazaStonePbrSet(anisotropy: number, scale = 1): {
  color: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  ao: THREE.CanvasTexture;
} {
  const size = 512;
  const out = Math.round(size * scale);
  const [c, ctx] = makeCanvas(out, out);
  const [hc, hctx] = makeCanvas(out, out);
  const [rc, rctx] = makeCanvas(out, out);
  const [ac, actx] = makeCanvas(out, out);
  ctx.save();
  hctx.save();
  rctx.save();
  actx.save();
  ctx.scale(scale, scale);
  hctx.scale(scale, scale);
  rctx.scale(scale, scale);
  actx.scale(scale, scale);
  const rand = seededRand(41902);

  ctx.fillStyle = '#bdb3a4';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#404040';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#bcbcbc';
  rctx.fillRect(0, 0, size, size);
  actx.fillStyle = '#888888';
  actx.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 8;
  const cw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const tone = 186 + Math.floor((rand() - 0.5) * 20);
      ctx.fillStyle = `rgb(${tone + 10}, ${tone + 3}, ${tone - 10})`;
      ctx.fillRect(col * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
      const hTone = 175 + Math.floor((rand() - 0.5) * 24);
      hctx.fillStyle = `rgb(${hTone},${hTone},${hTone})`;
      hctx.fillRect(col * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
      const rTone = 152 + Math.floor((rand() - 0.5) * 28);
      rctx.fillStyle = `rgb(${rTone},${rTone},${rTone})`;
      rctx.fillRect(col * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
      actx.fillStyle = '#f2f2f2';
      actx.fillRect(col * cw + offset + 3, r * rh + 3, cw - 6, rh - 6);
    }
  }

  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    hctx.fillStyle = rand() > 0.5 ? 'rgba(220,220,220,0.22)' : 'rgba(90,90,90,0.22)';
    hctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
  hctx.restore();
  rctx.restore();
  actx.restore();

  return {
    color: makeTexture(c, anisotropy, true, 6, 4),
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 2.8), anisotropy, false, 6, 4),
    roughness: makeTexture(rc, anisotropy, false, 6, 4),
    ao: makeTexture(ac, anisotropy, false, 6, 4, 0),
  };
}

function buildEntranceCanopySignTexture(anisotropy: number, scale = 1): THREE.CanvasTexture {
  const w = 1536;
  const h = 280;
  const [c, ctx] = makeCanvas(Math.round(w * scale), Math.round(h * scale));
  ctx.save();
  ctx.scale(scale, scale);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#14110e');
  bg.addColorStop(0.5, '#201a14');
  bg.addColorStop(1, '#120f0c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#e5b363';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = '#fff9ee';
  ctx.shadowColor = 'rgba(255, 206, 128, 0.85)';
  ctx.shadowBlur = 16;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.font = 'bold 78px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText('منظومة التحصيل الرقمي', w / 2, h / 2 - 22);

  ctx.shadowBlur = 0;
  ctx.fillStyle = '#f2c87d';
  ctx.font = '600 30px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText('المقر الرئيسي · البوابة الرئيسية', w / 2, h / 2 + 58);
  ctx.restore();

  return makeTexture(c, anisotropy, true);
}

function buildContactShadowTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(20, 16, 12, 0.56)');
  g.addColorStop(0.65, 'rgba(20, 16, 12, 0.16)');
  g.addColorStop(1, 'rgba(20, 16, 12, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return makeTexture(c, anisotropy, true);
}

// Glowing emerald-green arrow display on speed-gate turnstile fronts (matches reference video 00:06-00:11)
function buildTurnstileArrowTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#0e1114';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 120, 120);

  ctx.save();
  ctx.strokeStyle = '#4ade80';
  ctx.shadowColor = 'rgba(34, 197, 94, 0.95)';
  ctx.shadowBlur = 18;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Left-pointing access arrow inside dark glass bezel
  ctx.beginPath();
  ctx.moveTo(92, 64);
  ctx.lineTo(36, 64);
  ctx.moveTo(58, 40);
  ctx.lineTo(34, 64);
  ctx.lineTo(58, 88);
  ctx.stroke();
  ctx.restore();

  return makeTexture(c, anisotropy, true);
}

// Backlit monumental travertine focal niche wall with PBR stone relief + subtle warm LED top wash
function buildTravertineNichePbrSet(anisotropy: number, size: number): {
  color: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  ao: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const [ac, actx] = makeCanvas(size, size);
  const rand = seededRand(64219);

  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#c0ae97');
  bg.addColorStop(0.22, '#dacbb5');
  bg.addColorStop(0.7, '#ccbba4');
  bg.addColorStop(1, '#ae9b84');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  hctx.fillStyle = '#c8c8c8';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#6c6c6c';
  rctx.fillRect(0, 0, size, size);
  actx.fillStyle = '#ffffff';
  actx.fillRect(0, 0, size, size);

  const scale = size / 1024;
  for (let i = 0; i < 80; i++) {
    const y = rand() * size;
    const bandH = (4 + rand() * 14) * scale;
    const isLight = i % 2 === 0;
    ctx.fillStyle = isLight ? 'rgba(248, 240, 228, 0.16)' : 'rgba(132, 112, 90, 0.16)';
    ctx.fillRect(0, y, size, bandH);
    hctx.fillStyle = isLight ? 'rgba(220,220,220,0.3)' : 'rgba(130,130,130,0.34)';
    hctx.fillRect(0, y, size, bandH);
    rctx.fillStyle = isLight ? 'rgba(92,92,92,0.28)' : 'rgba(148,148,148,0.28)';
    rctx.fillRect(0, y, size, bandH);
  }

  const topWash = ctx.createLinearGradient(0, 0, 0, size * 0.25);
  topWash.addColorStop(0, 'rgba(255, 240, 204, 0.45)');
  topWash.addColorStop(0.45, 'rgba(255, 214, 148, 0.18)');
  topWash.addColorStop(1, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = topWash;
  ctx.fillRect(0, 0, size, size * 0.25);

  ctx.strokeStyle = 'rgba(94, 80, 64, 0.3)';
  ctx.lineWidth = 2 * scale;
  hctx.strokeStyle = '#585858';
  hctx.lineWidth = 3 * scale;
  actx.strokeStyle = '#929292';
  actx.lineWidth = 6 * scale;
  for (const tctx of [ctx, hctx, actx]) {
    for (const y of [size * 0.25, size * 0.5, size * 0.75]) {
      tctx.beginPath();
      tctx.moveTo(0, y);
      tctx.lineTo(size, y);
      tctx.stroke();
    }
    tctx.beginPath();
    tctx.moveTo(size * 0.5, 0);
    tctx.lineTo(size * 0.5, size);
    tctx.stroke();
  }

  return {
    color: makeTexture(c, anisotropy, true),
    normal: makeTexture(heightCanvasToNormalCanvas(hc, 2.2), anisotropy, false),
    roughness: makeTexture(rc, anisotropy, false),
    ao: makeTexture(ac, anisotropy, false, 1, 1, 0),
  };
}

export function createTextureLibrary(maxAnisotropy: number, textureDetailScale = 1): TextureLibrary {
  const isCompact = textureDetailScale < 0.75;
  const aniso = isCompact ? Math.min(maxAnisotropy, 4) : Math.min(maxAnisotropy, 8);
  const hiSize = isCompact ? 512 : 1024;
  const medSize = isCompact ? 256 : 512;
  const mapScale = isCompact ? 0.5 : 1;
  const signScale = isCompact ? 0.55 : 1;

  const marbleFloorSet = buildMarblePbrSet(aniso, 10, hiSize);
  const marbleBump = buildMarbleBumpTexture(aniso, 10);
  const marbleWallSet = buildMarbleWallPbrSet(aniso, hiSize);
  const marbleBackWallVray = buildMarbleBackWallVrayTexture(aniso, mapScale);
  const ceilingSet = buildCeilingPbrSet(aniso, medSize);
  const woodWalnutSet = buildWoodWalnutPbrSet(aniso, false, hiSize);
  const woodFlutedSet = buildWoodWalnutPbrSet(aniso, true, hiSize);
  const woodBump = buildWoodBumpTexture(aniso);
  const plazaSet = buildPlazaStonePbrSet(aniso, mapScale);
  const entranceCanopySign = buildEntranceCanopySignTexture(aniso, signScale);
  const rugSet = buildWovenRugPbrSet(aniso, mapScale);
  const leatherSet = buildLeatherPbrSet(aniso, medSize);
  const metalSet = buildBrushedMetalPbrSet(aniso, medSize);
  const fabricSet = buildFabricPbrSet(aniso);
  const skinSet = buildSkinPbrSet(aniso, medSize);
  const glowHalo = buildGlowHaloTexture(aniso);
  const amberWallHalo = buildAmberWallHaloTexture(aniso);
  const floorLightStreak = buildFloorLightStreakTexture(aniso);
  const shelfBackGlow = buildShelfBackGlowTexture(aniso);
  const glassSheen = buildGlassSheenTexture(aniso);
  const palmSet = buildPalmFrondPbrSet(aniso, mapScale);
  const ivyLeafAlpha = buildIvyLeafAlphaTexture(aniso);
  const barkAndFoliage = buildBarkAndFoliageAssets(aniso, mapScale);
  const skyBackdrop = buildSkyBackdropTexture(aniso);
  const citySkyline = buildCitySkylineTexture(aniso, mapScale);
  const screenDashboard = buildDashboardScreen(aniso);
  const meetingScreen = buildMeetingWallScreen(aniso, mapScale);
  const blueWaveScreen = buildBlueWaveScreen(aniso);
  const cityscapeArt = buildCityscapeArtTexture(aniso);
  const abstractGoldArt = buildAbstractGoldArtTexture(aniso);
  const qualityPoster1 = buildQualityPoster('الجودة', 'medal', aniso);
  const qualityPoster2 = buildQualityPoster('الرقابة الداخلية', 'shield', aniso);
  const techCloudNeon = buildTechCloudNeonTexture(aniso);
  const digitalKiosk = buildDigitalKioskTexture(aniso, signScale);
  const greeneryHedge = buildGreeneryHedgeTexture(aniso);
  const contactShadow = buildContactShadowTexture(aniso);
  const turnstileArrow = buildTurnstileArrowTexture(aniso);
  const travertineSet = buildTravertineNichePbrSet(aniso, hiSize);

  const faceMaleBeard = buildHumanFaceTexture('male_beard', aniso, mapScale);
  const faceMaleClean = buildHumanFaceTexture('male_clean', aniso, mapScale);
  const faceFemale = buildHumanFaceTexture('female', aniso, mapScale);
  const shemaghSet = buildShemaghWeavePbrSet(aniso, mapScale);
  const suitDarkTwill = buildSuitFabricTexture('#1a1f28', 'rgba(255,255,255,0.04)', aniso);
  const suitNavyTwill = buildSuitFabricTexture('#1b2942', 'rgba(255,255,255,0.04)', aniso);
  const suitCreamTwill = buildSuitFabricTexture('#f0ebe2', 'rgba(92,80,66,0.05)', aniso);

  const signDefinitions: Array<[string, string, boolean]> = [
    ['ceo', 'مكتب الرئيس التنفيذي الرقمي', true],
    ['planning', 'إدارة التخطيط والأداء', true],
    ['financial', 'إدارة المعالجات المالية', true],
    ['quality', 'إدارة الجودة والرقابة', true],
    ['legal', 'إدارة الشؤون القانونية', true],
    ['cx', 'إدارة تجربة العملاء', true],
    ['analytics', 'إدارة البيانات والتحليل', true],
    ['tech_ai', 'إدارة التقنية والذكاء الاصطناعي', true],
    ['collections', 'إدارة التحصيل الرقمي', true],
  ];

  const pavilionSigns: Record<string, THREE.CanvasTexture> = {};
  const transomSigns: Record<string, THREE.CanvasTexture> = {};
  const sideTransomSigns: Record<string, THREE.CanvasTexture> = {};
  const wallIcons: Record<string, THREE.CanvasTexture> = {};
  for (const [id, title, hasIcon] of signDefinitions) {
    pavilionSigns[id] = buildSignTexture(title, id, aniso, hasIcon, 1024, 220, signScale);
    transomSigns[id] = buildSignTexture(title, id, aniso, hasIcon, 1600, 140, signScale);
    sideTransomSigns[id] = buildSignTexture(title, id, aniso, hasIcon, 1400, 140, signScale);
    wallIcons[id] = buildWallIconPlaque(id, aniso);
  }
  pavilionSigns.reception = buildSignTexture('منظومة التحصيل الرقمي', 'ceo', aniso, true, 1024, 220, signScale);
  transomSigns.reception = buildSignTexture('منظومة التحصيل الرقمي', 'ceo', aniso, true, 1600, 140, signScale);
  sideTransomSigns.reception = buildSignTexture('منظومة التحصيل الرقمي', 'ceo', aniso, true, 1400, 140, signScale);

  const doorPlaques: Record<string, THREE.CanvasTexture> = {
    manager: buildDoorPlaqueTexture('مدير التحصيل الرقمي', aniso),
    supervisor: buildDoorPlaqueTexture('مشرف التحصيل الرقمي', aniso),
  };

  const allTextures: THREE.Texture[] = [
    marbleFloorSet.color,
    marbleFloorSet.normal,
    marbleFloorSet.roughness,
    marbleFloorSet.ao,
    marbleBump,
    marbleWallSet.color,
    marbleWallSet.normal,
    marbleWallSet.roughness,
    marbleWallSet.ao,
    marbleBackWallVray,
    ceilingSet.color,
    ceilingSet.normal,
    ceilingSet.roughness,
    woodWalnutSet.color,
    woodWalnutSet.normal,
    woodWalnutSet.roughness,
    woodWalnutSet.ao,
    woodFlutedSet.color,
    woodFlutedSet.normal,
    woodFlutedSet.roughness,
    woodFlutedSet.ao,
    woodBump,
    plazaSet.color,
    plazaSet.normal,
    plazaSet.roughness,
    plazaSet.ao,
    entranceCanopySign,
    rugSet.color,
    rugSet.normal,
    rugSet.roughness,
    leatherSet.normal,
    leatherSet.roughness,
    metalSet.normal,
    metalSet.roughness,
    metalSet.metalness,
    fabricSet.normal,
    fabricSet.roughness,
    skinSet.normal,
    skinSet.roughness,
    glowHalo,
    amberWallHalo,
    floorLightStreak,
    shelfBackGlow,
    glassSheen,
    palmSet.color,
    palmSet.normal,
    palmSet.roughness,
    ivyLeafAlpha,
    barkAndFoliage.barkColor,
    barkAndFoliage.barkNormal,
    barkAndFoliage.barkRoughness,
    barkAndFoliage.gardenFoliageAlpha,
    skyBackdrop,
    citySkyline,
    screenDashboard,
    meetingScreen,
    blueWaveScreen,
    cityscapeArt,
    abstractGoldArt,
    qualityPoster1,
    qualityPoster2,
    techCloudNeon,
    digitalKiosk,
    greeneryHedge,
    contactShadow,
    turnstileArrow,
    travertineSet.color,
    travertineSet.normal,
    travertineSet.roughness,
    travertineSet.ao,
    faceMaleBeard,
    faceMaleClean,
    faceFemale,
    shemaghSet.color,
    shemaghSet.normal,
    suitDarkTwill,
    suitNavyTwill,
    suitCreamTwill,
    ...Object.values(pavilionSigns),
    ...Object.values(transomSigns),
    ...Object.values(sideTransomSigns),
    ...Object.values(wallIcons),
    ...Object.values(doorPlaques),
  ];

  return {
    marbleFloor: marbleFloorSet.color,
    marbleNormal: marbleFloorSet.normal,
    marbleRoughness: marbleFloorSet.roughness,
    marbleAo: marbleFloorSet.ao,
    marbleBump,
    marbleWall: marbleWallSet.color,
    marbleWallNormal: marbleWallSet.normal,
    marbleWallRoughness: marbleWallSet.roughness,
    marbleWallAo: marbleWallSet.ao,
    marbleBackWallVray,
    ceilingVray: ceilingSet.color,
    ceilingNormal: ceilingSet.normal,
    ceilingRoughness: ceilingSet.roughness,
    woodWalnut: woodWalnutSet.color,
    woodFlutedVertical: woodFlutedSet.color,
    woodNormal: woodWalnutSet.normal,
    woodRoughness: woodWalnutSet.roughness,
    woodAo: woodWalnutSet.ao,
    woodFlutedNormal: woodFlutedSet.normal,
    woodFlutedRoughness: woodFlutedSet.roughness,
    woodFlutedAo: woodFlutedSet.ao,
    woodBump,
    plazaStone: plazaSet.color,
    plazaNormal: plazaSet.normal,
    plazaRoughness: plazaSet.roughness,
    plazaAo: plazaSet.ao,
    entranceCanopySign,
    rugWoven: rugSet.color,
    rugNormal: rugSet.normal,
    rugRoughness: rugSet.roughness,
    leatherNormal: leatherSet.normal,
    leatherRoughness: leatherSet.roughness,
    metalBrushedNormal: metalSet.normal,
    metalBrushedRoughness: metalSet.roughness,
    metalBrushedMetalness: metalSet.metalness,
    fabricNormal: fabricSet.normal,
    fabricRoughness: fabricSet.roughness,
    skinNormal: skinSet.normal,
    skinRoughness: skinSet.roughness,
    glowHalo,
    amberWallHalo,
    floorLightStreak,
    shelfBackGlow,
    glassSheen,
    palmFrondAlpha: palmSet.color,
    palmFrondNormal: palmSet.normal,
    palmFrondRoughness: palmSet.roughness,
    ivyLeafAlpha,
    barkColor: barkAndFoliage.barkColor,
    barkNormal: barkAndFoliage.barkNormal,
    barkRoughness: barkAndFoliage.barkRoughness,
    gardenFoliageAlpha: barkAndFoliage.gardenFoliageAlpha,
    skyBackdrop,
    citySkyline,
    screenDashboard,
    meetingScreen,
    blueWaveScreen,
    cityscapeArt,
    abstractGoldArt,
    qualityPoster1,
    qualityPoster2,
    techCloudNeon,
    digitalKiosk,
    greeneryHedge,
    contactShadow,
    turnstileArrow,
    travertineNiche: travertineSet.color,
    travertineNormal: travertineSet.normal,
    travertineRoughness: travertineSet.roughness,
    travertineAo: travertineSet.ao,
    faceMaleBeard,
    faceMaleClean,
    faceFemale,
    shemaghWeave: shemaghSet.color,
    shemaghNormal: shemaghSet.normal,
    suitDarkTwill,
    suitNavyTwill,
    suitCreamTwill,
    pavilionSigns,
    transomSigns,
    sideTransomSigns,
    wallIcons,
    doorPlaques,
    dispose: () => {
      for (const t of allTextures) t.dispose();
    },
  };
}
