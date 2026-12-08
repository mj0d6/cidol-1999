import * as THREE from 'three';
import { DESKS } from '../architecture/floorplan';
import type { DeskPlacement } from '../architecture/floorplan';
import { EmployeeSpec, EMPLOYEES } from '../data/organization';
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
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  phase: number;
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
  updateAnimations: (elapsedSec: number) => void;
  dispose: () => void;
}

function createNameplateTexture(firstName: string, title: string, isExecutive: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 144);
  grad.addColorStop(0, isExecutive ? '#211912' : '#14171c');
  grad.addColorStop(1, isExecutive ? '#0f0c09' : '#0a0c0f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 144);

  ctx.strokeStyle = isExecutive ? '#ebb65d' : '#c99749';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 136);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 42px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText(firstName, 256, 52);

  ctx.fillStyle = '#e7e5e4';
  ctx.font = '600 24px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText(title, 256, 102);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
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

function buildSculptedChair(
  isExecutive: boolean,
  leatherMat: THREE.Material,
  meshFabricMat: THREE.Material,
  chromeMat: THREE.Material
): THREE.Group {
  const chair = new THREE.Group();

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.055, 12), chromeMat);
  hub.position.y = 0.055;
  chair.add(hub);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.025, 0.26), chromeMat);
    spoke.position.set(Math.sin(a) * 0.13, 0.048, Math.cos(a) * 0.13);
    spoke.rotation.y = a;
    chair.add(spoke);

    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), meshFabricMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(Math.sin(a) * 0.25, 0.022, Math.cos(a) * 0.25);
    chair.add(wheel);
  }

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.34, 12), chromeMat);
  stem.position.y = 0.23;
  chair.add(stem);

  const seatMat = isExecutive ? leatherMat : meshFabricMat;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.075, 0.48), seatMat);
  seat.position.set(0, 0.42, 0);
  seat.castShadow = true;
  chair.add(seat);

  const backH = isExecutive ? 0.68 : 0.52;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, backH, 0.07), seatMat);
  back.position.set(0, 0.42 + backH / 2 + 0.02, -0.21);
  back.rotation.x = -0.07;
  back.castShadow = true;
  chair.add(back);

  if (isExecutive) {
    for (let rib = 0; rib < 4; rib++) {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.11, 0.032), leatherMat);
      cushion.position.set(0, 0.54 + rib * 0.14, -0.17);
      cushion.rotation.x = -0.07;
      chair.add(cushion);
    }
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.13, 0.075), leatherMat);
    headrest.position.set(0, 1.19, -0.24);
    chair.add(headrest);
  }

  for (const sx of [-0.26, 0.26]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.18, 0.036), chromeMat);
    post.position.set(sx, 0.5, -0.02);
    chair.add(post);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.026, 0.22), seatMat);
    pad.position.set(sx, 0.6, 0.01);
    chair.add(pad);
  }

  return chair;
}

interface HumanMaterialPack {
  skinMat: THREE.Material;
  faceMaleBeardMat: THREE.Material;
  faceMaleCleanMat: THREE.Material;
  faceFemaleMat: THREE.Material;
  shemaghMat: THREE.Material;
  iqalMat: THREE.Material;
  hairDarkMat: THREE.Material;
  suitDarkMat: THREE.Material;
  suitNavyMat: THREE.Material;
  suitCreamMat: THREE.Material;
  thobeMat: THREE.Material;
  hijabDarkMat: THREE.Material;
  hijabSlateMat: THREE.Material;
  shirtWhiteMat: THREE.Material;
  tieMat: THREE.Material;
  trouserMat: THREE.Material;
}

