import * as THREE from 'three';
import { DESKS } from '../architecture/floorplan';
import type { DeskPlacement } from '../architecture/floorplan';
import { EmployeeSpec, EMPLOYEES } from '../data/organization';
import { detectQualityProfile, type QualityProfile } from './environment';
import { TextureLibrary } from './textures';

type Employee = EmployeeSpec;

export interface EmployeeActor {
  employee: Employee;
  desk: DeskPlacement;
  group: THREE.Group;
  headWorldPos: THREE.Vector3;
  deskWorldPos: THREE.Vector3;
  approachCameraPos: THREE.Vector3;
  approachLookAt: THREE.Vector3;
  headPivot: THREE.Group;
  blinkMesh: THREE.Mesh;
  torsoMesh: THREE.Mesh;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  phase: number;
  baseDeskYaw: number;
}

export interface CorridorWalker {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  path: Array<{ x: number; z: number }>;
  cumLengths: number[];
  totalLength: number;
  speed: number;
  phaseOffset: number;
  currentYaw: number;
}

export interface EmployeesBuildResult {
  root: THREE.Group;
  actors: EmployeeActor[];
  walkers: CorridorWalker[];
  hitProxies: THREE.Mesh[];
  updateAnimations: (elapsedSec: number, cameraPos?: THREE.Vector3) => void;
  dispose: () => void;
}

// Pre-allocated temp scalars/vectors (zero-GC animation tick)
const _toCamX = { v: 0 };
const _toCamZ = { v: 0 };

function createNameplateTexture(
  title: string,
  textureDetailScale = 1
): THREE.CanvasTexture {
  const scale = textureDetailScale < 0.75 ? 0.5 : 1;
  const c = document.createElement('canvas');
  c.width = Math.round(512 * scale);
  c.height = Math.round(144 * scale);
  const ctx = c.getContext('2d')!;
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }

  ctx.clearRect(0, 0, 512, 144);

  const grad = ctx.createLinearGradient(0, 0, 512, 144);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.30)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 144);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 136);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';

  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#ffffff';

  let fontSize = 32;
  ctx.font = `700 ${fontSize}px "Cairo", "Segoe UI", Tahoma, sans-serif`;
  while (fontSize > 20 && ctx.measureText(title).width > 456) {
    fontSize -= 2;
    ctx.font = `700 ${fontSize}px "Cairo", "Segoe UI", Tahoma, sans-serif`;
  }
  ctx.fillText(title, 256, 72);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = textureDetailScale < 0.75 ? 4 : 8;
  return tex;
}

function createRoundedDesktopGeometry(w: number, d: number, r: number, thickness: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r);
  s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r);
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

interface EmployeeGeoPool {
  // Chair
  chairHubGeo: THREE.CylinderGeometry;
  chairSpokeGeo: THREE.BoxGeometry;
  chairWheelGeo: THREE.CylinderGeometry;
  chairStemGeo: THREE.CylinderGeometry;
  chairSeatGeo: THREE.BoxGeometry;
  chairBackExecGeo: THREE.BoxGeometry;
  chairBackStaffGeo: THREE.BoxGeometry;
  chairRibGeo: THREE.BoxGeometry;
  chairHeadrestGeo: THREE.BoxGeometry;
  chairArmPostGeo: THREE.BoxGeometry;
  chairArmPadGeo: THREE.BoxGeometry;
  // Seated human
  pelvisGeo: THREE.SphereGeometry;
  thighGeo: THREE.CapsuleGeometry;
  torsoLatheGeo: THREE.LatheGeometry;
  placketGeo: THREE.BoxGeometry;
  collarGeo: THREE.TorusGeometry;
  neckGeo: THREE.CylinderGeometry;
  headGeo: THREE.SphereGeometry;
  noseGeo: THREE.BoxGeometry;
  blinkGeo: THREE.CylinderGeometry;
  earGeo: THREE.SphereGeometry;
  shemaghHoodGeo: THREE.SphereGeometry;
  iqalGeo: THREE.TorusGeometry;
  shemaghDrapeGeos: THREE.TubeGeometry[];
  hijabCrownGeo: THREE.SphereGeometry;
  hijabNeckGeo: THREE.TorusGeometry;
  hijabShawlGeo: THREE.ConeGeometry;
  armLeftGeo: THREE.TubeGeometry;
  armRightGeo: THREE.TubeGeometry;
  handGeo: THREE.SphereGeometry;
  // Corridor walkers
  walkerShadowGeo: THREE.CircleGeometry;
  walkerAnkleGeo: THREE.CylinderGeometry;
  walkerShoeGeo: THREE.BoxGeometry;
  walkerRobeGeo: THREE.LatheGeometry;
  walkerTorsoGeo: THREE.LatheGeometry;
  walkerCollarGeo: THREE.TorusGeometry;
  walkerNeckGeo: THREE.CylinderGeometry;
  walkerHeadGeo: THREE.SphereGeometry;
  walkerShemaghHoodGeo: THREE.SphereGeometry;
  walkerIqalGeo: THREE.TorusGeometry;
  walkerDrapeGeos: THREE.TubeGeometry[];
  walkerHijabCrownGeo: THREE.SphereGeometry;
  walkerHijabNeckGeo: THREE.TorusGeometry;
  walkerArmGeo: THREE.CapsuleGeometry;
  walkerHandGeo: THREE.SphereGeometry;
  // Desks & props
  roundedExecTopGeo: THREE.ExtrudeGeometry;
  collExecTopGeo: THREE.BoxGeometry;
  collFrontModGeo: THREE.BoxGeometry;
  collSideRetGeo: THREE.BoxGeometry;
  execCoreApronGeo: THREE.BoxGeometry;
  execMarbleInlayGeo: THREE.BoxGeometry;
  execDiagGeo: THREE.BoxGeometry;
  execFluteGeo: THREE.BoxGeometry;
  execPlinthLedGeo: THREE.BoxGeometry;
  execTopLipLedGeo: THREE.BoxGeometry;
  execFloorGlowGeo: THREE.PlaneGeometry;
  execBlotterGeo: THREE.BoxGeometry;
  monFootGeo: THREE.BoxGeometry;
  monStandGeo: THREE.BoxGeometry;
  execMonBodyGeo: THREE.BoxGeometry;
  execMonScreenGeo: THREE.PlaneGeometry;
  execPlantPotGeo: THREE.CylinderGeometry;
  orchidPotGeo: THREE.CylinderGeometry;
  orchidStemGeo: THREE.CylinderGeometry;
  orchidBloomGeo: THREE.SphereGeometry;
  staffDeskTopGeo: THREE.BoxGeometry;
  staffPedestalGeo: THREE.BoxGeometry;
  staffSeamGeo: THREE.BoxGeometry;
  staffLegGeo: THREE.BoxGeometry;
  staffBlotterGeo: THREE.BoxGeometry;
  staffBinGeo: THREE.CylinderGeometry;
  staffMonBodyGeo: THREE.BoxGeometry;
  staffMonScreenGeo: THREE.PlaneGeometry;
  staffMiniPotGeo: THREE.CylinderGeometry;
  kbGeo: THREE.BoxGeometry;
  mouseGeo: THREE.BoxGeometry;
  penCupGeo: THREE.CylinderGeometry;
  penGeo: THREE.CylinderGeometry;
  folderGeo: THREE.BoxGeometry;
  pagesGeo: THREE.BoxGeometry;
  waterGlassGeo: THREE.CylinderGeometry;
  npBodyGeo: THREE.BoxGeometry;
  npFaceGeo: THREE.PlaneGeometry;
  hitProxyGeo: THREE.BoxGeometry;
  miniLeafGeo: THREE.PlaneGeometry;
  shadowCircleGeo: THREE.CircleGeometry;
}

