import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { DESKS, ROOMS, WALL_SEGMENTS } from '../architecture/floorplan';
import { TextureLibrary } from './textures';

export interface BuildingSceneResult {
  root: THREE.Group;
  skylightRoofGroup: THREE.Group;
  dispose: () => void;
}

// Curved 3D arched pinnate palm frond geometry (deformed cleanly along parabolic arc)
function createArchedFrondGeometry(width: number, length: number, droop: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 2, 7);
  geo.translate(0, length / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / length));
    const x = pos.getX(i);
    // Gentle forward arch + slight V-fold across leaflet width
    const zArch = Math.pow(t, 1.55) * droop;
    const yLift = y * (1 - 0.16 * t * t);
    const vFold = Math.abs(x) * 0.18;
    pos.setY(i, yLift - vFold * 0.4);
    pos.setZ(i, zArch + vFold);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBotanicalPalm(
  height: number,
  potMat: THREE.Material,
  soilMat: THREE.Material,
  frondMatA: THREE.Material,
  frondMatB: THREE.Material,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const plant = new THREE.Group();

  // Sleek glossy white tapered architectural ceramic planter
  const potH = height * 0.35;
  const botR = height * 0.086;
  const topR = height * 0.132;
  const potPoints = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(botR, 0),
    new THREE.Vector2(botR * 1.14, potH * 0.45),
    new THREE.Vector2(topR, potH * 0.96),
    new THREE.Vector2(topR * 0.95, potH),
    new THREE.Vector2(topR * 0.86, potH * 0.94),
    new THREE.Vector2(0, potH * 0.94),
  ];
  const potGeo = new THREE.LatheGeometry(potPoints, 18);
  disposables.push(potGeo);
  const pot = new THREE.Mesh(potGeo, potMat);
  pot.castShadow = true;
  pot.receiveShadow = true;
  plant.add(pot);

  const soilGeo = new THREE.CircleGeometry(topR * 0.86, 16);
  disposables.push(soilGeo);
  const soil = new THREE.Mesh(soilGeo, soilMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = potH * 0.945;
  plant.add(soil);

  // Two tiers of multi-angled pinnate fronds with realistic alpha-cutout blades
  const innerLen = height * 0.68;
  const outerLen = height * 0.56;
  const innerGeo = createArchedFrondGeometry(innerLen * 0.52, innerLen, innerLen * 0.28);
  const outerGeo = createArchedFrondGeometry(outerLen * 0.56, outerLen, outerLen * 0.48);
  disposables.push(innerGeo, outerGeo);

  // Inner upright fountain fronds (6)
  for (let i = 0; i < 6; i++) {
    const yaw = (i / 6) * Math.PI * 2 + 0.2;
    const frond = new THREE.Mesh(innerGeo, i % 2 === 0 ? frondMatA : frondMatB);
    frond.position.set(Math.cos(yaw) * topR * 0.18, potH * 0.9, Math.sin(yaw) * topR * 0.18);
    frond.rotation.order = 'YXZ';
    frond.rotation.y = yaw;
    frond.rotation.x = 0.16 + (i % 2) * 0.08;
    plant.add(frond);
  }

  // Outer gracefully arching canopy fronds (10)
  for (let i = 0; i < 10; i++) {
    const yaw = (i / 10) * Math.PI * 2 + 0.11;
    const frond = new THREE.Mesh(outerGeo, i % 2 === 0 ? frondMatB : frondMatA);
    frond.position.set(Math.cos(yaw) * topR * 0.34, potH * 0.88, Math.sin(yaw) * topR * 0.34);
    frond.rotation.order = 'YXZ';
    frond.rotation.y = yaw;
    frond.rotation.x = 0.44 + (i % 3) * 0.11;
    plant.add(frond);
  }

  return plant;
}

function createTrailingIvyCluster(
  potMat: THREE.Material,
  ivyMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.13, 12), potMat);
  pot.position.y = 0.065;
  g.add(pot);

  // Two cascading draped ivy curtains + top crown foliage
  const topCrown = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.24), ivyMat);
  topCrown.position.set(0, 0.16, 0.04);
  topCrown.rotation.x = -0.35;
  g.add(topCrown);

  for (const [ox, rotY] of [
    [-0.03, -0.18],
    [0.03, 0.18],
  ]) {
    const drape = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.36), ivyMat);
    drape.position.set(ox, -0.02, 0.095);
    drape.rotation.set(-0.08, rotY, 0);
    g.add(drape);
  }
  return g;
}

function createArmchair(fabricMat: THREE.Material, woodMat: THREE.Material): THREE.Group {
  const chair = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.82), woodMat);
  base.position.y = 0.1;
  chair.add(base);

  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.74), fabricMat);
  cushion.position.set(0, 0.27, 0.02);
  cushion.castShadow = true;
  chair.add(cushion);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.18), fabricMat);
  back.position.set(0, 0.52, -0.32);
  back.castShadow = true;
  chair.add(back);

  for (const sx of [-0.36, 0.36]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.74), fabricMat);
    arm.position.set(sx, 0.42, 0);
    chair.add(arm);
  }
  return chair;
}

// Sleek Frameless Tempered Glass Door Leaf with Vertical Bronze Pull Handles (Zero Chunky Bars)
function createGlassDoorLeaf(
  width: number,
  height: number,
  glassMat: THREE.Material,
  bronzeMat: THREE.Material,
  swingAngle: number,
  hingeRight = false
): THREE.Group {
  const pivot = new THREE.Group();
  pivot.rotation.y = swingAngle;

  const dir = hingeRight ? -1 : 1;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(width, height - 0.06, 0.018), glassMat);
  leaf.position.set((dir * width) / 2, height / 2, 0);
  leaf.renderOrder = 3;
  pivot.add(leaf);

  // Subtle corner patch hinges only (no full-width dark steel bars)
  for (const py of [0.03, height - 0.03]) {
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.028), bronzeMat);
    patch.position.set(dir * 0.04, py, 0);
    pivot.add(patch);
  }

  const handleX = dir * (width - 0.13);
  for (const hz of [0.042, -0.042]) {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.02, 8), bronzeMat);
    handle.position.set(handleX, 1.15, hz);
    pivot.add(handle);
  }

  return pivot;
}

function createBinderRow(
  count: number,
  binderMat: THREE.Material,
  labelMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const bx = (i - (count - 1) / 2) * 0.082;
    const binder = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.27, 0.21), binderMat);
    binder.position.set(bx, 0.135, 0);
    g.add(binder);
    const spineLabel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.062, 0.01), labelMat);
    spineLabel.position.set(bx, 0.195, 0.107);
    g.add(spineLabel);
  }
  return g;
}

function createGoldTrophy(goldMat: THREE.Material, baseMat: THREE.Material): THREE.Group {
  const t = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.048, 0.086), baseMat);
  base.position.y = 0.024;
  t.add(base);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.085, 10), goldMat);
  stem.position.y = 0.086;
  t.add(stem);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.01, 8, 20), goldMat);
  ring.position.y = 0.185;
  t.add(ring);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.02, 0.085, 12), goldMat);
  cup.position.y = 0.175;
  t.add(cup);
  return t;
}

// Normal-Blended Amber Wall Halo (creates authentic golden backlit glow even on bright marble!)
function createAmberWallHalo(
  width: number,
  height: number,
  amberHaloTexture: THREE.Texture,
  opacity = 0.85
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: amberHaloTexture,
    transparent: true,
    opacity,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.renderOrder = 3;
  return mesh;
}

function createWarmAdditiveHalo(
  width: number,
  height: number,
  haloTexture: THREE.Texture,
  opacity = 0.48
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: haloTexture,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.renderOrder = 4;
  return mesh;
}

// Decorative Seated Realistic Lobby Person (Receptionists & Lounge Visitors; not part of 34 interactive employees)
function createSeatedLobbyPerson(
  kind: 'male_thobe' | 'female_abaya',
  textures: TextureLibrary
): THREE.Group {
  const g = new THREE.Group();
  const isFemale = kind === 'female_abaya';

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc9926d, roughness: 0.62 });
  const robeMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0x16171c : 0xf4f0e8,
    roughness: 0.72,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: isFemale ? textures.faceFemale : textures.faceMaleBeard,
    roughness: 0.56,
  });
  const shemaghMat = new THREE.MeshStandardMaterial({
    map: textures.shemaghWeave,
    roughness: 0.74,
  });
  const iqalMat = new THREE.MeshStandardMaterial({ color: 0x121215, roughness: 0.5 });

  // Seated lap & thighs
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), robeMat);
  pelvis.scale.set(1.05, 0.52, 0.92);
  pelvis.position.set(0, 0.47, 0.02);
  g.add(pelvis);

  for (const sx of [-0.09, 0.09]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.22, 6, 10), robeMat);
    thigh.rotation.x = Math.PI / 2;
    thigh.position.set(sx, 0.47, 0.16);
    g.add(thigh);
  }

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.132, 0.44, 14), robeMat);
  torso.scale.set(1.12, 1.0, 0.68);
  torso.position.set(0, 0.7, -0.02);
  torso.castShadow = true;
  g.add(torso);

  // Arms resting forward naturally
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.24, 6, 8), robeMat);
    arm.position.set(side * 0.17, 0.74, 0.04);
    arm.rotation.set(-0.48, 0, side * 0.1);
    g.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), skinMat);
    hand.position.set(side * 0.14, 0.63, 0.2);
    g.add(hand);
  }

  // Neck & Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.085, 12), skinMat);
  neck.position.set(0, 0.96, 0);
  g.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.082, 20, 16), faceMat);
  head.rotation.y = -Math.PI / 2;
  head.scale.set(0.92, 1.08, 0.86);
  head.position.set(0, 1.08, 0.01);
  head.castShadow = true;
  g.add(head);

  if (isFemale) {
    const hijab = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.64),
      robeMat
    );
    hijab.position.set(0, 1.085, 0.0);
    g.add(hijab);
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.135, 0.2, 14), robeMat);
    drape.position.set(0, 0.94, -0.01);
    g.add(drape);
  } else {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      shemaghMat
    );
    hood.position.set(0, 1.095, 0.0);
    g.add(hood);
    const iqal = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.011, 8, 20), iqalMat);
    iqal.rotation.x = Math.PI / 2 + 0.08;
    iqal.position.set(0, 1.135, 0.008);
    g.add(iqal);
  }

  return g;
}