function buildRealisticHumanFigure(
  emp: Employee,
  mats: HumanMaterialPack
): {
  group: THREE.Group;
  headPivot: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
} {
  const root = new THREE.Group();
  const isExec = emp.isManager;

  let upperMat = mats.suitDarkMat;
  if (emp.attire === 'thobe_shemagh') {
    upperMat = mats.thobeMat;
  } else if (emp.attire === 'suit_navy') {
    upperMat = mats.suitNavyMat;
  } else if (emp.attire === 'blazer_cream') {
    upperMat = mats.suitCreamMat;
  }

  // Seated tailored trousers/thobe lower lap
  const pelvis = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 14, 10),
    emp.attire === 'thobe_shemagh' ? mats.thobeMat : mats.trouserMat
  );
  pelvis.scale.set(1.06, 0.52, 0.92);
  pelvis.position.set(0, 0.47, 0.02);
  root.add(pelvis);

  for (const sx of [-0.092, 0.092]) {
    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.062, 0.22, 6, 10),
      emp.attire === 'thobe_shemagh' ? mats.thobeMat : mats.trouserMat
    );
    thigh.rotation.x = Math.PI / 2;
    thigh.position.set(sx, 0.47, 0.16);
    root.add(thigh);
  }

  // Sculpted adult anatomical torso via LatheGeometry
  const torsoPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.132, 0),
    new THREE.Vector2(0.138, 0.16),
    new THREE.Vector2(0.162, 0.34),
    new THREE.Vector2(0.156, 0.44),
    new THREE.Vector2(0.058, 0.48),
    new THREE.Vector2(0, 0.48),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 18);
  torsoGeo.scale(1.16, 1.0, 0.68);
  const torso = new THREE.Mesh(torsoGeo, upperMat);
  torso.position.set(0, 0.47, -0.02);
  torso.castShadow = true;
  root.add(torso);

  // Subtle tailored shirt collar & tie or modest executive blouse
  if (emp.attire !== 'thobe_shemagh' && emp.gender === 'male') {
    const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.036, 0.19, 10), mats.shirtWhiteMat);
    shirt.position.set(0, 0.85, 0.084);
    shirt.scale.set(1.0, 1.0, 0.36);
    root.add(shirt);

    const tie = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.15, 6), mats.tieMat);
    tie.rotation.x = Math.PI;
    tie.position.set(0, 0.82, 0.106);
    tie.scale.set(1.0, 1.0, 0.42);
    root.add(tie);
  } else if (emp.gender === 'female') {
    const blouse = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.04, 0.14, 10), mats.shirtWhiteMat);
    blouse.position.set(0, 0.86, 0.082);
    blouse.scale.set(1.0, 1.0, 0.36);
    root.add(blouse);
  }

  // Adult Neck + Tailored Collar Band + Proportional UV-Mapped Realistic Head (radius 0.082m)
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.052, 0.013, 8, 18),
    emp.attire === 'thobe_shemagh' ? mats.thobeMat : mats.shirtWhiteMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.942, 0.004);
  root.add(collar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.092, 14), mats.skinMat);
  neck.position.set(0, 0.985, 0.0);
  root.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.1, 0.012);
  root.add(headPivot);

  const faceMat =
    emp.gender === 'female'
      ? mats.faceFemaleMat
      : isExec || emp.attire === 'thobe_shemagh'
      ? mats.faceMaleBeardMat
      : mats.faceMaleCleanMat;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.082, 24, 20), faceMat);
  // Rotate -90 deg around Y so UV center (u=0.5) faces directly +Z toward visitor
  head.rotation.y = -Math.PI / 2;
  head.scale.set(0.92, 1.09, 0.85);
  head.castShadow = true;
  headPivot.add(head);

  // Subtle side ears for realistic profile depth
  for (const ex of [-0.072, 0.072]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), mats.skinMat);
    ear.scale.set(0.45, 1.25, 0.75);
    ear.position.set(ex, -0.004, -0.005);
    headPivot.add(ear);
  }

  // Authentic Woven Saudi Shemagh + Braided Iqal / Tailored Hijab / Groomed Hair
  if (emp.gender === 'male' && emp.attire === 'thobe_shemagh') {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      mats.shemaghMat
    );
    hood.scale.set(0.95, 1.04, 1.04);
    hood.rotation.x = -0.08;
    hood.position.set(0, 0.014, -0.006);
    headPivot.add(hood);

    // Classic braided black Iqal double-cord ring
    const iqal = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.011, 10, 24), mats.iqalMat);
    iqal.rotation.x = Math.PI / 2 + 0.08;
    iqal.position.set(0, 0.056, 0.004);
    headPivot.add(iqal);

    // Smoothly draped woven Shemagh side & shoulder mantle (no red torus ring!)
    for (const sx of [-0.068, 0, 0.068]) {
      const drapeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.9, 0.025, -0.028),
        new THREE.Vector3(sx * 1.15, -0.065, -0.055),
        new THREE.Vector3(sx * 1.32, -0.18, -0.032),
      ]);
      const drape = new THREE.Mesh(new THREE.TubeGeometry(drapeCurve, 8, 0.036, 8, false), mats.shemaghMat);
      headPivot.add(drape);
    }
  } else if (emp.gender === 'female') {
    const hMat =
      emp.departmentId === 'cx' || emp.departmentId === 'planning'
        ? mats.hijabSlateMat
        : mats.hijabDarkMat;

    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.091, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.7),
      hMat
    );
    crown.scale.set(0.94, 1.08, 1.04);
    crown.rotation.x = -0.16;
    crown.position.set(0, 0.008, -0.012);
    headPivot.add(crown);

    const neckWrap = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.022, 10, 20), hMat);
    neckWrap.rotation.x = Math.PI / 2 + 0.14;
    neckWrap.position.set(0, -0.08, -0.004);
    headPivot.add(neckWrap);

    const shawl = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.21, 16), hMat);
    shawl.position.set(0, -0.155, -0.02);
    headPivot.add(shawl);
  } else {
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.0835, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      mats.hairDarkMat
    );
    hairCrown.scale.set(0.91, 1.03, 0.92);
    hairCrown.rotation.x = -0.26;
    hairCrown.position.set(0, 0.015, -0.008);
    headPivot.add(hairCrown);
  }

  // Smooth Curved Arms Resting Toward Keyboard/Mouse
  const buildCurvedArm = (side: -1 | 1): THREE.Group => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.18, 0.89, -0.01);

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.032, -0.14, 0.075),
      new THREE.Vector3(side * 0.015, -0.195, 0.23),
      new THREE.Vector3(-side * 0.028, -0.195, 0.34),
    ]);
    const sleeve = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 12, 0.036, 10, false), upperMat);
    sleeve.castShadow = true;
    armGroup.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), mats.skinMat);
    hand.scale.set(0.85, 0.65, 1.25);
    hand.position.set(-side * 0.028, -0.195, 0.355);
    armGroup.add(hand);

    return armGroup;
  };

  const rightArm = buildCurvedArm(1);
  const leftArm = buildCurvedArm(-1);
  root.add(rightArm, leftArm);

  return { group: root, headPivot, rightArm, leftArm };
}

