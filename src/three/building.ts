import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { DESKS, ROOMS, WALL_SEGMENTS } from '../architecture/floorplan';
import { detectQualityProfile, type QualityProfile } from './environment';
import { TextureLibrary } from './textures';

export interface BuildingSceneResult {
  root: THREE.Group;
  skylightRoofGroup: THREE.Group;
  updateAnimations: (elapsedSec: number) => void;
  dispose: () => void;
}

interface AnimatedFoliageNode {
  group: THREE.Object3D;
  baseRotX: number;
  baseRotZ: number;
  phase: number;
  amplitude: number;
  speed: number;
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
    const zArch = Math.pow(t, 1.55) * droop;
    const yLift = y * (1 - 0.16 * t * t);
    const vFold = Math.abs(x) * 0.18;
    pos.setY(i, yLift - vFold * 0.4);
    pos.setZ(i, zArch + vFold);
  }
  geo.computeVertexNormals();
  return geo;
}

// Real individual curved leaf blades, batched into one draw call per plant.
function botanicalLeaves(count: number, seed: number, sample: (i: number, rand: () => number) => { p: THREE.Vector3; q: THREE.Quaternion; w: number; l: number }, shadow = false): THREE.InstancedMesh {
  let state = (Math.abs(Math.floor(seed * 1000)) + 17) >>> 0;
  const rand = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const positions: number[] = [], indices: number[] = [];
  for (let j = 0; j <= 8; j++) {
    const t = j / 8, width = Math.pow(Math.sin(Math.PI * t), 0.8) * 0.5;
    positions.push(-width, t, 0.12*t*t, 0, t, 0.12*t*t + width*0.23, width, t, 0.12*t*t);
    if (j < 8) for (let k=0;k<2;k++) { const a=j*3+k; indices.push(a,a+3,a+1,a+1,a+3,a+4); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geo.setIndex(indices); geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({color:0xffffff, roughness:0.65, side:THREE.DoubleSide});
  const mesh = new THREE.InstancedMesh(geo,mat,count);
  const dummy = new THREE.Object3D();
  for(let i=0;i<count;i++) {
    const a=sample(i,rand);
    dummy.position.copy(a.p); dummy.quaternion.copy(a.q); dummy.scale.set(a.w,a.l,a.w); dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
    mesh.setColorAt(i,new THREE.Color().setHSL(0.22+rand()*0.09,0.32+rand()*0.28,0.19+rand()*0.20));
  }
  mesh.castShadow=shadow; mesh.receiveShadow=shadow; mesh.computeBoundingSphere();
  return mesh;
}

interface PalmGeoEntry {
  potGeo: THREE.LatheGeometry;
  soilGeo: THREE.CircleGeometry;
  stemGeo: THREE.CylinderGeometry;
  innerGeo: THREE.PlaneGeometry;
  outerGeo: THREE.PlaneGeometry;
}

function getPalmGeos(
  height: number,
  cache: Map<number, PalmGeoEntry>,
  disposables: Array<{ dispose: () => void }>
): PalmGeoEntry {
  const key = Math.round(height * 100);
  const existing = cache.get(key);
  if (existing) return existing;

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
  const potGeo = new THREE.LatheGeometry(potPoints, 16);
  const soilGeo = new THREE.CircleGeometry(topR * 0.86, 14);
  const stemH = height * 0.16;
  const stemGeo = new THREE.CylinderGeometry(topR * 0.19, topR * 0.27, stemH, 8);
  const innerLen = height * 0.66;
  const outerLen = height * 0.55;
  const innerGeo = createArchedFrondGeometry(innerLen * 0.52, innerLen, innerLen * 0.28);
  const outerGeo = createArchedFrondGeometry(outerLen * 0.56, outerLen, outerLen * 0.48);

  disposables.push(potGeo, soilGeo, stemGeo, innerGeo, outerGeo);
  const entry = { potGeo, soilGeo, stemGeo, innerGeo, outerGeo };
  cache.set(key, entry);
  return entry;
}

function createBotanicalPalm(
  height: number,
  potMat: THREE.Material,
  soilMat: THREE.Material,
  barkMat: THREE.Material,
  frondMatA: THREE.Material,
  frondMatB: THREE.Material,
  animatedFoliage: AnimatedFoliageNode[],
  palmCache: Map<number, PalmGeoEntry>,
  disposables: Array<{ dispose: () => void }>,
  swayAmp = 0.012,
  phase = 0,
  castPropShadows = false
): THREE.Group {
  const plant = new THREE.Group();
  // Asset loader replaces the complete botanical model after a real scanned GLB loads.
  plant.userData.freeAssetRole = 'potted-houseplant';
  plant.userData.freeAssetHeight = height;
  const potH = height * 0.35;
  const topR = height * 0.132;
  const stemH = height * 0.16;
  void frondMatA; void frondMatB;
  const { potGeo, soilGeo, stemGeo } = getPalmGeos(height, palmCache, disposables);

  const pot = new THREE.Mesh(potGeo, potMat);
  pot.castShadow = castPropShadows;
  pot.receiveShadow = castPropShadows;
  plant.add(pot);

  const soil = new THREE.Mesh(soilGeo, soilMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = potH * 0.945;
  plant.add(soil);

  // Subtle ringed palm trunk crown emerging cleanly from soil
  const stem = new THREE.Mesh(stemGeo, barkMat);
  stem.position.y = potH * 0.92 + stemH * 0.45;
  stem.castShadow = castPropShadows;
  plant.add(stem);

  const crownPivot = new THREE.Group();
  crownPivot.position.y = potH * 0.9 + stemH * 0.75;
  plant.add(crownPivot);

  // Arching compound palm fronds with paired, individually curved leaflets.
  crownPivot.add(botanicalLeaves(16 * 22, phase + height, (i, rand) => {
    const frond = Math.floor(i / 22), pair = Math.floor((i % 22) / 2), side = i % 2 ? 1 : -1;
    const yaw = frond * 2.39996, t = (pair + 1) / 12;
    const reach = height * (0.30 + (frond % 3) * 0.035);
    const radial = new THREE.Vector3(Math.cos(yaw),0,Math.sin(yaw));
    const lateral = new THREE.Vector3(-Math.sin(yaw)*side,0,Math.cos(yaw)*side);
    const p = radial.clone().multiplyScalar(reach*t);
    p.y = height*(0.40*t - 0.30*t*t) + (frond%3)*height*0.025;
    const dir = lateral.multiplyScalar(0.85).addScaledVector(radial,0.55).add(new THREE.Vector3(0,0.16-t*0.55,0)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
    return {p,q,w:height*(0.018+rand()*0.009),l:height*(0.065+0.085*Math.sin(Math.PI*t))};
  },castPropShadows));

  animatedFoliage.push({
    group: crownPivot,
    baseRotX: 0,
    baseRotZ: 0,
    phase,
    amplitude: swayAmp,
    speed: swayAmp > 0.02 ? 1.15 : 0.72,
  });

  return plant;
}

interface PropGeoPool {
  ivyPotGeo: THREE.CylinderGeometry;
  ivyCrownGeo: THREE.PlaneGeometry;
  ivyDrapeGeo: THREE.PlaneGeometry;
  armBaseGeo: THREE.BoxGeometry;
  armCushionGeo: THREE.BoxGeometry;
  armBackGeo: THREE.BoxGeometry;
  armLumbarGeo: THREE.BoxGeometry;
  armSideGeo: THREE.BoxGeometry;
  binderBodyGeo: THREE.BoxGeometry;
  binderSpineGeo: THREE.BoxGeometry;
  trophyBaseGeo: THREE.BoxGeometry;
  trophyStemGeo: THREE.CylinderGeometry;
  trophyRingGeo: THREE.TorusGeometry;
  trophyCupGeo: THREE.CylinderGeometry;
}

function createPropGeoPool(disposables: Array<{ dispose: () => void }>): PropGeoPool {
  const pool: PropGeoPool = {
    ivyPotGeo: new THREE.CylinderGeometry(0.08, 0.06, 0.13, 10),
    ivyCrownGeo: new THREE.PlaneGeometry(0.28, 0.24),
    ivyDrapeGeo: new THREE.PlaneGeometry(0.28, 0.36),
    armBaseGeo: new THREE.BoxGeometry(0.84, 0.12, 0.82),
    armCushionGeo: new THREE.BoxGeometry(0.76, 0.22, 0.74),
    armBackGeo: new THREE.BoxGeometry(0.84, 0.56, 0.18),
    armLumbarGeo: new THREE.BoxGeometry(0.46, 0.24, 0.1),
    armSideGeo: new THREE.BoxGeometry(0.14, 0.38, 0.74),
    binderBodyGeo: new THREE.BoxGeometry(0.064, 0.27, 0.21),
    binderSpineGeo: new THREE.BoxGeometry(0.04, 0.062, 0.01),
    trophyBaseGeo: new THREE.BoxGeometry(0.086, 0.048, 0.086),
    trophyStemGeo: new THREE.CylinderGeometry(0.016, 0.024, 0.085, 8),
    trophyRingGeo: new THREE.TorusGeometry(0.062, 0.01, 6, 16),
    trophyCupGeo: new THREE.CylinderGeometry(0.048, 0.02, 0.085, 10),
  };
  disposables.push(...Object.values(pool));
  return pool;
}

function createTrailingIvyCluster(
  potMat: THREE.Material,
  ivyMat: THREE.Material,
  pool: PropGeoPool
): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(pool.ivyPotGeo, potMat);
  pot.position.y = 0.065;
  g.add(pot);

  void ivyMat;
  g.add(botanicalLeaves(95,71,(i,rand)=>{
    const t=rand(), yaw=rand()*Math.PI*2;
    const p=new THREE.Vector3(Math.cos(yaw)*0.09,0.16-t*0.29,0.07+Math.sin(yaw)*0.07+t*0.08);
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rand()*2, yaw, (rand()-0.5)*2));
    return {p,q,w:0.025+rand()*0.022,l:0.045+rand()*0.035};
  }));
  return g;
}

function createArmchair(
  fabricMat: THREE.Material,
  woodMat: THREE.Material,
  pillowMat: THREE.Material,
  pool: PropGeoPool,
  castPropShadows = false
): THREE.Group {
  const chair = new THREE.Group();
  chair.userData.freeAssetRole = 'lounge-chair';
  chair.userData.freeAssetHeight = 0.72;
  const base = new THREE.Mesh(pool.armBaseGeo, woodMat);
  base.position.y = 0.1;
  chair.add(base);

  const cushion = new THREE.Mesh(pool.armCushionGeo, fabricMat);
  cushion.position.set(0, 0.27, 0.02);
  cushion.castShadow = castPropShadows;
  cushion.receiveShadow = castPropShadows;
  chair.add(cushion);

  const back = new THREE.Mesh(pool.armBackGeo, fabricMat);
  back.position.set(0, 0.52, -0.32);
  back.castShadow = castPropShadows;
  chair.add(back);

  const lumbar = new THREE.Mesh(pool.armLumbarGeo, pillowMat);
  lumbar.position.set(0, 0.44, -0.18);
  lumbar.rotation.x = -0.18;
  chair.add(lumbar);

  for (const sx of [-0.36, 0.36]) {
    const arm = new THREE.Mesh(pool.armSideGeo, fabricMat);
    arm.position.set(sx, 0.42, 0);
    chair.add(arm);
  }
  return chair;
}

// Sleek Frameless Tempered Glass Door Leaf with Vertical Bronze Pull Handles + Mounting Standoffs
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

  // Subtle corner hydraulic pivot patches
  for (const py of [0.03, height - 0.03]) {
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.046, 0.028), bronzeMat);
    patch.position.set(dir * 0.044, py, 0);
    pivot.add(patch);
  }

  const handleX = dir * (width - 0.13);
  for (const hz of [0.042, -0.042]) {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.02, 10), bronzeMat);
    handle.position.set(handleX, 1.15, hz);
    pivot.add(handle);
  }
  for (const hy of [0.78, 1.52]) {
    const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.086, 8), bronzeMat);
    standoff.rotation.x = Math.PI / 2;
    standoff.position.set(handleX, hy, 0);
    pivot.add(standoff);
  }

  return pivot;
}