function createLuxuryThreeSeatSofa(fabricMat: THREE.Material, woodMat: THREE.Material): THREE.Group {
  const sofa = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 0.88), woodMat);
  plinth.position.y = 0.09;
  sofa.add(plinth);

  const seatDeck = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.22, 0.78), fabricMat);
  seatDeck.position.set(0, 0.26, 0.03);
  seatDeck.castShadow = true;
  sofa.add(seatDeck);

  const back = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.56, 0.2), fabricMat);
  back.position.set(0, 0.52, -0.34);
  back.castShadow = true;
  sofa.add(back);

  for (const sx of [-1.1, 1.1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.82), fabricMat);
    arm.position.set(sx, 0.42, 0.01);
    sofa.add(arm);
  }
  return sofa;
}

function createExteriorGardenTree(
  height: number,
  trunkMat: THREE.Material,
  foliageMatA: THREE.Material,
  foliageMatB: THREE.Material
): THREE.Group {
  const tree = new THREE.Group();
  const trunkH = height * 0.44;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(height * 0.035, height * 0.055, trunkH, 10),
    trunkMat
  );
  trunk.position.y = trunkH / 2;
  tree.add(trunk);

  const crowns: Array<[number, number, number, number]> = [
    [0, trunkH + height * 0.24, 0, height * 0.34],
    [-height * 0.2, trunkH + height * 0.15, height * 0.12, height * 0.25],
    [height * 0.2, trunkH + height * 0.17, -height * 0.1, height * 0.26],
    [0, trunkH + height * 0.36, -height * 0.08, height * 0.24],
    [-height * 0.1, trunkH + height * 0.22, -height * 0.18, height * 0.22],
  ];
  crowns.forEach(([cx, cy, cz, r], idx) => {
    const puff = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r, 2),
      idx % 2 === 0 ? foliageMatA : foliageMatB
    );
    puff.scale.set(1.12, 0.88, 1.08);
    puff.position.set(cx, cy, cz);
    tree.add(puff);
  });
  return tree;
}