interface WalkerAppearance {
  gender: 'male' | 'female';
  attire: EmployeeSpec['attire'];
  speed: number;
  phaseOffset: number;
  path: Array<{ x: number; z: number }>;
}

function buildStandingWalkerFigure(
  spec: WalkerAppearance,
  mats: HumanMaterialPack,
  contactShadowMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>
): Omit<CorridorWalker, 'path' | 'cumLengths' | 'totalLength' | 'speed' | 'phaseOffset' | 'currentYaw'> {
  const walkerRoot = new THREE.Group();
  const bodyGroup = new THREE.Group();
  walkerRoot.add(bodyGroup);

  const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), contactShadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  disposables.push(shadowDisc.geometry);
  walkerRoot.add(shadowDisc);

  let upperMat = mats.suitDarkMat;
  if (spec.attire === 'thobe_shemagh') upperMat = mats.thobeMat;
  else if (spec.attire === 'suit_navy') upperMat = mats.suitNavyMat;
  else if (spec.attire === 'blazer_cream') upperMat = mats.suitCreamMat;
  else if (spec.attire === 'abaya_formal') upperMat = mats.hijabDarkMat;
  else if (spec.attire === 'blazer_slate') upperMat = mats.hijabSlateMat;

  const isFullRobe = spec.attire === 'thobe_shemagh' || spec.attire === 'abaya_formal';
  const legMat =
    spec.attire === 'thobe_shemagh'
      ? mats.thobeMat
      : spec.attire === 'abaya_formal'
      ? mats.hijabDarkMat
      : mats.trouserMat;

  // Articulated standing legs (hips at y = 0.88, shoes at y = 0.04)
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.085, 0.88, 0);

    if (!isFullRobe) {
      const upperLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.34, 6, 10), legMat);
      upperLeg.position.y = -0.22;
      upperLeg.castShadow = true;
      disposables.push(upperLeg.geometry);
      legPivot.add(upperLeg);

      const lowerLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.34, 6, 10), legMat);
      lowerLeg.position.y = -0.6;
      lowerLeg.castShadow = true;
      disposables.push(lowerLeg.geometry);
      legPivot.add(lowerLeg);
    } else {
      // Subtle ankle cuff visible beneath flowing thobe/abaya hem
      const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.18, 8), mats.trouserMat);
      ankle.position.y = -0.74;
      disposables.push(ankle.geometry);
      legPivot.add(ankle);
    }

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.058, 0.19), mats.iqalMat);
    shoe.position.set(0, -0.84, 0.045);
    disposables.push(shoe.geometry);
    legPivot.add(shoe);

    return legPivot;
  };

  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  // Flowing tailored thobe or abaya lower robe skirt (wide hem so stride never clips)
  if (isFullRobe) {
    const robePts = [
      new THREE.Vector2(0.21, 0.12),
      new THREE.Vector2(0.175, 0.45),
      new THREE.Vector2(0.145, 0.88),
    ];
    const robeGeo = new THREE.LatheGeometry(robePts, 18);
    robeGeo.scale(1.06, 1.0, 0.98);
    disposables.push(robeGeo);
    const robe = new THREE.Mesh(robeGeo, spec.attire === 'thobe_shemagh' ? mats.thobeMat : mats.hijabDarkMat);
    robe.castShadow = true;
    bodyGroup.add(robe);
  } else {
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 10), mats.trouserMat);
    pelvis.scale.set(1.05, 0.72, 0.78);
    pelvis.position.set(0, 0.89, 0);
    disposables.push(pelvis.geometry);
    bodyGroup.add(pelvis);
  }

  // Sculpted standing torso (y = 0.90..1.38)
  const torsoPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.128, 0),
    new THREE.Vector2(0.136, 0.16),
    new THREE.Vector2(0.16, 0.34),
    new THREE.Vector2(0.152, 0.44),
    new THREE.Vector2(0.056, 0.48),
    new THREE.Vector2(0, 0.48),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 16);
  torsoGeo.scale(1.14, 1.0, 0.68);
  disposables.push(torsoGeo);
  const torso = new THREE.Mesh(torsoGeo, upperMat);
  torso.position.set(0, 0.9, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  if (spec.attire !== 'thobe_shemagh' && spec.gender === 'male') {
    const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.036, 0.18, 10), mats.shirtWhiteMat);
    shirt.position.set(0, 1.28, 0.084);
    shirt.scale.set(1.0, 1.0, 0.36);
    disposables.push(shirt.geometry);
    bodyGroup.add(shirt);

    const tie = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.14, 6), mats.tieMat);
    tie.rotation.x = Math.PI;
    tie.position.set(0, 1.25, 0.105);
    tie.scale.set(1.0, 1.0, 0.42);
    disposables.push(tie.geometry);
    bodyGroup.add(tie);
  }

  // Collar + Neck + Head
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.052, 0.013, 8, 16),
    spec.attire === 'thobe_shemagh' ? mats.thobeMat : mats.shirtWhiteMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.375, 0.004);
  disposables.push(collar.geometry);
  bodyGroup.add(collar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.09, 12), mats.skinMat);
  neck.position.set(0, 1.42, 0);
  disposables.push(neck.geometry);
  bodyGroup.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.535, 0.01);
  bodyGroup.add(headPivot);

  const faceMat =
    spec.gender === 'female'
      ? mats.faceFemaleMat
      : spec.attire === 'thobe_shemagh'
      ? mats.faceMaleBeardMat
      : mats.faceMaleCleanMat;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 20, 16), faceMat);
  head.rotation.y = -Math.PI / 2;
  head.scale.set(0.92, 1.08, 0.85);
  head.castShadow = true;
  disposables.push(head.geometry);
  headPivot.add(head);

  if (spec.gender === 'male' && spec.attire === 'thobe_shemagh') {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.088, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      mats.shemaghMat
    );
    hood.scale.set(0.95, 1.04, 1.04);
    hood.rotation.x = -0.08;
    hood.position.set(0, 0.014, -0.006);
    disposables.push(hood.geometry);
    headPivot.add(hood);

    const iqal = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.011, 8, 20), mats.iqalMat);
    iqal.rotation.x = Math.PI / 2 + 0.08;
    iqal.position.set(0, 0.055, 0.004);
    disposables.push(iqal.geometry);
    headPivot.add(iqal);

    // Subtle woven shemagh shoulder drape when walking
    for (const sx of [-0.062, 0, 0.062]) {
      const drapeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.9, 0.02, -0.028),
        new THREE.Vector3(sx * 1.12, -0.065, -0.056),
        new THREE.Vector3(sx * 1.25, -0.18, -0.036),
      ]);
      const drapeGeo = new THREE.TubeGeometry(drapeCurve, 8, 0.034, 8, false);
      disposables.push(drapeGeo);
      headPivot.add(new THREE.Mesh(drapeGeo, mats.shemaghMat));
    }
  } else if (spec.gender === 'female') {
    const hMat = spec.attire === 'blazer_slate' ? mats.hijabSlateMat : mats.hijabDarkMat;
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.089, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.7),
      hMat
    );
    crown.scale.set(0.94, 1.08, 1.04);
    crown.rotation.x = -0.16;
    crown.position.set(0, 0.008, -0.012);
    disposables.push(crown.geometry);
    headPivot.add(crown);

    const neckWrap = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.02, 8, 18), hMat);
    neckWrap.rotation.x = Math.PI / 2 + 0.14;
    neckWrap.position.set(0, -0.078, -0.004);
    disposables.push(neckWrap.geometry);
    headPivot.add(neckWrap);
  } else {
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.082, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      mats.hairDarkMat
    );
    hairCrown.scale.set(0.91, 1.03, 0.92);
    hairCrown.rotation.x = -0.26;
    hairCrown.position.set(0, 0.015, -0.008);
    disposables.push(hairCrown.geometry);
    headPivot.add(hairCrown);
  }

  // Hanging arms for walking swing
  const buildWalkingArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.185, 1.32, 0);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.42, 6, 10), upperMat);
    sleeve.position.y = -0.25;
    sleeve.castShadow = true;
    disposables.push(sleeve.geometry);
    arm.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), mats.skinMat);
    hand.scale.set(0.85, 1.15, 0.85);
    hand.position.set(0, -0.5, 0.01);
    disposables.push(hand.geometry);
    arm.add(hand);

    return arm;
  };

  const leftArm = buildWalkingArm(-1);
  const rightArm = buildWalkingArm(1);
  bodyGroup.add(leftArm, rightArm);

  return { root: walkerRoot, bodyGroup, headPivot, leftLegPivot, rightLegPivot, leftArm, rightArm };
}