function createEmployeeGeoPool(disposables: Array<{ dispose: () => void }>): EmployeeGeoPool {
  const torsoPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.132, 0),
    new THREE.Vector2(0.138, 0.16),
    new THREE.Vector2(0.164, 0.34),
    new THREE.Vector2(0.156, 0.44),
    new THREE.Vector2(0.058, 0.48),
    new THREE.Vector2(0, 0.48),
  ];
  const torsoLatheGeo = new THREE.LatheGeometry(torsoPts, 16);
  torsoLatheGeo.scale(1.16, 1.0, 0.68);

  const walkerRobeGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.21, 0.12),
      new THREE.Vector2(0.175, 0.45),
      new THREE.Vector2(0.145, 0.88),
    ],
    14
  );
  walkerRobeGeo.scale(1.06, 1.0, 0.98);

  const walkerTorsoGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.128, 0),
      new THREE.Vector2(0.136, 0.16),
      new THREE.Vector2(0.16, 0.34),
      new THREE.Vector2(0.152, 0.44),
      new THREE.Vector2(0.056, 0.48),
      new THREE.Vector2(0, 0.48),
    ],
    14
  );
  walkerTorsoGeo.scale(1.14, 1.0, 0.68);

  const makeArmGeo = (side: -1 | 1) =>
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.032, -0.14, 0.075),
        new THREE.Vector3(side * 0.015, -0.195, 0.23),
        new THREE.Vector3(-side * 0.028, -0.195, 0.34),
      ]),
      10,
      0.036,
      8,
      false
    );

  const shemaghDrapeGeos = [-0.068, 0, 0.068].map(
    (sx) =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.9, 0.025, -0.028),
          new THREE.Vector3(sx * 1.15, -0.065, -0.055),
          new THREE.Vector3(sx * 1.32, -0.18, -0.032),
        ]),
        6,
        0.036,
        6,
        false
      )
  );

  const walkerDrapeGeos = [-0.062, 0, 0.062].map(
    (sx) =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.9, 0.02, -0.028),
          new THREE.Vector3(sx * 1.12, -0.065, -0.056),
          new THREE.Vector3(sx * 1.25, -0.18, -0.036),
        ]),
        6,
        0.034,
        6,
        false
      )
  );

  const miniLeafGeo = new THREE.PlaneGeometry(0.14, 0.18);
  miniLeafGeo.translate(0, 0.09, 0);

  const pool: EmployeeGeoPool = {
    chairHubGeo: new THREE.CylinderGeometry(0.036, 0.048, 0.055, 10),
    chairSpokeGeo: new THREE.BoxGeometry(0.032, 0.024, 0.26),
    chairWheelGeo: new THREE.CylinderGeometry(0.022, 0.022, 0.012, 8),
    chairStemGeo: new THREE.CylinderGeometry(0.024, 0.026, 0.34, 10),
    chairSeatGeo: new THREE.BoxGeometry(0.52, 0.075, 0.48),
    chairBackExecGeo: new THREE.BoxGeometry(0.48, 0.68, 0.068),
    chairBackStaffGeo: new THREE.BoxGeometry(0.48, 0.52, 0.068),
    chairRibGeo: new THREE.BoxGeometry(0.4, 0.11, 0.032),
    chairHeadrestGeo: new THREE.BoxGeometry(0.3, 0.13, 0.075),
    chairArmPostGeo: new THREE.BoxGeometry(0.028, 0.18, 0.036),
    chairArmPadGeo: new THREE.BoxGeometry(0.055, 0.026, 0.22),

    pelvisGeo: new THREE.SphereGeometry(0.175, 12, 10),
    thighGeo: new THREE.CapsuleGeometry(0.062, 0.22, 4, 8),
    torsoLatheGeo,
    placketGeo: new THREE.BoxGeometry(0.026, 0.26, 0.016),
    collarGeo: new THREE.TorusGeometry(0.052, 0.013, 8, 16),
    neckGeo: new THREE.CylinderGeometry(0.04, 0.048, 0.092, 10),
    headGeo: new THREE.SphereGeometry(0.082, 20, 16),
    noseGeo: new THREE.BoxGeometry(0.012, 0.028, 0.014),
    blinkGeo: new THREE.CylinderGeometry(0.074, 0.074, 0.018, 12, 1, true, -0.58, 1.16),
    earGeo: new THREE.SphereGeometry(0.015, 6, 6),
    shemaghHoodGeo: new THREE.SphereGeometry(0.09, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    iqalGeo: new THREE.TorusGeometry(0.082, 0.011, 8, 20),
    shemaghDrapeGeos,
    hijabCrownGeo: new THREE.SphereGeometry(0.091, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.7),
    hijabNeckGeo: new THREE.TorusGeometry(0.068, 0.022, 8, 16),
    hijabShawlGeo: new THREE.ConeGeometry(0.125, 0.21, 12),
    armLeftGeo: makeArmGeo(-1),
    armRightGeo: makeArmGeo(1),
    handGeo: new THREE.SphereGeometry(0.025, 8, 6),

    walkerShadowGeo: new THREE.CircleGeometry(0.32, 12),
    walkerAnkleGeo: new THREE.CylinderGeometry(0.036, 0.036, 0.18, 6),
    walkerShoeGeo: new THREE.BoxGeometry(0.082, 0.058, 0.19),
    walkerRobeGeo,
    walkerTorsoGeo,
    walkerCollarGeo: new THREE.TorusGeometry(0.052, 0.013, 6, 14),
    walkerNeckGeo: new THREE.CylinderGeometry(0.038, 0.046, 0.09, 10),
    walkerHeadGeo: new THREE.SphereGeometry(0.08, 18, 14),
    walkerShemaghHoodGeo: new THREE.SphereGeometry(0.088, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    walkerIqalGeo: new THREE.TorusGeometry(0.08, 0.011, 6, 16),
    walkerDrapeGeos,
    walkerHijabCrownGeo: new THREE.SphereGeometry(0.089, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.7),
    walkerHijabNeckGeo: new THREE.TorusGeometry(0.066, 0.02, 6, 14),
    walkerArmGeo: new THREE.CapsuleGeometry(0.036, 0.42, 4, 8),
    walkerHandGeo: new THREE.SphereGeometry(0.025, 6, 6),

    roundedExecTopGeo: createRoundedDesktopGeometry(2.08, 0.96, 0.12, 0.055),
    collExecTopGeo: new THREE.BoxGeometry(1.92, 0.06, 0.9),
    collFrontModGeo: new THREE.BoxGeometry(1.78, 0.66, 0.08),
    collSideRetGeo: new THREE.BoxGeometry(0.55, 0.72, 1.15),
    execCoreApronGeo: new THREE.BoxGeometry(1.88, 0.64, 0.68),
    execMarbleInlayGeo: new THREE.BoxGeometry(1.06, 0.56, 0.055),
    execDiagGeo: new THREE.BoxGeometry(0.038, 0.64, 0.06),
    execFluteGeo: new THREE.BoxGeometry(0.048, 0.56, 0.05),
    execPlinthLedGeo: new THREE.BoxGeometry(1.88, 0.042, 0.042),
    execTopLipLedGeo: new THREE.BoxGeometry(1.94, 0.022, 0.04),
    execFloorGlowGeo: new THREE.PlaneGeometry(2.35, 1.1),
    execBlotterGeo: new THREE.BoxGeometry(0.76, 0.01, 0.36),
    monFootGeo: new THREE.BoxGeometry(0.16, 0.01, 0.12),
    monStandGeo: new THREE.BoxGeometry(0.04, 0.12, 0.036),
    execMonBodyGeo: new THREE.BoxGeometry(0.46, 0.27, 0.022),
    execMonScreenGeo: new THREE.PlaneGeometry(0.43, 0.24),
    execPlantPotGeo: new THREE.CylinderGeometry(0.056, 0.042, 0.085, 10),
    orchidPotGeo: new THREE.CylinderGeometry(0.072, 0.058, 0.078, 10),
    orchidStemGeo: new THREE.CylinderGeometry(0.007, 0.009, 0.32, 6),
    orchidBloomGeo: new THREE.SphereGeometry(0.026, 8, 8),
    staffDeskTopGeo: new THREE.BoxGeometry(1.48, 0.045, 0.72),
    staffPedestalGeo: new THREE.BoxGeometry(0.38, 0.69, 0.62),
    staffSeamGeo: new THREE.BoxGeometry(0.35, 0.012, 0.01),
    staffLegGeo: new THREE.BoxGeometry(0.055, 0.71, 0.62),
    staffBlotterGeo: new THREE.BoxGeometry(0.66, 0.008, 0.32),
    staffBinGeo: new THREE.CylinderGeometry(0.11, 0.088, 0.28, 10),
    staffMonBodyGeo: new THREE.BoxGeometry(0.52, 0.29, 0.022),
    staffMonScreenGeo: new THREE.PlaneGeometry(0.48, 0.26),
    staffMiniPotGeo: new THREE.CylinderGeometry(0.042, 0.032, 0.07, 8),
    kbGeo: new THREE.BoxGeometry(0.36, 0.015, 0.13),
    mouseGeo: new THREE.BoxGeometry(0.055, 0.018, 0.088),
    penCupGeo: new THREE.CylinderGeometry(0.034, 0.03, 0.095, 8),
    penGeo: new THREE.CylinderGeometry(0.004, 0.004, 0.125, 6),
    folderGeo: new THREE.BoxGeometry(0.24, 0.016, 0.31),
    pagesGeo: new THREE.BoxGeometry(0.21, 0.008, 0.28),
    waterGlassGeo: new THREE.CylinderGeometry(0.032, 0.027, 0.095, 10),
    npBodyGeo: new THREE.BoxGeometry(0.46, 0.13, 0.045),
    npFaceGeo: new THREE.PlaneGeometry(0.44, 0.115),
    hitProxyGeo: new THREE.BoxGeometry(0.95, 1.5, 0.95),
    miniLeafGeo,
    shadowCircleGeo: new THREE.CircleGeometry(0.75, 14),
  };

  for (const val of Object.values(pool)) {
    if (Array.isArray(val)) {
      disposables.push(...val);
    } else {
      disposables.push(val);
    }
  }
  return pool;
}

function buildSculptedChair(
  isExecutive: boolean,
  leatherMat: THREE.Material,
  meshFabricMat: THREE.Material,
  chromeMat: THREE.Material,
  pool: EmployeeGeoPool,
  castDetailShadows: boolean
): THREE.Group {
  const chair = new THREE.Group();
  chair.userData.freeAssetRole = 'office-chair';
  chair.userData.freeAssetHeight = isExecutive ? 1.28 : 1.06;

  const hub = new THREE.Mesh(pool.chairHubGeo, chromeMat);
  hub.position.y = 0.055;
  chair.add(hub);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(pool.chairSpokeGeo, chromeMat);
    spoke.position.set(Math.sin(a) * 0.13, 0.048, Math.cos(a) * 0.13);
    spoke.rotation.y = a;
    chair.add(spoke);

    // Dual-wheel caster assembly
    for (const wOff of [-0.013, 0.013]) {
      const wheel = new THREE.Mesh(pool.chairWheelGeo, meshFabricMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(
        Math.sin(a) * 0.25 + Math.cos(a) * wOff,
        0.022,
        Math.cos(a) * 0.25 - Math.sin(a) * wOff
      );
      chair.add(wheel);
    }
  }

  const stem = new THREE.Mesh(pool.chairStemGeo, chromeMat);
  stem.position.y = 0.23;
  chair.add(stem);

  const seatMat = isExecutive ? leatherMat : meshFabricMat;
  const seat = new THREE.Mesh(pool.chairSeatGeo, seatMat);
  seat.position.set(0, 0.42, 0);
  seat.castShadow = castDetailShadows;
  seat.receiveShadow = castDetailShadows;
  chair.add(seat);

  const backH = isExecutive ? 0.68 : 0.52;
  const back = new THREE.Mesh(
    isExecutive ? pool.chairBackExecGeo : pool.chairBackStaffGeo,
    seatMat
  );
  back.position.set(0, 0.42 + backH / 2 + 0.02, -0.21);
  back.rotation.x = -0.07;
  back.castShadow = castDetailShadows;
  chair.add(back);

  if (isExecutive) {
    for (let rib = 0; rib < 4; rib++) {
      const cushion = new THREE.Mesh(pool.chairRibGeo, leatherMat);
      cushion.position.set(0, 0.54 + rib * 0.14, -0.17);
      cushion.rotation.x = -0.07;
      chair.add(cushion);
    }
    const headrest = new THREE.Mesh(pool.chairHeadrestGeo, leatherMat);
    headrest.position.set(0, 1.19, -0.24);
    chair.add(headrest);
  }

  for (const sx of [-0.26, 0.26]) {
    const post = new THREE.Mesh(pool.chairArmPostGeo, chromeMat);
    post.position.set(sx, 0.5, -0.02);
    chair.add(post);
    const pad = new THREE.Mesh(pool.chairArmPadGeo, seatMat);
    pad.position.set(sx, 0.6, 0.01);
    chair.add(pad);
  }

  return chair;
}

interface HumanMaterialPack {
  skinMat: THREE.Material;
  eyelidMat: THREE.Material;
  faceMaleBeardMat: THREE.Material;
  faceMaleCleanMat: THREE.Material;
  faceFemaleMat: THREE.Material;
  shemaghMat: THREE.Material;
  iqalMat: THREE.Material;
  thobeMat: THREE.Material;
  thobeExecMat: THREE.Material;
  thobeTrimGoldMat: THREE.Material;
  abayaDarkMat: THREE.Material;
  abayaSlateMat: THREE.Material;
  trouserMat: THREE.Material;
}

// Sculpted Adult Human Rig — Authentic Saudi Executive/Staff Dress Code:
// All Male characters -> White/Ivory Thobe + Red-and-White Shemagh + Braided Black Iqal
// All Female characters -> Formal Tailored Abaya + Draped Hijab/Shayla
function buildRealisticHumanFigure(
  emp: Employee,
  mats: HumanMaterialPack,
  pool: EmployeeGeoPool,
  castMajorShadows: boolean,
  castDetailShadows: boolean
): {
  group: THREE.Group;
  headPivot: THREE.Group;
  blinkMesh: THREE.Mesh;
  torsoMesh: THREE.Mesh;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
} {
  const root = new THREE.Group();
  const isFemale = emp.gender === 'female';
  const isExec = emp.isManager;

  const upperMat = isFemale
    ? emp.zoneId === 'cx' || emp.zoneId === 'planning' || emp.zoneId === 'tech_ai'
      ? mats.abayaSlateMat
      : mats.abayaDarkMat
    : isExec
    ? mats.thobeExecMat
    : mats.thobeMat;

  const lowerMat = isFemale ? upperMat : mats.thobeMat;

  const pelvis = new THREE.Mesh(pool.pelvisGeo, lowerMat);
  pelvis.scale.set(1.06, 0.52, 0.92);
  pelvis.position.set(0, 0.47, 0.02);
  root.add(pelvis);

  for (const sx of [-0.092, 0.092]) {
    const thigh = new THREE.Mesh(pool.thighGeo, lowerMat);
    thigh.rotation.x = Math.PI / 2;
    thigh.position.set(sx, 0.47, 0.16);
    root.add(thigh);
  }

  const torsoMesh = new THREE.Mesh(pool.torsoLatheGeo, upperMat);
  torsoMesh.position.set(0, 0.47, -0.02);
  torsoMesh.castShadow = castMajorShadows;
  root.add(torsoMesh);

  if (isExec) {
    const placket = new THREE.Mesh(pool.placketGeo, mats.thobeTrimGoldMat);
    placket.position.set(0, 0.78, 0.088);
    root.add(placket);
  }

  const collar = new THREE.Mesh(pool.collarGeo, upperMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.942, 0.004);
  root.add(collar);

  const neck = new THREE.Mesh(pool.neckGeo, mats.skinMat);
  neck.position.set(0, 0.985, 0.0);
  root.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.1, 0.012);
  root.add(headPivot);

  const faceMat = isFemale
    ? mats.faceFemaleMat
    : isExec || emp.attire === 'thobe_shemagh'
    ? mats.faceMaleBeardMat
    : mats.faceMaleCleanMat;

  const head = new THREE.Mesh(pool.headGeo, faceMat);
  head.rotation.y = -Math.PI / 2;
  head.scale.set(0.92, 1.09, 0.85);
  head.castShadow = castDetailShadows;
  headPivot.add(head);

  const nose = new THREE.Mesh(pool.noseGeo, mats.skinMat);
  nose.position.set(0, -0.004, 0.072);
  nose.rotation.x = -0.18;
  headPivot.add(nose);

  const blinkMesh = new THREE.Mesh(pool.blinkGeo, mats.eyelidMat);
  blinkMesh.position.set(0, 0.008, 0.002);
  blinkMesh.scale.set(1, 0.05, 0.95);
  blinkMesh.visible = false;
  headPivot.add(blinkMesh);

  for (const ex of [-0.072, 0.072]) {
    const ear = new THREE.Mesh(pool.earGeo, mats.skinMat);
    ear.scale.set(0.45, 1.25, 0.75);
    ear.position.set(ex, -0.004, -0.005);
    headPivot.add(ear);
  }

  if (!isFemale) {
    const hood = new THREE.Mesh(pool.shemaghHoodGeo, mats.shemaghMat);
    hood.scale.set(0.95, 1.04, 1.04);
    hood.rotation.x = -0.08;
    hood.position.set(0, 0.014, -0.006);
    headPivot.add(hood);

    const iqal = new THREE.Mesh(pool.iqalGeo, mats.iqalMat);
    iqal.rotation.x = Math.PI / 2 + 0.08;
    iqal.position.set(0, 0.056, 0.004);
    headPivot.add(iqal);

    for (const drapeGeo of pool.shemaghDrapeGeos) {
      headPivot.add(new THREE.Mesh(drapeGeo, mats.shemaghMat));
    }
  } else {
    const crown = new THREE.Mesh(pool.hijabCrownGeo, upperMat);
    crown.scale.set(0.94, 1.08, 1.04);
    crown.rotation.x = -0.16;
    crown.position.set(0, 0.008, -0.012);
    headPivot.add(crown);

    const neckWrap = new THREE.Mesh(pool.hijabNeckGeo, upperMat);
    neckWrap.rotation.x = Math.PI / 2 + 0.14;
    neckWrap.position.set(0, -0.08, -0.004);
    headPivot.add(neckWrap);

    const shawl = new THREE.Mesh(pool.hijabShawlGeo, upperMat);
    shawl.position.set(0, -0.155, -0.02);
    headPivot.add(shawl);
  }

  const buildCurvedArm = (side: -1 | 1): THREE.Group => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.18, 0.89, -0.01);

    const sleeve = new THREE.Mesh(side === -1 ? pool.armLeftGeo : pool.armRightGeo, upperMat);
    sleeve.castShadow = castDetailShadows;
    armGroup.add(sleeve);

    const hand = new THREE.Mesh(pool.handGeo, mats.skinMat);
    hand.scale.set(0.85, 0.65, 1.25);
    hand.position.set(-side * 0.028, -0.195, 0.355);
    armGroup.add(hand);

    return armGroup;
  };

  const rightArm = buildCurvedArm(1);
  const leftArm = buildCurvedArm(-1);
  root.add(rightArm, leftArm);

  return { group: root, headPivot, blinkMesh, torsoMesh, rightArm, leftArm };
}