export function buildArchitecturalBuilding(
  textures: TextureLibrary,
  isSoftwareGl: boolean
): BuildingSceneResult {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Calibrated Architectural PBR Materials
  const marbleFloorMat = new THREE.MeshPhysicalMaterial({
    map: textures.marbleFloor,
    roughnessMap: textures.marbleRoughness,
    bumpMap: textures.marbleBump,
    bumpScale: 0.006,
    color: 0xede2d4,
    roughness: 0.16,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 1.0,
    envMapIntensity: 1.05,
    transparent: true,
    opacity: isSoftwareGl ? 0.58 : 0.54, // Crisp mirror reflection across corridors!
  });

  const marbleWallMat = new THREE.MeshStandardMaterial({
    map: textures.marbleWall,
    bumpMap: textures.marbleBump,
    bumpScale: 0.006,
    color: 0xefe7dc,
    roughness: 0.28,
    metalness: 0.03,
  });

  const marbleBackWallVrayMat = new THREE.MeshStandardMaterial({
    map: textures.marbleBackWallVray,
    bumpMap: textures.marbleBump,
    bumpScale: 0.006,
    color: 0xffffff, // Never darken pre-lit V-Ray wall lightmap!
    roughness: 0.34,
    metalness: 0.02,
  });

  const woodWalnutMat = new THREE.MeshStandardMaterial({
    map: textures.woodWalnut,
    bumpMap: textures.woodBump,
    bumpScale: 0.01,
    color: 0xf2dfc9,
    roughness: 0.45,
    metalness: 0.05,
  });

  const woodSlatMat = new THREE.MeshStandardMaterial({
    map: textures.woodFlutedVertical,
    bumpMap: textures.woodBump,
    bumpScale: 0.01,
    color: 0xe8d0b6,
    roughness: 0.42,
    metalness: 0.06,
  });

  const woodBackingMat = new THREE.MeshStandardMaterial({
    map: textures.woodFlutedVertical,
    color: 0xa48262,
    roughness: 0.56,
    metalness: 0.04,
  });

  const goldSlatMat = new THREE.MeshStandardMaterial({
    color: 0xd9a857,
    roughness: 0.22,
    metalness: 0.88,
  });

  // Sleek anodized warm architectural bronze (matches photos & video — never harsh flat black cage!)
  const bronzeFrameMat = new THREE.MeshStandardMaterial({
    color: 0x2c241d,
    roughness: 0.28,
    metalness: 0.72,
  });

  const blackSteelMat = new THREE.MeshStandardMaterial({
    color: 0x16171a,
    roughness: 0.3,
    metalness: 0.78,
  });

  const warmLedMat = new THREE.MeshStandardMaterial({
    color: 0xfff5db,
    emissive: 0xffc66e,
    emissiveIntensity: 0.88,
    roughness: 0.2,
  });

  const goldAccentMat = new THREE.MeshStandardMaterial({
    color: 0xe3b458,
    emissive: 0x623d0d,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.92,
  });

  const rugMat = new THREE.MeshStandardMaterial({
    map: textures.rugWoven,
    color: 0xd8d1c7,
    roughness: 0.94,
    metalness: 0.0,
  });

  // Crystal-clear architectural low-iron tempered glass (zero milky glare over interiors)
  const pavilionGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8eaf6,
    roughness: 0.02,
    metalness: 0.04,
    clearcoat: 0.45,
    clearcoatRoughness: 0.03,
    envMapIntensity: 0.32,
    transparent: true,
    opacity: isSoftwareGl ? 0.065 : 0.048,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const curtainGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd0e4f2,
    roughness: 0.04,
    metalness: 0.06,
    envMapIntensity: 0.38,
    transparent: true,
    opacity: isSoftwareGl ? 0.09 : 0.075,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const potMat = new THREE.MeshStandardMaterial({ color: 0xf4f1eb, roughness: 0.24 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x261e17, roughness: 0.94 });
  const frondMatA = new THREE.MeshStandardMaterial({
    map: textures.palmFrondAlpha,
    color: 0xf2faea,
    alphaTest: 0.34,
    roughness: 0.36,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const frondMatB = new THREE.MeshStandardMaterial({
    map: textures.palmFrondAlpha,
    color: 0xdcf0d4,
    alphaTest: 0.34,
    roughness: 0.4,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const ivyMat = new THREE.MeshStandardMaterial({
    map: textures.ivyLeafAlpha,
    color: 0xecf6e2,
    alphaTest: 0.34,
    roughness: 0.38,
    side: THREE.DoubleSide,
  });

  const creamFabricMat = new THREE.MeshStandardMaterial({ color: 0xdbd1c4, roughness: 0.84 });
  const binderMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.52 });
  const labelMat = new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.48 });
  const cubicleMat = new THREE.MeshStandardMaterial({ color: 0xdcd6cc, roughness: 0.78 });
  const ceilingMat = new THREE.MeshStandardMaterial({
    map: textures.ceilingVray,
    color: 0xffffff,
    roughness: 0.72,
    side: THREE.FrontSide,
  });
  const ceilingSoffitMat = new THREE.MeshStandardMaterial({
    color: 0xddd2c4,
    roughness: 0.74,
    side: THREE.FrontSide,
  });
  const shelfBackMat = new THREE.MeshStandardMaterial({
    map: textures.shelfBackGlow,
    color: 0xffffff,
    roughness: 0.58,
  });

  // 2. Real-Time Reflective Marble Atrium Floor
  const mirror = new Reflector(new THREE.PlaneGeometry(54, 52), {
    clipBias: 0.003,
    textureWidth: isSoftwareGl ? 512 : 1024,
    textureHeight: isSoftwareGl ? 512 : 1024,
    color: 0xd0c1ab,
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(0, -0.004, 1.5);
  root.add(mirror);
  disposables.push(mirror);

  const marbleFloor = new THREE.Mesh(new THREE.PlaneGeometry(54, 52), marbleFloorMat);
  marbleFloor.rotation.x = -Math.PI / 2;
  marbleFloor.position.set(0, 0.004, 1.5);
  marbleFloor.receiveShadow = true;
  root.add(marbleFloor);

  // Parallel golden ceiling reflection streaks down both corridors + glowing thresholds
  const streakMat = new THREE.MeshBasicMaterial({
    map: textures.floorLightStreak,
    transparent: true,
    opacity: 0.13,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const cx of [-7.25, 7.25]) {
    for (const lane of [-0.95, 0.95]) {
      const corrLine = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 40), streakMat);
      corrLine.rotation.x = -Math.PI / 2;
      corrLine.position.set(cx + lane, 0.011, 0.5);
      root.add(corrLine);
    }
  }
  for (const room of ROOMS) {
    if (room.id === 'atrium') continue;
    const thresholdGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(room.bounds.maxX - room.bounds.minX - 0.5, 2.3),
      streakMat
    );
    thresholdGlow.rotation.x = -Math.PI / 2;
    thresholdGlow.position.set(
      (room.bounds.minX + room.bounds.maxX) / 2,
      0.012,
      room.bounds.maxZ + 0.95
    );
    root.add(thresholdGlow);
  }

  // 3. Exterior Landscaped Park Garden, Sunlit City Skyline & Sky Dome
  const exteriorFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 220),
    new THREE.MeshStandardMaterial({ color: 0xc8c0b4, roughness: 0.88 })
  );
  exteriorFloor.rotation.x = -Math.PI / 2;
  exteriorFloor.position.y = -0.06;
  root.add(exteriorFloor);

  const skyDome = new THREE.Mesh(
    new THREE.CylinderGeometry(92, 92, 65, 32, 1, true),
    new THREE.MeshBasicMaterial({ map: textures.skyBackdrop, side: THREE.BackSide, fog: false })
  );
  skyDome.position.set(0, 20, 0);
  root.add(skyDome);

  const skylineRing = new THREE.Mesh(
    new THREE.CylinderGeometry(78, 78, 30, 32, 1, true),
    new THREE.MeshBasicMaterial({
      map: textures.citySkyline,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.9,
      fog: false,
    })
  );
  skylineRing.position.set(0, 12, 0);
  root.add(skylineRing);

  const hedgeMat = new THREE.MeshStandardMaterial({
    map: textures.greeneryHedge,
    color: 0xe6f6da,
    roughness: 0.78,
  });
  const gardenLawnMat = new THREE.MeshStandardMaterial({ color: 0x3f6e2b, roughness: 0.92 });
  const gardenLeafA = new THREE.MeshStandardMaterial({ color: 0x3b6e24, roughness: 0.76 });
  const gardenLeafB = new THREE.MeshStandardMaterial({ color: 0x518b33, roughness: 0.72 });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.9 });

  // Sunlit outdoor landscaped terrace surrounding rear & side glass curtain walls (ac35b7eb)
  const rearGardenBed = new THREE.Mesh(new THREE.BoxGeometry(58, 0.14, 9.5), gardenLawnMat);
  rearGardenBed.position.set(0, 0.01, -26.8);
  root.add(rearGardenBed);
  const rearHedge = new THREE.Mesh(new THREE.BoxGeometry(54, 1.35, 1.8), hedgeMat);
  rearHedge.position.set(0, 0.68, -23.6);
  root.add(rearHedge);
  for (let gx = -22; gx <= 22; gx += 5.5) {
    const tree = createExteriorGardenTree(4.8 + (Math.abs(gx) % 2), barkMat, gardenLeafA, gardenLeafB);
    tree.position.set(gx, 0, -27.2);
    root.add(tree);
  }
  for (const sideX of [-1, 1]) {
    const sideBed = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 48), gardenLawnMat);
    sideBed.position.set(sideX * 29.8, 0.01, 0);
    root.add(sideBed);
    const sideHedge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 44), hedgeMat);
    sideHedge.position.set(sideX * 27.3, 0.62, 0);
    root.add(sideHedge);
    for (let gz = -16; gz <= 18; gz += 8.5) {
      const sTree = createExteriorGardenTree(4.6, barkMat, gardenLeafA, gardenLeafB);
      sTree.position.set(sideX * 30.2, 0, gz);
      root.add(sTree);
    }
  }

  // Rear & side interior courtyard palms right along glass curtain wall (ac35b7eb)
  for (const rx of [-17.5, 0, 17.5]) {
    const rPalm = createBotanicalPalm(2.45, potMat, soilMat, frondMatA, frondMatB, disposables);
    rPalm.position.set(rx, 0, -19.8);
    root.add(rPalm);
  }

  // Monumental Backlit Travertine Focal Niche Walls + Stepped LED Plinths at Rear End of Both Corridors (video 00:06-00:19)
  const travertineNicheMat = new THREE.MeshStandardMaterial({
    map: textures.travertineNiche,
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.03,
  });
  for (const nicheX of [-7.25, 7.25]) {
    const nicheGroup = new THREE.Group();
    nicheGroup.position.set(nicheX, 0, -20.1);

    // Backlit recessed travertine center slab + amber halo
    const nicheHalo = createAmberWallHalo(4.1, 3.65, textures.amberWallHalo, 0.92);
    nicheHalo.position.set(0, 1.82, 0.04);
    nicheGroup.add(nicheHalo);

    const stoneWall = new THREE.Mesh(new THREE.BoxGeometry(3.45, 3.45, 0.28), travertineNicheMat);
    stoneWall.position.set(0, 1.725, -0.08);
    stoneWall.receiveShadow = true;
    nicheGroup.add(stoneWall);

    // Flanking warm walnut architectural side piers + vertical golden LED coves
    for (const side of [-1, 1]) {
      const sidePier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.55, 0.56), woodWalnutMat);
      sidePier.position.set(side * 1.86, 1.775, 0.02);
      sidePier.castShadow = true;
      nicheGroup.add(sidePier);

      const vLed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 3.4, 0.03), warmLedMat);
      vLed.position.set(side * 1.7, 1.72, 0.12);
      nicheGroup.add(vLed);
    }

    // Top walnut header valance + recessed downward LED cove
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.26, 0.56), woodWalnutMat);
    topCap.position.set(0, 3.52, 0.02);
    nicheGroup.add(topCap);
    const topLed = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.03, 0.05), warmLedMat);
    topLed.position.set(0, 3.38, 0.14);
    nicheGroup.add(topLed);

    // Three-stepped travertine plinth with horizontal warm LED under-step strips
    for (let step = 0; step < 3; step++) {
      const sH = 0.15;
      const sW = 3.38 - step * 0.18;
      const sD = 0.95 - step * 0.22;
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(sW, sH, sD), marbleWallMat);
      stepMesh.position.set(0, 0.075 + step * sH, 0.45 - step * 0.1);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      nicheGroup.add(stepMesh);

      const stepLed = new THREE.Mesh(new THREE.BoxGeometry(sW - 0.06, 0.024, 0.03), warmLedMat);
      stepLed.position.set(0, 0.02 + step * sH, 0.45 - step * 0.1 + sD / 2 + 0.01);
      nicheGroup.add(stepLed);
    }

    // Soft warm floor glow spilling from stepped plinth onto marble aisle
    const plinthFloorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 1.6),
      new THREE.MeshBasicMaterial({
        map: textures.floorLightStreak,
        transparent: true,
        opacity: 0.46,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    plinthFloorGlow.rotation.x = -Math.PI / 2;
    plinthFloorGlow.position.set(0, 0.015, 1.3);
    nicheGroup.add(plinthFloorGlow);

    // Flanking architectural potted palms beside the stepped plinth
    for (const side of [-1, 1]) {
      const nPalm = createBotanicalPalm(1.75, potMat, soilMat, frondMatA, frondMatB, disposables);
      nPalm.position.set(side * 1.48, 0.0, 1.02);
      nicheGroup.add(nPalm);
    }

    root.add(nicheGroup);
  }

  const towerGlassMat = new THREE.MeshStandardMaterial({
    color: 0xa4bdd2,
    roughness: 0.16,
    metalness: 0.52,
  });
  for (const [tx, tz, tw, th, td] of [
    [-42, -32, 12, 34, 12],
    [-40, 12, 10, 26, 10],
    [42, -30, 12, 38, 12],
    [40, 14, 10, 28, 10],
    [-18, -46, 14, 40, 11],
    [16, -46, 14, 34, 11],
  ]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), towerGlassMat);
    tower.position.set(tx, th / 2 - 0.1, tz);
    root.add(tower);
  }

  // Monumental full-height travertine marble perimeter columns (y = 0..13.8m)
  for (const [colX, colZ] of [
    [-24.2, -20.5],
    [-12.0, -20.6],
    [0, -20.6],
    [12.0, -20.6],
    [24.2, -20.5],
    [-24.2, -8.0],
    [24.2, -8.0],
    [-24.2, 5.5],
    [24.2, 5.5],
    [-24.2, 17.5],
    [24.2, 17.5],
    [-24.2, 22.8],
    [24.2, 22.8],
  ]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.05, 13.8, 1.05), marbleWallMat);
    pier.position.set(colX, 6.9, colZ);
    root.add(pier);
  }

  // 4. Soaring Steel-Truss Skylight Canopy (y = 13.8..15.2m) & 2-Tier Glass Gallery Balconies (28c55a15 & bfe23d48)
  const skylightRoofGroup = new THREE.Group();
  const trussDarkSteel = new THREE.MeshStandardMaterial({
    color: 0x202731,
    roughness: 0.34,
    metalness: 0.78,
  });
  const skylightPaneMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbe4f7,
    roughness: 0.06,
    metalness: 0.1,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Translucent sky skylight glass roof + parallel steel trusses + continuous warm LED ribs
  const skyPane = new THREE.Mesh(new THREE.PlaneGeometry(51.4, 45.0), skylightPaneMat);
  skyPane.rotation.x = Math.PI / 2;
  skyPane.position.set(0, 15.1, 0.75);
  skylightRoofGroup.add(skyPane);

  for (let tx = -22; tx <= 22; tx += 5.5) {
    // Top & bottom truss chords
    const botChord = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 45.0), trussDarkSteel);
    botChord.position.set(tx, 13.85, 0.75);
    skylightRoofGroup.add(botChord);

    const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 45.0), trussDarkSteel);
    topChord.position.set(tx, 14.95, 0.75);
    skylightRoofGroup.add(topChord);

    // Warm golden linear skylight LED ribbon along truss soffit
    const ledRib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 44.6), warmLedMat);
    ledRib.position.set(tx, 13.75, 0.75);
    skylightRoofGroup.add(ledRib);

    // Vertical & diagonal truss web struts
    for (let tz = -20; tz <= 21; tz += 3.5) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), trussDarkSteel);
      strut.position.set(tx, 14.4, tz);
      skylightRoofGroup.add(strut);
      if (tz < 20) {
        const diag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.85, 0.08), trussDarkSteel);
        diag.rotation.x = 1.05;
        diag.position.set(tx, 14.4, tz + 1.75);
        skylightRoofGroup.add(diag);
      }
    }
  }
  for (let cz = -20; cz <= 22; cz += 4.2) {
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(51.2, 0.16, 0.16), trussDarkSteel);
    crossBeam.position.set(0, 14.05, cz);
    skylightRoofGroup.add(crossBeam);

    const crossTop = new THREE.Mesh(new THREE.BoxGeometry(51.2, 0.12, 0.12), trussDarkSteel);
    crossTop.position.set(0, 14.95, cz);
    skylightRoofGroup.add(crossTop);
  }

  // Architectural Corridor Coffered Ceilings, Recessed Circular Downlights, Criss-Cross LED Light Grid & Clerestory Daylight Windows
  // Placed inside skylightRoofGroup so isometric/aerial overview remains 100% unobstructed!
  const downlightBezelMat = new THREE.MeshStandardMaterial({
    color: 0x262629,
    roughness: 0.3,
    metalness: 0.8,
  });
  const downlightDiscMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ea,
    emissive: 0xffd58f,
    emissiveIntensity: 1.9,
    roughness: 0.15,
  });
  const clerestoryBeamMat = new THREE.MeshStandardMaterial({
    color: 0xe6ddd0,
    roughness: 0.56,
  });

  for (const corridorX of [-7.25, 7.25]) {
    // Smooth warm plaster ceiling soffit spanning cleanly behind front row (-20.2 .. +15.6) so entrance lobby remains crisp
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.18, 35.8), ceilingSoffitMat);
    soffit.position.set(corridorX, 5.96, -2.3);
    skylightRoofGroup.add(soffit);

    // Criss-crossing glowing recessed LED ceiling channels (matching video 00:08, 00:18, 00:19)
    for (let z = -18.8; z <= 13.5; z += 4.2) {
      for (const tilt of [-0.52, 0.52]) {
        const ledBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.022, 4.3), warmLedMat);
        ledBar.rotation.y = tilt;
        ledBar.position.set(corridorX, 5.86, z);
        skylightRoofGroup.add(ledBar);
      }
    }

    // Recessed circular architectural ceiling spotlights (3 rows down corridor)
    for (let z = -18.5; z <= 14.2; z += 3.4) {
      for (const dx of [-1.05, 0, 1.05]) {
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 14), downlightBezelMat);
        bezel.position.set(corridorX + dx, 5.865, z);
        skylightRoofGroup.add(bezel);
        const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.034, 14), downlightDiscMat);
        emitter.position.set(corridorX + dx, 5.86, z);
        skylightRoofGroup.add(emitter);
      }
    }

    // Rear upper clerestory daylight window assembly above the travertine focal niche (y = 3.65..5.85m)
    const clerestoryTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.24, 0.22), clerestoryBeamMat);
    clerestoryTop.position.set(corridorX, 5.78, -20.1);
    skylightRoofGroup.add(clerestoryTop);
    const clerestoryGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 2.05), curtainGlassMat);
    clerestoryGlass.position.set(corridorX, 4.72, -20.08);
    skylightRoofGroup.add(clerestoryGlass);
    for (const mx of [-1.15, 0, 1.15]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.055, 2.08, 0.08), bronzeFrameMat);
      mullion.position.set(corridorX + mx, 4.72, -20.08);
      skylightRoofGroup.add(mullion);
    }
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.055, 0.08), bronzeFrameMat);
    midBar.position.set(corridorX, 4.72, -20.08);
    skylightRoofGroup.add(midBar);
  }

  root.add(skylightRoofGroup);

  // 2-Tier Atrium Perimeter Glass Gallery Balconies (Left, Right & Rear tiers — never overhanging ground 3x3 offices!)
  const balconyDeckMat = new THREE.MeshStandardMaterial({ color: 0xe6ddd0, roughness: 0.36 });
  for (const levelY of [4.6, 8.6]) {
    // Rear perimeter gallery (z = -21.3..-18.3)
    const rearSlab = new THREE.Mesh(new THREE.BoxGeometry(50.6, 0.34, 3.1), balconyDeckMat);
    rearSlab.position.set(0, levelY, -19.8);
    root.add(rearSlab);
    const rearLed = new THREE.Mesh(new THREE.BoxGeometry(50.2, 0.04, 0.06), warmLedMat);
    rearLed.position.set(0, levelY - 0.17, -18.26);
    root.add(rearLed);
    const rearGlassRail = new THREE.Mesh(new THREE.BoxGeometry(50.2, 1.05, 0.03), pavilionGlassMat);
    rearGlassRail.position.set(0, levelY + 0.7, -18.3);
    root.add(rearGlassRail);
    const rearHandrail = new THREE.Mesh(new THREE.BoxGeometry(50.2, 0.05, 0.07), bronzeFrameMat);
    rearHandrail.position.set(0, levelY + 1.24, -18.3);
    root.add(rearHandrail);

    // Glowing recessed gallery soffit ceiling underneath tier above
    const rearCeiling = new THREE.Mesh(new THREE.PlaneGeometry(49.5, 3.0), woodSlatMat);
    rearCeiling.rotation.x = Math.PI / 2;
    rearCeiling.position.set(0, levelY + 3.68, -19.8);
    root.add(rearCeiling);
    for (let bx = -20; bx <= 20; bx += 4.0) {
      const bLed = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 2.7), warmLedMat);
      bLed.rotation.x = Math.PI / 2;
      bLed.position.set(bx, levelY + 3.66, -19.8);
      root.add(bLed);
    }

    // Balcony palms on rear gallery
    for (const px of [-17.2, -5.8, 5.8, 17.2]) {
      const bPalm = createBotanicalPalm(1.35, potMat, soilMat, frondMatA, frondMatB, disposables);
      bPalm.position.set(px, levelY + 0.17, -18.85);
      root.add(bPalm);
    }

    // Left & Right side perimeter galleries (x = ±22.1..±25.4)
    for (const sideX of [-1, 1]) {
      const sSlab = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.34, 44.0), balconyDeckMat);
      sSlab.position.set(sideX * 23.75, levelY, 0.8);
      root.add(sSlab);
      const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.05, 43.4), pavilionGlassMat);
      sRail.position.set(sideX * 22.15, levelY + 0.7, 0.8);
      root.add(sRail);
      const sHand = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 43.4), bronzeFrameMat);
      sHand.position.set(sideX * 22.15, levelY + 1.24, 0.8);
      root.add(sHand);
      const sLed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 43.4), warmLedMat);
      sLed.position.set(sideX * 22.12, levelY - 0.17, 0.8);
      root.add(sLed);
    }
  }

  // 5. Grand Lobby Foreground: Curved Marble+Walnut Reception, Blue Digital Kiosk, Speed-Gate Turnstiles & Dual Waiting Lounges
  const receptionGroup = new THREE.Group();
  receptionGroup.position.set(0, 0, 21.1);

  // Curved horseshoe reception body (walnut ribbed core + sweeping white marble inlay + glowing plinth)
  const recCore = new THREE.Mesh(
    new THREE.CylinderGeometry(2.12, 2.12, 1.02, 28, 1, false, -Math.PI * 0.44, Math.PI * 0.88),
    woodSlatMat
  );
  recCore.scale.set(1.06, 1.0, 0.56);
  recCore.position.set(0, 0.51, -0.1);
  recCore.castShadow = true;
  receptionGroup.add(recCore);

  const recMarbleFascia = new THREE.Mesh(
    new THREE.CylinderGeometry(2.16, 2.16, 0.76, 28, 1, true, -Math.PI * 0.36, Math.PI * 0.34),
    marbleWallMat
  );
  recMarbleFascia.scale.set(1.06, 1.0, 0.56);
  recMarbleFascia.position.set(0, 0.62, -0.1);
  receptionGroup.add(recMarbleFascia);

  const recTopCap = new THREE.Mesh(
    new THREE.CylinderGeometry(2.22, 2.22, 0.06, 28, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
    marbleWallMat
  );
  recTopCap.scale.set(1.06, 1.0, 0.58);
  recTopCap.position.set(0, 1.04, -0.1);
  receptionGroup.add(recTopCap);

  const recBackWorktop = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.06, 0.58), marbleWallMat);
  recBackWorktop.position.set(0, 0.76, -0.15);
  receptionGroup.add(recBackWorktop);

  const recPlinthLed = new THREE.Mesh(
    new THREE.TorusGeometry(2.13, 0.025, 8, 32, Math.PI * 0.88),
    warmLedMat
  );
  recPlinthLed.rotation.order = 'XYZ';
  recPlinthLed.rotation.x = Math.PI / 2;
  recPlinthLed.rotation.z = -Math.PI * 0.06;
  recPlinthLed.scale.set(1.06, 0.56, 1.0);
  recPlinthLed.position.set(0, 0.03, -0.1);
  receptionGroup.add(recPlinthLed);

  const recFloorHalo = createWarmAdditiveHalo(5.4, 2.6, textures.glowHalo, 0.2);
  recFloorHalo.rotation.x = -Math.PI / 2;
  recFloorHalo.position.set(0, 0.015, 0.72);
  receptionGroup.add(recFloorHalo);

  // Sleek low marble+walnut credenza behind receptionists (1.02m height keeps Tech & AI vista 100% open!)
  const recBackdrop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.02, 0.24), marbleBackWallVrayMat);
  recBackdrop.position.set(0, 0.51, -1.18);
  receptionGroup.add(recBackdrop);
  for (const sx of [-1.42, 1.42]) {
    const rSlat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.02, 0.28), woodSlatMat);
    rSlat.position.set(sx, 0.51, -1.18);
    receptionGroup.add(rSlat);
  }

  // Dual sleek reception monitors offset slightly inward + 2 elevated realistic seated receptionists
  for (const [rx, monOffset, kind] of [
    [-0.95, 0.28, 'male_thobe'],
    [0.95, -0.28, 'female_abaya'],
  ] as const) {
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.025), blackSteelMat);
    mon.position.set(rx + monOffset, 1.16, 0.02);
    receptionGroup.add(mon);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.22),
      new THREE.MeshBasicMaterial({ map: textures.screenDashboard })
    );
    screen.rotation.y = Math.PI;
    screen.position.set(rx + monOffset, 1.16, 0.004);
    receptionGroup.add(screen);

    const recPerson = createSeatedLobbyPerson(kind, textures);
    recPerson.position.set(rx, 0.22, -0.58);
    receptionGroup.add(recPerson);
  }
  root.add(receptionGroup);

  // Standing Glowing Blue Digital Info Kiosk (x = 3.1, z = 21.0)
  const kioskGroup = new THREE.Group();
  kioskGroup.position.set(3.1, 0, 21.0);
  const kioskBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.44), blackSteelMat);
  kioskBase.position.y = 0.03;
  kioskGroup.add(kioskBase);
  const kioskBody = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.84, 0.11), blackSteelMat);
  kioskBody.position.y = 0.98;
  kioskBody.castShadow = true;
  kioskGroup.add(kioskBody);
  const kioskScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 1.24),
    new THREE.MeshStandardMaterial({
      map: textures.digitalKiosk,
      emissive: 0x38bdf8,
      emissiveMap: textures.digitalKiosk,
      emissiveIntensity: 0.42,
      roughness: 0.22,
    })
  );
  kioskScreen.position.set(0, 1.12, 0.058);
  kioskGroup.add(kioskScreen);
  root.add(kioskGroup);

  // Brushed-Steel Speed-Gate Turnstiles with Glowing Green LED Arrows + RFID Top Pads + Planters (z = 20.85)
  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0xc8cdd3,
    roughness: 0.2,
    metalness: 0.9,
  });
  const greenArrowMat = new THREE.MeshStandardMaterial({
    map: textures.turnstileArrow,
    emissive: 0x4ade80,
    emissiveMap: textures.turnstileArrow,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  for (const bank of [
    [-5.5, -4.5, -3.5],
    [4.0, 5.0, 6.0],
  ]) {
    bank.forEach((tx, idx) => {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.98, 1.05), brushedSteelMat);
      gate.position.set(tx, 0.49, 20.85);
      gate.castShadow = true;
      root.add(gate);
      const topStrip = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.036, 1.06), brushedSteelMat);
      topStrip.position.set(tx, 0.995, 20.85);
      root.add(topStrip);

      // Sleek dark glass RFID card reader pad on top
      const rfidPad = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 0.18), blackSteelMat);
      rfidPad.position.set(tx, 1.018, 21.18);
      root.add(rfidPad);

      // Glowing green directional arrow display on front & back ends
      for (const [gz, rotY] of [
        [21.382, 0],
        [20.318, Math.PI],
      ]) {
        const greenLed = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.12), greenArrowMat);
        greenLed.rotation.y = rotY;
        greenLed.position.set(tx, 0.76, gz);
        root.add(greenLed);
      }

      if (idx < bank.length - 1) {
        for (const sideZ of [-0.14, 0.14]) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.74, 0.02), pavilionGlassMat);
          fin.position.set(tx + 0.5, 0.52, 20.85 + sideZ);
          root.add(fin);
        }
      }
    });
  }
  for (const [px, pw] of [
    [-6.45, 1.25],
    [6.85, 1.25],
  ]) {
    const planterBox = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.56, 0.95), marbleWallMat);
    planterBox.position.set(px, 0.28, 20.85);
    root.add(planterBox);
    const p = createBotanicalPalm(1.75, potMat, soilMat, frondMatA, frondMatB, disposables);
    p.position.set(px, 0.36, 20.85);
    root.add(p);
  }

  // Left & Right Cream Sofa Waiting Lounges with Warm Lamps & Seated Visitors
  const lampShadeMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ea,
    emissive: 0xffd58f,
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  for (const side of [-1, 1]) {
    const lx = side * 14.4;
    const lz = 20.8;
    const lounge = new THREE.Group();
    lounge.position.set(lx, 0, lz);

    const lRug = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.1), rugMat);
    lRug.rotation.x = -Math.PI / 2;
    lRug.position.y = 0.015;
    lounge.add(lRug);

    const sofa = createLuxuryThreeSeatSofa(creamFabricMat, woodWalnutMat);
    sofa.position.set(side * 1.95, 0, 0);
    sofa.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    lounge.add(sofa);

    // Seated visitor on main sofa
    const visitor = createSeatedLobbyPerson(side === -1 ? 'female_abaya' : 'male_thobe', textures);
    visitor.position.set(side * 1.82, 0, 0.28);
    visitor.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    lounge.add(visitor);

    for (const [az, rotY] of [
      [-1.42, 0],
      [1.42, Math.PI],
    ]) {
      const arm = createArmchair(creamFabricMat, woodWalnutMat);
      arm.position.set(0, 0, az);
      arm.rotation.y = rotY;
      lounge.add(arm);
    }

    const coffeeTbl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 1.55), woodWalnutMat);
    coffeeTbl.position.set(0.15 * side, 0.4, 0);
    lounge.add(coffeeTbl);
    const tblBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.36, 1.1), blackSteelMat);
    tblBase.position.set(0.15 * side, 0.18, 0);
    lounge.add(tblBase);

    // White floral bowl on coffee table
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.11, 0.1, 12), potMat);
    bowl.position.set(0.15 * side, 0.47, 0);
    lounge.add(bowl);

    // Side table + glowing frosted-glass spherical lamp
    const sideTbl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.56, 16), woodWalnutMat);
    sideTbl.position.set(side * 1.92, 0.28, -1.55);
    lounge.add(sideTbl);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.16, 10), goldAccentMat);
    lampStem.position.set(side * 1.92, 0.64, -1.55);
    lounge.add(lampStem);
    const lampGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 14), lampShadeMat);
    lampGlobe.position.set(side * 1.92, 0.82, -1.55);
    lounge.add(lampGlobe);

    const loungePalm = createBotanicalPalm(1.85, potMat, soilMat, frondMatA, frondMatB, disposables);
    loungePalm.position.set(side * 2.3, 0, 1.65);
    lounge.add(loungePalm);

    root.add(lounge);
  }

  // Exterior Paved Plaza Walkway, Sleek Portal Header & Double Frameless Entrance Doors (z = 23.0 .. 34.5)
  const plazaMat = new THREE.MeshStandardMaterial({
    map: textures.plazaStone,
    color: 0xe6ddd0,
    roughness: 0.72,
    metalness: 0.04,
  });
  const plazaWalkway = new THREE.Mesh(new THREE.BoxGeometry(16, 0.06, 12.5), plazaMat);
  plazaWalkway.position.set(0, -0.025, 29.2);
  plazaWalkway.receiveShadow = true;
  root.add(plazaWalkway);

  const mainThresholdStrip = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.025, 0.16), warmLedMat);
  mainThresholdStrip.position.set(0, 0.006, 23.0);
  root.add(mainThresholdStrip);
  for (const side of [-3.35, 3.35]) {
    const walkLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 10.5), warmLedMat);
    walkLed.position.set(side, 0.012, 28.4);
    root.add(walkLed);

    const portalPier = new THREE.Mesh(new THREE.BoxGeometry(0.55, 13.8, 0.65), marbleWallMat);
    portalPier.position.set(side + Math.sign(side) * 0.25, 6.9, 23.12);
    portalPier.castShadow = true;
    root.add(portalPier);

    for (const bz of [26.2, 29.4]) {
      const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.14), bronzeFrameMat);
      bollard.position.set(side + Math.sign(side) * 0.35, 0.425, bz);
      root.add(bollard);
      const bollardCap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), warmLedMat);
      bollardCap.position.set(side + Math.sign(side) * 0.35, 0.82, bz);
      root.add(bollardCap);
    }

    for (const bz of [25.0, 28.2]) {
      const extPalm = createBotanicalPalm(2.25, potMat, soilMat, frondMatA, frondMatB, disposables);
      extPalm.position.set(side + Math.sign(side) * 1.1, 0.01, bz);
      root.add(extPalm);
    }
  }

  // Slim Architectural Entrance Transom Header (leaves upper glass & soaring atrium skylight wide visible!)
  const canopyGroup = new THREE.Group();
  canopyGroup.position.set(0, 4.05, 23.18);
  const canopyBeam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.82, 0.32), bronzeFrameMat);
  canopyGroup.add(canopyBeam);
  const canopyRim = new THREE.Mesh(new THREE.BoxGeometry(7.24, 0.04, 0.36), warmLedMat);
  canopyRim.position.y = -0.41;
  canopyGroup.add(canopyRim);

  const canopySign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 0.78),
    new THREE.MeshStandardMaterial({
      map: textures.entranceCanopySign,
      emissive: 0xffd594,
      emissiveMap: textures.entranceCanopySign,
      emissiveIntensity: 0.9,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.05,
    })
  );
  canopySign.position.set(0, 0, 0.17);
  canopyGroup.add(canopySign);
  root.add(canopyGroup);

  // Main Double Frameless Tempered Glass Entrance Doors (Wide Open at z = 23.0)
  const mainLeftDoor = createGlassDoorLeaf(1.55, 3.55, pavilionGlassMat, bronzeFrameMat, -1.25, false);
  mainLeftDoor.position.set(-3.35, 0, 23.0);
  root.add(mainLeftDoor);

  const mainRightDoor = createGlassDoorLeaf(1.55, 3.55, pavilionGlassMat, bronzeFrameMat, 1.25, true);
  mainRightDoor.position.set(3.35, 0, 23.0);
  root.add(mainRightDoor);

  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    for (const cx of [-7.25, 7.25]) {
      for (const lz of [-8.0, 9.0]) {
        const rectLight = new THREE.RectAreaLight(0xffd8a2, 0.45, 2.0, 14.0);
        rectLight.position.set(cx, 5.2, lz);
        rectLight.lookAt(cx, 0, lz);
        root.add(rectLight);
      }
    }
    const entranceRect = new THREE.RectAreaLight(0xffe0b5, 0.55, 6.0, 2.2);
    entranceRect.position.set(0, 3.88, 22.0);
    entranceRect.lookAt(0, 0, 21.0);
    root.add(entranceRect);
  }

  // 6. Perimeter Curtain Walls & Ultra-Sleek Dark-Bronze Glass Pavilion Partitions
  for (const seg of WALL_SEGMENTS) {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const length = Math.hypot(dx, dz);
    if (length < 0.05) continue;
    const cx = (seg.x1 + seg.x2) / 2;
    const cz = (seg.z1 + seg.z2) / 2;
    const angle = Math.atan2(dx, dz);

    const wallGroup = new THREE.Group();
    wallGroup.position.set(cx, 0, cz);
    wallGroup.rotation.y = angle;

    if (seg.kind === 'pavilion_back') {
      const backing = new THREE.Mesh(
        new THREE.BoxGeometry(seg.thickness, seg.height, length),
        marbleBackWallVrayMat
      );
      backing.position.y = seg.height / 2;
      backing.castShadow = true;
      backing.receiveShadow = true;
      wallGroup.add(backing);

      // Rich walnut fluted vertical bands flanking the marble center wall + golden edge LEDs
      for (const side of [-1, 1]) {
        const bandCenter = side * (length * 0.365);
        const slatBacking = new THREE.Mesh(
          new THREE.BoxGeometry(seg.thickness + 0.02, seg.height - 0.06, 1.85),
          woodBackingMat
        );
        slatBacking.position.set(0, seg.height / 2, bandCenter);
        wallGroup.add(slatBacking);

        for (let s = -4; s <= 4; s++) {
          const slat = new THREE.Mesh(
            new THREE.BoxGeometry(seg.thickness + 0.055, seg.height - 0.06, 0.085),
            woodSlatMat
          );
          slat.position.set(0, seg.height / 2, bandCenter + s * 0.195);
          wallGroup.add(slat);
        }
        const vLed = new THREE.Mesh(
          new THREE.BoxGeometry(0.032, seg.height - 0.12, 0.032),
          warmLedMat
        );
        vLed.position.set(seg.thickness * 0.56, seg.height / 2, side * (length * 0.25));
        wallGroup.add(vLed);

        const vAmber = createAmberWallHalo(0.55, seg.height - 0.1, textures.amberWallHalo, 0.55);
        vAmber.rotation.y = Math.PI / 2;
        vAmber.position.set(seg.thickness * 0.55, seg.height / 2, side * (length * 0.25));
        wallGroup.add(vAmber);
      }

      const coveTop = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.038, length - 0.16),
        warmLedMat
      );
      coveTop.position.set(seg.thickness * 0.56, seg.height - 0.08, 0);
      wallGroup.add(coveTop);
    } else {
      const isCurtain = seg.kind === 'curtain_glass';
      const panelMat = isCurtain ? curtainGlassMat : pavilionGlassMat;

      if (isCurtain && Math.abs(cx) > 22) {
        wallGroup.rotation.z = cx < 0 ? 0.075 : -0.075;
      }

      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, seg.height - 0.08, length - 0.02),
        panelMat
      );
      glass.position.y = seg.height / 2;
      glass.renderOrder = 2;
      wallGroup.add(glass);

      // Hairline dark-bronze perimeter channels (NO heavy black cage grid!)
      const bottomRail = new THREE.Mesh(
        new THREE.BoxGeometry(isCurtain ? 0.12 : 0.038, 0.032, length),
        bronzeFrameMat
      );
      bottomRail.position.y = 0.016;
      wallGroup.add(bottomRail);

      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(isCurtain ? 0.14 : 0.044, 0.042, length + 0.02),
        bronzeFrameMat
      );
      topRail.position.y = seg.height - 0.021;
      wallGroup.add(topRail);

      // Warm golden jewel-box floor rim light along pavilion glass edges (matches IMG_8835!)
      if (!isCurtain) {
        const floorLed = new THREE.Mesh(
          new THREE.BoxGeometry(0.022, 0.018, length - 0.08),
          warmLedMat
        );
        floorLed.position.set(0, 0.038, 0);
        wallGroup.add(floorLed);
      }

      // Only end posts + slim mid-mullions for crisp architectural glass storefront framing (video 00:11-00:17)
      if (isCurtain) {
        const postCount = Math.max(2, Math.round(length / 2.6) + 1);
        for (let i = 0; i < postCount; i++) {
          const t = i / (postCount - 1) - 0.5;
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, seg.height, 0.075),
            bronzeFrameMat
          );
          post.position.set(0, seg.height / 2, t * length);
          wallGroup.add(post);
        }
      } else {
        for (const endZ of [-length / 2, length / 2]) {
          const cornerPost = new THREE.Mesh(
            new THREE.BoxGeometry(0.085, seg.height + 0.08, 0.085),
            woodWalnutMat
          );
          cornerPost.position.set(0, (seg.height + 0.08) / 2, endZ);
          wallGroup.add(cornerPost);
        }
        if (length >= 4.8) {
          const midJointCount = Math.max(1, Math.floor(length / 3.2));
          for (let m = 1; m <= midJointCount; m++) {
            const mz = (-0.5 + m / (midJointCount + 1)) * length;
            const mullion = new THREE.Mesh(
              new THREE.BoxGeometry(0.048, seg.height, 0.048),
              woodWalnutMat
            );
            mullion.position.set(0, seg.height / 2, mz);
            wallGroup.add(mullion);
          }
        }
      }
    }

    root.add(wallGroup);
  }

  // 7. Interior Details per Glass Pavilion (Exact Photo Fidelity)
  for (const room of ROOMS) {
    if (room.id === 'atrium') continue;

    const { minX, maxX, minZ, maxZ } = room.bounds;
    const roomW = maxX - minX;
    const roomD = maxZ - minZ;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const interiorH = 3.35;

    // 7A. Cantilevered Dark-Walnut Perimeter Fascia Canopies & Glowing Soffit LED Coves (Zero roof slab blocking isometric view!)
    for (const [bw, bd, bx, bz] of [
      [roomW + 0.16, 0.24, cx, minZ + 0.04],
      [roomW + 0.16, 0.24, cx, maxZ + 0.02],
      [0.24, roomD + 0.16, minX + 0.02, cz],
      [0.24, roomD + 0.16, maxX - 0.02, cz],
    ]) {
      const canopyBand = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.52, bd), woodWalnutMat);
      canopyBand.position.set(bx, 3.24, bz);
      canopyBand.castShadow = true;
      root.add(canopyBand);

      const bronzeCap = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.02, 0.04, bd + 0.02), bronzeFrameMat);
      bronzeCap.position.set(bx, 3.51, bz);
      root.add(bronzeCap);
    }

    for (const [lw, ld, lx, lz] of [
      [roomW - 0.18, 0.05, cx, minZ + 0.18],
      [roomW + 0.06, 0.055, cx, maxZ + 0.08],
      [roomW - 0.26, 0.05, cx, maxZ - 0.14],
      [0.055, roomD + 0.04, minX - 0.04, cz],
      [0.055, roomD + 0.04, maxX + 0.04, cz],
      [0.05, roomD - 0.26, minX + 0.16, cz],
      [0.05, roomD - 0.26, maxX - 0.16, cz],
    ]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.028, ld), warmLedMat);
      strip.position.set(lx, 2.97, lz);
      root.add(strip);
    }

    // Vertical warm golden LED corner strips down the front pavilion pillars (ac35b7eb & 28c55a15)
    for (const cornerX of [minX + 0.02, maxX - 0.02]) {
      const vCornerLed = new THREE.Mesh(new THREE.BoxGeometry(0.032, 3.32, 0.042), warmLedMat);
      vCornerLed.position.set(cornerX, 1.66, maxZ + 0.048);
      root.add(vCornerLed);
    }

    // Luxury woven charcoal-taupe area rugs
    if (room.managerSplitX !== undefined) {
      const leftW = room.managerSplitX - minX - 0.55;
      const leftCx = (minX + room.managerSplitX) / 2;
      const mgrRug = new THREE.Mesh(new THREE.PlaneGeometry(leftW, roomD - 0.9), rugMat);
      mgrRug.rotation.x = -Math.PI / 2;
      mgrRug.position.set(leftCx, 0.018, cz + 0.05);
      mgrRug.receiveShadow = true;
      root.add(mgrRug);

      const rightW = maxX - room.managerSplitX - 0.7;
      const rightCx = (room.managerSplitX + maxX) / 2;
      const staffRug = new THREE.Mesh(new THREE.PlaneGeometry(rightW, roomD - 1.15), rugMat);
      staffRug.rotation.x = -Math.PI / 2;
      staffRug.position.set(rightCx, 0.018, cz + 0.1);
      staffRug.receiveShadow = true;
      root.add(staffRug);
    } else {
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(roomW - 0.85, roomD - 1.05), rugMat);
      rug.rotation.x = -Math.PI / 2;
      rug.position.set(cx, 0.018, cz + 0.08);
      rug.receiveShadow = true;
      root.add(rug);
    }

    // Frameless tempered glass swinging doors angled wide outward (clear sightlines into every office)
    const doorW = 0.9;
    const doorH = 2.66;
    const doorX = room.id === 'collections' ? cx - 1.5 : cx;
    const leftLeaf = createGlassDoorLeaf(doorW, doorH, pavilionGlassMat, bronzeFrameMat, -1.22, false);
    leftLeaf.position.set(doorX - doorW, 0, maxZ);
    root.add(leftLeaf);

    const rightLeaf = createGlassDoorLeaf(doorW, doorH, pavilionGlassMat, bronzeFrameMat, 1.22, true);
    rightLeaf.position.set(doorX + doorW, 0, maxZ);
    root.add(rightLeaf);

    if (room.managerSplitX !== undefined) {
      const splitLeaf = createGlassDoorLeaf(0.82, doorH, pavilionGlassMat, bronzeFrameMat, -0.28, false);
      splitLeaf.rotation.y = Math.PI / 2 - 0.28;
      splitLeaf.position.set(room.managerSplitX, 0, minZ + 4.3);
      root.add(splitLeaf);
    }

    // 7B. Full-Width Obsidian+Gold Backlit Front Transom Signs on ALL 9 Pavilions (ac35b7eb & 28c55a15)
    const signTex = textures.pavilionSigns[room.id];
    const transomTex = textures.transomSigns[room.id];
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0xffd594,
      emissiveMap: signTex,
      emissiveIntensity: 0.88,
      roughness: 0.85,
      metalness: 0.02,
      envMapIntensity: 0.05,
    });
    const transomMat = new THREE.MeshStandardMaterial({
      map: transomTex,
      emissive: 0xffd594,
      emissiveMap: transomTex,
      emissiveIntensity: 0.92,
      roughness: 0.85,
      metalness: 0.02,
      envMapIntensity: 0.05,
    });

    const fullTransomW = 9.9;
    const fullTransomH = 0.78;
    const transomY = 3.24;
    const transomZ = maxZ + 0.03;

    const frontBoard = new THREE.Mesh(
      new THREE.BoxGeometry(fullTransomW, fullTransomH, 0.06),
      bronzeFrameMat
    );
    frontBoard.position.set(cx, transomY, transomZ);
    root.add(frontBoard);

    const frontFace = new THREE.Mesh(
      new THREE.PlaneGeometry(fullTransomW - 0.08, fullTransomH - 0.08),
      transomMat
    );
    frontFace.position.set(cx, transomY, transomZ + 0.034);
    root.add(frontFace);

    // Top & bottom glowing gold header trims framing the full-width obsidian signboard
    for (const trimOffset of [-fullTransomH / 2 - 0.02, fullTransomH / 2 + 0.02]) {
      const goldTrim = new THREE.Mesh(
        new THREE.BoxGeometry(fullTransomW + 0.96, 0.034, 0.07),
        warmLedMat
      );
      goldTrim.position.set(cx, transomY + trimOffset, transomZ);
      root.add(goldTrim);
    }

    // Flanking fluted gold-walnut accent cheeks completing the 11m pavilion width
    for (const side of [-1, 1]) {
      for (let f = 0; f < 4; f++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, fullTransomH, 0.06), goldSlatMat);
        slat.position.set(cx + side * (fullTransomW / 2 + 0.12 + f * 0.1), transomY, transomZ);
        root.add(slat);
      }
    }

    // Keep interior back-wall signboards on operational bays for close-up indoor continuity
    if (['quality', 'cx', 'tech_ai', 'collections'].includes(room.id)) {
      const boardW = room.id === 'collections' ? 4.4 : 4.25;
      const boardH = 0.62;
      const wallSignX = room.managerSplitX !== undefined ? (room.managerSplitX + maxX) / 2 : cx;
      const wallSignY = 2.68;
      const wallSignZ = minZ + 0.17;

      const amberHalo = createAmberWallHalo(boardW + 1.4, boardH + 0.85, textures.amberWallHalo, 0.88);
      amberHalo.position.set(wallSignX, wallSignY, wallSignZ - 0.015);
      root.add(amberHalo);

      const board = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, 0.05), blackSteelMat);
      board.position.set(wallSignX, wallSignY, wallSignZ);
      root.add(board);

      const face = new THREE.Mesh(new THREE.PlaneGeometry(boardW - 0.06, boardH - 0.06), signMat);
      face.position.set(wallSignX, wallSignY, wallSignZ + 0.028);
      root.add(face);
    }

    // Full-Span Corridor-Facing Obsidian+Gold Transom Signs inside the walnut canopy facing Left (-7.25) and Right (+7.25) corridors (video 00:07-00:18)
    const sideTransomTex = textures.sideTransomSigns[room.id];
    const sideTransomMat = new THREE.MeshStandardMaterial({
      map: sideTransomTex,
      emissive: 0xffd594,
      emissiveMap: sideTransomTex,
      emissiveIntensity: 0.92,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.05,
    });
    const corridorWalls: Array<{ sideX: number; faceRight: boolean }> = [];
    if (cx < -10) corridorWalls.push({ sideX: maxX + 0.02, faceRight: true });
    else if (cx > 10) corridorWalls.push({ sideX: minX - 0.02, faceRight: false });
    else {
      corridorWalls.push({ sideX: minX - 0.02, faceRight: false });
      corridorWalls.push({ sideX: maxX + 0.02, faceRight: true });
    }

    for (const cw of corridorWalls) {
      const sideSignW = 6.2;
      const sideSignH = 0.56;
      const sideY = 3.24;
      const sBoard = new THREE.Mesh(new THREE.BoxGeometry(0.06, sideSignH, sideSignW), bronzeFrameMat);
      sBoard.position.set(cw.sideX, sideY, cz);
      root.add(sBoard);

      const sFace = new THREE.Mesh(new THREE.PlaneGeometry(sideSignW - 0.08, sideSignH - 0.08), sideTransomMat);
      sFace.rotation.y = cw.faceRight ? Math.PI / 2 : -Math.PI / 2;
      sFace.position.set(cw.sideX + (cw.faceRight ? 0.115 : -0.115), sideY, cz);
      root.add(sFace);

      const sInnerFace = new THREE.Mesh(new THREE.PlaneGeometry(sideSignW - 0.08, sideSignH - 0.08), sideTransomMat);
      sInnerFace.rotation.y = cw.faceRight ? -Math.PI / 2 : Math.PI / 2;
      sInnerFace.position.set(cw.sideX + (cw.faceRight ? -0.115 : 0.115), sideY, cz);
      root.add(sInnerFace);

      // Top & bottom gold rim trims matching front transom
      for (const trimOffset of [-sideSignH / 2 - 0.018, sideSignH / 2 + 0.018]) {
        const sTrim = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.03, sideSignW + 0.8),
          warmLedMat
        );
        sTrim.position.set(cw.sideX + (cw.faceRight ? 0.095 : -0.095), sideY + trimOffset, cz);
        root.add(sTrim);
      }

      for (const side of [-1, 1]) {
        for (let f = 0; f < 4; f++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.055, sideSignH, 0.055), goldSlatMat);
          slat.position.set(cw.sideX + (cw.faceRight ? 0.095 : -0.095), sideY, cz + side * (sideSignW / 2 + 0.12 + f * 0.1));
          root.add(slat);
        }
      }
    }

    // 7C. Open-Front Backlit Walnut Bookshelves + Warm Cubby Wash + Trailing Ivy
    const addOpenBookshelf = (bx: number, bz: number, shelfW: number, hasTrailingIvy = false) => {
      const shelfGroup = new THREE.Group();
      shelfGroup.position.set(bx, 0, bz);

      const shelfH = 2.95;
      const shelfD = 0.36;

      const backPanel = new THREE.Mesh(new THREE.BoxGeometry(shelfW, shelfH, 0.04), shelfBackMat);
      backPanel.position.set(0, shelfH / 2, -shelfD / 2 + 0.02);
      shelfGroup.add(backPanel);

      for (const sx of [-shelfW / 2 + 0.025, shelfW / 2 - 0.025]) {
        const upright = new THREE.Mesh(new THREE.BoxGeometry(0.05, shelfH, shelfD), woodWalnutMat);
        upright.position.set(sx, shelfH / 2, 0);
        shelfGroup.add(upright);
      }
      const topCrown = new THREE.Mesh(new THREE.BoxGeometry(shelfW, 0.05, shelfD), woodWalnutMat);
      topCrown.position.set(0, shelfH - 0.025, 0);
      shelfGroup.add(topCrown);

      const lowerCredenza = new THREE.Mesh(new THREE.BoxGeometry(shelfW - 0.08, 0.58, shelfD), woodWalnutMat);
      lowerCredenza.position.set(0, 0.29, 0);
      shelfGroup.add(lowerCredenza);

      const tierHeights = [0.62, 1.24, 1.86, 2.48];
      for (let ti = 0; ti < tierHeights.length; ti++) {
        const sy = tierHeights[ti];
        const plank = new THREE.Mesh(new THREE.BoxGeometry(shelfW - 0.08, 0.04, shelfD), woodWalnutMat);
        plank.position.set(0, sy, 0);
        shelfGroup.add(plank);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(shelfW - 0.14, 0.022, 0.03), warmLedMat);
        strip.position.set(0, sy - 0.025, 0.12);
        shelfGroup.add(strip);

        if (ti < 3) {
          const binders = createBinderRow(4, binderMat, labelMat);
          binders.position.set(ti % 2 === 0 ? -shelfW * 0.22 : shelfW * 0.22, sy + 0.02, 0.02);
          shelfGroup.add(binders);

          if (hasTrailingIvy && ti === 2) {
            const ivy = createTrailingIvyCluster(potMat, ivyMat);
            ivy.position.set(shelfW * 0.24, sy + 0.02, 0.04);
            shelfGroup.add(ivy);
          } else {
            const trophy = createGoldTrophy(goldAccentMat, blackSteelMat);
            trophy.position.set(ti % 2 === 0 ? shelfW * 0.24 : -shelfW * 0.24, sy + 0.02, 0.04);
            shelfGroup.add(trophy);
          }
        }
      }

      root.add(shelfGroup);
    };

    const mgrCx = room.managerSplitX !== undefined ? (minX + room.managerSplitX) / 2 : cx;
    if (room.id === 'ceo') {
      addOpenBookshelf(minX + 2.0, minZ + 0.34, 1.35);
      addOpenBookshelf(maxX - 2.0, minZ + 0.34, 1.35);
    } else if (['planning', 'financial', 'legal', 'quality', 'cx', 'analytics', 'tech_ai'].includes(room.id)) {
      addOpenBookshelf(mgrCx + 1.15, minZ + 0.34, 1.15, room.id === 'quality' || room.id === 'cx');
      if (room.id === 'quality') {
        addOpenBookshelf(mgrCx - 0.55, minZ + 0.34, 1.05, false);
      }
    }

    // 7D. Glowing Square Bronze-Walnut Wall Icon Plaques + Fluted Walnut Backing Panels
    const wallIconTex = textures.wallIcons[room.id];
    const iconPlaqueMat = new THREE.MeshStandardMaterial({
      map: wallIconTex,
      emissive: 0xffd082,
      emissiveMap: wallIconTex,
      emissiveIntensity: 0.78,
      roughness: 0.32,
    });
    const addWallIcon = (ix: number, iy: number, iz: number, size = 0.76, addWalnutPanel = false) => {
      if (addWalnutPanel) {
        const panelW = size * 1.9;
        const panelH = 1.95;
        const panel = new THREE.Mesh(new THREE.BoxGeometry(panelW, panelH, 0.03), woodSlatMat);
        panel.position.set(ix, 2.15, iz - 0.03);
        root.add(panel);
        for (const side of [-1, 1]) {
          const vLed = new THREE.Mesh(new THREE.BoxGeometry(0.025, panelH - 0.04, 0.035), warmLedMat);
          vLed.position.set(ix + side * (panelW / 2 + 0.02), 2.15, iz - 0.02);
          root.add(vLed);
        }
      }

      const amberHalo = createAmberWallHalo(size * 1.95, size * 1.95, textures.amberWallHalo, 0.78);
      amberHalo.position.set(ix, iy, iz - 0.008);
      root.add(amberHalo);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(size + 0.05, size + 0.05, 0.042), woodSlatMat);
      frame.position.set(ix, iy, iz);
      root.add(frame);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(size, size), iconPlaqueMat);
      face.position.set(ix, iy, iz + 0.024);
      root.add(face);
    };

    if (room.id === 'ceo') {
      addWallIcon(cx, 1.95, minZ + 0.17, 0.88, false);
    } else if (['financial', 'legal', 'tech_ai'].includes(room.id)) {
      addWallIcon(mgrCx - 0.28, 1.95, minZ + 0.17, 0.78, true);
    }
    if (['planning', 'financial', 'legal', 'analytics'].includes(room.id) && room.managerSplitX !== undefined) {
      const staffStart = room.managerSplitX + 0.35;
      const staffSpan = maxX - 0.35 - staffStart;
      const count = room.id === 'planning' ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const wx = staffStart + ((i + 0.5) / count) * staffSpan;
        addWallIcon(wx, 2.04, minZ + 0.17, 0.62, true);
      }
    }

    // 7E. Wall Dashboards, Floating Shelves, AI Cloud+Circuit Traces & Framed Art
    if (room.hasWallScreen) {
      const tvX = room.id === 'ceo' ? cx : mgrCx - 0.25;
      const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.32, 0.05), blackSteelMat);
      tvFrame.position.set(tvX, 1.94, minZ + 0.17);
      root.add(tvFrame);

      const tvScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(2.22, 1.2),
        new THREE.MeshStandardMaterial({
          map: textures.meetingScreen,
          emissive: 0x3b82f6,
          emissiveMap: textures.meetingScreen,
          emissiveIntensity: 0.75,
          roughness: 0.15,
        })
      );
      tvScreen.position.set(tvX, 1.94, minZ + 0.2);
      root.add(tvScreen);
    }

    if (room.hasTechCircuitWall && room.managerSplitX !== undefined) {
      const techCx = (room.managerSplitX + maxX) / 2;
      const cloudMat = new THREE.MeshBasicMaterial({
        map: textures.techCloudNeon,
        transparent: true,
        depthWrite: false,
      });
      const cloudEmblem = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.68), cloudMat);
      cloudEmblem.position.set(techCx, 1.92, minZ + 0.175);
      root.add(cloudEmblem);

      for (const dir of [-1, 1]) {
        const lineA = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.025, 0.02), warmLedMat);
        lineA.position.set(techCx + dir * 1.48, 2.02, minZ + 0.16);
        root.add(lineA);
        const diag = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.02), warmLedMat);
        diag.rotation.z = dir * 0.55;
        diag.position.set(techCx + dir * 0.78, 1.84, minZ + 0.16);
        root.add(diag);
        const node = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 12), warmLedMat);
        node.rotation.x = Math.PI / 2;
        node.position.set(techCx + dir * 2.22, 2.02, minZ + 0.16);
        root.add(node);
      }
    }

    if (room.id === 'tech_ai' && room.managerSplitX !== undefined) {
      const techCx = (room.managerSplitX + maxX) / 2;
      for (const dir of [-1, 1]) {
        const sx = techCx + dir * 1.48;
        const ledge = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.045, 0.26), woodWalnutMat);
        ledge.position.set(sx, 1.9, minZ + 0.26);
        root.add(ledge);
        const led = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.022, 0.025), warmLedMat);
        led.position.set(sx, 1.875, minZ + 0.26);
        root.add(led);
        if (dir === -1) {
          const binders = createBinderRow(4, binderMat, labelMat);
          binders.position.set(sx - 0.18, 1.92, minZ + 0.26);
          root.add(binders);
          const miniP = createBotanicalPalm(0.42, potMat, soilMat, frondMatA, frondMatB, disposables);
          miniP.position.set(sx + 0.34, 1.92, minZ + 0.26);
          root.add(miniP);
        } else {
          const trophy = createGoldTrophy(goldAccentMat, blackSteelMat);
          trophy.position.set(sx - 0.3, 1.92, minZ + 0.26);
          root.add(trophy);
          const miniP = createBotanicalPalm(0.42, potMat, soilMat, frondMatA, frondMatB, disposables);
          miniP.position.set(sx + 0.26, 1.92, minZ + 0.26);
          root.add(miniP);
        }
      }
    } else if (room.id === 'quality' || room.id === 'cx' || room.id === 'financial') {
      const shelfStart = (room.managerSplitX ?? cx) + 0.35;
      const shelfMidX = (shelfStart + maxX - 0.35) / 2;
      const shelfW = room.id === 'financial' ? 2.35 : 2.85;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(shelfW, 0.045, 0.26), woodWalnutMat);
      ledge.position.set(shelfMidX, 1.92, minZ + 0.26);
      root.add(ledge);
      const led = new THREE.Mesh(new THREE.BoxGeometry(shelfW - 0.1, 0.022, 0.025), warmLedMat);
      led.position.set(shelfMidX, 1.895, minZ + 0.26);
      root.add(led);

      const binders = createBinderRow(4, binderMat, labelMat);
      binders.position.set(shelfMidX + shelfW * 0.28, 1.94, minZ + 0.26);
      root.add(binders);
      const trophy = createGoldTrophy(goldAccentMat, blackSteelMat);
      trophy.position.set(shelfMidX, 1.94, minZ + 0.26);
      root.add(trophy);
      const miniPlant = createBotanicalPalm(0.46, potMat, soilMat, frondMatA, frondMatB, disposables);
      miniPlant.position.set(shelfMidX - shelfW * 0.28, 1.94, minZ + 0.26);
      root.add(miniPlant);
    }

    // Executive Linear & Ring Chandeliers above manager bays (matches 13d170f5 & vid-2.jpg)
    if (room.id === 'ceo' || room.id === 'planning' || room.id === 'analytics' || room.id === 'legal' || room.id === 'cx') {
      const pendX = room.id === 'ceo' ? cx : mgrCx;
      const pendZ = cz - 0.45;
      if (room.id === 'legal' || room.id === 'cx') {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.018, 8, 28), warmLedMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(pendX, 2.75, pendZ);
        root.add(ring);
      } else {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.042, 0.05), bronzeFrameMat);
        bar.position.set(pendX, 2.75, pendZ);
        root.add(bar);
        const barLed = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.015, 0.036), warmLedMat);
        barLed.position.set(pendX, 2.724, pendZ);
        root.add(barLed);
        for (const px of [-0.65, 0.65]) {
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, interiorH - 2.75, 6), bronzeFrameMat);
          rod.position.set(pendX + px, (interiorH + 2.75) / 2, pendZ);
          root.add(rod);
        }
      }
    }

    if (room.hasQualityPosters) {
      for (let pi = 0; pi < 2; pi++) {
        const pz = cz - 0.8 + pi * 1.45;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.15, 0.86), blackSteelMat);
        frame.position.set(maxX - 0.12, 1.85, pz);
        root.add(frame);
        const art = new THREE.Mesh(
          new THREE.PlaneGeometry(0.78, 1.06),
          new THREE.MeshStandardMaterial({
            map: pi === 0 ? textures.qualityPoster2 : textures.qualityPoster1,
            roughness: 0.4,
          })
        );
        art.rotation.y = -Math.PI / 2;
        art.position.set(maxX - 0.145, 1.85, pz);
        root.add(art);
      }
    }

    if (room.id === 'ceo' || room.id === 'quality' || room.id === 'cx') {
      const artZ = cz - 0.4;
      const artX = room.id === 'ceo' ? maxX - 0.14 : minX + 0.14;
      const artRot = room.id === 'ceo' ? -Math.PI / 2 : Math.PI / 2;
      const artTex = room.id === 'ceo' ? textures.cityscapeArt : textures.abstractGoldArt;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.25, 1.75), goldSlatMat);
      frame.position.set(artX, 1.98, artZ);
      root.add(frame);
      const canvasMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.66, 1.16),
        new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.42 })
      );
      canvasMesh.rotation.y = artRot;
      canvasMesh.position.set(artX + (room.id === 'ceo' ? -0.025 : 0.025), 1.98, artZ);
      root.add(canvasMesh);
    }

    if (room.id === 'ceo') {
      const credenza = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.82, 2.3), woodWalnutMat);
      credenza.position.set(maxX - 0.42, 0.41, cz - 0.4);
      root.add(credenza);
      for (let ti = -1; ti <= 1; ti++) {
        const trophy = createGoldTrophy(goldAccentMat, blackSteelMat);
        trophy.position.set(maxX - 0.42, 0.82, cz - 0.4 + ti * 0.65);
        root.add(trophy);
      }
      for (const az of [cz - 0.9, cz + 0.5]) {
        const arm = createArmchair(creamFabricMat, woodWalnutMat);
        arm.position.set(minX + 1.05, 0, az);
        arm.rotation.y = Math.PI / 2.6;
        root.add(arm);
      }
      const coffeeTbl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 20), marbleWallMat);
      coffeeTbl.position.set(minX + 1.85, 0.42, cz - 0.2);
      root.add(coffeeTbl);
      const tblPed = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.4, 16), bronzeFrameMat);
      tblPed.position.set(minX + 1.85, 0.2, cz - 0.2);
      root.add(tblPed);
    }

    // Collections special layout: credenza + binders + manager/supervisor wall plaques
    if (room.id === 'collections') {
      const credenza = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.78, 0.5), woodWalnutMat);
      credenza.position.set(cx - 1.15, 0.39, minZ + 0.44);
      root.add(credenza);
      const binders = createBinderRow(6, binderMat, labelMat);
      binders.position.set(cx + 0.25, 0.78, minZ + 0.44);
      root.add(binders);

      for (const [labelKey, pz] of [
        ['manager', minZ + 0.24],
        ['supervisor', cz + 0.24],
      ] as const) {
        const pTex = textures.doorPlaques[labelKey];
        const plaque = new THREE.Mesh(
          new THREE.PlaneGeometry(1.15, 0.3),
          new THREE.MeshStandardMaterial({
            map: pTex,
            emissive: 0xffd594,
            emissiveMap: pTex,
            emissiveIntensity: 0.7,
            roughness: 0.35,
          })
        );
        plaque.position.set(maxX - 1.65, 2.25, pz);
        root.add(plaque);
      }
    }

    // 7F. Acoustic Privacy Cubicle Wings Anchored Directly to Actual Staff DESKS (Zero Clipping!)
    if (room.hasPrivacyCubicles) {
      const staffDesks = DESKS.filter((d) => d.departmentId === room.id && !d.isExecutiveDesk);
      for (const sd of staffDesks) {
        // Side privacy wing dividers hugging each workstation
        for (const sx of [-0.78, 0.78]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(0.036, 1.16, 0.78), cubicleMat);
          wing.position.set(sd.x + sx, 0.58, sd.z - 0.04);
          root.add(wing);
        }
        // Modesty / front panel on visitor side (+0.38m) with under-cabinet warm LED edge (5A9BC5DB / 6a0e9bff)
        if (room.id !== 'collections') {
          const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.72, 0.036), cubicleMat);
          frontPanel.position.set(sd.x, 0.38, sd.z + 0.37);
          root.add(frontPanel);

          const baseLed = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.022, 0.025), warmLedMat);
          baseLed.position.set(sd.x, 0.035, sd.z + 0.395);
          root.add(baseLed);
        }
      }
    }

    // 7G. Lush Feathered Potted Botanical Palms Framing Pavilion Corners
    for (const [px, pz, ph] of [
      [minX + 0.46, maxZ - 0.48, 1.85],
      [maxX - 0.46, maxZ - 0.48, 1.72],
      [minX + 0.48, minZ + 0.68, 1.55],
      [maxX - 0.48, minZ + 0.68, 1.55],
    ]) {
      const palm = createBotanicalPalm(ph, potMat, soilMat, frondMatA, frondMatB, disposables);
      palm.position.set(px, 0, pz);
      root.add(palm);
    }
  }

  return {
    root,
    skylightRoofGroup,
    dispose: () => {
      const seenMats = new Set<THREE.Material>();
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) {
          mesh.geometry.dispose();
        }
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          for (const m of mat) {
            if (!seenMats.has(m)) {
              seenMats.add(m);
              m.dispose();
            }
          }
        } else if (mat && !seenMats.has(mat)) {
          seenMats.add(mat);
          mat.dispose();
        }
      });
      for (const d of disposables) d.dispose();
    },
  };
}
