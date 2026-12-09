import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Free CC0 GLB replacements. Pinned URLs are stable, publicly documented
 * by tevy.dev. The procedural scene stays intact as a fallback if an asset
 * fails to download or the browser lacks network access.
 *
 * Licensing: https://tevy.dev/docs (CC0 1.0, no paid services).
 */
const FREE_MODELS = [
  {
    role: 'office-chair',
    url: 'https://tevy.dev/models/office-chair/v1/lod0.glb',
  },
  {
    role: 'potted-houseplant',
    url: 'https://tevy.dev/models/potted-houseplant/v1/lod0.glb',
  },
  {
    role: 'garden-tree',
    url: 'https://tevy.dev/models/olive-tree/v1/lod0.glb',
  },
] as const;

interface SwapTarget extends THREE.Object3D {
  userData: THREE.Object3D['userData'] & {
    freeAssetRole?: string;
    freeAssetHeight?: number;
  };
}

function disposeModel(model: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  model.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry) geometries.add(obj.geometry);
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if (material) materials.add(material);
    }
  });
  for (const material of materials) {
    // Textures in GLB materials share resources between clones.
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) textures.add(value);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
  for (const geometry of geometries) geometry.dispose();
}

/**
 * Start progressive asset upgrades without blocking initial scene paint.
 * Returns a cleanup that also cancels any late scene mutations.
 */
export function enhanceSceneWithFreeModels(root: THREE.Object3D, castShadows: boolean): () => void {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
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
  const swaps: Array<{
    target: SwapTarget;
    asset: THREE.Object3D;
    originalChildren: THREE.Object3D[];
  }> = [];

  for (const source of FREE_MODELS) {
    if (!targets.has(source.role)) continue;
    loader.load(
      source.url,
      (loaded) => {
        const template = loaded.scene;
        if (!active) {
          disposeModel(template);
          return;
        }

        const bounds = new THREE.Box3().setFromObject(template);
        const extent = bounds.getSize(new THREE.Vector3());
        if (bounds.isEmpty() || !Number.isFinite(extent.y) || extent.y <= 0.01) {
          disposeModel(template);
          return;
        }
        templates.push(template);

        const center = bounds.getCenter(new THREE.Vector3());
        const roleTargets = targets.get(source.role) ?? [];
        for (const target of roleTargets) {
          const height = Number(target.userData.freeAssetHeight ?? 1);
          if (!Number.isFinite(height) || height <= 0) continue;
          const scale = height / extent.y;
          const asset = template.clone(true);
          asset.scale.setScalar(scale);
          asset.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
          asset.traverse((node) => {
            if (node instanceof THREE.Mesh) {
              node.castShadow = castShadows;
              node.receiveShadow = castShadows;
            }
          });
          const originalChildren = [...target.children];
          for (const child of originalChildren) child.visible = false;
          target.add(asset);
          swaps.push({ target, asset, originalChildren });
        }
      },
      undefined,
      // If an external CC0 CDN is unavailable, the procedural originals
      // remain visible and navigation, labels and click targets still work.
      () => {}
    );
  }

  return () => {
    active = false;
    for (const { target, asset, originalChildren } of swaps) {
      target.remove(asset);
      for (const child of originalChildren) child.visible = true;
    }
    for (const template of templates) disposeModel(template);
    swaps.length = 0;
    templates.length = 0;
  };
}