export function buildEmployeesAndDesks(textures: TextureLibrary): EmployeesBuildResult {
  const root = new THREE.Group();
  const actors: EmployeeActor[] = [];
  const hitProxies: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const walnutMat = new THREE.MeshStandardMaterial({
    map: textures.woodWalnut,
    color: 0xf2dfc9,
    roughness: 0.42,
    metalness: 0.05,
  });
  const warmOakMat = new THREE.MeshStandardMaterial({
    map: textures.woodWalnut,
    color: 0xf9e7cf,
    roughness: 0.4,
    metalness: 0.04,
  });
  const whiteDeskMat = new THREE.MeshStandardMaterial({ color: 0xf2eee8, roughness: 0.36 });
  const marbleFrontMat = new THREE.MeshStandardMaterial({
    map: textures.marbleWall,
    color: 0xf6f0e8,
    roughness: 0.22,
  });
  const bronzeMetalMat = new THREE.MeshStandardMaterial({
    color: 0x26201a,
    roughness: 0.28,
    metalness: 0.78,
  });
  const warmLedMat = new THREE.MeshStandardMaterial({
    color: 0xfff5db,
    emissive: 0xffc46b,
    emissiveIntensity: 2.6,
    roughness: 0.16,
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.46 });
  const meshFabricMat = new THREE.MeshStandardMaterial({ color: 0x1e2128, roughness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4db,
    roughness: 0.16,
    metalness: 0.94,
  });
  const monitorBackMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.34 });
  const blotterMat = new THREE.MeshStandardMaterial({ color: 0x191b20, roughness: 0.74 });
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

  const humanMats: HumanMaterialPack = {
    skinMat: new THREE.MeshStandardMaterial({ color: 0xc68e68, roughness: 0.64 }),
    faceMaleBeardMat: new THREE.MeshStandardMaterial({
      map: textures.faceMaleBeard,
      color: 0xffffff,
      roughness: 0.62,
    }),
    faceMaleCleanMat: new THREE.MeshStandardMaterial({
      map: textures.faceMaleClean,
      color: 0xffffff,
      roughness: 0.62,
    }),
    faceFemaleMat: new THREE.MeshStandardMaterial({
      map: textures.faceFemale,
      color: 0xffffff,
      roughness: 0.6,
    }),
    shemaghMat: new THREE.MeshStandardMaterial({
      map: textures.shemaghWeave,
      color: 0xffffff,
      roughness: 0.88,
    }),
    iqalMat: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5 }),
    hairDarkMat: new THREE.MeshStandardMaterial({ color: 0x1f1916, roughness: 0.78 }),
    suitDarkMat: new THREE.MeshStandardMaterial({
      map: textures.suitDarkTwill,
      color: 0xffffff,
      roughness: 0.84,
    }),
    suitNavyMat: new THREE.MeshStandardMaterial({
      map: textures.suitNavyTwill,
      color: 0xffffff,
      roughness: 0.84,
    }),
    suitCreamMat: new THREE.MeshStandardMaterial({
      map: textures.suitCreamTwill,
      color: 0xffffff,
      roughness: 0.86,
    }),
    thobeMat: new THREE.MeshStandardMaterial({
      map: textures.suitCreamTwill,
      color: 0xf9f6f0,
      roughness: 0.72,
    }),
    hijabDarkMat: new THREE.MeshStandardMaterial({
      map: textures.suitDarkTwill,
      color: 0xc8cbd2,
      roughness: 0.84,
    }),
    hijabSlateMat: new THREE.MeshStandardMaterial({
      map: textures.suitNavyTwill,
      color: 0xd0d4de,
      roughness: 0.84,
    }),
    shirtWhiteMat: new THREE.MeshStandardMaterial({ color: 0xf0ede6, roughness: 0.72 }),
    tieMat: new THREE.MeshStandardMaterial({ color: 0x7a3123, roughness: 0.56 }),
    trouserMat: new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.86 }),
  };

  const deskMap = new Map(DESKS.map((d) => [d.employeeId, d]));
  const roundedExecTopGeo = createRoundedDesktopGeometry(2.08, 0.96, 0.12, 0.055);
  const miniLeafGeo = new THREE.PlaneGeometry(0.14, 0.18);
  miniLeafGeo.translate(0, 0.09, 0);
  const shadowCircleGeo = new THREE.CircleGeometry(0.75, 18);
  disposables.push(roundedExecTopGeo, miniLeafGeo, shadowCircleGeo);

  for (let idx = 0; idx < EMPLOYEES.length; idx++) {
    const emp = EMPLOYEES[idx];
    const desk = deskMap.get(emp.id);
    if (!desk) continue;

    const unit = new THREE.Group();
    unit.position.set(desk.x, 0, desk.z);
    unit.rotation.y = desk.rotationY;

    // Grounded Contact Shadow beneath desk & chair
    const deskShadow = new THREE.Mesh(shadowCircleGeo, contactShadowMat);
    deskShadow.rotation.x = -Math.PI / 2;
    deskShadow.scale.set(desk.isExecutiveDesk ? 1.55 : 1.1, 0.95, 1);
    deskShadow.position.set(0, 0.021, -0.15);
    unit.add(deskShadow);

    const isCollectionsBoss = emp.departmentId === 'collections' && Boolean(desk.isExecutiveDesk);

    if (desk.isExecutiveDesk && isCollectionsBoss) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.06, 0.9), warmOakMat);
      top.position.set(0, 0.75, 0);
      top.castShadow = true;
      unit.add(top);

      const frontMod = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.66, 0.08), warmOakMat);
      frontMod.position.set(0, 0.38, 0.36);
      unit.add(frontMod);

      const sideReturn = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 1.15), warmOakMat);
      sideReturn.position.set(0.75, 0.36, -0.15);
      unit.add(sideReturn);
    } else if (desk.isExecutiveDesk) {
      const top = new THREE.Mesh(roundedExecTopGeo, walnutMat);
      top.position.set(0, 0.77, 0);
      top.castShadow = true;
      top.receiveShadow = true;
      unit.add(top);

      const coreApron = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.64, 0.68), walnutMat);
      coreApron.position.set(0, 0.39, 0.04);
      coreApron.castShadow = true;
      unit.add(coreApron);

      const marbleInlay = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.56, 0.055), marbleFrontMat);
      marbleInlay.position.set(0.06, 0.39, 0.38);
      unit.add(marbleInlay);

      const diagAccent = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.64, 0.06), warmLedMat);
      diagAccent.rotation.z = -0.44;
      diagAccent.position.set(0.42, 0.39, 0.4);
      unit.add(diagAccent);

      for (let f = 0; f < 6; f++) {
        const flute = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.56, 0.05), walnutMat);
        flute.position.set(-0.82 + f * 0.085, 0.39, 0.38);
        unit.add(flute);
      }

      const plinthLed = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.042, 0.042), warmLedMat);
      plinthLed.position.set(0, 0.042, 0.39);
      unit.add(plinthLed);

      const topLipLed = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.022, 0.04), warmLedMat);
      topLipLed.position.set(0, 0.715, 0.4);
      unit.add(topLipLed);

      const floorGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.35, 1.1),
        new THREE.MeshBasicMaterial({
          map: textures.floorLightStreak,
          transparent: true,
          opacity: 0.44,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      floorGlow.rotation.x = -Math.PI / 2;
      floorGlow.position.set(0, 0.022, 0.85);
      unit.add(floorGlow);

      const blotter = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.01, 0.36), blotterMat);
      blotter.position.set(0, 0.778, -0.08);
      unit.add(blotter);

      // Dual angled executive monitors spaced wide so executive face remains clearly visible
      for (const [mx, rotY] of [
        [-0.48, 0.28],
        [0.48, -0.28],
      ] as const) {
        const mGroup = new THREE.Group();
        mGroup.position.set(mx, 0.78, 0.14);
        mGroup.rotation.y = rotY;
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.12, 0.046), bronzeMetalMat);
        stand.position.y = 0.06;
        mGroup.add(stand);
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.27, 0.022), monitorBackMat);
        body.position.set(0, 0.22, 0);
        mGroup.add(body);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.24), execScreenMat);
        screen.rotation.y = Math.PI;
        screen.position.set(0, 0.22, -0.014);
        mGroup.add(screen);
        unit.add(mGroup);
      }

      // Alpha-cutout desktop foliage pot
      const deskPlant = new THREE.Group();
      deskPlant.position.set(-0.78, 0.78, 0.16);
      const dPot = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.042, 0.085, 12), plantPotMat);
      dPot.position.y = 0.042;
      deskPlant.add(dPot);
      for (let li = 0; li < 5; li++) {
        const lf = new THREE.Mesh(miniLeafGeo, deskFoliageMat);
        lf.position.y = 0.08;
        lf.rotation.set(0.32, (li / 5) * Math.PI * 2, 0);
        deskPlant.add(lf);
      }
      unit.add(deskPlant);

      if (emp.id === 'emp-mohammed') {
        const orchid = new THREE.Group();
        orchid.position.set(0.76, 0.78, 0.16);
        const oPot = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.078, 12), plantPotMat);
        oPot.position.y = 0.039;
        orchid.add(oPot);
        const oStem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.32, 6), bronzeMetalMat);
        oStem.position.y = 0.21;
        oStem.rotation.z = -0.18;
        orchid.add(oStem);
        for (let bi = 0; bi < 4; bi++) {
          const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), orchidWhiteMat);
          bloom.scale.set(1.2, 0.9, 0.45);
          bloom.position.set(0.032 + bi * 0.011, 0.24 + bi * 0.045, 0.01);
          orchid.add(bloom);
        }
        unit.add(orchid);
      }
    } else {
      const useWoodTop = ['quality', 'cx', 'tech_ai', 'collections'].includes(emp.departmentId);
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(1.48, 0.045, 0.72),
        useWoodTop ? warmOakMat : whiteDeskMat
      );
      top.position.set(0, 0.73, 0);
      top.castShadow = true;
      top.receiveShadow = true;
      unit.add(top);

      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.69, 0.62), whiteDeskMat);
      pedestal.position.set(0.5, 0.345, 0);
      pedestal.castShadow = true;
      unit.add(pedestal);
      for (let d = 0; d < 3; d++) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.012, 0.01), bronzeMetalMat);
        seam.position.set(0.5, 0.22 + d * 0.2, -0.312);
        unit.add(seam);
      }

      const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.71, 0.62), bronzeMetalMat);
      leftLeg.position.set(-0.68, 0.355, 0);
      leftLeg.castShadow = true;
      unit.add(leftLeg);

      const staffBlotter = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.008, 0.32), blotterMat);
      staffBlotter.position.set(0.04, 0.756, -0.08);
      unit.add(staffBlotter);

      // Brushed dark office waste bin beside desk leg (matches video 00:12 & 00:16)
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.088, 0.28, 12), monitorBackMat);
      bin.position.set(-0.84, 0.14, -0.2);
      bin.castShadow = true;
      unit.add(bin);

      // Sleek staff widescreen monitor offset left so staff member's face stays unobstructed
      const mStand = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.045), bronzeMetalMat);
      mStand.position.set(-0.35, 0.79, 0.15);
      unit.add(mStand);
      const mBody = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.29, 0.022), monitorBackMat);
      mBody.position.set(-0.35, 0.96, 0.15);
      mBody.rotation.y = 0.34;
      mBody.castShadow = true;
      unit.add(mBody);
      const mScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.26), staffScreenMat);
      mScreen.rotation.y = Math.PI + 0.34;
      mScreen.position.set(-0.355, 0.96, 0.135);
      unit.add(mScreen);

      const miniPot = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.07, 10), plantPotMat);
      miniPot.position.set(-0.58, 0.785, 0.15);
      unit.add(miniPot);
      for (let li = 0; li < 4; li++) {
        const lf = new THREE.Mesh(miniLeafGeo, deskFoliageMat);
        lf.position.set(-0.58, 0.815, 0.15);
        lf.scale.set(0.75, 0.75, 0.75);
        lf.rotation.set(0.35, (li / 4) * Math.PI * 2, 0);
        unit.add(lf);
      }
    }

    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.015, 0.13), monitorBackMat);
    kb.position.set(-0.04, desk.isExecutiveDesk ? 0.785 : 0.758, -0.1);
    unit.add(kb);
    const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.018, 0.088), monitorBackMat);
    mouse.position.set(0.22, desk.isExecutiveDesk ? 0.785 : 0.758, -0.1);
    unit.add(mouse);

    const isExecDesk = Boolean(desk.isExecutiveDesk);
    const npTex = createNameplateTexture(emp.firstName, emp.title, isExecDesk);
    disposables.push(npTex);
    const npGroup = new THREE.Group();
    npGroup.position.set(isExecDesk ? 0.66 : 0.44, isExecDesk ? 0.85 : 0.81, 0.28);
    const npBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.045), bronzeMetalMat);
    npGroup.add(npBody);
    const npFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.115),
      new THREE.MeshBasicMaterial({ map: npTex })
    );
    npFace.position.z = 0.024;
    npGroup.add(npFace);
    unit.add(npGroup);

    const chair = buildSculptedChair(isExecDesk, leatherMat, meshFabricMat, chromeMat);
    chair.position.set(0, 0, -0.54);
    unit.add(chair);

    const { group: person, headPivot, rightArm, leftArm } = buildRealisticHumanFigure(emp, humanMats);
    person.position.set(0, 0, -0.48);
    unit.add(person);

    const hitProxy = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.5, 0.95),
      new THREE.MeshBasicMaterial({ visible: false })
    );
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
      rightArm,
      leftArm,
      phase: idx * 0.73,
    });
  }

  // 8 Natural Walking Corridor Employees patrolling unobstructed marble aisles
  const walkerSpecs: WalkerAppearance[] = [
    {
      gender: 'male',
      attire: 'thobe_shemagh',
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
      attire: 'abaya_formal',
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
      attire: 'suit_navy',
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
      attire: 'blazer_slate',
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
      attire: 'thobe_shemagh',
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
      attire: 'abaya_formal',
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
      attire: 'suit_charcoal',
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
      attire: 'blazer_cream',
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
    // Main Entrance & Grand Concourse Saudi Executive Colleagues (matching video 00:01-00:04)
    {
      gender: 'male',
      attire: 'thobe_shemagh',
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
      attire: 'thobe_shemagh',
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
    const built = buildStandingWalkerFigure(spec, humanMats, contactShadowMat, disposables);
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

  const updateAnimations = (elapsedSec: number) => {
    for (const actor of actors) {
      const t = elapsedSec + actor.phase;
      actor.headPivot.rotation.y = Math.sin(t * 0.72) * 0.11;
      actor.headPivot.rotation.x = Math.sin(t * 1.05) * 0.035;
      actor.rightArm.rotation.x = Math.sin(t * 4.0) * 0.03;
      actor.leftArm.rotation.x = Math.cos(t * 3.6) * 0.025;
    }

    for (const w of walkers) {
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

      const wx = p0.x + (p1.x - p0.x) * u;
      const wz = p0.z + (p1.z - p0.z) * u;
      w.root.position.set(wx, 0, wz);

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
      w.headPivot.rotation.y = Math.sin((elapsedSec + w.phaseOffset) * 0.65) * 0.14;
    }
  };

  return {
    root,
    actors,
    walkers,
    hitProxies,
    updateAnimations,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