interface WalkerAppearance {
  gender: 'male' | 'female';
  isExecStyle?: boolean;
  speed: number;
  phaseOffset: number;
  path: Array<{ x: number; z: number }>;
}

function buildStandingWalkerFigure(
  spec: WalkerAppearance,
  mats: HumanMaterialPack,
  contactShadowMat: THREE.Material,
  pool: EmployeeGeoPool,
  castWalkerShadows: boolean
): Omit<CorridorWalker, 'path' | 'cumLengths' | 'totalLength' | 'speed' | 'phaseOffset' | 'currentYaw'> {
  const walkerRoot = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.userData.freeAssetRole = spec.gender === 'female' ? 'corridor-woman' : 'corridor-man';
  bodyGroup.userData.freeAssetHeight = spec.gender === 'female' ? 1.74 : 1.79;
  walkerRoot.add(bodyGroup);

  const shadowDisc = new THREE.Mesh(pool.walkerShadowGeo, contactShadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  walkerRoot.add(shadowDisc);

  const isFemale = spec.gender === 'female';
  const upperMat = isFemale
    ? spec.isExecStyle
      ? mats.abayaSlateMat
      : mats.abayaDarkMat
    : mats.thobeMat;

  const buildLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.085, 0.88, 0);

    const ankle = new THREE.Mesh(pool.walkerAnkleGeo, mats.trouserMat);
    ankle.position.y = -0.74;
    legPivot.add(ankle);

    const shoe = new THREE.Mesh(pool.walkerShoeGeo, mats.iqalMat);
    shoe.position.set(0, -0.84, 0.045);
    legPivot.add(shoe);

    return legPivot;
  };

  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  const robe = new THREE.Mesh(pool.walkerRobeGeo, upperMat);
  robe.castShadow = castWalkerShadows;
  bodyGroup.add(robe);

  const torso = new THREE.Mesh(pool.walkerTorsoGeo, upperMat);
  torso.position.set(0, 0.9, 0);
  torso.castShadow = castWalkerShadows;
  bodyGroup.add(torso);

  const collar = new THREE.Mesh(pool.walkerCollarGeo, upperMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.375, 0.004);
  bodyGroup.add(collar);

  const neck = new THREE.Mesh(pool.walkerNeckGeo, mats.skinMat);
  neck.position.set(0, 1.42, 0);
  bodyGroup.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.535, 0.01);
  bodyGroup.add(headPivot);

  const faceMat = isFemale ? mats.faceFemaleMat : mats.faceMaleBeardMat;
  const head = new THREE.Mesh(pool.walkerHeadGeo, faceMat);
  head.rotation.y = -Math.PI / 2;
  head.scale.set(0.92, 1.08, 0.85);
  head.castShadow = castWalkerShadows;
  headPivot.add(head);

  if (!isFemale) {
    const hood = new THREE.Mesh(pool.walkerShemaghHoodGeo, mats.shemaghMat);
    hood.scale.set(0.95, 1.04, 1.04);
    hood.rotation.x = -0.08;
    hood.position.set(0, 0.014, -0.006);
    headPivot.add(hood);

    const iqal = new THREE.Mesh(pool.walkerIqalGeo, mats.iqalMat);
    iqal.rotation.x = Math.PI / 2 + 0.08;
    iqal.position.set(0, 0.055, 0.004);
    headPivot.add(iqal);

    for (const drapeGeo of pool.walkerDrapeGeos) {
      headPivot.add(new THREE.Mesh(drapeGeo, mats.shemaghMat));
    }
  } else {
    const crown = new THREE.Mesh(pool.walkerHijabCrownGeo, upperMat);
    crown.scale.set(0.94, 1.08, 1.04);
    crown.rotation.x = -0.16;
    crown.position.set(0, 0.008, -0.012);
    headPivot.add(crown);

    const neckWrap = new THREE.Mesh(pool.walkerHijabNeckGeo, upperMat);
    neckWrap.rotation.x = Math.PI / 2 + 0.14;
    neckWrap.position.set(0, -0.078, -0.004);
    headPivot.add(neckWrap);
  }

  const buildWalkingArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.185, 1.32, 0);

    const sleeve = new THREE.Mesh(pool.walkerArmGeo, upperMat);
    sleeve.position.y = -0.25;
    sleeve.castShadow = castWalkerShadows;
    arm.add(sleeve);

    const hand = new THREE.Mesh(pool.walkerHandGeo, mats.skinMat);
    hand.scale.set(0.85, 1.15, 0.85);
    hand.position.set(0, -0.5, 0.01);
    arm.add(hand);

    return arm;
  };

  const leftArm = buildWalkingArm(-1);
  const rightArm = buildWalkingArm(1);
  bodyGroup.add(leftArm, rightArm);

  return { root: walkerRoot, bodyGroup, headPivot, leftLegPivot, rightLegPivot, leftArm, rightArm };
}

