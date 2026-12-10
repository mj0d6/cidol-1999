import * as THREE from 'three';
import type { QualityTier } from '../environment';

/**
 * Conservative physical tuning of existing transmissive glazing: real float glass has
 * IOR ~1.52, a faint green edge tint from iron content, and noticeable thickness.
 * Only touches MeshPhysicalMaterial instances that already use transmission, so the
 * mobile "transparent clearcoat" glass and all layout/geometry are left alone.
 */
export function tuneArchitecturalGlass(root: THREE.Object3D, tier: QualityTier): () => void {
  if (tier !== 'high') return () => {};
  const saved = new Map<THREE.MeshPhysicalMaterial, { ior: number; thickness: number; attenuationColor: THREE.Color; attenuationDistance: number; specularIntensity: number }>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshPhysicalMaterial) || mat.transmission <= 0 || saved.has(mat)) continue;
      saved.set(mat, {
        ior: mat.ior, thickness: mat.thickness, attenuationColor: mat.attenuationColor.clone(),
        attenuationDistance: mat.attenuationDistance, specularIntensity: mat.specularIntensity,
      });
      mat.ior = 1.52;
      mat.thickness = Math.max(mat.thickness, 0.04);
      mat.attenuationColor.setHex(0xe3f3ec); // very light iron-green tint
      mat.attenuationDistance = 2.2;
      mat.specularIntensity = 1;
      mat.needsUpdate = true;
    }
  });
  return () => {
    for (const [mat, s] of saved) {
      mat.ior = s.ior; mat.thickness = s.thickness; mat.attenuationColor.copy(s.attenuationColor);
      mat.attenuationDistance = s.attenuationDistance; mat.specularIntensity = s.specularIntensity;
      mat.needsUpdate = true;
    }
  };
}
