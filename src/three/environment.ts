import * as THREE from 'three';
import { LightProbeGenerator } from 'three/examples/jsm/lights/LightProbeGenerator.js';

export type QualityTier = 'high' | 'balanced' | 'software';

export interface QualityProfile {
  tier: QualityTier;
  isSoftwareGl: boolean;
  pixelRatio: number;
  shadowMapSize: number;
  useShadows: boolean;
  useTransmission: boolean;
  useRectAreaLights: boolean;
  useReflector: boolean;
  useSecondaryMaps: boolean;
  maxPointLights: number;
  reflectorResolution: number;
  textureDetailScale: number;
  fovDesktop: number;
  fovMaxMobile: number;
  lodAccessoryDist: number;
}

export interface ArchitecturalEnvironmentOptions {
  /** Real HDRI (equirectangular, linear HDR). The rig takes ownership and disposes it. */
  skyTexture?: THREE.Texture;
  /** Rotation (radians) applied to the sky so the HDRI sun lines up with the scene's sun light. */
  skyRotationY?: number;
  environmentIntensity?: number;
  backgroundBlurriness?: number;
}

export interface ArchitecturalEnvironmentRig {
  lightProbe: THREE.LightProbe;
  envMap: THREE.Texture;
  dispose: () => void;
}

export function detectQualityProfile(isSoftwareGl: boolean): QualityProfile {
  if (isSoftwareGl) {
    return {
      tier: 'software',
      isSoftwareGl: true,
      pixelRatio: 1,
      shadowMapSize: 512,
      useShadows: false,
      useTransmission: false,
      useRectAreaLights: false,
      useReflector: false,
      useSecondaryMaps: false,
      maxPointLights: 4,
      reflectorResolution: 256,
      textureDetailScale: 0.5,
      fovDesktop: 48,
      fovMaxMobile: 66,
      lodAccessoryDist: 10,
    };
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
  const deviceMem =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as unknown as { deviceMemory?: number }).deviceMemory || 8)
      : 8;
  const isMobile =
    /Mobi|Android|iPhone|iPad|iPod|CriOS|FxiOS/i.test(ua) ||
    (touchPoints > 1 && /Mac/i.test(ua)) ||
    cores <= 4 ||
    deviceMem <= 4;

  if (isMobile) {
    // iOS WebKit frequently terminates large WebGL scenes without a JS exception.
    // Keep the same geometry and navigation, but bound GPU memory on phones.
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (touchPoints > 1 && /Mac/i.test(ua));
    return {
      tier: 'balanced',
      isSoftwareGl: false,
      pixelRatio: Math.min(window.devicePixelRatio || 1, isIOS ? 1 : 1.25),
      shadowMapSize: isIOS ? 512 : 768,
      useShadows: !isIOS,
      useTransmission: false,
      useRectAreaLights: false,
      useReflector: false,
      useSecondaryMaps: true,
      maxPointLights: 4,
      reflectorResolution: 256,
      textureDetailScale: /iPhone|iPad|iPod/i.test(ua) ? 0.5 : 0.65,
      fovDesktop: 48,
      fovMaxMobile: 66,
      lodAccessoryDist: 10,
    };
  }

  return {
    tier: 'high',
    isSoftwareGl: false,
    pixelRatio: Math.min(window.devicePixelRatio || 1, 1.75),
    shadowMapSize: 2048,
    useShadows: true,
    // Enable physically based glass refraction on capable desktop GPUs only.
    // Mobile/software continue with cheaper transparent reflective glazing.
    useTransmission: true,
    useRectAreaLights: false,
    useReflector: true,
    useSecondaryMaps: true,
    maxPointLights: 8,
    reflectorResolution: 512,
    textureDetailScale: 1,
    fovDesktop: 48,
    fovMaxMobile: 66,
    lodAccessoryDist: 16,
  };
}

function buildSunlitHdriSkyCanvas(scale = 1): HTMLCanvasElement {
  const w = scale < 0.75 ? 512 : 1024;
  const h = scale < 0.75 ? 256 : 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Upper sky dome + crisp architectural horizon + warm travertine ground bounce
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#4f86c6');
  grad.addColorStop(0.28, '#8ec0e8');
  grad.addColorStop(0.47, '#ddecf7');
  grad.addColorStop(0.51, '#efe4d4');
  grad.addColorStop(0.68, '#cbb69c');
  grad.addColorStop(1.0, '#8f7b65');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Directional HDR solar disc hotspot (aligned with sun azimuth)
  const sunX = w * 0.703;
  const sunY = h * 0.25;
  const sunR = w * 0.185;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, Math.max(3, sunR * 0.03), sunX, sunY, sunR);
  sunGlow.addColorStop(0, 'rgba(255, 252, 238, 1)');
  sunGlow.addColorStop(0.14, 'rgba(255, 238, 198, 0.82)');
  sunGlow.addColorStop(0.45, 'rgba(255, 224, 165, 0.24)');
  sunGlow.addColorStop(1, 'rgba(255, 224, 165, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(sunX - sunR, 0, sunR * 2, sunR * 1.8);

  return c;
}

function applyAnalyticalArchitecturalSh(sh: THREE.SphericalHarmonics3) {
  // Calibrated L0 + L1 sky-vs-travertine architectural irradiance (zero GPU readback)
  sh.coefficients[0].set(0.76, 0.72, 0.67);
  sh.coefficients[1].set(-0.08, 0.02, 0.12);
  sh.coefficients[2].set(0.05, 0.04, 0.02);
  sh.coefficients[3].set(0.04, 0.03, 0.01);
}