function createBinderRow(
  count: number,
  binderMat: THREE.Material,
  labelMat: THREE.Material,
  pool: PropGeoPool
): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const bx = (i - (count - 1) / 2) * 0.082;
    const binder = new THREE.Mesh(pool.binderBodyGeo, binderMat);
    binder.position.set(bx, 0.135, 0);
    g.add(binder);
    const spineLabel = new THREE.Mesh(pool.binderSpineGeo, labelMat);
    spineLabel.position.set(bx, 0.195, 0.107);
    g.add(spineLabel);
  }
  return g;
}

function createGoldTrophy(goldMat: THREE.Material, baseMat: THREE.Material, pool: PropGeoPool): THREE.Group {
  const t = new THREE.Group();
  const base = new THREE.Mesh(pool.trophyBaseGeo, baseMat);
  base.position.y = 0.024;
  t.add(base);
  const stem = new THREE.Mesh(pool.trophyStemGeo, goldMat);
  stem.position.y = 0.086;
  t.add(stem);
  const ring = new THREE.Mesh(pool.trophyRingGeo, goldMat);
  ring.position.y = 0.185;
  t.add(ring);
  const cup = new THREE.Mesh(pool.trophyCupGeo, goldMat);
  cup.position.y = 0.175;
  t.add(cup);
  return t;
}

// Normal-Blended Amber Wall Halo (calibrated subtle architectural backlight without washing out contrast)
function createAmberWallHalo(
  width: number,
  height: number,
  amberHaloTexture: THREE.Texture,
  opacity = 0.62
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
  opacity = 0.16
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

// Decorative Seated Realistic Lobby Person (Saudi Thobe+Shemagh+Iqal or Formal Abaya+Hijab)
function createSeatedLobbyPerson(
  kind: 'male_thobe' | 'female_abaya',
  textures: TextureLibrary
): THREE.Group {
  const g = new THREE.Group();
  const isFemale = kind === 'female_abaya';

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc9926d,
    normalMap: textures.skinNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: textures.skinRoughness,
    roughness: 0.62,
  });
  const robeMat = new THREE.MeshStandardMaterial({
    map: isFemale ? textures.suitDarkTwill : textures.suitCreamTwill,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: textures.fabricRoughness,
    color: isFemale ? 0x3b3e46 : 0xf6f3ec,
    roughness: 0.78,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: isFemale ? textures.faceFemale : textures.faceMaleBeard,
    normalMap: textures.skinNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: textures.skinRoughness,
    roughness: 0.56,
  });
  const shemaghMat = new THREE.MeshStandardMaterial({
    map: textures.shemaghWeave,
    normalMap: textures.shemaghNormal,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughness: 0.78,
  });
  const iqalMat = new THREE.MeshStandardMaterial({ color: 0x121215, roughness: 0.48 });

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), robeMat);
  pelvis.scale.set(1.05, 0.52, 0.92);
  pelvis.position.set(0, 0.47, 0.02);
  g.add(pelvis);

  for (const sx of [-0.09, 0.09]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.22, 6, 10), robeMat);
    thigh.rotation.x = Math.PI / 2;
    thigh.position.set(sx, 0.47, 0.16);
    g.add(thigh);
  }

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.132, 0.44, 16), robeMat);
  torso.scale.set(1.12, 1.0, 0.68);
  torso.position.set(0, 0.7, -0.02);
  torso.castShadow = true;
  g.add(torso);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.24, 6, 8), robeMat);
    arm.position.set(side * 0.17, 0.74, 0.04);
    arm.rotation.set(-0.48, 0, side * 0.1);
    g.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), skinMat);
    hand.position.set(side * 0.14, 0.63, 0.2);
    g.add(hand);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.085, 12), skinMat);
  neck.position.set(0, 0.96, 0);
  g.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.082, 22, 18), faceMat);
  head.rotation.y = -Math.PI / 2;
  head.scale.set(0.92, 1.08, 0.86);
  head.position.set(0, 1.08, 0.01);
  head.castShadow = true;
  g.add(head);

  if (isFemale) {
    const hijab = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.66),
      robeMat
    );
    hijab.position.set(0, 1.085, 0.0);
    g.add(hijab);
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.138, 0.21, 14), robeMat);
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