export function buildEmployeesAndDesks(
  textures: TextureLibrary,
  qualityOrUndefined?: QualityProfile
): EmployeesBuildResult {
  const quality = qualityOrUndefined ?? detectQualityProfile(false);
  const useMajorShadows = quality.useShadows;
  const useDetailShadows = quality.useShadows && quality.tier === 'high';
  const useSecondary = quality.useSecondaryMaps;

  const root = new THREE.Group();
  const actors: EmployeeActor[] = [];
  const hitProxies: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const geoPool = createEmployeeGeoPool(disposables);

  const walnutMat = new THREE.MeshStandardMaterial({
    map: textures.woodWalnut,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: textures.woodRoughness,
    aoMap: useSecondary ? textures.woodAo : undefined,
    aoMapIntensity: 0.48,
    color: 0xf2dfc9,
    roughness: 0.42,
    metalness: 0.05,
  });
  const warmOakMat = new THREE.MeshStandardMaterial({
    map: textures.woodWalnut,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: textures.woodRoughness,
    aoMap: useSecondary ? textures.woodAo : undefined,
    aoMapIntensity: 0.44,
    color: 0xf9e7cf,
    roughness: 0.4,
    metalness: 0.04,
  });
  const whiteDeskMat = new THREE.MeshStandardMaterial({
    color: 0xf0ece5,
    normalMap: textures.marbleWallNormal,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.65,
  });
  const marbleFrontMat = new THREE.MeshStandardMaterial({
    map: textures.marbleWall,
    normalMap: textures.marbleWallNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: textures.marbleWallRoughness,
    aoMap: useSecondary ? textures.marbleWallAo : undefined,
    aoMapIntensity: 0.4,
    color: 0xf6f0e8,
    roughness: 0.22,
  });
  const bronzeMetalMat = new THREE.MeshStandardMaterial({
    color: 0x26201a,
    normalMap: textures.metalBrushedNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughnessMap: textures.metalBrushedRoughness,
    metalnessMap: useSecondary ? textures.metalBrushedMetalness : undefined,
    roughness: 0.28,
    metalness: 0.82,
  });
  const warmLedMat = new THREE.MeshStandardMaterial({
    color: 0xfff5db,
    emissive: 0xffc46b,
    emissiveIntensity: 0.9,
    roughness: 0.16,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    normalMap: textures.leatherNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: textures.leatherRoughness,
    roughness: 0.46,
  });
  const meshFabricMat = new THREE.MeshStandardMaterial({
    color: 0x1e2128,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: textures.fabricRoughness,
    roughness: 0.78,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4db,
    normalMap: textures.metalBrushedNormal,
    roughnessMap: textures.metalBrushedRoughness,
    metalnessMap: useSecondary ? textures.metalBrushedMetalness : undefined,
    roughness: 0.16,
    metalness: 0.94,
  });
  const monitorBackMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.34, metalness: 0.25 });
  const blotterMat = new THREE.MeshStandardMaterial({
    color: 0x191b20,
    normalMap: textures.leatherNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: textures.leatherRoughness,
    roughness: 0.72,
  });
  const folderMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.58 });
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.78 });
  const glassCupMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2f8,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.45,
  });
  const execScreenMat = new THREE.MeshStandardMaterial({
    map: textures.screenDashboard,
    emissive: 0x2563eb,
    emissiveMap: textures.screenDashboard,
    emissiveIntensity: 0.96,
    roughness: 0.1,
  });
  const staffScreenMat = new THREE.MeshStandardMaterial({
    map: textures.blueWaveScreen,
    emissive: 0x1d4ed8,
    emissiveMap: textures.blueWaveScreen,
    emissiveIntensity: 1.02,
    roughness: 0.1,
  });
  const plantPotMat = new THREE.MeshStandardMaterial({ color: 0x28292b, roughness: 0.48 });
  const deskFoliageMat = new THREE.MeshStandardMaterial({
    map: textures.palmFrondAlpha,
    normalMap: textures.palmFrondNormal,
    roughnessMap: textures.palmFrondRoughness,
    color: 0xeaf6de,
    alphaTest: 0.34,
    roughness: 0.38,
    side: THREE.DoubleSide,
  });
  const orchidWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfaf8f5, roughness: 0.38 });
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const execFloorGlowMat = new THREE.MeshBasicMaterial({
    map: textures.floorLightStreak,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const translucentPlaqueMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.26,
    roughness: 0.2,
    metalness: 0.06,
    depthWrite: false,
  });
  const hitProxyMat = new THREE.MeshBasicMaterial({ visible: false });

  const humanMats: HumanMaterialPack = {
    skinMat: new THREE.MeshStandardMaterial({
      color: 0xc68e68,
      normalMap: textures.skinNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: textures.skinRoughness,
      roughness: 0.62,
    }),
    eyelidMat: new THREE.MeshStandardMaterial({ color: 0xba825e, roughness: 0.66, side: THREE.DoubleSide }),
    faceMaleBeardMat: new THREE.MeshStandardMaterial({
      map: textures.faceMaleBeard,
      normalMap: textures.skinNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: textures.skinRoughness,
      color: 0xffffff,
      roughness: 0.6,
    }),
    faceMaleCleanMat: new THREE.MeshStandardMaterial({
      map: textures.faceMaleClean,
      normalMap: textures.skinNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: textures.skinRoughness,
      color: 0xffffff,
      roughness: 0.6,
    }),
    faceFemaleMat: new THREE.MeshStandardMaterial({
      map: textures.faceFemale,
      normalMap: textures.skinNormal,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughnessMap: textures.skinRoughness,
      color: 0xffffff,
      roughness: 0.58,
    }),
    shemaghMat: new THREE.MeshStandardMaterial({
      map: textures.shemaghWeave,
      normalMap: textures.shemaghNormal,
      normalScale: new THREE.Vector2(0.38, 0.38),
      color: 0xffffff,
      roughness: 0.86,
    }),
    iqalMat: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.48 }),
    thobeMat: new THREE.MeshStandardMaterial({
      map: textures.suitCreamTwill,
      normalMap: textures.fabricNormal,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughnessMap: textures.fabricRoughness,
      color: 0xf7f4ee,
      roughness: 0.72,
    }),
    thobeExecMat: new THREE.MeshStandardMaterial({
      map: textures.suitCreamTwill,
      normalMap: textures.fabricNormal,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughnessMap: textures.fabricRoughness,
      color: 0xfaf7f2,
      roughness: 0.68,
    }),
    thobeTrimGoldMat: new THREE.MeshStandardMaterial({
      color: 0xd9a857,
      roughness: 0.28,
      metalness: 0.82,
    }),
    abayaDarkMat: new THREE.MeshStandardMaterial({
      map: textures.suitDarkTwill,
      normalMap: textures.fabricNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: textures.fabricRoughness,
      color: 0xa5a9b4,
      roughness: 0.84,
    }),
    abayaSlateMat: new THREE.MeshStandardMaterial({
      map: textures.suitNavyTwill,
      normalMap: textures.fabricNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: textures.fabricRoughness,
      color: 0xaab2c2,
      roughness: 0.84,
    }),
    trouserMat: new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.86 }),
  };

  disposables.push(
    walnutMat,
    warmOakMat,
    whiteDeskMat,
    marbleFrontMat,
    bronzeMetalMat,
    warmLedMat,
    leatherMat,
    meshFabricMat,
    chromeMat,
    monitorBackMat,
    blotterMat,
    folderMat,
    paperMat,
    glassCupMat,
    execScreenMat,
    staffScreenMat,
    plantPotMat,
    deskFoliageMat,
    orchidWhiteMat,
    contactShadowMat,
    execFloorGlowMat,
    translucentPlaqueMat,
    hitProxyMat,
    ...Object.values(humanMats)
  );

  const deskMap = new Map(DESKS.map((d) => [d.employeeId, d]));
  const lodEmptyGroupGeo = new THREE.Group();

  for (let idx = 0; idx < EMPLOYEES.length; idx++) {
    const emp = EMPLOYEES[idx];
    const desk = deskMap.get(emp.id);
    if (!desk) continue;

    const unit = new THREE.Group();
    unit.position.set(desk.x, 0, desk.z);
    unit.rotation.y = desk.rotationY;

    const deskShadow = new THREE.Mesh(geoPool.shadowCircleGeo, contactShadowMat);
    deskShadow.rotation.x = -Math.PI / 2;
    deskShadow.scale.set(desk.isExecutiveDesk ? 1.55 : 1.1, 0.95, 1);
    deskShadow.position.set(0, 0.021, -0.15);
    unit.add(deskShadow);

    const isCollectionsBoss = emp.zoneId === 'collections' && Boolean(desk.isExecutiveDesk);

    if (desk.isExecutiveDesk && isCollectionsBoss) {
      const top = new THREE.Mesh(geoPool.collExecTopGeo, warmOakMat);
      top.position.set(0, 0.75, 0);
      top.castShadow = useMajorShadows;
      top.receiveShadow = useMajorShadows;
      unit.add(top);

      const frontMod = new THREE.Mesh(geoPool.collFrontModGeo, warmOakMat);
      frontMod.position.set(0, 0.38, 0.36);
      unit.add(frontMod);

      const sideReturn = new THREE.Mesh(geoPool.collSideRetGeo, warmOakMat);
      sideReturn.position.set(0.75, 0.36, -0.15);
      unit.add(sideReturn);
    } else if (desk.isExecutiveDesk) {
      const top = new THREE.Mesh(geoPool.roundedExecTopGeo, walnutMat);
      top.position.set(0, 0.77, 0);
      top.castShadow = useMajorShadows;
      top.receiveShadow = useMajorShadows;
      unit.add(top);

      const coreApron = new THREE.Mesh(geoPool.execCoreApronGeo, walnutMat);
      coreApron.position.set(0, 0.39, 0.04);
      coreApron.castShadow = useMajorShadows;
      unit.add(coreApron);

      const marbleInlay = new THREE.Mesh(geoPool.execMarbleInlayGeo, marbleFrontMat);
      marbleInlay.position.set(0.06, 0.39, 0.38);
      unit.add(marbleInlay);

      const diagAccent = new THREE.Mesh(geoPool.execDiagGeo, warmLedMat);
      diagAccent.rotation.z = -0.44;
      diagAccent.position.set(0.42, 0.39, 0.4);
      unit.add(diagAccent);

      for (let f = 0; f < 6; f++) {
        const flute = new THREE.Mesh(geoPool.execFluteGeo, walnutMat);
        flute.position.set(-0.82 + f * 0.085, 0.39, 0.38);
        unit.add(flute);
      }

      const plinthLed = new THREE.Mesh(geoPool.execPlinthLedGeo, warmLedMat);
      plinthLed.position.set(0, 0.042, 0.39);
      unit.add(plinthLed);

      const topLipLed = new THREE.Mesh(geoPool.execTopLipLedGeo, warmLedMat);
      topLipLed.position.set(0, 0.715, 0.4);
      unit.add(topLipLed);

      const floorGlow = new THREE.Mesh(geoPool.execFloorGlowGeo, execFloorGlowMat);
      floorGlow.rotation.x = -Math.PI / 2;
      floorGlow.position.set(0, 0.022, 0.85);
      unit.add(floorGlow);

      const blotter = new THREE.Mesh(geoPool.execBlotterGeo, blotterMat);
      blotter.position.set(0, 0.778, -0.08);
      unit.add(blotter);

      for (const [mx, rotY] of [
        [-0.48, 0.28],
        [0.48, -0.28],
      ] as const) {
        const mGroup = new THREE.Group();
        mGroup.position.set(mx, 0.78, 0.14);
        mGroup.rotation.y = rotY;
        const foot = new THREE.Mesh(geoPool.monFootGeo, bronzeMetalMat);
        foot.position.y = 0.005;
        mGroup.add(foot);
        const stand = new THREE.Mesh(geoPool.monStandGeo, bronzeMetalMat);
        stand.position.y = 0.06;
        mGroup.add(stand);
        const body = new THREE.Mesh(geoPool.execMonBodyGeo, monitorBackMat);
        body.position.set(0, 0.22, 0);
        mGroup.add(body);
        const screen = new THREE.Mesh(geoPool.execMonScreenGeo, execScreenMat);
        screen.rotation.y = Math.PI;
        screen.position.set(0, 0.22, -0.014);
        mGroup.add(screen);
        unit.add(mGroup);
      }

      const deskPlant = new THREE.Group();
      deskPlant.position.set(-0.78, 0.78, 0.16);
      const dPot = new THREE.Mesh(geoPool.execPlantPotGeo, plantPotMat);
      dPot.position.y = 0.042;
      deskPlant.add(dPot);
      for (let li = 0; li < 5; li++) {
        const lf = new THREE.Mesh(geoPool.miniLeafGeo, deskFoliageMat);
        lf.position.y = 0.08;
        lf.rotation.set(0.32, (li / 5) * Math.PI * 2, 0);
        deskPlant.add(lf);
      }
      unit.add(deskPlant);

      if (emp.id === 'emp-mohammed') {
        const orchid = new THREE.Group();
        orchid.position.set(0.76, 0.78, 0.16);
        const oPot = new THREE.Mesh(geoPool.orchidPotGeo, plantPotMat);
        oPot.position.y = 0.039;
        orchid.add(oPot);
        const oStem = new THREE.Mesh(geoPool.orchidStemGeo, bronzeMetalMat);
        oStem.position.y = 0.21;
        oStem.rotation.z = -0.18;
        orchid.add(oStem);
        for (let bi = 0; bi < 4; bi++) {
          const bloom = new THREE.Mesh(geoPool.orchidBloomGeo, orchidWhiteMat);
          bloom.scale.set(1.2, 0.9, 0.45);
          bloom.position.set(0.032 + bi * 0.011, 0.24 + bi * 0.045, 0.01);
          orchid.add(bloom);
        }
        unit.add(orchid);
      }
    } else {
      const useWoodTop = ['quality', 'cx', 'tech_ai', 'collections'].includes(emp.zoneId);
      const top = new THREE.Mesh(geoPool.staffDeskTopGeo, useWoodTop ? warmOakMat : whiteDeskMat);
      top.position.set(0, 0.73, 0);
      top.castShadow = useMajorShadows;
      top.receiveShadow = useMajorShadows;
      unit.add(top);

      const pedestal = new THREE.Mesh(geoPool.staffPedestalGeo, whiteDeskMat);
      pedestal.position.set(0.5, 0.345, 0);
      pedestal.castShadow = useDetailShadows;
      unit.add(pedestal);
      for (let d = 0; d < 3; d++) {
        const seam = new THREE.Mesh(geoPool.staffSeamGeo, bronzeMetalMat);
        seam.position.set(0.5, 0.22 + d * 0.2, -0.312);
        unit.add(seam);
      }

      const leftLeg = new THREE.Mesh(geoPool.staffLegGeo, bronzeMetalMat);
      leftLeg.position.set(-0.68, 0.355, 0);
      leftLeg.castShadow = useDetailShadows;
      unit.add(leftLeg);

      const staffBlotter = new THREE.Mesh(geoPool.staffBlotterGeo, blotterMat);
      staffBlotter.position.set(0.04, 0.756, -0.08);
      unit.add(staffBlotter);

      const bin = new THREE.Mesh(geoPool.staffBinGeo, monitorBackMat);
      bin.position.set(-0.84, 0.14, -0.2);
      bin.castShadow = useDetailShadows;
      unit.add(bin);

      const mFoot = new THREE.Mesh(geoPool.monFootGeo, bronzeMetalMat);
      mFoot.position.set(-0.35, 0.755, 0.15);
      unit.add(mFoot);
      const mStand = new THREE.Mesh(geoPool.monStandGeo, bronzeMetalMat);
      mStand.position.set(-0.35, 0.79, 0.15);
      unit.add(mStand);
      const mBody = new THREE.Mesh(geoPool.staffMonBodyGeo, monitorBackMat);
      mBody.position.set(-0.35, 0.96, 0.15);
      mBody.rotation.y = 0.34;
      mBody.castShadow = useDetailShadows;
      unit.add(mBody);
      const mScreen = new THREE.Mesh(geoPool.staffMonScreenGeo, staffScreenMat);
      mScreen.rotation.y = Math.PI + 0.34;
      mScreen.position.set(-0.355, 0.96, 0.135);
      unit.add(mScreen);

      const miniPot = new THREE.Mesh(geoPool.staffMiniPotGeo, plantPotMat);
      miniPot.position.set(-0.58, 0.785, 0.15);
      unit.add(miniPot);
      for (let li = 0; li < 4; li++) {
        const lf = new THREE.Mesh(geoPool.miniLeafGeo, deskFoliageMat);
        lf.position.set(-0.58, 0.815, 0.15);
        lf.scale.set(0.75, 0.75, 0.75);
        lf.rotation.set(0.35, (li / 4) * Math.PI * 2, 0);
        unit.add(lf);
      }
    }

    const deskTopY = desk.isExecutiveDesk ? 0.785 : 0.758;
    const kb = new THREE.Mesh(geoPool.kbGeo, monitorBackMat);
    kb.position.set(-0.04, deskTopY, -0.1);
    unit.add(kb);
    const mouse = new THREE.Mesh(geoPool.mouseGeo, monitorBackMat);
    mouse.position.set(0.22, deskTopY, -0.1);
    unit.add(mouse);

    // THREE.LOD Close-Up Desk Props (pen cup, stacked folder/papers, water glass) — culled beyond lodAccessoryDist
    const propsLod = new THREE.LOD();
    const detailProps = new THREE.Group();
    const penCup = new THREE.Mesh(geoPool.penCupGeo, bronzeMetalMat);
    penCup.position.set(-0.36, deskTopY + 0.042, -0.14);
    detailProps.add(penCup);
    for (const px of [-0.01, 0.01]) {
      const pen = new THREE.Mesh(geoPool.penGeo, chromeMat);
      pen.position.set(-0.36 + px, deskTopY + 0.09, -0.14);
      pen.rotation.z = px * 8;
      detailProps.add(pen);
    }
    const folder = new THREE.Mesh(geoPool.folderGeo, folderMat);
    folder.position.set(0.42, deskTopY + 0.008, -0.08);
    folder.rotation.y = 0.09;
    detailProps.add(folder);
    const pages = new THREE.Mesh(geoPool.pagesGeo, paperMat);
    pages.position.set(0.42, deskTopY + 0.018, -0.08);
    pages.rotation.y = -0.05;
    detailProps.add(pages);
    const waterGlass = new THREE.Mesh(geoPool.waterGlassGeo, glassCupMat);
    waterGlass.position.set(0.32, deskTopY + 0.046, 0.06);
    detailProps.add(waterGlass);
    propsLod.addLevel(detailProps, 0);
    propsLod.addLevel(lodEmptyGroupGeo.clone(), quality.lodAccessoryDist);
    unit.add(propsLod);

    const isExecDesk = Boolean(desk.isExecutiveDesk);
    const npTex = createNameplateTexture(
      emp.title,
      quality.textureDetailScale
    );
    const npFaceMat = new THREE.MeshBasicMaterial({
      map: npTex,
      transparent: true,
      depthWrite: false,
    });
    disposables.push(npTex, npFaceMat);
    const npGroup = new THREE.Group();
    npGroup.position.set(isExecDesk ? 0.66 : 0.44, isExecDesk ? 0.85 : 0.81, 0.28);
    const npBody = new THREE.Mesh(geoPool.npBodyGeo, translucentPlaqueMat);
    npBody.userData.employeeId = emp.id;
    npGroup.add(npBody);
    const npFace = new THREE.Mesh(geoPool.npFaceGeo, npFaceMat);
    npFace.position.z = 0.025;
    npFace.userData.employeeId = emp.id;
    npGroup.add(npFace);
    hitProxies.push(npBody, npFace);
    unit.add(npGroup);

    const chair = buildSculptedChair(
      isExecDesk,
      leatherMat,
      meshFabricMat,
      chromeMat,
      geoPool,
      useDetailShadows
    );
    chair.position.set(0, 0, -0.54);
    unit.add(chair);

    const { group: person, headPivot, blinkMesh, torsoMesh, rightArm, leftArm } =
      buildRealisticHumanFigure(emp, humanMats, geoPool, useMajorShadows, useDetailShadows);
    person.position.set(0, 0, -0.48);
    unit.add(person);

    const hitProxy = new THREE.Mesh(geoPool.hitProxyGeo, hitProxyMat);
    hitProxy.position.set(0, 0.75, -0.45);
    hitProxy.userData.employeeId = emp.id;
    unit.add(hitProxy);
    hitProxies.push(hitProxy);

    const localHead = new THREE.Vector3(0, 1.24, -0.48).applyAxisAngle(new THREE.Vector3(0, 1, 0), desk.rotationY);
    const headWorldPos = new THREE.Vector3(desk.x + localHead.x, localHead.y, desk.z + localHead.z);
    const deskWorldPos = new THREE.Vector3(desk.x, 0.9, desk.z);

    const localCam = isExecDesk
      ? new THREE.Vector3(-0.74, 1.62, 1.65)
      : new THREE.Vector3(-0.48, 1.48, 1.44);
    localCam.applyAxisAngle(new THREE.Vector3(0, 1, 0), desk.rotationY);
    const approachCameraPos = new THREE.Vector3(desk.x + localCam.x, localCam.y, desk.z + localCam.z);

    const localLook = new THREE.Vector3(0, 1.15, -0.35).applyAxisAngle(new THREE.Vector3(0, 1, 0), desk.rotationY);
    const approachLookAt = new THREE.Vector3(desk.x + localLook.x, localLook.y, desk.z + localLook.z);

    root.add(unit);
    actors.push({
      employee: emp,
      desk,
      group: unit,
      headWorldPos,
      deskWorldPos,
      approachCameraPos,
      approachLookAt,
      headPivot,
      blinkMesh,
      torsoMesh,
      rightArm,
      leftArm,
      phase: idx * 0.73,
      baseDeskYaw: desk.rotationY,
    });
  }

  // Corridor & Entrance Colleagues — Authentic Saudi Attire matching HQ Dress Code
  const walkerSpecs: WalkerAppearance[] = [
    {
      gender: 'male',
      speed: 1.24,
      phaseOffset: 0.0,
      path: [
        { x: 7.75, z: 18.2 },
        { x: 7.75, z: -16.8 },
        { x: 6.75, z: -16.8 },
        { x: 6.75, z: 18.2 },
      ],
    },
    {
      gender: 'female',
      speed: 1.18,
      phaseOffset: 11.5,
      path: [
        { x: 6.65, z: -14.0 },
        { x: 6.65, z: 17.5 },
        { x: 7.65, z: 17.5 },
        { x: 7.65, z: -14.0 },
      ],
    },
    {
      gender: 'male',
      speed: 1.28,
      phaseOffset: 4.2,
      path: [
        { x: -7.75, z: 17.8 },
        { x: -7.75, z: -16.4 },
        { x: -6.75, z: -16.4 },
        { x: -6.75, z: 17.8 },
      ],
    },
    {
      gender: 'female',
      isExecStyle: true,
      speed: 1.16,
      phaseOffset: 18.0,
      path: [
        { x: -6.65, z: -12.5 },
        { x: -6.65, z: 17.4 },
        { x: -7.65, z: 17.4 },
        { x: -7.65, z: -12.5 },
      ],
    },
    {
      gender: 'male',
      speed: 1.22,
      phaseOffset: 7.4,
      path: [
        { x: -17.5, z: 17.6 },
        { x: 17.5, z: 17.6 },
        { x: 17.5, z: 16.7 },
        { x: -17.5, z: 16.7 },
      ],
    },
    {
      gender: 'female',
      speed: 1.14,
      phaseOffset: 14.8,
      path: [
        { x: 17.5, z: 5.9 },
        { x: -17.5, z: 5.9 },
        { x: -17.5, z: 5.1 },
        { x: 17.5, z: 5.1 },
      ],
    },
    {
      gender: 'male',
      speed: 1.25,
      phaseOffset: 9.2,
      path: [
        { x: -17.0, z: -5.5 },
        { x: 17.0, z: -5.5 },
        { x: 17.0, z: -6.3 },
        { x: -17.0, z: -6.3 },
      ],
    },
    {
      gender: 'female',
      isExecStyle: true,
      speed: 1.2,
      phaseOffset: 3.1,
      path: [
        { x: 4.5, z: 18.2 },
        { x: 7.25, z: 17.4 },
        { x: 7.25, z: 5.6 },
        { x: -7.25, z: 5.6 },
        { x: -7.25, z: 17.4 },
        { x: -4.5, z: 18.2 },
      ],
    },
    {
      gender: 'male',
      speed: 1.15,
      phaseOffset: 0.2,
      path: [
        { x: -0.78, z: 27.2 },
        { x: -1.15, z: 23.0 },
        { x: -2.92, z: 21.8 },
        { x: -2.92, z: 18.6 },
        { x: -7.25, z: 18.2 },
        { x: -7.25, z: 22.2 },
        { x: -2.92, z: 22.8 },
        { x: -0.78, z: 27.2 },
      ],
    },
    {
      gender: 'male',
      speed: 1.15,
      phaseOffset: 0.2,
      path: [
        { x: 0.78, z: 27.2 },
        { x: 1.15, z: 23.0 },
        { x: 7.25, z: 22.2 },
        { x: 7.25, z: 18.2 },
        { x: 2.55, z: 18.4 },
        { x: 7.25, z: 19.2 },
        { x: 7.25, z: 22.4 },
        { x: 0.78, z: 27.2 },
      ],
    },
  ];

  const walkers: CorridorWalker[] = walkerSpecs.map((spec) => {
    const built = buildStandingWalkerFigure(
      spec,
      humanMats,
      contactShadowMat,
      geoPool,
      useDetailShadows
    );
    const cumLengths: number[] = [0];
    let totalLength = 0;
    for (let i = 0; i < spec.path.length; i++) {
      const a = spec.path[i];
      const b = spec.path[(i + 1) % spec.path.length];
      totalLength += Math.hypot(b.x - a.x, b.z - a.z);
      cumLengths.push(totalLength);
    }
    const startPt = spec.path[0];
    const nextPt = spec.path[1];
    const initYaw = Math.atan2(nextPt.x - startPt.x, nextPt.z - startPt.z);
    built.root.position.set(startPt.x, 0, startPt.z);
    built.root.rotation.y = initYaw;
    root.add(built.root);

    return {
      ...built,
      path: spec.path,
      cumLengths,
      totalLength,
      speed: spec.speed,
      phaseOffset: spec.phaseOffset,
      currentYaw: initYaw,
    };
  });

  const updateAnimations = (elapsedSec: number, cameraPos?: THREE.Vector3) => {
    for (let i = 0; i < actors.length; i++) {
      const actor = actors[i];
      const t = elapsedSec + actor.phase;

      // Subtle natural chest breathing
      const breath = 1 + Math.sin(t * 1.65) * 0.018;
      actor.torsoMesh.scale.z = breath;

      // Natural involuntary eye blink every ~4.2 seconds (duration 0.14s)
      const blinkCycle = (elapsedSec + actor.phase * 0.87) % 4.35;
      if (blinkCycle < 0.14) {
        actor.blinkMesh.visible = true;
        actor.blinkMesh.scale.y = Math.sin((blinkCycle / 0.14) * Math.PI);
      } else if (actor.blinkMesh.visible) {
        actor.blinkMesh.visible = false;
      }

      // Subtle typing hand/wrist rhythm
      actor.rightArm.rotation.x = Math.sin(t * 4.2) * 0.026;
      actor.leftArm.rotation.x = Math.cos(t * 3.8) * 0.024;

      // Natural visitor eye-contact attentiveness when camera approaches within 5.5m
      let targetYaw = Math.sin(t * 0.65) * 0.09;
      let targetPitch = Math.sin(t * 0.95) * 0.03;

      if (cameraPos) {
        _toCamX.v = cameraPos.x - actor.headWorldPos.x;
        _toCamZ.v = cameraPos.z - actor.headWorldPos.z;
        const distSq = _toCamX.v * _toCamX.v + _toCamZ.v * _toCamZ.v;
        if (distSq < 30.25 && distSq > 0.15) {
          const worldAngle = Math.atan2(_toCamX.v, _toCamZ.v);
          let relYaw = worldAngle - actor.baseDeskYaw;
          while (relYaw > Math.PI) relYaw -= Math.PI * 2;
          while (relYaw < -Math.PI) relYaw += Math.PI * 2;
          if (Math.abs(relYaw) < 1.15) {
            const blend = 1 - Math.sqrt(distSq) / 5.5;
            const clampedLook = THREE.MathUtils.clamp(relYaw, -0.42, 0.42);
            targetYaw = THREE.MathUtils.lerp(targetYaw, clampedLook, blend * 0.85);
            targetPitch = THREE.MathUtils.lerp(targetPitch, -0.02, blend * 0.6);
          }
        }
      }

      actor.headPivot.rotation.y += (targetYaw - actor.headPivot.rotation.y) * 0.08;
      actor.headPivot.rotation.x += (targetPitch - actor.headPivot.rotation.x) * 0.08;
    }

    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      const dist = ((elapsedSec + w.phaseOffset) * w.speed) % w.totalLength;
      let segIdx = 0;
      while (segIdx < w.path.length - 1 && dist >= w.cumLengths[segIdx + 1]) {
        segIdx++;
      }
      const p0 = w.path[segIdx];
      const p1 = w.path[(segIdx + 1) % w.path.length];
      const segStart = w.cumLengths[segIdx];
      const segLen = Math.max(0.001, w.cumLengths[segIdx + 1] - segStart);
      const u = (dist - segStart) / segLen;

      w.root.position.set(p0.x + (p1.x - p0.x) * u, 0, p0.z + (p1.z - p0.z) * u);

      const targetYaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      let diff = targetYaw - w.currentYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      w.currentYaw += diff * 0.14;
      w.root.rotation.y = w.currentYaw;

      const stridePhase = (elapsedSec + w.phaseOffset) * (w.speed * 3.8);
      const swing = Math.sin(stridePhase);
      w.leftLegPivot.rotation.x = swing * 0.28;
      w.rightLegPivot.rotation.x = -swing * 0.28;
      w.leftArm.rotation.x = -swing * 0.32;
      w.rightArm.rotation.x = swing * 0.32;
      w.bodyGroup.position.y = Math.abs(Math.cos(stridePhase)) * 0.02;
      w.headPivot.rotation.y = Math.sin((elapsedSec + w.phaseOffset) * 0.65) * 0.12;
    }
  };

  return {
    root,
    actors,
    walkers,
    hitProxies,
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
