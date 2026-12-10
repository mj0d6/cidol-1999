import * as THREE from 'three';

/**
 * Three independent, fully three-dimensional botanical assets modelled after the
 * user's Monstera / Areca palm / Bird-of-Paradise references.
 * These are geometry + vertex-colour PBR, not camera-facing image billboards.
 * They deliberately use no paid, expiring, or cross-origin asset URL.
 */
export type ReferencePlantKind = 'monstera' | 'areca' | 'bird-of-paradise';

type MeshResource = { dispose: () => void };
const PI2 = Math.PI * 2;
function random(seed: number): () => number {
  let n = (Math.floor(seed * 10000) + 0x9e3779b9) >>> 0;
  return () => { n ^= n << 13; n ^= n >>> 17; n ^= n << 5; return (n >>> 0) / 4294967296; };
}
function addResource<T extends MeshResource>(r: T, resources: MeshResource[]): T {
  resources.push(r);
  return r;
}
function stemBetween(a: THREE.Vector3, b: THREE.Vector3, radius: number, material: THREE.Material,
  shadow: boolean, resources: MeshResource[]): THREE.Mesh {
  const d = b.clone().sub(a), geo = addResource(new THREE.CylinderGeometry(radius * 0.73, radius, d.length(), 7), resources);
  const stem = new THREE.Mesh(geo, material);
  stem.position.copy(a).addScaledVector(d, 0.5);
  stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  stem.castShadow = shadow;
  return stem;
}
function leafGeometry(length: number, halfWidth: number, style: 'monstera' | 'bird' | 'palm',
  seed: number, resources: MeshResource[]): THREE.BufferGeometry {
  const rand = random(seed);
  const steps = style === 'palm' ? 9 : 16;
  const across = style === 'palm' ? 2 : 8;
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  const base = new THREE.Color(style === 'monstera' ? 0x205f32 : style === 'bird' ? 0x225a28 : 0x346b33);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const outline = style === 'monstera'
      ? Math.pow(Math.sin(Math.PI * t), 0.70) * (1.08 - 0.24 * t)
      : style === 'bird'
        ? Math.pow(Math.sin(Math.PI * t), 0.66) * (0.72 + 0.22 * t)
        : Math.pow(Math.sin(Math.PI * t), 0.85);
    for (let j = 0; j <= across; j++) {
      const s = (j / across) * 2 - 1;
      let width = outline;
      // Monstera split leaves: paired V-shaped notches reaching in from the edge.
      if (style === 'monstera' && Math.abs(s) > 0.42) {
        for (const split of [0.30, 0.47, 0.64, 0.80]) {
          const dt = Math.abs(t - split);
          if (dt < 0.043) width *= 0.45 + 0.55 * dt / 0.043;
        }
      }
      const x = s * halfWidth * width;
      const arch = style === 'bird' ? 0.10 : style === 'monstera' ? 0.17 : 0.11;
      const y = t * length;
      const z = -Math.sin(Math.PI * t) * arch * length
        + Math.pow(Math.abs(s), 1.55) * halfWidth * 0.30
        + 0.04 * length * t * t;
      vertices.push(x, y, z);
      const vein = Math.exp(-Math.pow(s / 0.13, 2)) * 0.22;
      const rib = 0.06 * Math.sin(t * 50 + seed) * Math.cos(s * 13);
      const variation = (rand() - 0.5) * 0.12;
      const col = base.clone().offsetHSL((rand() - 0.5) * 0.025, variation * 0.4, vein + rib + variation);
      colors.push(col.r, col.g, col.b);
      if (i < steps && j < across) {
        const a = i * (across + 1) + j, b = a + across + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const geo = addResource(new THREE.BufferGeometry(), resources);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
function makeLeaf(g: THREE.Group, base: THREE.Vector3, tip: THREE.Vector3,
  width: number, kind: 'monstera' | 'bird' | 'palm', seed: number,
  leafMat: THREE.Material, stemMat: THREE.Material, resources: MeshResource[], shadow: boolean): void {
  const d = tip.clone().sub(base);
  const length = d.length();
  const blade = new THREE.Mesh(leafGeometry(length, width, kind, seed, resources), leafMat);
  blade.position.copy(base);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  blade.quaternion.copy(q);
  blade.rotateY((seed % 11 - 5) * 0.10);
  blade.castShadow = shadow;
  blade.receiveShadow = false;
  g.add(blade);
  if (kind !== 'palm') {
    const ribEnd = base.clone().lerp(tip, 0.96);
    const rib = stemBetween(base, ribEnd, kind === 'bird' ? 0.0018 : 0.0014, stemMat, false, resources);
    g.add(rib);
  }
}
function createPot(kind: ReferencePlantKind, g: THREE.Group, resources: MeshResource[], shadow: boolean): void {
  const faceted = kind !== 'areca';
  const potColor = kind === 'monstera' ? 0xd6c3a7 : kind === 'areca' ? 0xc7c4bd : 0xae7e44;
  const mat = addResource(new THREE.MeshPhysicalMaterial({
    color: potColor, roughness: kind === 'areca' ? 0.37 : 0.51, metalness: kind === 'bird-of-paradise' ? 0.18 : 0,
    clearcoat: kind === 'areca' ? 0.25 : 0.11, clearcoatRoughness: 0.45
  }), resources);
  const pot = new THREE.Mesh(addResource(new THREE.LatheGeometry([
    new THREE.Vector2(0, 0.025),
    new THREE.Vector2(0.107, 0.025),
    new THREE.Vector2(0.14, 0.075),
    new THREE.Vector2(0.146, 0.16),
    new THREE.Vector2(0.128, 0.245),
    new THREE.Vector2(0.12, 0.252),
    new THREE.Vector2(0.113, 0.245),
    new THREE.Vector2(0.113, 0.223),
  ], faceted ? 8 : 32), resources), mat);
  pot.castShadow = shadow;
  pot.receiveShadow = shadow;
  g.add(pot);
  const soil = new THREE.Mesh(
    addResource(new THREE.CircleGeometry(0.113, 24), resources),
    addResource(new THREE.MeshStandardMaterial({ color: 0x5a5040, roughness: 1, side: THREE.DoubleSide }), resources)
  );
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.231;
  g.add(soil);
  const rand = random(kind === 'areca' ? 64 : 91);
  const stoneGeo = addResource(new THREE.IcosahedronGeometry(0.007, 0), resources);
  const stoneMat = addResource(new THREE.MeshStandardMaterial({ color: 0xe0dbcc, roughness: 0.96 }), resources);
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, 32);
  const obj = new THREE.Object3D();
  for (let i = 0; i < 32; i++) {
    const a = rand() * PI2, r = Math.sqrt(rand()) * 0.107;
    obj.position.set(Math.cos(a) * r, 0.236, Math.sin(a) * r);
    obj.rotation.set(rand(), rand(), rand());
    obj.scale.setScalar(0.6 + rand() * 0.8);
    obj.updateMatrix();
    stones.setMatrixAt(i, obj.matrix);
  }
  stones.instanceMatrix.needsUpdate = true;
  g.add(stones);
}
/** Return an independent planted species. Height is the total approximate scene height. */
export function createReferencePlant(kind: ReferencePlantKind, height: number, phase: number,
  shadow: boolean, resources: MeshResource[]): { group: THREE.Group; foliage: THREE.Group } {
  const main = new THREE.Group();
  main.name = 'reference-plant-' + kind;
  main.scale.setScalar(height);
  createPot(kind, main, resources, shadow);
  const foliage = new THREE.Group();
  main.add(foliage);
  const stemMat = addResource(new THREE.MeshStandardMaterial({
    color: kind === 'areca' ? 0x6b7040 : 0x477342, roughness: 0.83
  }), resources);
  const leafMat = addResource(new THREE.MeshPhysicalMaterial({
    color: 0xffffff, vertexColors: true, side: THREE.DoubleSide,
    roughness: kind === 'bird-of-paradise' ? 0.30 : 0.41,
    metalness: 0, clearcoat: kind === 'bird-of-paradise' ? 0.40 : 0.24, clearcoatRoughness: 0.29
  }), resources);
  const rand = random(phase + 11.17);
  const start = new THREE.Vector3(0, 0.236, 0);
  if (kind === 'monstera') {
    // Broad heart-shaped leaves with true three-dimensional split silhouettes.
    for (let n = 0; n < 13; n++) {
      const t = n / 13, angle = n * 2.39996 + phase * 0.3;
      const reach = 0.20 + 0.19 * rand();
      const top = 0.57 + 0.38 * rand() - 0.13 * t;
      const junction = new THREE.Vector3(Math.cos(angle) * reach * 0.40,
        0.43 + 0.19 * rand(), Math.sin(angle) * reach * 0.40);
      const tip = new THREE.Vector3(Math.cos(angle) * reach, top, Math.sin(angle) * reach);
      foliage.add(stemBetween(start, junction, 0.004 + 0.001 * rand(), stemMat, shadow, resources));
      foliage.add(stemBetween(junction, tip.clone().lerp(junction, 0.42), 0.0028, stemMat, false, resources));
      makeLeaf(foliage, junction, tip, 0.105 + 0.065 * rand(), 'monstera',
        55 + n * 13, leafMat, stemMat, resources, shadow);
    }
  } else if (kind === 'bird-of-paradise') {
    // Upright Strelitzia fan with rigid glossy paddle leaves, offset front/back.
    for (let n = 0; n < 12; n++) {
      const a = n * 2.39996 + phase * 0.22, spread = 0.11 + 0.20 * rand();
      const tip = new THREE.Vector3(Math.cos(a) * spread, 0.58 + 0.41 * rand(),
        Math.sin(a) * spread);
      const bladeStart = start.clone().lerp(tip, 0.42);
      foliage.add(stemBetween(start, bladeStart, 0.006 - n * 0.00011, stemMat, shadow, resources));
      makeLeaf(foliage, bladeStart, tip, 0.067 + 0.040 * rand(),
        'bird', 141 + n * 17, leafMat, stemMat, resources, shadow);
    }
  } else {
    // Arching pinnate fronds made of separate narrow leaflets along real stems.
    const trunkMat = addResource(new THREE.MeshStandardMaterial({ color: 0x8a7854, roughness: 0.96 }), resources);
    foliage.add(stemBetween(start, new THREE.Vector3(0, 0.55, 0), 0.014, trunkMat, shadow, resources));
    const leafletGeo = leafGeometry(0.11, 0.008, 'palm', 77, resources);
    const leaflets = new THREE.InstancedMesh(leafletGeo, leafMat, 13 * 24);
    const obj = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    let idx = 0;
    for (let frond = 0; frond < 13; frond++) {
      const angle = frond * 2.39996 + phase, spread = 0.32 + 0.09 * rand();
      const tipY = 0.62 + (frond % 4) * 0.05;
      const from = new THREE.Vector3(0, 0.54, 0);
      const control = new THREE.Vector3(Math.cos(angle) * spread * 0.55, tipY + 0.25, Math.sin(angle) * spread * 0.55);
      const to = new THREE.Vector3(Math.cos(angle) * spread, tipY - 0.12, Math.sin(angle) * spread);
      const curve = new THREE.QuadraticBezierCurve3(from, control, to);
      const rachis = new THREE.Mesh(addResource(new THREE.TubeGeometry(curve, 17, 0.0024, 5, false), resources), stemMat);
      foliage.add(rachis);
      for (let tIdx = 0; tIdx < 12; tIdx++) {
        const t = (tIdx + 1) / 13, p = curve.getPoint(t);
        const tangent = curve.getTangent(t).normalize();
        for (const side of [-1, 1]) {
          const radial = new THREE.Vector3(-Math.sin(angle) * side, 0, Math.cos(angle) * side);
          const length = (0.070 + 0.090 * Math.sin(Math.PI * t)) * (0.85 + rand() * 0.30);
          const direction = radial.multiplyScalar(0.94).addScaledVector(tangent, 0.34)
            .add(new THREE.Vector3(0, -0.26 + (1 - t) * 0.32, 0)).normalize();
          obj.position.copy(p);
          obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
          obj.scale.set(0.9 + rand() * 0.45, length / 0.11, 1);
          obj.updateMatrix();
          leaflets.setMatrixAt(idx, obj.matrix);
          tmpColor.setHSL(0.28 + rand() * 0.04, 0.40 + rand() * 0.16, 0.77 + rand() * 0.14);
          leaflets.setColorAt(idx, tmpColor);
          idx++;
        }
      }
    }
    leaflets.instanceMatrix.needsUpdate = true;
    leaflets.instanceColor!.needsUpdate = true;
    leaflets.castShadow = shadow;
    leaflets.computeBoundingSphere();
    foliage.add(leaflets);
  }
  return { group: main, foliage };
}