function createLuxuryThreeSeatSofa(
  fabricMat: THREE.Material,
  woodMat: THREE.Material,
  pillowMat: THREE.Material
): THREE.Group {
  const sofa = new THREE.Group();
  sofa.userData.freeAssetRole = 'lounge-sofa';
  sofa.userData.freeAssetHeight = 0.8;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 0.88), woodMat);
  plinth.position.y = 0.09;
  sofa.add(plinth);

  // Separate plush seat cushions for genuine upholstery seams
  for (const sx of [-0.73, 0, 0.73]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.22, 0.76), fabricMat);
    cushion.position.set(sx, 0.26, 0.03);
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    sofa.add(cushion);
  }

  const back = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.56, 0.2), fabricMat);
  back.position.set(0, 0.52, -0.34);
  back.castShadow = true;
  sofa.add(back);

  for (const px of [-0.84, 0.84]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.11), pillowMat);
    pillow.position.set(px, 0.49, -0.17);
    pillow.rotation.set(-0.2, px < 0 ? 0.22 : -0.22, 0);
    sofa.add(pillow);
  }

  for (const sx of [-1.1, 1.1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.82), fabricMat);
    arm.position.set(sx, 0.42, 0.01);
    sofa.add(arm);
  }
  return sofa;
}

// Botanical Outdoor Courtyard Tree (Textured Bark Trunk + Tapered Sub-Branches + Layered Alpha-Cutout Foliage Cards)
interface TreeGeoEntry {
  trunkGeo: THREE.CylinderGeometry;
  branchGeo: THREE.CylinderGeometry;
  cardGeo: THREE.PlaneGeometry;
}

function getTreeGeos(
  height: number,
  cache: Map<number, TreeGeoEntry>,
  disposables: Array<{ dispose: () => void }>
): TreeGeoEntry {
  const key = Math.round(height * 100);
  const existing = cache.get(key);
  if (existing) return existing;

  const trunkH = height * 0.48;
  const trunkGeo = new THREE.CylinderGeometry(height * 0.028, height * 0.056, trunkH, 8);
  const branchGeo = new THREE.CylinderGeometry(height * 0.012, height * 0.022, height * 0.26, 6);
  branchGeo.translate(0, height * 0.13, 0);
  const cardGeo = new THREE.PlaneGeometry(height * 0.52, height * 0.48);

  disposables.push(trunkGeo, branchGeo, cardGeo);
  const entry = { trunkGeo, branchGeo, cardGeo };
  cache.set(key, entry);
  return entry;
}

function createExteriorGardenTree(
  height: number,
  trunkMat: THREE.Material,
  foliageMatA: THREE.Material,
  foliageMatB: THREE.Material,
  animatedFoliage: AnimatedFoliageNode[],
  treeCache: Map<number, TreeGeoEntry>,
  disposables: Array<{ dispose: () => void }>,
  phase = 0,
  castPropShadows = false
): THREE.Group {
  const tree = new THREE.Group();
  // Replace the entire garden tree only once the photographic GLB is loaded.
  tree.userData.freeAssetRole = 'garden-tree';
  tree.userData.freeAssetHeight = height;
  const trunkH = height * 0.48;
  void foliageMatA; void foliageMatB;
  const { trunkGeo, branchGeo } = getTreeGeos(height, treeCache, disposables);

  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = trunkH / 2;
  trunk.castShadow = castPropShadows;
  tree.add(trunk);

  const canopyPivot = new THREE.Group();
  canopyPivot.position.y = trunkH * 0.88;
  tree.add(canopyPivot);

  for(let j=0;j<9;j++){
    const yaw=j*2.39996;
    const branch=new THREE.Mesh(branchGeo,trunkMat);
    branch.rotation.order='YXZ'; branch.rotation.y=yaw; branch.rotation.x=0.45+(j%3)*0.25;
    canopyPivot.add(branch);
  }
  canopyPivot.add(botanicalLeaves(2400,phase+height,(i,rand)=>{
    const cluster=Math.floor(i/100), yaw=cluster*2.39996;
    const level=cluster%4, radius=height*(0.14+0.025*(3-level));
    const angle=rand()*Math.PI*2, rr=Math.sqrt(rand())*height*0.12;
    const p=new THREE.Vector3(Math.cos(yaw)*radius+Math.cos(angle)*rr,height*(0.14+level*0.085)+(rand()-0.5)*height*0.20,Math.sin(yaw)*radius+Math.sin(angle)*rr);
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rand()*Math.PI,rand()*Math.PI*2,rand()*Math.PI));
    return {p,q,w:height*(0.012+rand()*0.012),l:height*(0.026+rand()*0.025)};
  },castPropShadows));

  animatedFoliage.push({
    group: canopyPivot,
    baseRotX: 0,
    baseRotZ: 0,
    phase,
    amplitude: 0.024,
    speed: 0.95,
  });

  return tree;
}

