import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { QualityTier } from './environment';
import { REALISM_BASE, loadRealismManifest, realismEnabled, type RealismManifest } from './realism/manifest';

/**
 * Version-pinned, CC0 real-world models. Existing handcrafted geometry stays as
 * a resilient offline fallback. Only decorative meshes are swapped; interactive
 * desks, employee hit targets, labels and the building shell remain untouched.
 * Asset sources and licenses: https://tevy.dev/docs and
 * https://mint.gg/free-3d-models (both CC0 1.0).
 */
const FREE_MODELS = [
  // Locally generated GLB meshes from the supplied three-species plant reference.
  { role: 'reference-monstera', url: '/models/monstera.glb', mobile: '/models/monstera.glb' },
  { role: 'reference-areca', url: '/models/areca.glb', mobile: '/models/areca.glb' },
  { role: 'reference-bird-of-paradise', url: '/models/bird-of-paradise.glb', mobile: '/models/bird-of-paradise.glb' },
  { role: 'office-chair', url: 'https://tevy.dev/models/office-chair/v1/lod0.glb', mobile: 'https://tevy.dev/models/office-chair/v1/lod1.glb' },
  { role: 'potted-houseplant', url: 'https://tevy.dev/models/potted-houseplant/v1/lod0.glb', mobile: 'https://tevy.dev/models/potted-houseplant/v1/lod1.glb' },
  { role: 'garden-tree', url: 'https://tevy.dev/models/olive-tree/v1/lod0.glb', mobile: 'https://tevy.dev/models/olive-tree/v1/lod1.glb' },
  { role: 'garden-shrub', url: 'https://tevy.dev/models/hazel-shrub/v1/lod0.glb', mobile: 'https://tevy.dev/models/hazel-shrub/v1/lod1.glb' },
  { role: 'lounge-sofa', url: 'https://tevy.dev/models/sofa/v1/lod0.glb', mobile: 'https://tevy.dev/models/sofa/v1/lod1.glb' },
  // Roles that only have a local Poly Haven model (see scripts/fetch-realism-assets.mjs).
  { role: 'lounge-chair', url: '', mobile: '' },
  { role: 'corridor-man', url: 'https://cdn.mint.gg/owned-artifacts/cd3a456eccc450a97e212178685445c48858527a03cfedf7b5aeef6e11e2436b', mobile: 'https://cdn.mint.gg/owned-artifacts/cd3a456eccc450a97e212178685445c48858527a03cfedf7b5aeef6e11e2436b' },
  { role: 'corridor-woman', url: 'https://cdn.mint.gg/owned-artifacts/5b55e5e388b7e5b755f656a861e523b893d274d20009e45700fb92cfe007f0d8', mobile: 'https://cdn.mint.gg/owned-artifacts/5b55e5e388b7e5b755f656a861e523b893d274d20009e45700fb92cfe007f0d8' },
] as const;

interface SwapTarget extends THREE.Object3D {
  userData: THREE.Object3D['userData'] & {
    freeAssetRole?: string;
    freeAssetHeight?: number;
  };
}

function disposeTemplate(model: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    geometries.add(node.geometry);
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) if (mat) materials.add(mat);
  });
  for (const mat of materials) {
    for (const value of Object.values(mat)) {
      if (value instanceof THREE.Texture) textures.add(value);
    }
    mat.dispose();
  }
  for (const tex of textures) tex.dispose();
  for (const geo of geometries) geo.dispose();
}

/**
 * Replaces primitives only after an asset is decoded and validated.
 * Loading happens asynchronously and never blocks the first rendered frame.
 * Mobile uses lightweight LOD1 models and caps repetitions to avoid GPU crashes.
 */
