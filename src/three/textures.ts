import * as THREE from 'three';

export interface TextureLibrary {
  marbleFloor: THREE.CanvasTexture;
  marbleRoughness: THREE.CanvasTexture;
  marbleBump: THREE.CanvasTexture;
  marbleWall: THREE.CanvasTexture;
  marbleBackWallVray: THREE.CanvasTexture;
  ceilingVray: THREE.CanvasTexture;
  woodWalnut: THREE.CanvasTexture;
  woodFlutedVertical: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  plazaStone: THREE.CanvasTexture;
  entranceCanopySign: THREE.CanvasTexture;
  rugWoven: THREE.CanvasTexture;
  glowHalo: THREE.CanvasTexture;
  amberWallHalo: THREE.CanvasTexture;
  floorLightStreak: THREE.CanvasTexture;
  shelfBackGlow: THREE.CanvasTexture;
  glassSheen: THREE.CanvasTexture;
  palmFrondAlpha: THREE.CanvasTexture;
  ivyLeafAlpha: THREE.CanvasTexture;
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
  shemaghWeave: THREE.CanvasTexture;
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
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(anisotropy, 16);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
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

function buildMarblePair(anisotropy: number, repeat: number): {
  color: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 1024;
  const [c, ctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const rand = seededRand(90210);

  // Warm luxury Crema-Calacatta architectural marble matching all reference photos & video
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#e6dac8');
  bg.addColorStop(0.45, '#efe6d8');
  bg.addColorStop(1, '#dcccb6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = '#181818'; // High gloss mirror sheen across marble slabs
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 64; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 70 + rand() * 175;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, rand() > 0.45 ? 'rgba(178, 150, 118, 0.22)' : 'rgba(252, 247, 240, 0.24)');
    g.addColorStop(1, 'rgba(224, 212, 196, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    const rg = rctx.createRadialGradient(x, y, 4, x, y, r);
    rg.addColorStop(0, 'rgba(44, 44, 44, 0.26)');
    rg.addColorStop(1, 'rgba(20, 20, 20, 0)');
    rctx.fillStyle = rg;
    rctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 42; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const ang = rand() * Math.PI * 2;
    const isGold = i % 3 === 0;
    drawVein(
      ctx,
      rand,
      sx,
      sy,
      ang,
      24,
      isGold ? 'rgba(174, 128, 72, 0.42)' : 'rgba(122, 108, 94, 0.32)',
      isGold ? 2.4 : 1.5
    );
    drawVein(ctx, rand, sx + 4, sy + 2, ang + 0.14, 15, 'rgba(88, 76, 66, 0.16)', 0.9);
    drawVein(rctx, rand, sx, sy, ang, 18, 'rgba(64, 64, 64, 0.36)', 1.8);
  }

  // Subtle rectified architectural slab grout seams (crisp hairline joints)
  ctx.strokeStyle = 'rgba(124, 108, 90, 0.28)';
  ctx.lineWidth = 1.5;
  rctx.strokeStyle = '#4e4e4e';
  rctx.lineWidth = 2;
  for (let p = 0; p <= size; p += size / 2) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();

    rctx.beginPath();
    rctx.moveTo(p, 0);
    rctx.lineTo(p, size);
    rctx.moveTo(0, p);
    rctx.lineTo(size, p);
    rctx.stroke();
  }

  return {
    color: makeTexture(c, anisotropy, true, repeat, repeat),
    roughness: makeTexture(rc, anisotropy, false, repeat, repeat),
  };
}

function buildMarbleWallTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(44123);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#e5dbce');
  grad.addColorStop(0.5, '#efe8de');
  grad.addColorStop(1, '#dfd2c2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 34; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 65 + rand() * 145;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(182, 158, 128, 0.2)');
    g.addColorStop(1, 'rgba(235, 226, 214, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 28; i++) {
    drawVein(
      ctx,
      rand,
      rand() * size,
      rand() * size,
      rand() * Math.PI * 2,
      19,
      i % 2 === 0 ? 'rgba(174, 130, 74, 0.36)' : 'rgba(122, 110, 98, 0.28)',
      2.1
    );
  }

