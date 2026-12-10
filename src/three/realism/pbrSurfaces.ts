import * as THREE from 'three';
import type { TextureLibrary } from '../textures';
import type { QualityTier } from '../environment';
import { REALISM_BASE, loadRealismManifest, type RealismTextureSet } from './manifest';

type SurfaceKey = 'floor' | 'wall' | 'wood' | 'plaza' | 'ceiling';

interface Binding {
  key: SurfaceKey;
  sources: THREE.Texture[];
  /** Scalar roughness used together with the real roughness map (map value is multiplied by this). */
  roughness: number;
  normalScale: number;
  aoIntensity: number;
}

function matchingMaterials(root: THREE.Object3D, source: THREE.Texture): THREE.MeshStandardMaterial[] {
  const found = new Set<THREE.MeshStandardMaterial>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial && mat.map === source) found.add(mat);
    }
  });
  return found.size ? [...found] : [];
}

function loadTexture(loader: THREE.TextureLoader, url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
}

type Saved = {
  map: THREE.Texture | null;
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
  aoMap: THREE.Texture | null;
  normalScale: THREE.Vector2;
  roughness: number;
  aoMapIntensity: number;
  color: THREE.Color;
};

/**
 * Swaps the procedural canvas textures of the key architectural surfaces for real
 * photographic PBR sets (Poly Haven, CC0): diffuse + GL normal + roughness + AO.
 * Surfaces are found by texture identity, so geometry, UVs and layout are untouched.
 * Anything missing or failing to load leaves the original material exactly as it was.
 */
export function enhancePhotographicSurfaces(
  root: THREE.Object3D,
  renderer: THREE.WebGLRenderer,
  textures: TextureLibrary,
  tier: QualityTier
): () => void {
  if (tier === 'software') return () => {};

  const bindings: Binding[] = [
    { key: 'floor', sources: [textures.marbleFloor], roughness: 0.9, normalScale: 0.5, aoIntensity: 0.6 },
    { key: 'wall', sources: [textures.marbleWall, textures.marbleBackWallVray], roughness: 1.0, normalScale: 0.8, aoIntensity: 0.7 },
    { key: 'wood', sources: [textures.woodWalnut], roughness: 1.0, normalScale: 1.0, aoIntensity: 0.8 },
    { key: 'plaza', sources: [textures.plazaStone], roughness: 1.0, normalScale: 1.0, aoIntensity: 0.8 },
    { key: 'ceiling', sources: [textures.ceilingVray], roughness: 1.0, normalScale: 0.8, aoIntensity: 0.6 },
  ];

  const res: '1k' | '2k' = tier === 'high' ? '2k' : '1k';
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), tier === 'high' ? 8 : 4);
  const loader = new THREE.TextureLoader();
  const owned = new Set<THREE.Texture>();
  const saved = new Map<THREE.MeshStandardMaterial, Saved>();
  let active = true;

  void loadRealismManifest().then(async (manifest) => {
    if (!manifest?.textures || !active) return;
    for (const b of bindings) {
      const set: RealismTextureSet | undefined = manifest.textures[b.key];
      const files = set?.[res] ?? set?.['1k'];
      if (!set || !files?.diff) continue;

      for (const source of b.sources) {
        const mats = matchingMaterials(root, source);
        if (!mats.length) continue;
        try {
          const [diff, nor, rough, ao] = await Promise.all([
            loadTexture(loader, REALISM_BASE + files.diff),
            files.nor ? loadTexture(loader, REALISM_BASE + files.nor) : Promise.resolve(null),
            files.rough ? loadTexture(loader, REALISM_BASE + files.rough) : Promise.resolve(null),
            files.ao ? loadTexture(loader, REALISM_BASE + files.ao) : Promise.resolve(null),
          ]);
          const loaded = [diff, nor, rough, ao].filter((t): t is THREE.Texture => !!t);
          for (const t of loaded) owned.add(t);
          if (!active) return;

          for (const t of loaded) {
            t.wrapS = source.wrapS;
            t.wrapT = source.wrapT;
            t.repeat.copy(source.repeat);
            t.offset.copy(source.offset);
            t.anisotropy = aniso;
            t.needsUpdate = true;
          }
          diff.colorSpace = THREE.SRGBColorSpace;
          for (const t of [nor, rough, ao]) if (t) t.colorSpace = THREE.NoColorSpace;

          for (const mat of mats) {
            if (!saved.has(mat)) {
              saved.set(mat, {
                map: mat.map, normalMap: mat.normalMap, roughnessMap: mat.roughnessMap,
                aoMap: mat.aoMap, normalScale: mat.normalScale.clone(), roughness: mat.roughness,
                aoMapIntensity: mat.aoMapIntensity, color: mat.color.clone(),
              });
            }
            mat.map = diff;
            if (nor) { mat.normalMap = nor; mat.normalScale.set(b.normalScale, b.normalScale); }
            // The photographic roughness map now carries the detail; scalar only scales it.
            if (rough) { mat.roughnessMap = rough; mat.roughness = b.roughness; }
            if (ao) { mat.aoMap = ao; mat.aoMapIntensity = b.aoIntensity; }
            mat.color.setHex(0xffffff);
            mat.userData.realismSurface = true; // lets the legacy tevy swap skip this material
            mat.needsUpdate = true;
          }
        } catch (error) {
          console.warn('Photographic surface unavailable, keeping procedural:', b.key, error);
        }
      }
    }
  });

  return () => {
    active = false;
    for (const [mat, s] of saved) {
      mat.map = s.map; mat.normalMap = s.normalMap; mat.roughnessMap = s.roughnessMap;
      mat.aoMap = s.aoMap; mat.normalScale.copy(s.normalScale); mat.roughness = s.roughness;
      mat.aoMapIntensity = s.aoMapIntensity; mat.color.copy(s.color);
      delete mat.userData.realismSurface;
      mat.needsUpdate = true;
    }
    for (const t of owned) t.dispose();
  };
}