export function buildArchitecturalBuilding(
  textures: TextureLibrary,
  qualityOrSoftwareGl: QualityProfile | boolean
): BuildingSceneResult {
  const quality: QualityProfile =
    typeof qualityOrSoftwareGl === 'boolean'
      ? detectQualityProfile(qualityOrSoftwareGl)
      : qualityOrSoftwareGl;
  const isSoftwareGl = quality.isSoftwareGl;
  const useShadows = quality.useShadows;
  const usePropShadows = quality.useShadows && quality.tier === 'high';
  const useSecondary = quality.useSecondaryMaps;

  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const animatedFoliage: AnimatedFoliageNode[] = [];
  const palmGeoCache = new Map<number, PalmGeoEntry>();
  const treeGeoCache = new Map<number, TreeGeoEntry>();
  const propPool = createPropGeoPool(disposables);

  // 1. High-Precision Calibrated Architectural PBR Materials (Quality-Scaled Secondary Maps)
  const marbleFloorMat = new THREE.MeshPhysicalMaterial({
    map: textures.marbleFloor,
    normalMap: textures.marbleNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: textures.marbleRoughness,
    aoMap: useSecondary ? textures.marbleAo : undefined,
    aoMapIntensity: 0.45,
    color: 0xe6dac9,
    roughness: 0.56,
    metalness: 0.0,
    clearcoat: 0.08,
    clearcoatRoughness: 0.55,
    reflectivity: 0.34,
    envMapIntensity: quality.useReflector ? 0.92 : 1.08,
    transparent: quality.useReflector,
    opacity: quality.useReflector ? (isSoftwareGl ? 0.78 : 0.74) : 1.0,
  });

  const marbleWallMat = new THREE.MeshStandardMaterial({
    map: textures.marbleWall,
    normalMap: textures.marbleWallNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: textures.marbleWallRoughness,
    aoMap: useSecondary ? textures.marbleWallAo : undefined,
    aoMapIntensity: 0.45,
    color: 0xece3d7,
    roughness: 0.28,
    metalness: 0.03,
  });

  const marbleBackWallVrayMat = new THREE.MeshStandardMaterial({
    map: textures.marbleBackWallVray,
    normalMap: textures.marbleWallNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: textures.marbleWallRoughness,
    aoMap: useSecondary ? textures.marbleWallAo : undefined,
    aoMapIntensity: 0.35,
    color: 0xffffff,
    roughness: 0.32,
    metalness: 0.02,
  });

  const woodWalnutMat = new THREE.MeshStandardMaterial({
    map: textures.woodWalnut,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: textures.woodRoughness,
    aoMap: useSecondary ? textures.woodAo : undefined,
    aoMapIntensity: 0.5,
    color: 0xf2dfc9,
    roughness: 0.44,
    metalness: 0.04,
  });

  const woodSlatMat = new THREE.MeshStandardMaterial({
    map: textures.woodFlutedVertical,
    normalMap: textures.woodFlutedNormal,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: textures.woodFlutedRoughness,
    aoMap: useSecondary ? textures.woodFlutedAo : undefined,
    aoMapIntensity: 0.55,
    color: 0xe8d0b6,
    roughness: 0.42,
    metalness: 0.05,
  });

  const woodBackingMat = new THREE.MeshStandardMaterial({
    map: textures.woodFlutedVertical,
    normalMap: textures.woodFlutedNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0xa48262,
    roughness: 0.54,
    metalness: 0.04,
  });

  const goldSlatMat = new THREE.MeshStandardMaterial({
    color: 0xd9a857,
    normalMap: textures.metalBrushedNormal,
    normalScale: new THREE.Vector2(0.2, 0.2),
    roughnessMap: textures.metalBrushedRoughness,
    metalnessMap: useSecondary ? textures.metalBrushedMetalness : undefined,
    roughness: 0.24,
    metalness: 0.88,
  });

  const bronzeFrameMat = new THREE.MeshStandardMaterial({
    color: 0x2b231c,
    normalMap: textures.metalBrushedNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughnessMap: textures.metalBrushedRoughness,
    metalnessMap: useSecondary ? textures.metalBrushedMetalness : undefined,
    roughness: 0.28,
    metalness: 0.78,
  });

  const blackSteelMat = new THREE.MeshStandardMaterial({
    color: 0x16171a,
    normalMap: textures.metalBrushedNormal,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: textures.metalBrushedRoughness,
    metalnessMap: useSecondary ? textures.metalBrushedMetalness : undefined,
    roughness: 0.3,
    metalness: 0.8,
  });

  const warmLedMat = new THREE.MeshStandardMaterial({
    color: 0xfff5db,
    emissive: 0xffc66e,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  const goldAccentMat = new THREE.MeshStandardMaterial({
    color: 0xe3b458,
    emissive: 0x623d0d,
    emissiveIntensity: 0.32,
    normalMap: textures.metalBrushedNormal,
    roughness: 0.2,
    metalness: 0.92,
  });

  const rugMat = new THREE.MeshStandardMaterial({
    map: textures.rugWoven,
    normalMap: textures.rugNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.rugRoughness,
    color: 0xd8d1c7,
    roughness: 0.94,
    metalness: 0.0,
  });

  // Architectural Low-Iron Tempered Glass (True PBR Refraction on Desktop GPU, Fast Specular on Balanced/Software)
  const pavilionGlassMat = quality.useTransmission
    ? new THREE.MeshPhysicalMaterial({
        color: 0xedf6fc,
        roughness: 0.035,
        metalness: 0.02,
        transmission: 0.88,
        ior: 1.52,
        thickness: 0.06,
        attenuationDistance: 4.5,
        attenuationColor: new THREE.Color(0xe6f3fa),
        reflectivity: 0.9,
        envMapIntensity: 0.75,
        transparent: false,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xd8eaf6,
        roughness: 0.02,
        metalness: 0.04,
        clearcoat: 0.45,
        clearcoatRoughness: 0.03,
        envMapIntensity: 0.35,
        transparent: true,
        opacity: isSoftwareGl ? 0.07 : 0.055,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

  const curtainGlassMat = quality.useTransmission
    ? new THREE.MeshPhysicalMaterial({
        color: 0xe5f1fa,
        roughness: 0.04,
        metalness: 0.04,
        transmission: 0.85,
        ior: 1.52,
        thickness: 0.08,
        attenuationDistance: 6.0,
        attenuationColor: new THREE.Color(0xddecf8),
        reflectivity: 0.92,
        envMapIntensity: 0.8,
        transparent: false,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xd0e4f2,
        roughness: 0.04,
        metalness: 0.06,
        envMapIntensity: 0.4,
        transparent: true,
        opacity: isSoftwareGl ? 0.095 : 0.075,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

  const potMat = new THREE.MeshStandardMaterial({ color: 0xf0ede6, roughness: 0.68, metalness: 0.04 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x241c15, roughness: 0.94 });
  const palmBarkMat = new THREE.MeshStandardMaterial({
    map: textures.barkColor,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: textures.barkRoughness,
    roughness: 0.86,
  });
  const frondMatA = new THREE.MeshStandardMaterial({
    map: textures.palmFrondAlpha,
    normalMap: textures.palmFrondNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.palmFrondRoughness,
    color: 0xf2faea,
    alphaTest: 0.34,
    roughness: 0.38,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const frondMatB = new THREE.MeshStandardMaterial({
    map: textures.palmFrondAlpha,
    normalMap: textures.palmFrondNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.palmFrondRoughness,
    color: 0xdcf0d4,
    alphaTest: 0.34,
    roughness: 0.42,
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

  const creamFabricMat = new THREE.MeshStandardMaterial({
    color: 0xd8cec0,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: textures.fabricRoughness,
    roughness: 0.84,
  });
  const loungePillowMat = new THREE.MeshStandardMaterial({
    color: 0x9b866d,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.fabricRoughness,
    roughness: 0.86,
  });
  const binderMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.52 });
  const labelMat = new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.48 });
  const cubicleMat = new THREE.MeshStandardMaterial({
    color: 0xd9d3c9,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.82,
  });
  const ceilingSoffitMat = new THREE.MeshStandardMaterial({
    map: textures.ceilingVray,
    normalMap: textures.ceilingNormal,
    normalScale: new THREE.Vector2(0.25, 0.25),
    roughnessMap: textures.ceilingRoughness,
    color: 0xebe3d8,
    roughness: 0.72,
    side: THREE.FrontSide,
  });
  const shelfBackMat = new THREE.MeshStandardMaterial({
    map: textures.shelfBackGlow,
    color: 0xffffff,
    roughness: 0.58,
  });

  // 2. Real-Time Reflective Marble Atrium Floor (Desktop High Tier Only)
  if (quality.useReflector) {
    const mirror = new Reflector(new THREE.PlaneGeometry(54, 52), {
      clipBias: 0.003,
      textureWidth: quality.reflectorResolution,
      textureHeight: quality.reflectorResolution,
      color: 0xcabaa3,
    });
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.set(0, -0.004, 1.5);
    root.add(mirror);
    disposables.push(mirror);
  }

  const marbleFloor = new THREE.Mesh(new THREE.PlaneGeometry(54, 52), marbleFloorMat);
  marbleFloor.rotation.x = -Math.PI / 2;
  marbleFloor.position.set(0, 0.004, 1.5);
  marbleFloor.receiveShadow = useShadows;
  root.add(marbleFloor);

  // Subtle architectural ceiling light reflections down aisles (low opacity so zero washout)
  const streakMat = new THREE.MeshBasicMaterial({
    map: textures.floorLightStreak,
    transparent: true,
    opacity: 0.06,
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
    new THREE.MeshStandardMaterial({
      map: textures.plazaStone,
      normalMap: textures.plazaNormal,
      roughnessMap: textures.plazaRoughness,
      color: 0xc2b9ac,
      roughness: 0.88,
    })
  );
  exteriorFloor.rotation.x = -Math.PI / 2;
  exteriorFloor.position.y = -0.06;
  exteriorFloor.receiveShadow = true;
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
  const gardenLeafA = new THREE.MeshStandardMaterial({
    map: textures.gardenFoliageAlpha,
    color: 0xebfadf,
    alphaTest: 0.36,
    roughness: 0.62,
    side: THREE.DoubleSide,
  });
  const gardenLeafB = new THREE.MeshStandardMaterial({
    map: textures.gardenFoliageAlpha,
    color: 0xd2ecc2,
    alphaTest: 0.36,
    roughness: 0.66,
    side: THREE.DoubleSide,
  });

  // Sunlit outdoor landscaped terrace surrounding rear & side glass curtain walls
  const rearGardenBed = new THREE.Mesh(new THREE.BoxGeometry(58, 0.14, 9.5), gardenLawnMat);
  rearGardenBed.position.set(0, 0.01, -26.8);
  rearGardenBed.receiveShadow = true;
  root.add(rearGardenBed);
  // Keep hedgerow footprint unchanged; photo-scanned foliage is placed within its existing footprint.
  const rearHedge = new THREE.Mesh(new THREE.BoxGeometry(54, 1.35, 1.8), hedgeMat);
  rearHedge.position.set(0, 0.68, -23.6);
  rearHedge.castShadow = true;
  root.add(rearHedge);
  for (let gx = -22; gx <= 22; gx += 5.5) {
    const tree = createExteriorGardenTree(
      4.9 + (Math.abs(gx) % 2) * 0.6,
      palmBarkMat,
      gardenLeafA,
      gardenLeafB,
      animatedFoliage,
      treeGeoCache,
      disposables,
      gx * 0.37,
      usePropShadows
    );
    tree.position.set(gx, 0, -27.2);
    root.add(tree);
  }
  for (const sideX of [-1, 1]) {
    const sideBed = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 48), gardenLawnMat);
    sideBed.position.set(sideX * 29.8, 0.01, 0);
    sideBed.receiveShadow = useShadows;
    root.add(sideBed);
    const sideHedge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 44), hedgeMat);
    sideHedge.position.set(sideX * 27.3, 0.62, 0);
    sideHedge.castShadow = usePropShadows;
    root.add(sideHedge);
    for (let gz = -16; gz <= 18; gz += 8.5) {
      const sTree = createExteriorGardenTree(
        4.6,
        palmBarkMat,
        gardenLeafA,
        gardenLeafB,
        animatedFoliage,
        treeGeoCache,
        disposables,
        gz * 0.41 + sideX,
        usePropShadows
      );
      sTree.position.set(sideX * 30.2, 0, gz);
      root.add(sTree);
    }
  }

  for (const [idx, rx] of [-17.5, 0, 17.5].entries()) {
    const rPalm = createBotanicalPalm(
      2.45,
      potMat,
      soilMat,
      palmBarkMat,
      frondMatA,
      frondMatB,
      animatedFoliage,
      palmGeoCache,
      disposables,
      0.009,
      idx * 1.1,
      usePropShadows
    );
    rPalm.position.set(rx, 0, -19.8);
    root.add(rPalm);
  }

  // Photo-textured garden shrubs, loaded with the same CC0 GLB replacement pipeline.
  // The underlying lawn, perimeter and walkway geometry are preserved.
  for (const sx of [-1, 1]) {
    for (let gz = -17; gz <= 17; gz += 8.5) {
      const shrub = new THREE.Group();
      shrub.userData.freeAssetRole = 'garden-shrub';
      shrub.userData.freeAssetHeight = 1.15;
      shrub.position.set(sx * 27.4, 0.12, gz);
      root.add(shrub);
    }
  }

  // Monumental Backlit Travertine Focal Niche Walls + Stepped LED Plinths at Rear End of Both Corridors
  const travertineNicheMat = new THREE.MeshStandardMaterial({
    map: textures.travertineNiche,
    normalMap: textures.travertineNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: textures.travertineRoughness,
    aoMap: useSecondary ? textures.travertineAo : undefined,
    aoMapIntensity: 0.48,
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.03,
  });
  for (const nicheX of [-7.25, 7.25]) {
    const nicheGroup = new THREE.Group();
    nicheGroup.position.set(nicheX, 0, -20.1);

    const nicheHalo = createAmberWallHalo(4.1, 3.65, textures.amberWallHalo, 0.62);
    nicheHalo.position.set(0, 1.82, 0.04);
    nicheGroup.add(nicheHalo);

    const stoneWall = new THREE.Mesh(new THREE.BoxGeometry(3.45, 3.45, 0.28), travertineNicheMat);
    stoneWall.position.set(0, 1.725, -0.08);
    stoneWall.receiveShadow = useShadows;
    nicheGroup.add(stoneWall);

    for (const side of [-1, 1]) {
      const sidePier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.55, 0.56), woodWalnutMat);
      sidePier.position.set(side * 1.86, 1.775, 0.02);
      sidePier.castShadow = useShadows;
      nicheGroup.add(sidePier);

      const vLed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 3.4, 0.03), warmLedMat);
      vLed.position.set(side * 1.7, 1.72, 0.12);
      nicheGroup.add(vLed);
    }

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.26, 0.56), woodWalnutMat);
    topCap.position.set(0, 3.52, 0.02);
    nicheGroup.add(topCap);
    const topLed = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.03, 0.05), warmLedMat);
    topLed.position.set(0, 3.38, 0.14);
    nicheGroup.add(topLed);

    for (let step = 0; step < 3; step++) {
      const sH = 0.15;
      const sW = 3.38 - step * 0.18;
      const sD = 0.95 - step * 0.22;
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(sW, sH, sD), marbleWallMat);
      stepMesh.position.set(0, 0.075 + step * sH, 0.45 - step * 0.1);
      stepMesh.castShadow = usePropShadows;
      stepMesh.receiveShadow = useShadows;
      nicheGroup.add(stepMesh);

      const stepLed = new THREE.Mesh(new THREE.BoxGeometry(sW - 0.06, 0.024, 0.03), warmLedMat);
      stepLed.position.set(0, 0.02 + step * sH, 0.45 - step * 0.1 + sD / 2 + 0.01);
      nicheGroup.add(stepLed);
    }

    const plinthFloorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 1.6),
      new THREE.MeshBasicMaterial({
        map: textures.floorLightStreak,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    plinthFloorGlow.rotation.x = -Math.PI / 2;
    plinthFloorGlow.position.set(0, 0.015, 1.3);
    nicheGroup.add(plinthFloorGlow);

    for (const side of [-1, 1]) {
      const nPalm = createBotanicalPalm(
        1.75,
        potMat,
        soilMat,
        palmBarkMat,
        frondMatA,
        frondMatB,
        animatedFoliage,
        palmGeoCache,
        disposables,
        0.008,
        side + nicheX,
        usePropShadows
      );
      nPalm.position.set(side * 1.48, 0.0, 1.02);
      nicheGroup.add(nPalm);
    }

    root.add(nicheGroup);
  }

  const towerGlassMat = new THREE.MeshStandardMaterial({
    color: 0x9eb8ce,
    roughness: 0.18,
    metalness: 0.58,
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

  // Monumental full-height travertine marble perimeter columns with recessed bronze plinth collars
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
    pier.castShadow = true;
    pier.receiveShadow = true;
    root.add(pier);

    const plinthCollar = new THREE.Mesh(new THREE.BoxGeometry(1.11, 0.14, 1.11), bronzeFrameMat);
    plinthCollar.position.set(colX, 0.07, colZ);
    root.add(plinthCollar);

    const topCollar = new THREE.Mesh(new THREE.BoxGeometry(1.11, 0.14, 1.11), bronzeFrameMat);
    topCollar.position.set(colX, 13.72, colZ);
    root.add(topCollar);
  }

  // 4. Soaring Steel-Truss Skylight Canopy (y = 13.8..15.2m) & 2-Tier Glass Gallery Balconies
  const skylightRoofGroup = new THREE.Group();
  const trussDarkSteel = new THREE.MeshStandardMaterial({
    color: 0x202731,
    normalMap: textures.metalBrushedNormal,
    roughnessMap: textures.metalBrushedRoughness,
    metalnessMap: useSecondary ? textures.metalBrushedMetalness : undefined,
    roughness: 0.34,
    metalness: 0.78,
  });
  const skylightPaneMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbe4f7,
    roughness: 0.06,
    metalness: 0.1,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const skyPane = new THREE.Mesh(new THREE.PlaneGeometry(51.4, 45.0), skylightPaneMat);
  skyPane.rotation.x = Math.PI / 2;
  skyPane.position.set(0, 15.1, 0.75);
  skylightRoofGroup.add(skyPane);

  for (let tx = -22; tx <= 22; tx += 5.5) {
    const botChord = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 45.0), trussDarkSteel);
    botChord.position.set(tx, 13.85, 0.75);
    skylightRoofGroup.add(botChord);

    const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 45.0), trussDarkSteel);
    topChord.position.set(tx, 14.95, 0.75);
    skylightRoofGroup.add(topChord);

    const ledRib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 44.6), warmLedMat);
    ledRib.position.set(tx, 13.75, 0.75);
    skylightRoofGroup.add(ledRib);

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

  // Architectural Corridor Coffered Ceilings & Recessed Stepped Downlights (Pooled Geometries)
  const downlightBezelMat = new THREE.MeshStandardMaterial({
    color: 0x262629,
    roughness: 0.3,
    metalness: 0.8,
  });
  const downlightDiscMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ea,
    emissive: 0xffd58f,
    emissiveIntensity: 1.75,
    roughness: 0.15,
  });
  const clerestoryBeamMat = new THREE.MeshStandardMaterial({
    color: 0xe6ddd0,
    normalMap: textures.marbleWallNormal,
    roughness: 0.56,
  });
  const dlBezelGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.032, 14);
  const dlBaffleGeo = new THREE.TorusGeometry(0.092, 0.012, 6, 14);
  const dlEmitterGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.034, 12);
  disposables.push(dlBezelGeo, dlBaffleGeo, dlEmitterGeo);

  for (const corridorX of [-7.25, 7.25]) {
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.18, 35.8), ceilingSoffitMat);
    soffit.position.set(corridorX, 5.96, -2.3);
    skylightRoofGroup.add(soffit);

    for (let z = -18.8; z <= 13.5; z += 4.2) {
      for (const tilt of [-0.52, 0.52]) {
        const ledBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.022, 4.3), warmLedMat);
        ledBar.rotation.y = tilt;
        ledBar.position.set(corridorX, 5.86, z);
        skylightRoofGroup.add(ledBar);
      }
    }

    for (let z = -18.5; z <= 14.2; z += 3.4) {
      for (const dx of [-1.05, 0, 1.05]) {
        const bezel = new THREE.Mesh(dlBezelGeo, downlightBezelMat);
        bezel.position.set(corridorX + dx, 5.865, z);
        skylightRoofGroup.add(bezel);
        const baffleRing = new THREE.Mesh(dlBaffleGeo, downlightBezelMat);
        baffleRing.rotation.x = Math.PI / 2;
        baffleRing.position.set(corridorX + dx, 5.848, z);
        skylightRoofGroup.add(baffleRing);
        const emitter = new THREE.Mesh(dlEmitterGeo, downlightDiscMat);
        emitter.position.set(corridorX + dx, 5.86, z);
        skylightRoofGroup.add(emitter);
      }
    }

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

  // 2-Tier Atrium Perimeter Glass Gallery Balconies
  const balconyDeckMat = new THREE.MeshStandardMaterial({
    color: 0xe2d8c9,
    normalMap: textures.marbleWallNormal,
    roughness: 0.38,
  });
  for (const levelY of [4.6, 8.6]) {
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

    for (const [idx, px] of [-17.2, -5.8, 5.8, 17.2].entries()) {
      const bPalm = createBotanicalPalm(
        1.35,
        potMat,
        soilMat,
        palmBarkMat,
        frondMatA,
        frondMatB,
        animatedFoliage,
        palmGeoCache,
        disposables,
        0.008,
        idx + levelY,
        false
      );
      bPalm.position.set(px, levelY + 0.17, -18.85);
      root.add(bPalm);
    }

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
  // The bespoke reception counter is retained: asset substitution must preserve the SNB identity and layout.
  receptionGroup.position.set(0, 0, 21.1);

  const recCore = new THREE.Mesh(
    new THREE.CylinderGeometry(2.12, 2.12, 1.02, 32, 1, false, -Math.PI * 0.44, Math.PI * 0.88),
    woodSlatMat
  );
  recCore.scale.set(1.06, 1.0, 0.56);
  recCore.position.set(0, 0.51, -0.1);
  recCore.castShadow = true;
  recCore.receiveShadow = true;
  receptionGroup.add(recCore);

  const recMarbleFascia = new THREE.Mesh(
    new THREE.CylinderGeometry(2.16, 2.16, 0.76, 32, 1, true, -Math.PI * 0.36, Math.PI * 0.34),
    marbleWallMat
  );
  recMarbleFascia.scale.set(1.06, 1.0, 0.56);
  recMarbleFascia.position.set(0, 0.62, -0.1);
  receptionGroup.add(recMarbleFascia);

  const recTopCap = new THREE.Mesh(
    new THREE.CylinderGeometry(2.22, 2.22, 0.06, 32, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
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

  const recFloorHalo = createWarmAdditiveHalo(5.4, 2.6, textures.glowHalo, 0.12);
  recFloorHalo.rotation.x = -Math.PI / 2;
  recFloorHalo.position.set(0, 0.015, 0.72);
  receptionGroup.add(recFloorHalo);

  const recBackdrop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.02, 0.24), marbleBackWallVrayMat);
  recBackdrop.position.set(0, 0.51, -1.18);
  receptionGroup.add(recBackdrop);
  for (const sx of [-1.42, 1.42]) {
    const rSlat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.02, 0.28), woodSlatMat);
    rSlat.position.set(sx, 0.51, -1.18);
    receptionGroup.add(rSlat);
  }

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

  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0xc8cdd3,
    normalMap: textures.metalBrushedNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: textures.metalBrushedRoughness,
    metalnessMap: useSecondary ? textures.metalBrushedMetalness : undefined,
    roughness: 0.2,
    metalness: 0.9,
  });
  const greenArrowMat = new THREE.MeshStandardMaterial({
    map: textures.turnstileArrow,
    emissive: 0x4ade80,
    emissiveMap: textures.turnstileArrow,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  for (const bank of [
    [-5.5, -4.5, -3.5],
    [4.0, 5.0, 6.0],
  ]) {
    bank.forEach((tx, idx) => {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.98, 1.05), brushedSteelMat);
      gate.position.set(tx, 0.49, 20.85);
      gate.castShadow = useShadows;
      root.add(gate);
      const topStrip = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.036, 1.06), brushedSteelMat);
      topStrip.position.set(tx, 0.995, 20.85);
      root.add(topStrip);

      const rfidPad = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 0.18), blackSteelMat);
      rfidPad.position.set(tx, 1.018, 21.18);
      root.add(rfidPad);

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
    const p = createBotanicalPalm(
      1.75,
      potMat,
      soilMat,
      palmBarkMat,
      frondMatA,
      frondMatB,
      animatedFoliage,
      palmGeoCache,
      disposables,
      0.008,
      px,
      usePropShadows
    );
    p.position.set(px, 0.36, 20.85);
    root.add(p);
  }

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
    lRug.receiveShadow = useShadows;
    lounge.add(lRug);

    const sofa = createLuxuryThreeSeatSofa(creamFabricMat, woodWalnutMat, loungePillowMat);
    sofa.position.set(side * 1.95, 0, 0);
    sofa.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    lounge.add(sofa);

    const visitor = createSeatedLobbyPerson(side === -1 ? 'female_abaya' : 'male_thobe', textures);
    visitor.position.set(side * 1.82, 0, 0.28);
    visitor.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    lounge.add(visitor);

    for (const [az, rotY] of [
      [-1.42, 0],
      [1.42, Math.PI],
    ]) {
      const arm = createArmchair(creamFabricMat, woodWalnutMat, loungePillowMat, propPool, usePropShadows);
      arm.position.set(0, 0, az);
      arm.rotation.y = rotY;
      lounge.add(arm);
    }

    const coffeeTbl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 1.55), woodWalnutMat);
    coffeeTbl.position.set(0.15 * side, 0.4, 0);
    coffeeTbl.castShadow = usePropShadows;
    lounge.add(coffeeTbl);
    const tblBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.36, 1.1), blackSteelMat);
    tblBase.position.set(0.15 * side, 0.18, 0);
    lounge.add(tblBase);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.11, 0.1, 14), potMat);
    bowl.position.set(0.15 * side, 0.47, 0);
    lounge.add(bowl);

    const sideTbl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.56, 16), woodWalnutMat);
    sideTbl.position.set(side * 1.92, 0.28, -1.55);
    lounge.add(sideTbl);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.16, 10), goldAccentMat);
    lampStem.position.set(side * 1.92, 0.64, -1.55);
    lounge.add(lampStem);
    const lampGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 14), lampShadeMat);
    lampGlobe.position.set(side * 1.92, 0.82, -1.55);
    lounge.add(lampGlobe);

    const loungePalm = createBotanicalPalm(
      1.85,
      potMat,
      soilMat,
      palmBarkMat,
      frondMatA,
      frondMatB,
      animatedFoliage,
      palmGeoCache,
      disposables,
      0.008,
      side * 1.7,
      usePropShadows
    );
    loungePalm.position.set(side * 2.3, 0, 1.65);
    lounge.add(loungePalm);

    root.add(lounge);
  }

  // Exterior Paved Plaza Walkway, Sleek Portal Header & Double Frameless Entrance Doors
  const plazaMat = new THREE.MeshStandardMaterial({
    map: textures.plazaStone,
    normalMap: textures.plazaNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: textures.plazaRoughness,
    aoMap: useSecondary ? textures.plazaAo : undefined,
    aoMapIntensity: 0.42,
    color: 0xe6ddd0,
    roughness: 0.72,
    metalness: 0.04,
  });
  const plazaWalkway = new THREE.Mesh(new THREE.BoxGeometry(16, 0.06, 12.5), plazaMat);
  plazaWalkway.position.set(0, -0.025, 29.2);
  plazaWalkway.receiveShadow = useShadows;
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
    portalPier.castShadow = useShadows;
    root.add(portalPier);

    const portalPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.14, 0.71), bronzeFrameMat);
    portalPlinth.position.set(side + Math.sign(side) * 0.25, 0.07, 23.12);
    root.add(portalPlinth);

    for (const bz of [26.2, 29.4]) {
      const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.14), bronzeFrameMat);
      bollard.position.set(side + Math.sign(side) * 0.35, 0.425, bz);
      bollard.castShadow = usePropShadows;
      root.add(bollard);
      const bollardCap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), warmLedMat);
      bollardCap.position.set(side + Math.sign(side) * 0.35, 0.82, bz);
      root.add(bollardCap);
    }

    for (const bz of [25.0, 28.2]) {
      const extPalm = createBotanicalPalm(
        2.25,
        potMat,
        soilMat,
        palmBarkMat,
        frondMatA,
        frondMatB,
        animatedFoliage,
        palmGeoCache,
        disposables,
        0.022,
        bz + side,
        usePropShadows
      );
      extPalm.position.set(side + Math.sign(side) * 1.1, 0.01, bz);
      root.add(extPalm);
    }
  }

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

  const mainLeftDoor = createGlassDoorLeaf(1.55, 3.55, pavilionGlassMat, bronzeFrameMat, -1.25, false);
  mainLeftDoor.position.set(-3.35, 0, 23.0);
  root.add(mainLeftDoor);

  const mainRightDoor = createGlassDoorLeaf(1.55, 3.55, pavilionGlassMat, bronzeFrameMat, 1.25, true);
  mainRightDoor.position.set(3.35, 0, 23.0);
  root.add(mainRightDoor);

  if (quality.useRectAreaLights) {
    RectAreaLightUniformsLib.init();
    for (const cx of [-7.25, 7.25]) {
      for (const lz of [-8.0, 9.0]) {
        const rectLight = new THREE.RectAreaLight(0xffd8a2, 0.42, 2.0, 14.0);
        rectLight.position.set(cx, 5.2, lz);
        rectLight.lookAt(cx, 0, lz);
        root.add(rectLight);
      }
    }
    const entranceRect = new THREE.RectAreaLight(0xffe0b5, 0.5, 6.0, 2.2);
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

        const vAmber = createAmberWallHalo(0.55, seg.height - 0.1, textures.amberWallHalo, 0.42);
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

      if (!isCurtain) {
        const floorLed = new THREE.Mesh(
          new THREE.BoxGeometry(0.022, 0.018, length - 0.08),
          warmLedMat
        );
        floorLed.position.set(0, 0.038, 0);
        wallGroup.add(floorLed);
      }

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

  // Shared cubicle partition geometries (reused across all staff cubicles)
  const cubicleWingGeo = new THREE.BoxGeometry(0.036, 1.16, 0.78);
  const cubicleFrontGeo = new THREE.BoxGeometry(1.56, 0.72, 0.036);
  const cubicleBaseLedGeo = new THREE.BoxGeometry(1.48, 0.022, 0.025);
  disposables.push(cubicleWingGeo, cubicleFrontGeo, cubicleBaseLedGeo);

  // 7. Interior Details per Glass Pavilion
  for (const room of ROOMS) {
    if (room.id === 'atrium') continue;

    const { minX, maxX, minZ, maxZ } = room.bounds;
    const roomW = maxX - minX;
    const roomD = maxZ - minZ;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const interiorH = 3.35;

    for (const [bw, bd, bx, bz] of [
      [roomW + 0.16, 0.24, cx, minZ + 0.04],
      [roomW + 0.16, 0.24, cx, maxZ + 0.02],
      [0.24, roomD + 0.16, minX + 0.02, cz],
      [0.24, roomD + 0.16, maxX - 0.02, cz],
    ]) {
      const canopyBand = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.52, bd), woodWalnutMat);
      canopyBand.position.set(bx, 3.24, bz);
      canopyBand.castShadow = useShadows;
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

    for (const cornerX of [minX + 0.02, maxX - 0.02]) {
      const vCornerLed = new THREE.Mesh(new THREE.BoxGeometry(0.032, 3.32, 0.042), warmLedMat);
      vCornerLed.position.set(cornerX, 1.66, maxZ + 0.048);
      root.add(vCornerLed);
    }

    if (room.managerSplitX !== undefined) {
      const leftW = room.managerSplitX - minX - 0.55;
      const leftCx = (minX + room.managerSplitX) / 2;
      const mgrRug = new THREE.Mesh(new THREE.PlaneGeometry(leftW, roomD - 0.9), rugMat);
      mgrRug.rotation.x = -Math.PI / 2;
      mgrRug.position.set(leftCx, 0.018, cz + 0.05);
      mgrRug.receiveShadow = useShadows;
      root.add(mgrRug);

      const rightW = maxX - room.managerSplitX - 0.7;
      const rightCx = (room.managerSplitX + maxX) / 2;
      const staffRug = new THREE.Mesh(new THREE.PlaneGeometry(rightW, roomD - 1.15), rugMat);
      staffRug.rotation.x = -Math.PI / 2;
      staffRug.position.set(rightCx, 0.018, cz + 0.1);
      staffRug.receiveShadow = useShadows;
      root.add(staffRug);
    } else {
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(roomW - 0.85, roomD - 1.05), rugMat);
      rug.rotation.x = -Math.PI / 2;
      rug.position.set(cx, 0.018, cz + 0.08);
      rug.receiveShadow = useShadows;
      root.add(rug);
    }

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

    const signTex = textures.pavilionSigns[room.id];
    const transomTex = textures.transomSigns[room.id];
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0xffd594,
      emissiveMap: signTex,
      emissiveIntensity: 0.86,
      roughness: 0.85,
      metalness: 0.02,
      envMapIntensity: 0.05,
    });
    const transomMat = new THREE.MeshStandardMaterial({
      map: transomTex,
      emissive: 0xffd594,
      emissiveMap: transomTex,
      emissiveIntensity: 0.9,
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

    for (const trimOffset of [-fullTransomH / 2 - 0.02, fullTransomH / 2 + 0.02]) {
      const goldTrim = new THREE.Mesh(
        new THREE.BoxGeometry(fullTransomW + 0.96, 0.034, 0.07),
        warmLedMat
      );
      goldTrim.position.set(cx, transomY + trimOffset, transomZ);
      root.add(goldTrim);
    }

    for (const side of [-1, 1]) {
      for (let f = 0; f < 4; f++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, fullTransomH, 0.06), goldSlatMat);
        slat.position.set(cx + side * (fullTransomW / 2 + 0.12 + f * 0.1), transomY, transomZ);
        root.add(slat);
      }
    }

    if (['quality', 'cx', 'tech_ai', 'collections'].includes(room.id)) {
      const boardW = room.id === 'collections' ? 4.4 : 4.25;
      const boardH = 0.62;
      const wallSignX = room.managerSplitX !== undefined ? (room.managerSplitX + maxX) / 2 : cx;
      const wallSignY = 2.68;
      const wallSignZ = minZ + 0.17;

      const amberHalo = createAmberWallHalo(boardW + 1.4, boardH + 0.85, textures.amberWallHalo, 0.56);
      amberHalo.position.set(wallSignX, wallSignY, wallSignZ - 0.015);
      root.add(amberHalo);

      const board = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, 0.05), blackSteelMat);
      board.position.set(wallSignX, wallSignY, wallSignZ);
      root.add(board);

      const face = new THREE.Mesh(new THREE.PlaneGeometry(boardW - 0.06, boardH - 0.06), signMat);
      face.position.set(wallSignX, wallSignY, wallSignZ + 0.028);
      root.add(face);
    }

    const sideTransomTex = textures.sideTransomSigns[room.id];
    const sideTransomMat = new THREE.MeshStandardMaterial({
      map: sideTransomTex,
      emissive: 0xffd594,
      emissiveMap: sideTransomTex,
      emissiveIntensity: 0.9,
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
          const binders = createBinderRow(4, binderMat, labelMat, propPool);
          binders.position.set(ti % 2 === 0 ? -shelfW * 0.22 : shelfW * 0.22, sy + 0.02, 0.02);
          shelfGroup.add(binders);

          if (hasTrailingIvy && ti === 2) {
            const ivy = createTrailingIvyCluster(potMat, ivyMat, propPool);
            ivy.position.set(shelfW * 0.24, sy + 0.02, 0.04);
            shelfGroup.add(ivy);
          } else {
            const trophy = createGoldTrophy(goldAccentMat, blackSteelMat, propPool);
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

      const amberHalo = createAmberWallHalo(size * 1.95, size * 1.95, textures.amberWallHalo, 0.52);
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
          const binders = createBinderRow(4, binderMat, labelMat, propPool);
          binders.position.set(sx - 0.18, 1.92, minZ + 0.26);
          root.add(binders);
          const miniP = createBotanicalPalm(
            0.42,
            potMat,
            soilMat,
            palmBarkMat,
            frondMatA,
            frondMatB,
            animatedFoliage,
            palmGeoCache,
            disposables,
            0.004,
            sx,
            false
          );
          miniP.position.set(sx + 0.34, 1.92, minZ + 0.26);
          root.add(miniP);
        } else {
          const trophy = createGoldTrophy(goldAccentMat, blackSteelMat, propPool);
          trophy.position.set(sx - 0.3, 1.92, minZ + 0.26);
          root.add(trophy);
          const miniP = createBotanicalPalm(
            0.42,
            potMat,
            soilMat,
            palmBarkMat,
            frondMatA,
            frondMatB,
            animatedFoliage,
            palmGeoCache,
            disposables,
            0.004,
            sx,
            false
          );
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

      const binders = createBinderRow(4, binderMat, labelMat, propPool);
      binders.position.set(shelfMidX + shelfW * 0.28, 1.94, minZ + 0.26);
      root.add(binders);
      const trophy = createGoldTrophy(goldAccentMat, blackSteelMat, propPool);
      trophy.position.set(shelfMidX, 1.94, minZ + 0.26);
      root.add(trophy);
      const miniPlant = createBotanicalPalm(
        0.46,
        potMat,
        soilMat,
        palmBarkMat,
        frondMatA,
        frondMatB,
        animatedFoliage,
        palmGeoCache,
        disposables,
        0.004,
        shelfMidX,
        false
      );
      miniPlant.position.set(shelfMidX - shelfW * 0.28, 1.94, minZ + 0.26);
      root.add(miniPlant);
    }

    if (room.id === 'ceo' || room.id === 'planning' || room.id === 'analytics' || room.id === 'legal' || room.id === 'cx') {
      const pendX = room.id === 'ceo' ? cx : mgrCx;
      const pendZ = cz - 0.45;
      if (room.id === 'legal' || room.id === 'cx') {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.018, 8, 24), warmLedMat);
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
      credenza.castShadow = usePropShadows;
      root.add(credenza);
      for (let ti = -1; ti <= 1; ti++) {
        const trophy = createGoldTrophy(goldAccentMat, blackSteelMat, propPool);
        trophy.position.set(maxX - 0.42, 0.82, cz - 0.4 + ti * 0.65);
        root.add(trophy);
      }
      for (const az of [cz - 0.9, cz + 0.5]) {
        const arm = createArmchair(creamFabricMat, woodWalnutMat, loungePillowMat, propPool, usePropShadows);
        arm.position.set(minX + 1.05, 0, az);
        arm.rotation.y = Math.PI / 2.6;
        root.add(arm);
      }
      const coffeeTbl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 18), marbleWallMat);
      coffeeTbl.position.set(minX + 1.85, 0.42, cz - 0.2);
      root.add(coffeeTbl);
      const tblPed = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.4, 14), bronzeFrameMat);
      tblPed.position.set(minX + 1.85, 0.2, cz - 0.2);
      root.add(tblPed);
    }

    if (room.id === 'collections') {
      const credenza = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.78, 0.5), woodWalnutMat);
      credenza.position.set(cx - 1.15, 0.39, minZ + 0.44);
      credenza.castShadow = usePropShadows;
      root.add(credenza);
      const binders = createBinderRow(6, binderMat, labelMat, propPool);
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

    if (room.hasPrivacyCubicles) {
      const staffDesks = DESKS.filter((d) => d.departmentId === room.id && !d.isExecutiveDesk);
      for (const sd of staffDesks) {
        for (const sx of [-0.78, 0.78]) {
          const wing = new THREE.Mesh(cubicleWingGeo, cubicleMat);
          wing.position.set(sd.x + sx, 0.58, sd.z - 0.04);
          root.add(wing);
        }
        if (room.id !== 'collections') {
          const frontPanel = new THREE.Mesh(cubicleFrontGeo, cubicleMat);
          frontPanel.position.set(sd.x, 0.38, sd.z + 0.37);
          root.add(frontPanel);

          const baseLed = new THREE.Mesh(cubicleBaseLedGeo, warmLedMat);
          baseLed.position.set(sd.x, 0.035, sd.z + 0.395);
          root.add(baseLed);
        }
      }
    }

    for (const [idx, [px, pz, ph]] of ([
      [minX + 0.46, maxZ - 0.48, 1.85],
      [maxX - 0.46, maxZ - 0.48, 1.72],
      [minX + 0.48, minZ + 0.68, 1.55],
      [maxX - 0.48, minZ + 0.68, 1.55],
    ] as const).entries()) {
      const palm = createBotanicalPalm(
        ph,
        potMat,
        soilMat,
        palmBarkMat,
        frondMatA,
        frondMatB,
        animatedFoliage,
        palmGeoCache,
        disposables,
        0.008,
        idx + cx + cz,
        usePropShadows
      );
      palm.position.set(px, 0, pz);
      root.add(palm);
    }
  }

  const updateAnimations = (elapsedSec: number) => {
    for (let i = 0; i < animatedFoliage.length; i++) {
      const node = animatedFoliage[i];
      const t = elapsedSec * node.speed + node.phase;
      node.group.rotation.z = node.baseRotZ + Math.sin(t) * node.amplitude;
      node.group.rotation.x = node.baseRotX + Math.cos(t * 0.78) * node.amplitude * 0.65;
    }
  };

  return {
    root,
    skylightRoofGroup,
    updateAnimations,
    dispose: () => {
      const seenGeos = new Set<THREE.BufferGeometry>();
      const seenMats = new Set<THREE.Material>();
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
          seenGeos.add(mesh.geometry);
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