  return makeTexture(c, anisotropy, true, 1, 1);
}

// V-Ray Baked Architectural Lightmap + AO Texture for Pavilion Marble Back Walls
function buildMarbleBackWallVrayTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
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

  return makeTexture(c, anisotropy, true, 1, 1);
}

// Smooth V-Ray Plaster Ceiling Texture with Subtle Recessed Cove Shading
function buildCeilingVrayTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const bg = ctx.createLinearGradient(0, 0, size, 0);
  bg.addColorStop(0, '#cfc3b4');
  bg.addColorStop(0.18, '#e8dfd3');
  bg.addColorStop(0.5, '#f2ebe1');
  bg.addColorStop(0.82, '#e8dfd3');
  bg.addColorStop(1, '#cfc3b4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural plaster stipple
  const rand = seededRand(12841);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,252,245,0.06)' : 'rgba(120,106,92,0.05)';
    ctx.fillRect(rand() * size, rand() * size, 3, 3);
  }

  return makeTexture(c, anisotropy, true, 1, 4);
}

function buildWoodWalnutTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = seededRand(7721);
  // Rich deep luxury espresso-walnut matching pavilion canopies & desks in reference video
  const bg = ctx.createLinearGradient(0, 0, 512, 0);
  bg.addColorStop(0, '#5a3a22');
  bg.addColorStop(0.5, '#6e492c');
  bg.addColorStop(1, '#4f321c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 240; i++) {
    const y = rand() * 512;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(34, 18, 9, 0.45)' : 'rgba(154, 106, 66, 0.28)';
    ctx.lineWidth = 1.0 + rand() * 3.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + (rand() - 0.5) * 14, 340, y + (rand() - 0.5) * 14, 512, y);
    ctx.stroke();
  }
  return makeTexture(c, anisotropy, true, 2, 2);
}

// Vertical continuous walnut timber grain + subtle flute shadow rhythm for vertical architectural slats
function buildVerticalFlutedWalnutTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = seededRand(8834);

  const bg = ctx.createLinearGradient(0, 0, 512, 0);
  bg.addColorStop(0, '#52341e');
  bg.addColorStop(0.5, '#684327');
  bg.addColorStop(1, '#4a2e19');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 250; i++) {
    const x = rand() * 512;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(32, 18, 9, 0.42)' : 'rgba(148, 100, 62, 0.26)';
    ctx.lineWidth = 1.0 + rand() * 3.0;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (rand() - 0.5) * 10, 170, x + (rand() - 0.5) * 10, 340, x, 512);
    ctx.stroke();
  }

  return makeTexture(c, anisotropy, true, 1, 1);
}

function buildWovenRugTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(3344);

  ctx.fillStyle = '#686056';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 260; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 36;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const light = rand() > 0.48;
    g.addColorStop(0, light ? 'rgba(182, 172, 158, 0.38)' : 'rgba(56, 50, 44, 0.4)');
    g.addColorStop(1, 'rgba(104, 96, 86, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  ctx.strokeStyle = 'rgba(220, 212, 198, 0.12)';
  ctx.lineWidth = 1;
  for (let p = 0; p < size; p += 4) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(34, 30, 26, 0.16)';
  for (let p = 0; p < size; p += 4) {
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(38, 33, 28, 0.72)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  return makeTexture(c, anisotropy, true, 1, 1);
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

// High-Detail Alpha-Cutout Botanical Pinnate Palm Frond (Zero Low-Poly Triangles!)
function buildPalmFrondAlphaTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  // Central slender arching green rachis stem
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

  // 22 pairs of slender tapering botanical feather leaflets
  const pairs = 22;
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
      lg.addColorStop(0, '#244717');
      lg.addColorStop(0.55, '#3b6d26');
      lg.addColorStop(1, '#68983b');

      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(stemX, baseY);
      ctx.quadraticCurveTo(midX, midY - leafW, tipX, tipY);
      ctx.quadraticCurveTo(midX - side * 2, midY + leafW, stemX, baseY + 3);
      ctx.closePath();
      ctx.fill();

      // Subtle glossy blade center rib
      ctx.strokeStyle = 'rgba(154, 198, 96, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(stemX, baseY);
      ctx.quadraticCurveTo(midX, midY, tipX, tipY);
      ctx.stroke();
    }
  }

  return makeTexture(c, anisotropy, true, 1, 1);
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

function buildCitySkylineTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 512);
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

function buildMeetingWallScreen(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 576);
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
  anisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);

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

  return makeTexture(c, anisotropy, true, 1, 1);
}

// Authentic Woven Red-and-White Saudi Shemagh Texture
function buildShemaghWeaveTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#e5ded4';
  ctx.fillRect(0, 0, size, size);

  // Subtle woven red houndstooth grid
  const step = 16;
  ctx.fillStyle = '#9c2326';
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      if ((x / step + y / step) % 2 === 0) {
        ctx.fillRect(x + 2, y + 2, 7, 7);
        ctx.fillRect(x + 9, y + 9, 5, 5);
      } else {
        ctx.fillStyle = 'rgba(156, 35, 38, 0.42)';
        ctx.fillRect(x + 4, y + 4, 6, 6);
        ctx.fillStyle = '#9c2326';
      }
    }
  }

  // Soft cloth fold shading
  for (let i = 0; i < 6; i++) {
    const fx = i * 90 + 20;
    const fg = ctx.createLinearGradient(fx, 0, fx + 45, 0);
    fg.addColorStop(0, 'rgba(30, 20, 16, 0)');
    fg.addColorStop(0.5, 'rgba(30, 20, 16, 0.16)');
    fg.addColorStop(1, 'rgba(30, 20, 16, 0)');
    ctx.fillStyle = fg;
    ctx.fillRect(fx, 0, 45, size);
  }

  return makeTexture(c, anisotropy, true, 2, 2);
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
  h = 220
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(w, h);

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

  return makeTexture(c, anisotropy, true);
}

function buildDigitalKioskTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 880);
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
    ['إدارة التحصيل', 'الجناح الأمامي يمين'],
    ['التقنية والذكاء الاصطناعي', 'الجناح الأمامي وسط'],
    ['تحليل المحافظ والبيانات', 'الجناح الأمامي يسار'],
    ['تجربة العملاء والشكاوى', 'الجناح الأوسط يمين'],
    ['المراجعة القانونية والجودة', 'الأجنحة الوسطى'],
    ['مكتب الرئيس التنفيذي الرقمي', 'الجناح الخلفي يسار'],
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

function buildPlazaStoneTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(41902);
  ctx.fillStyle = '#cfc5b6';
  ctx.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 8;
  const cw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const tone = 192 + Math.floor((rand() - 0.5) * 18);
      ctx.fillStyle = `rgb(${tone + 10}, ${tone + 3}, ${tone - 10})`;
      ctx.fillRect(col * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  return makeTexture(c, anisotropy, true, 6, 4);
}

function buildEntranceCanopySignTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 1536;
  const h = 280;
  const [c, ctx] = makeCanvas(w, h);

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

