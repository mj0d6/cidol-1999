import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import type { TextureLibrary } from './textures';
import type { QualityTier } from './environment';

// CC0 photographed architectural materials with compressed PBR texture sets:
// https://tevy.dev/docs -- no subscription or API key required.
const MATERIAL_BASE = 'https://tevy.dev/materials';

type MaterialSet = {
  name: string;
  mapTexture: THREE.Texture;
  normalTexture: THREE.Texture;
  roughnessTexture: THREE.Texture;
};

function matchingMaterials(root: THREE.Object3D, source: THREE.Texture): THREE.MeshStandardMaterial[] {
  const found = new Set<THREE.MeshStandardMaterial>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial && mat.map === source) found.add(mat);
    }
  });
  return [...found];
}

/**
 * Stream real photographic stone/plaster PBR textures on compatible GPUs.
 * Restore procedural maps on network failure and when the scene unmounts.
 */
export function enhanceArchitecturalMaterials(
  root: THREE.Object3D,
  renderer: THREE.WebGLRenderer,
  textures: TextureLibrary,
  qualityTier: QualityTier
): () => void {
  if (qualityTier === 'software') return () => {};
  const ktx2 = new KTX2Loader()
    .setTranscoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/basis/')
    .detectSupport(renderer);

  const sets: Array<{ name: string; base: string; matches: THREE.MeshStandardMaterial[] }> = [
    {
      name: 'photographic-exterior-paving',
      base: MATERIAL_BASE + '/paving-slabs/v1',
      matches: matchingMaterials(root, textures.plazaStone),
    },
    {
      name: 'photographic-ceiling-plaster',
      base: MATERIAL_BASE + '/white-plaster/v1',
      matches: matchingMaterials(root, textures.ceilingVray),
    },
  ];

  let active = true;
  const disposables = new Set<THREE.Texture>();
  const originals = new Map<THREE.MeshStandardMaterial, {
    map: THREE.Texture | null;
    normalMap: THREE.Texture | null;
    roughnessMap: THREE.Texture | null;
    color: THREE.Color;
    roughness: number;
  }>();

  for (const set of sets) {
    if (!set.matches.length) continue;
    const dimension = qualityTier === 'balanced' ? '1k' : '2k';
    const repeat = set.matches[0].map?.repeat.clone() ?? new THREE.Vector2(1, 1);
    const oldWrapS = set.matches[0].map?.wrapS ?? THREE.RepeatWrapping;
    const oldWrapT = set.matches[0].map?.wrapT ?? THREE.RepeatWrapping;
    const load = (kind: string) =>
      new Promise<THREE.Texture>((resolve, reject) => {
        ktx2.load(set.base + '/' + kind + '-' + dimension + '.ktx2', resolve, undefined, reject);
      });

    void Promise.all([load('color'), load('normal'), load('orm')])
      .then(([map, normal, orm]) => {
        for (const tex of [map, normal, orm]) disposables.add(tex);
        if (!active) return;
        for (const tex of [map, normal, orm]) {
          tex.wrapS = oldWrapS;
          tex.wrapT = oldWrapT;
          tex.repeat.copy(repeat);
          tex.anisotropy = qualityTier === 'balanced' ? 4 : 8;
          tex.needsUpdate = true;
        }
        map.colorSpace = THREE.SRGBColorSpace;
        normal.colorSpace = THREE.NoColorSpace;
        orm.colorSpace = THREE.NoColorSpace;

        for (const mat of set.matches) {
          if (mat.userData.realismSurface) continue; // already upgraded by realism/pbrSurfaces
          if (!originals.has(mat)) {
            originals.set(mat, {
              map: mat.map,
              normalMap: mat.normalMap,
              roughnessMap: mat.roughnessMap,
              color: mat.color.clone(),
              roughness: mat.roughness,
            });
          }
          mat.map = map;
          mat.normalMap = normal;
          // tevy ORM textures store roughness in green; Three.js reads
          // roughnessMap green channel natively.
          mat.roughnessMap = orm;
          mat.roughness = 0.86;
          mat.color.setHex(0xffffff);
          mat.needsUpdate = true;
        }
      })
      .catch((error) => {
        // A failed remote material leaves all original surfaces unchanged.
        console.warn('CC0 photographic material unavailable:', set.name, error);
      });
  }

  return () => {
    active = false;
    for (const [mat, original] of originals) {
      mat.map = original.map;
      mat.normalMap = original.normalMap;
      mat.roughnessMap = original.roughnessMap;
      mat.color.copy(original.color);
      mat.roughness = original.roughness;
      mat.needsUpdate = true;
    }
    for (const tex of disposables) tex.dispose();
    ktx2.dispose();
  };
}