export function createArchitecturalEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  quality: QualityProfile,
  options?: ArchitecturalEnvironmentOptions
): ArchitecturalEnvironmentRig {
  const envScene = new THREE.Scene();
  const tempGeos: THREE.BufferGeometry[] = [];
  const tempMats: THREE.Material[] = [];
  const hdrSky = options?.skyTexture ?? null;
  const previousBackground = scene.background;

  let skyTex: THREE.CanvasTexture | null = null;
  if (hdrSky) {
    // Real HDRI: used both as the visible backdrop and as the reflected sky inside the PMREM.
    hdrSky.mapping = THREE.EquirectangularReflectionMapping;
    envScene.background = hdrSky;
    envScene.backgroundRotation.y = options?.skyRotationY ?? 0;
  } else {
    const skyCanvas = buildSunlitHdriSkyCanvas(quality.textureDetailScale);
    skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.mapping = THREE.EquirectangularReflectionMapping;
    skyTex.colorSpace = THREE.SRGBColorSpace;
    skyTex.needsUpdate = true;

    const skySphereGeo = new THREE.SphereGeometry(40, 24, 16);
    const skySphereMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide });
    tempGeos.push(skySphereGeo);
    tempMats.push(skySphereMat);
    envScene.add(new THREE.Mesh(skySphereGeo, skySphereMat));
  }

  // Architectural skylight grid ribs & warm interior ceiling coffers for authentic specular reflections on glass & marble
  const trussReflectMat = new THREE.MeshBasicMaterial({ color: 0x262c35 });
  const warmCoveMat = new THREE.MeshBasicMaterial({ color: 0xffe0ab });
  const limestoneBounceMat = new THREE.MeshBasicMaterial({ color: 0xd9cbb8 });
  tempMats.push(trussReflectMat, warmCoveMat, limestoneBounceMat);

  const barGeo = new THREE.BoxGeometry(28, 0.35, 0.35);
  const stripGeo = new THREE.BoxGeometry(24, 0.12, 0.45);
  const bounceGeo = new THREE.BoxGeometry(14, 4, 0.5);
  tempGeos.push(barGeo, stripGeo, bounceGeo);

  for (let i = -2; i <= 2; i++) {
    const rib = new THREE.Mesh(barGeo, trussReflectMat);
    rib.position.set(0, 14, i * 6);
    envScene.add(rib);

    const cove = new THREE.Mesh(stripGeo, warmCoveMat);
    cove.position.set(0, 7.5, i * 6.5);
    envScene.add(cove);
  }

  for (const side of [-1, 1]) {
    const wallBounce = new THREE.Mesh(bounceGeo, limestoneBounceMat);
    wallBounce.rotation.y = Math.PI / 2;
    wallBounce.position.set(side * 20, 2.2, 0);
    envScene.add(wallBounce);
  }

  // Generate calibrated PMREM environment map for crisp PBR reflections without milky haze
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTarget = pmrem.fromScene(envScene, quality.tier === 'software' ? 0.06 : 0.032);
  const envMap = envTarget.texture;
  scene.environment = envMap;
  scene.environmentIntensity =
    options?.environmentIntensity ?? (quality.tier === 'software' ? 0.75 : 1.05);
  if (hdrSky) {
    scene.background = hdrSky;
    scene.backgroundRotation.y = options?.skyRotationY ?? 0;
    scene.backgroundBlurriness = options?.backgroundBlurriness ?? 0.012;
    scene.backgroundIntensity = 1;
  }

  const sh = new THREE.SphericalHarmonics3();
  applyAnalyticalArchitecturalSh(sh);
  const lightProbe = new THREE.LightProbe(sh, quality.tier === 'software' ? 0.56 : 0.66);
  scene.add(lightProbe);

  let disposed = false;
  let cubeRt: THREE.WebGLCubeRenderTarget | null = null;
  let cubeRtDisposed = false;
  const disposeCubeRt = () => {
    if (cubeRt && !cubeRtDisposed) {
      cubeRtDisposed = true;
      cubeRt.dispose();
    }
  };

  // Only bake async cube readback LightProbe on desktop high tier; mobile/software uses instant calibrated SH
  if (quality.tier === 'high') {
    try {
      cubeRt = new THREE.WebGLCubeRenderTarget(64, {
        type: THREE.HalfFloatType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
      const cubeCam = new THREE.CubeCamera(0.5, 80, cubeRt);
      cubeCam.position.set(0, 2.0, 0);
      cubeCam.update(renderer, envScene);

      void LightProbeGenerator.fromCubeRenderTarget(renderer, cubeRt)
        .then((bakedProbe) => {
          if (!disposed) {
            lightProbe.sh.copy(bakedProbe.sh);
          }
          disposeCubeRt();
        })
        .catch(() => {
          disposeCubeRt();
        });
    } catch {
      disposeCubeRt();
    }
  }

  // Dispose temporary staging resources immediately
  pmrem.dispose();
  skyTex?.dispose();
  for (const g of tempGeos) g.dispose();
  for (const m of tempMats) m.dispose();

  return {
    lightProbe,
    envMap,
    dispose: () => {
      disposed = true;
      disposeCubeRt();
      scene.remove(lightProbe);
      if (scene.environment === envMap) {
        scene.environment = null;
      }
      if (hdrSky) {
        if (scene.background === hdrSky) {
          scene.background = previousBackground;
          scene.backgroundBlurriness = 0;
          scene.backgroundRotation.y = 0;
        }
        hdrSky.dispose();
      }
      envTarget.dispose();
    },
  };
}