// Backlit monumental travertine focal niche wall with soft LED top-down wash (video 00:07-00:09)
function buildTravertineNicheTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const [c, ctx] = makeCanvas(w, h);
  const rand = seededRand(64219);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#c8b8a2');
  bg.addColorStop(0.22, '#e2d4c0');
  bg.addColorStop(0.7, '#d5c5af');
  bg.addColorStop(1, '#b6a48e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Horizontal travertine mineral strata bands
  for (let i = 0; i < 65; i++) {
    const y = rand() * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(248, 240, 228, 0.16)' : 'rgba(138, 118, 96, 0.14)';
    ctx.fillRect(0, y, w, 4 + rand() * 14);
  }

  // Soft perimeter recessed cove backlight wash
  const topWash = ctx.createLinearGradient(0, 0, 0, 260);
  topWash.addColorStop(0, 'rgba(255, 240, 204, 0.65)');
  topWash.addColorStop(0.4, 'rgba(255, 214, 148, 0.25)');
  topWash.addColorStop(1, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = topWash;
  ctx.fillRect(0, 0, w, 260);

  for (const sx of [0, w]) {
    const sideWash = ctx.createLinearGradient(sx, 0, sx === 0 ? 180 : w - 180, 0);
    sideWash.addColorStop(0, 'rgba(255, 210, 138, 0.5)');
    sideWash.addColorStop(1, 'rgba(255, 210, 138, 0)');
    ctx.fillStyle = sideWash;
    ctx.fillRect(sx === 0 ? 0 : w - 180, 0, 180, h);
  }

  // Subtle architectural stone slab seams
  ctx.strokeStyle = 'rgba(98, 84, 68, 0.24)';
  ctx.lineWidth = 2;
  for (const y of [h * 0.25, h * 0.5, h * 0.75]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 0);
  ctx.lineTo(w * 0.5, h);
  ctx.stroke();

  return makeTexture(c, anisotropy, true);
}

export function createTextureLibrary(maxAnisotropy: number): TextureLibrary {
  const marblePair = buildMarblePair(maxAnisotropy, 10);
  const marbleBump = buildMarbleBumpTexture(maxAnisotropy, 10);
  const marbleWall = buildMarbleWallTexture(maxAnisotropy);
  const marbleBackWallVray = buildMarbleBackWallVrayTexture(maxAnisotropy);
  const ceilingVray = buildCeilingVrayTexture(maxAnisotropy);
  const woodWalnut = buildWoodWalnutTexture(maxAnisotropy);
  const woodFlutedVertical = buildVerticalFlutedWalnutTexture(maxAnisotropy);
  const woodBump = buildWoodBumpTexture(maxAnisotropy);
  const plazaStone = buildPlazaStoneTexture(maxAnisotropy);
  const entranceCanopySign = buildEntranceCanopySignTexture(maxAnisotropy);
  const rugWoven = buildWovenRugTexture(maxAnisotropy);
  const glowHalo = buildGlowHaloTexture(maxAnisotropy);
  const amberWallHalo = buildAmberWallHaloTexture(maxAnisotropy);
  const floorLightStreak = buildFloorLightStreakTexture(maxAnisotropy);
  const shelfBackGlow = buildShelfBackGlowTexture(maxAnisotropy);
  const glassSheen = buildGlassSheenTexture(maxAnisotropy);
  const palmFrondAlpha = buildPalmFrondAlphaTexture(maxAnisotropy);
  const ivyLeafAlpha = buildIvyLeafAlphaTexture(maxAnisotropy);
  const skyBackdrop = buildSkyBackdropTexture(maxAnisotropy);
  const citySkyline = buildCitySkylineTexture(maxAnisotropy);
  const screenDashboard = buildDashboardScreen(maxAnisotropy);
  const meetingScreen = buildMeetingWallScreen(maxAnisotropy);
  const blueWaveScreen = buildBlueWaveScreen(maxAnisotropy);
  const cityscapeArt = buildCityscapeArtTexture(maxAnisotropy);
  const abstractGoldArt = buildAbstractGoldArtTexture(maxAnisotropy);
  const qualityPoster1 = buildQualityPoster('الجودة', 'medal', maxAnisotropy);
  const qualityPoster2 = buildQualityPoster('الرقابة الداخلية', 'shield', maxAnisotropy);
  const techCloudNeon = buildTechCloudNeonTexture(maxAnisotropy);
  const digitalKiosk = buildDigitalKioskTexture(maxAnisotropy);
  const greeneryHedge = buildGreeneryHedgeTexture(maxAnisotropy);
  const contactShadow = buildContactShadowTexture(maxAnisotropy);
  const turnstileArrow = buildTurnstileArrowTexture(maxAnisotropy);
  const travertineNiche = buildTravertineNicheTexture(maxAnisotropy);

  const faceMaleBeard = buildHumanFaceTexture('male_beard', maxAnisotropy);
  const faceMaleClean = buildHumanFaceTexture('male_clean', maxAnisotropy);
  const faceFemale = buildHumanFaceTexture('female', maxAnisotropy);
  const shemaghWeave = buildShemaghWeaveTexture(maxAnisotropy);
  const suitDarkTwill = buildSuitFabricTexture('#1e242e', 'rgba(255,255,255,0.04)', maxAnisotropy);
  const suitNavyTwill = buildSuitFabricTexture('#1d2c46', 'rgba(255,255,255,0.04)', maxAnisotropy);
  const suitCreamTwill = buildSuitFabricTexture('#ece6dc', 'rgba(80,68,54,0.06)', maxAnisotropy);

  const signDefinitions: Array<[string, string, boolean]> = [
    ['ceo', 'مكتب الرئيس التنفيذي الرقمي', true],
    ['planning', 'إدارة التخطيط ومؤشرات الأداء', true],
    ['financial', 'إدارة المعالجات المالية', true],
    ['quality', 'إدارة الجودة والرقابة الداخلية', true],
    ['legal', 'إدارة المراجعة القانونية', true],
    ['cx', 'إدارة تجربة العملاء والشكاوى', true],
    ['analytics', 'إدارة تحليل المحافظ وجودة البيانات', true],
    ['tech_ai', 'إدارة التقنية والذكاء الاصطناعي', true],
    ['collections', 'إدارة التحصيل', true],
  ];

  const pavilionSigns: Record<string, THREE.CanvasTexture> = {};
  const transomSigns: Record<string, THREE.CanvasTexture> = {};
  const sideTransomSigns: Record<string, THREE.CanvasTexture> = {};
  const wallIcons: Record<string, THREE.CanvasTexture> = {};
  for (const [id, title, hasIcon] of signDefinitions) {
    pavilionSigns[id] = buildSignTexture(title, id, maxAnisotropy, hasIcon, 1024, 220);
    transomSigns[id] = buildSignTexture(title, id, maxAnisotropy, hasIcon, 1600, 140);
    sideTransomSigns[id] = buildSignTexture(title, id, maxAnisotropy, hasIcon, 1400, 140);
    wallIcons[id] = buildWallIconPlaque(id, maxAnisotropy);
  }
  pavilionSigns.reception = buildSignTexture('منظومة التحصيل الرقمي', 'ceo', maxAnisotropy, true);
  transomSigns.reception = buildSignTexture('منظومة التحصيل الرقمي', 'ceo', maxAnisotropy, true, 1600, 140);
  sideTransomSigns.reception = buildSignTexture('منظومة التحصيل الرقمي', 'ceo', maxAnisotropy, true, 1400, 140);

  const doorPlaques: Record<string, THREE.CanvasTexture> = {
    manager: buildDoorPlaqueTexture('مدير التحصيل', maxAnisotropy),
    supervisor: buildDoorPlaqueTexture('مشرف التحصيل', maxAnisotropy),
  };

  const allTextures: THREE.Texture[] = [
    marblePair.color,
    marblePair.roughness,
    marbleBump,
    marbleWall,
    marbleBackWallVray,
    ceilingVray,
    woodWalnut,
    woodFlutedVertical,
    woodBump,
    plazaStone,
    entranceCanopySign,
    rugWoven,
    glowHalo,
    amberWallHalo,
    floorLightStreak,
    shelfBackGlow,
    glassSheen,
    palmFrondAlpha,
    ivyLeafAlpha,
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
    travertineNiche,
    faceMaleBeard,
    faceMaleClean,
    faceFemale,
    shemaghWeave,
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
    marbleFloor: marblePair.color,
    marbleRoughness: marblePair.roughness,
    marbleBump,
    marbleWall,
    marbleBackWallVray,
    ceilingVray,
    woodWalnut,
    woodFlutedVertical,
    woodBump,
    plazaStone,
    entranceCanopySign,
    rugWoven,
    glowHalo,
    amberWallHalo,
    floorLightStreak,
    shelfBackGlow,
    glassSheen,
    palmFrondAlpha,
    ivyLeafAlpha,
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
    travertineNiche,
    faceMaleBeard,
    faceMaleClean,
    faceFemale,
    shemaghWeave,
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
