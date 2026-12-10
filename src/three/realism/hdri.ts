import * as THREE from 'three';
// NOTE: three r180+ renamed RGBELoader -> HDRLoader. If the installed three has no
// HDRLoader.js, replace the import below with:
//   import { RGBELoader as HDRLoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import {
  createArchitecturalEnvironment,
  type ArchitecturalEnvironmentRig,
  type QualityProfile,
} from '../environment';
import { analyseAndClampHdr } from './hdrAnalysis';
import { REALISM_BASE, loadRealismManifest } from './manifest';

/** Max radiance kept in the environment (the sun itself is supplied by the DirectionalLight). */
const HDR_RADIANCE_CAP = 24;
/** Tuning knob: overall strength of the real sky as indirect light inside the building. */
const HDR_ENV_INTENSITY = 0.95;

function loadHdr(url: string): Promise<THREE.DataTexture> {
  return new Promise((resolve, reject) => {
    new HDRLoader().load(url, (tex) => resolve(tex as THREE.DataTexture), undefined, reject);
  });
}

interface UpgradeArgs {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  quality: QualityProfile;
  /** Position of the scene's existing sun DirectionalLight (only its azimuth is used). */
  sunPosition: THREE.Vector3;
  isCancelled: () => boolean;
}

/**
 * Replaces the procedural sky gradient with a real CC0 HDRI (Poly Haven), keeping the
 * interior reflection rig (skylight ribs, warm coves, limestone bounce) inside the PMREM.
 * Resolves to the new rig (caller must dispose the old one AFTER this resolves, then
 * keep using the returned rig), or null if nothing was changed.
 */
export async function createRealHdriEnvironment(
  args: UpgradeArgs
): Promise<ArchitecturalEnvironmentRig | null> {
  const { renderer, scene, quality, sunPosition, isCancelled } = args;
  if (quality.tier === 'software') return null;

  const manifest = await loadRealismManifest();
  const entry = manifest?.hdri;
  if (!entry) return null;
  const file = quality.tier === 'high' ? entry['2k'] ?? entry['1k'] : entry['1k'] ?? entry['2k'];
  if (!file) return null;

  const tex = await loadHdr(REALISM_BASE + file);
  if (isCancelled()) {
    tex.dispose();
    return null;
  }

  // Align the HDRI sun with the existing sun light so interior sun patches, window
  // reflections and the visible sky agree. Sign convention is flagged in README (UNTESTED).
  let rotationY = 0;
  try {
    const img = tex.image as { data: Uint16Array | Float32Array; width: number; height: number };
    const isHalf = img.data instanceof Uint16Array;
    const analysis = analyseAndClampHdr(img.data, img.width, img.height, {
      cap: HDR_RADIANCE_CAP,
      fromHalf: isHalf ? THREE.DataUtils.fromHalfFloat : undefined,
      toHalf: isHalf ? THREE.DataUtils.toHalfFloat : undefined,
    });
    if (analysis.clampedPixels > 0) tex.needsUpdate = true;
    if (Number.isFinite(analysis.sunAzimuth)) {
      const targetAzimuth = Math.atan2(sunPosition.z, sunPosition.x);
      rotationY = targetAzimuth - analysis.sunAzimuth;
    }
  } catch (error) {
    console.warn('HDRI analysis skipped:', error);
  }

  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;

  return createArchitecturalEnvironment(renderer, scene, quality, {
    skyTexture: tex,
    skyRotationY: rotationY,
    environmentIntensity: HDR_ENV_INTENSITY,
  });
}