export function enhanceSceneWithFreeModels(
  root: THREE.Object3D,
  castShadows: boolean,
  qualityTier: QualityTier = 'high',
  renderer?: THREE.WebGLRenderer
): () => void {
  if (qualityTier === 'software') return () => {};
  const mobile = qualityTier === 'balanced';
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  // tevy GLBs use Basis/KTX2 textures, so MeshoptDecoder alone cannot load them.
  // Pin the Basis runtime to the renderer's installed Three.js version.
  const ktx2 = renderer
    ? new KTX2Loader()
        .setTranscoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/basis/')
        .detectSupport(renderer)
    : null;
  if (ktx2) loader.setKTX2Loader(ktx2);
  const targets = new Map<string, SwapTarget[]>();

  root.traverse((node) => {
    const target = node as SwapTarget;
    const role = target.userData.freeAssetRole;
    if (!role) return;
    const list = targets.get(role) ?? [];
    list.push(target);
    targets.set(role, list);
  });

  let active = true;
  const templates: THREE.Object3D[] = [];
  const swaps: Array<{ target: SwapTarget; asset: THREE.Object3D; originals: THREE.Object3D[] }> = [];

  const startLoading = (manifest: RealismManifest | null) => {
  for (const source of FREE_MODELS) {
    const candidates = targets.get(source.role);
    if (!candidates?.length) continue;

    // Prefer a real (Poly Haven, CC0) model downloaded by scripts/fetch-realism-assets.mjs.
    const local = manifest?.models?.[source.role];
    const sourceUrl = local
      ? REALISM_BASE + local.url
      : mobile ? source.mobile : source.url;
    if (!sourceUrl) continue;

    const cap = mobile
      ? source.role === 'office-chair' ? 22
        : source.role === 'garden-tree' ? 12
        : local && source.role.startsWith('reference-') ? 8
        : 18
      : Number.POSITIVE_INFINITY;

    loader.load(
      sourceUrl,
      ({ scene: template }) => {
        if (!active) {
          disposeTemplate(template);
          return;
        }

        const bounds = new THREE.Box3().setFromObject(template);
        const extent = bounds.getSize(new THREE.Vector3());
        if (bounds.isEmpty() || !Number.isFinite(extent.y) || extent.y < 0.05) {
          disposeTemplate(template);
          return;
        }

        templates.push(template);
        const center = bounds.getCenter(new THREE.Vector3());
        const targetList = candidates.slice(0, cap);
        for (const target of targetList) {
          const height = Number(target.userData.freeAssetHeight ?? 1);
          if (!Number.isFinite(height) || height <= 0) continue;
          const scale = height / extent.y;
          const asset = template.clone(true);
          asset.scale.setScalar(scale);

          // Put the object's base at local y=0 and center it in the parent.
          asset.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
          asset.traverse((node) => {
            if (!(node instanceof THREE.Mesh)) return;
            node.castShadow = castShadows && (!mobile || source.role === 'office-chair' || source.role.startsWith('corridor-'));
            node.receiveShadow = castShadows && !mobile;
            // Real scanned/photo-textured leaf and bark materials retain their authored
            // PBR appearance; only make leaf cards double-sided when necessary.
            if (source.role === 'garden-tree' || source.role === 'potted-houseplant' || source.role === 'garden-shrub' || source.role.startsWith('reference-')) {
              const materials = Array.isArray(node.material) ? node.material : [node.material];
              for (const material of materials) {
                if (material instanceof THREE.MeshStandardMaterial) {
                  if (material.map && (material.transparent || material.alphaTest > 0)) material.side = THREE.DoubleSide;
                }
              }
            }
            node.frustumCulled = true;
          });

          const originals = [...target.children];
          for (const child of originals) child.visible = false;
          target.add(asset);
          swaps.push({ target, asset, originals });
        }
      },
      undefined,
      (error) => {
        // Keep original objects when offline, CDN errors or GPU decoding fail.
        console.warn('CC0 model unavailable; using procedural fallback:', source.role, error);
      }
    );
  }
  };

  if (realismEnabled()) {
    void loadRealismManifest().then((manifest) => { if (active) startLoading(manifest); });
  } else {
    startLoading(null);
  }

  return () => {
    active = false;
    for (const { target, asset, originals } of swaps) {
      target.remove(asset);
      for (const original of originals) original.visible = true;
    }
    // Cloned models share GLB geometry, materials and textures with the template.
    for (const template of templates) disposeTemplate(template);
    swaps.length = 0;
    templates.length = 0;
    ktx2?.dispose();
  };
}
