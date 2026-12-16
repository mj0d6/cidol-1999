import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  buildGuidedDronePath,
  DRONE_DURATION_SEC,
  DRONE_KEYFRAMES,
  ROOMS,
  type DronePhase,
  getRoomById,
  getZoneAtPosition,
  resolveMovementCollision,
  isPointWalkable,
  sampleDroneTimeline,
} from '../architecture/floorplan';
import { getDepartmentById, type EmployeeSpec, type ZoneId } from '../data/organization';
import { buildArchitecturalBuilding } from './building';
import { buildEmployeesAndDesks, type EmployeeActor } from './employees';
import { createArchitecturalEnvironment, detectQualityProfile } from './environment';
import { createTextureLibrary } from './textures';
import { enhanceSceneWithFreeModels } from './freeAssets';
import { createRealHdriEnvironment } from './realism/hdri';
import { enhancePhotographicSurfaces } from './realism/pbrSurfaces';
import { tuneArchitecturalGlass } from './realism/glass';
import { realismEnabled } from './realism/manifest';
import { enhanceArchitecturalMaterials } from './materialAssets';

export type ViewMode = 'walk' | 'drone' | 'isometric';

export interface CameraTargetRequest {
  id: number;
  kind: 'zone' | 'guided_zone' | 'employee' | 'overview' | 'corridor';
  zoneId?: ZoneId;
  employeeId?: string;
}

export interface MovementIntent {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

export interface DroneSeekRequest {
  id: number;
  timeSec: number;
}

export interface ZoomRequest {
  id: number;
  delta: number;
}

interface OfficeSceneCanvasProps {
  viewMode: ViewMode;
  dronePlaying: boolean;
  droneIndex: number;
  selectedEmployeeId: string | null;
  targetRequest: CameraTargetRequest | null;
  droneSeekRequest?: DroneSeekRequest | null;
  zoomRequest?: ZoomRequest | null;
  movementIntentRef: React.MutableRefObject<MovementIntent>;
  onZoneChange: (zoneId: ZoneId) => void;
  onEmployeeSelect: (employee: EmployeeSpec) => void;
  onDroneKeyframeChange: (index: number) => void;
  onDroneProgress?: (timeSec: number, keyframeIndex: number) => void;
  onNearbyEmployeeChange: (employee: EmployeeSpec | null) => void;
  onGuidedFlightComplete?: (zoneId: ZoneId) => void;
}

const _vec3 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _splinePos = new THREE.Vector3();
const _splineLook = new THREE.Vector3();

function computeResponsiveFov(width: number, height: number, desktopFov = 48, maxMobileFov = 66): number {
  const aspect = width / Math.max(1, height);
  if (aspect >= 1) return desktopFov;
  return THREE.MathUtils.clamp(desktopFov / Math.pow(aspect, 0.36), desktopFov, maxMobileFov);
}

export function OfficeSceneCanvas({
  viewMode,
  dronePlaying,
  droneIndex,
  selectedEmployeeId,
  targetRequest,
  droneSeekRequest,
  zoomRequest,
  movementIntentRef,
  onZoneChange,
  onEmployeeSelect,
  onDroneKeyframeChange,
  onDroneProgress,
  onNearbyEmployeeChange,
  onGuidedFlightComplete,
}: OfficeSceneCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelsContainerRef = useRef<HTMLDivElement | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [contextLostNotice, setContextLostNotice] = useState<boolean>(false);
  const [retryNonce, setRetryNonce] = useState<number>(0);

  const viewModeRef = useRef<ViewMode>(viewMode);
  const dronePlayingRef = useRef<boolean>(dronePlaying);
  const droneIndexRef = useRef<number>(droneIndex);
  const selectedEmpRef = useRef<string | null>(selectedEmployeeId);
  const callbacksRef = useRef({
    onZoneChange,
    onEmployeeSelect,
    onDroneKeyframeChange,
    onDroneProgress,
    onNearbyEmployeeChange,
    onGuidedFlightComplete,
  });

  viewModeRef.current = viewMode;
  dronePlayingRef.current = dronePlaying;
  droneIndexRef.current = droneIndex;
  selectedEmpRef.current = selectedEmployeeId;
  callbacksRef.current = {
    onZoneChange,
    onEmployeeSelect,
    onDroneKeyframeChange,
    onDroneProgress,
    onNearbyEmployeeChange,
    onGuidedFlightComplete,
  };

  const flightRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
    isIsometric: boolean;
  }>({
    active: false,
    targetPos: new THREE.Vector3(0, 2.25, 30.8),
    targetLook: new THREE.Vector3(0, 3.6, 2.0),
    isIsometric: false,
  });

  const guidedFlightRef = useRef<{
    active: boolean;
    curve: THREE.CatmullRomCurve3 | null;
    finalLookAt: THREE.Vector3;
    elapsed: number;
    durationSec: number;
    targetZoneId: ZoneId;
  }>({
    active: false,
    curve: null,
    finalLookAt: new THREE.Vector3(0, 1.5, 0),
    elapsed: 0,
    durationSec: 3.0,
    targetZoneId: 'atrium',
  });

  const cameraPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 2.25, 30.8));
  const actorsRef = useRef<EmployeeActor[]>([]);
  const droneTimeRef = useRef<number>(0);
  const lastDroneReportedIdxRef = useRef<number>(-1);
  const droneJustEnteredRef = useRef<boolean>(false);
  const activeDroneZoneRef = useRef<ZoneId>('atrium');
  const activeDronePhaseRef = useRef<DronePhase>('entrance');
  const zoomHandlerRef = useRef<((delta: number) => void) | null>(null);
  const resetZoomRef = useRef<(() => void) | null>(null);

  // Sync camera flights when viewMode changes
  useEffect(() => {
    if (viewMode === 'isometric') {
      guidedFlightRef.current.active = false;
      flightRef.current = {
        active: true,
        targetPos: new THREE.Vector3(0, 31.5, 34.5),
        targetLook: new THREE.Vector3(0, 0.5, 2.5),
        isIsometric: true,
      };
    } else if (viewMode === 'drone') {
      guidedFlightRef.current.active = false;
      const safeIdx = droneIndexRef.current % DRONE_KEYFRAMES.length;
      if (lastDroneReportedIdxRef.current === -1 || safeIdx !== lastDroneReportedIdxRef.current) {
        const kf = DRONE_KEYFRAMES[safeIdx];
        droneTimeRef.current = kf.timeSec;
        lastDroneReportedIdxRef.current = safeIdx;
        activeDroneZoneRef.current = kf.zoneId;
        activeDronePhaseRef.current = kf.phase;
      }
      droneJustEnteredRef.current = true;
      flightRef.current.active = false;
      flightRef.current.isIsometric = false;
    } else {
      lastDroneReportedIdxRef.current = -1;
      if (flightRef.current.isIsometric) {
        flightRef.current = {
          active: true,
          targetPos: new THREE.Vector3(0, 2.25, 30.8),
          targetLook: new THREE.Vector3(0, 3.6, 2.0),
          isIsometric: false,
        };
      }
    }
  }, [viewMode]);

  // Sync manual droneIndex jumps (Prev/Next) without disrupting active playback ticks
  useEffect(() => {
    if (viewModeRef.current !== 'drone') return;
    if (droneIndex === lastDroneReportedIdxRef.current) return;
    const kf = DRONE_KEYFRAMES[droneIndex % DRONE_KEYFRAMES.length];
    droneTimeRef.current = kf.timeSec;
    lastDroneReportedIdxRef.current = droneIndex;
    activeDroneZoneRef.current = kf.zoneId;
    activeDronePhaseRef.current = kf.phase;
    droneJustEnteredRef.current = true;
  }, [droneIndex]);

  useEffect(() => {
    if (!droneSeekRequest) return;
    const clampedTime = THREE.MathUtils.clamp(droneSeekRequest.timeSec, 0, DRONE_DURATION_SEC - 0.05);
    droneTimeRef.current = clampedTime;
    const seekSample = sampleDroneTimeline(clampedTime);
    activeDroneZoneRef.current = seekSample.keyframe.zoneId;
    activeDronePhaseRef.current = seekSample.keyframe.phase;
    droneJustEnteredRef.current = true;
  }, [droneSeekRequest]);

  useEffect(() => {
    resetZoomRef.current?.();
  }, [viewMode]);

  useEffect(() => {
    if (!zoomRequest) return;
    zoomHandlerRef.current?.(zoomRequest.delta);
  }, [zoomRequest]);

  useEffect(() => {
    if (!targetRequest) return;
    resetZoomRef.current?.();
    guidedFlightRef.current.active = false;

    if (targetRequest.kind === 'overview') {
      flightRef.current = {
        active: true,
        targetPos: new THREE.Vector3(0, 31.5, 34.5),
        targetLook: new THREE.Vector3(0, 0.5, 2.5),
        isIsometric: false,
      };
    } else if (targetRequest.kind === 'corridor') {
      flightRef.current = {
        active: true,
        targetPos: new THREE.Vector3(0, 1.74, 18.8),
        targetLook: new THREE.Vector3(4.2, 1.65, 6.0),
        isIsometric: false,
      };
    } else if (targetRequest.kind === 'guided_zone' && targetRequest.zoneId) {
      const empActor = targetRequest.employeeId
        ? actorsRef.current.find((a) => a.employee.id === targetRequest.employeeId)
        : undefined;
      const guided = buildGuidedDronePath(
        {
          x: cameraPosRef.current.x,
          y: cameraPosRef.current.y,
          z: cameraPosRef.current.z,
        },
        targetRequest.zoneId,
        empActor
          ? {
              pos: {
                x: empActor.approachCameraPos.x,
                y: empActor.approachCameraPos.y,
                z: empActor.approachCameraPos.z,
              },
              lookAt: {
                x: empActor.approachLookAt.x,
                y: empActor.approachLookAt.y,
                z: empActor.approachLookAt.z,
              },
            }
          : undefined
      );
      const rawPts = guided.waypoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
      const pts: THREE.Vector3[] = [];
      for (const p of rawPts) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) continue;
        if (pts.length === 0 || pts[pts.length - 1].distanceToSquared(p) > 0.0025) {
          pts.push(p);
        }
      }
      const safeLook = new THREE.Vector3(
        Number.isFinite(guided.finalLookAt.x) ? guided.finalLookAt.x : 0,
        Number.isFinite(guided.finalLookAt.y) ? guided.finalLookAt.y : 1.5,
        Number.isFinite(guided.finalLookAt.z) ? guided.finalLookAt.z : 0
      );

      if (pts.length < 2 || pts[0].distanceTo(pts[pts.length - 1]) < 0.75) {
        const endPt = pts[pts.length - 1] ?? cameraPosRef.current.clone();
        flightRef.current = {
          active: true,
          targetPos: endPt,
          targetLook: safeLook,
          isIsometric: false,
        };
      } else {
        flightRef.current.active = false;
        guidedFlightRef.current = {
          active: true,
          curve: new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.45),
          finalLookAt: safeLook,
          elapsed: 0,
          durationSec: Math.max(1.2, guided.durationSec),
          targetZoneId: targetRequest.zoneId,
        };
      }
    } else if (targetRequest.kind === 'zone' && targetRequest.zoneId) {
      const room = getRoomById(targetRequest.zoneId);
      flightRef.current = {
        active: true,
        targetPos: new THREE.Vector3(room.cameraView.pos.x, room.cameraView.pos.y, room.cameraView.pos.z),
        targetLook: new THREE.Vector3(room.cameraView.lookAt.x, room.cameraView.lookAt.y, room.cameraView.lookAt.z),
        isIsometric: false,
      };
    } else if (targetRequest.kind === 'employee' && targetRequest.employeeId) {
      const actor = actorsRef.current.find((a) => a.employee.id === targetRequest.employeeId);
      if (actor) {
        flightRef.current = {
          active: true,
          targetPos: actor.approachCameraPos.clone(),
          targetLook: actor.approachLookAt.clone(),
          isIsometric: false,
        };
      }
    }
  }, [targetRequest]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setRenderError(null);
    setContextLostNotice(false);

    // Avoid creating and forcibly losing a second WebGL context before the main
    // renderer: iOS Safari has a strict per-page GPU context/memory budget.
    const isSoftwareGl = /HeadlessChrome|SwiftShader/i.test(navigator.userAgent);

    const quality = detectQualityProfile(isSoftwareGl);
    // On iOS preserve the existing scene while avoiding cumulative GPU memory
    // spikes from simultaneous optional HDRI, multi-map PBR and GLB downloads.
    const lowMemoryIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !quality.isSoftwareGl && !lowMemoryIOS,
        powerPreference: quality.tier === 'high' ? 'high-performance' : 'default',
      });
    } catch {
      setRenderError('تعذّر تشغيل محرك العرض ثلاثي الأبعاد على هذا المتصفح.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(quality.pixelRatio);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = quality.useShadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc5d6e6);
    scene.fog = null; // Indoor and outdoor sightlines remain clear for navigation.

    const camera = new THREE.PerspectiveCamera(
      computeResponsiveFov(width, height, quality.fovDesktop, quality.fovMaxMobile),
      width / Math.max(1, height),
      0.15,
      240
    );
    camera.position.set(0, 2.25, 30.8);
    const lookTarget = new THREE.Vector3(0, 3.6, 2.0);
    camera.lookAt(lookTarget);

    let envRig: ReturnType<typeof createArchitecturalEnvironment>;
    let textures: ReturnType<typeof createTextureLibrary>;
    let building: ReturnType<typeof buildArchitecturalBuilding>;
    let employeesRig: ReturnType<typeof buildEmployeesAndDesks>;
    let cleanupFreeModels: (() => void) | undefined;
    let cleanupSurfaceMaterials: (() => void) | undefined;
    let cleanupRealismSurfaces: (() => void) | undefined;
    let cleanupRealismGlass: (() => void) | undefined;
    let realismCancelled = false;

    try {
      // Sunlit Architectural HDRI PMREM + Spherical-Harmonic LightProbe Indirect Bounce Lighting
      envRig = createArchitecturalEnvironment(renderer, scene, quality);

      // Calibrated Photographic Architectural Contrast: Crisp Skylight Sun vs Warm Interior Tungsten Glow
      const hemiLight = new THREE.HemisphereLight(0xf0f5ff, 0x807363, 0.62);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(0xfff4e5, 2.0);
      sunLight.position.set(18, 34, 24);
      sunLight.castShadow = quality.useShadows;
      sunLight.shadow.mapSize.width = quality.shadowMapSize;
      sunLight.shadow.mapSize.height = quality.shadowMapSize;
      sunLight.shadow.camera.near = 5;
      sunLight.shadow.camera.far = 96;
      const d = 29;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.00035;
      sunLight.shadow.normalBias = 0.018;
      sunLight.shadow.blurSamples = 8;
      sunLight.shadow.radius = 1.6;
      scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight(0xdceaff, 0.32);
      rimLight.position.set(-22, 18, -24);
      scene.add(rimLight);

      const warmFills: Array<[number, number, number, number, number]> =
        quality.maxPointLights <= 4
          ? [
              [-9.0, 3.4, -9.0, 0.72, 24],
              [9.0, 3.4, -9.0, 0.72, 24],
              [-9.0, 3.4, 9.0, 0.72, 24],
              [9.0, 3.4, 9.0, 0.72, 24],
            ]
          : quality.maxPointLights <= 6
          ? [
              [-11.0, 3.3, -9.5, 0.64, 21],
              [11.0, 3.3, -9.5, 0.64, 21],
              [-11.0, 3.3, 4.5, 0.64, 21],
              [11.0, 3.3, 4.5, 0.64, 21],
              [0, 3.8, -3.5, 0.58, 20],
              [0, 4.0, 20.8, 0.62, 18],
            ]
          : [
              [-14.5, 3.2, -10.5, 0.58, 19],
              [0, 3.2, -10.5, 0.58, 19],
              [14.5, 3.2, -10.5, 0.58, 19],
              [-14.5, 3.2, 1.5, 0.58, 19],
              [14.5, 3.2, 1.5, 0.58, 19],
              [-7.25, 3.6, 11.5, 0.58, 19],
              [7.25, 3.6, 11.5, 0.58, 19],
              [0, 4.2, 21.4, 0.62, 18],
            ];
      for (const [lx, ly, lz, intensity, dist] of warmFills) {
        const pt = new THREE.PointLight(0xffdfb2, intensity * 1.45, dist, 1.65);
        pt.position.set(lx, ly, lz);
        scene.add(pt);
      }

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      textures = createTextureLibrary(maxAniso, quality.textureDetailScale);
      building = buildArchitecturalBuilding(textures, quality);
      scene.add(building.root);
      // Stream CC0 photographed plaster and stone over placeholder procedural materials.
      if (!quality.isSoftwareGl && !lowMemoryIOS) cleanupSurfaceMaterials = enhanceArchitecturalMaterials(building.root, renderer, textures, quality.tier);

      employeesRig = buildEmployeesAndDesks(textures, quality);
      scene.add(employeesRig.root);
      actorsRef.current = employeesRig.actors;
      // Stream real CC0 assets on desktop and mobile, using lower-detail GLBs on phones.
      // The existing geometry remains if a model is unavailable or WebGL memory is limited.
      if (!quality.isSoftwareGl && !lowMemoryIOS) {
        cleanupFreeModels = enhanceSceneWithFreeModels(scene, quality.useShadows, quality.tier, renderer);
      }
      // Photorealism pass (all optional, all fall back silently): real HDRI sky, photographic PBR
      // surfaces, physically tuned glass. Add ?realism=0 to the URL to disable for A/B checks.
      if (!quality.isSoftwareGl && !lowMemoryIOS && realismEnabled()) {
        cleanupRealismSurfaces = enhancePhotographicSurfaces(building.root, renderer, textures, quality.tier);
        cleanupRealismGlass = tuneArchitecturalGlass(building.root, quality.tier);
        void createRealHdriEnvironment({
          renderer,
          scene,
          quality,
          sunPosition: sunLight.position,
          isCancelled: () => realismCancelled,
        })
          .then((rig) => {
            if (!rig) return;
            if (realismCancelled) { rig.dispose(); return; }
            const previous = envRig;
            envRig = rig; // new rig already owns scene.environment / background
            previous.dispose();
          })
          .catch((error) => console.warn('Real HDRI unavailable; keeping procedural sky:', error));
      }
      if (quality.tier === 'high') renderer.compile(scene, camera);
    } catch (error) {
      console.error('Office 3D scene initialization failed', error);
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
      setRenderError('حدث ضغط في الذاكرة الرسومية أثناء تجهيز المشهد. يمكنك إعادة المحاولة.');
      return;
    }

    // DOM Overlay Labels Pool (style writes cached to prevent redundant layout thrashing)
    const labelContainer = labelsContainerRef.current;
    const empLabels: Array<{
      actor: EmployeeActor;
      el: HTMLButtonElement;
      visible: boolean;
      left: string;
      top: string;
      opacity: string;
    }> = [];
    const zoneLabels: Array<{
      zoneId: ZoneId;
      pos: THREE.Vector3;
      el: HTMLButtonElement;
      visible: boolean;
      left: string;
      top: string;
    }> = [];

    if (labelContainer) {
      labelContainer.innerHTML = '';

      for (const actor of employeesRig.actors) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'absolute top-0 left-0 px-3 py-1 rounded-lg bg-white/30 text-white border border-white/65 shadow-lg text-xs pointer-events-auto cursor-pointer transition-opacity duration-150 hover:bg-white/40 hover:border-white/90 whitespace-nowrap';
        btn.style.display = 'none';
        btn.style.transform = 'translate(-50%, -100%)';
        btn.setAttribute('aria-label', `عرض تفاصيل ${actor.employee.title}`);
        btn.innerHTML = `<span class="font-semibold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.65)]">${actor.employee.title}</span>`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          callbacksRef.current.onEmployeeSelect(actor.employee);
        });
        labelContainer.appendChild(btn);
        empLabels.push({ actor, el: btn, visible: false, left: '', top: '', opacity: '' });
      }

      for (const room of ROOMS) {
        if (room.id === 'atrium') continue;
        const dept = getDepartmentById(room.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'absolute top-0 left-0 px-3 py-1.5 rounded-lg bg-white/88 text-stone-900 border border-stone-200/90 shadow-xl text-xs pointer-events-auto cursor-pointer hover:border-amber-500 hover:bg-white whitespace-nowrap';
        btn.style.display = 'none';
        btn.style.transform = 'translate(-50%, -50%)';
        btn.setAttribute('aria-label', `الانتقال إلى ${dept.name}`);
        btn.innerHTML = `<span class="font-bold text-stone-900">${dept.name}</span> <span class="text-purple-900 font-bold tabular-nums">(${dept.deskCount})</span>`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          flightRef.current = {
            active: true,
            targetPos: new THREE.Vector3(room.cameraView.pos.x, room.cameraView.pos.y, room.cameraView.pos.z),
            targetLook: new THREE.Vector3(room.cameraView.lookAt.x, room.cameraView.lookAt.y, room.cameraView.lookAt.z),
            isIsometric: false,
          };
          callbacksRef.current.onZoneChange(room.id);
        });
        labelContainer.appendChild(btn);
        zoneLabels.push({
          zoneId: room.id,
          pos: new THREE.Vector3(room.labelPos.x, 2.2, room.labelPos.z),
          el: btn,
          visible: false,
          left: '',
          top: '',
        });
      }
    }

    let yaw = 0;
    let pitch = -0.35;
    let velFwd = 0;
    let velStrafe = 0;
    let isoOrbitAngle = 0;
    let isoRadius = 32;
    let isoHeight = 31.5;
    let targetCamZoom = 1.0;

    zoomHandlerRef.current = (delta: number) => {
      if (viewModeRef.current === 'isometric') {
        isoRadius = THREE.MathUtils.clamp(isoRadius - delta * 5.2, 13, 56);
        isoHeight = THREE.MathUtils.clamp(isoHeight - delta * 3.4, 8, 42);
      } else {
        targetCamZoom = THREE.MathUtils.clamp(targetCamZoom + delta * 0.24, 0.72, 2.4);
      }
    };

    resetZoomRef.current = () => {
      targetCamZoom = 1.0;
    };

    const syncAnglesFromLookTarget = () => {
      _vec3.subVectors(lookTarget, camera.position).normalize();
      yaw = Math.atan2(-_vec3.x, -_vec3.z);
      pitch = Math.asin(THREE.MathUtils.clamp(_vec3.y, -0.85, 0.85));
    };
    syncAnglesFromLookTarget();

    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      keys[e.code] = true;

      if (e.code === 'KeyE' && viewModeRef.current === 'walk') {
        let closest: EmployeeActor | null = null;
        let bestDist = 4.2;
        for (const actor of employeesRig.actors) {
          const d = actor.deskWorldPos.distanceTo(camera.position);
          if (d < bestDist) {
            bestDist = d;
            closest = actor;
          }
        }
        if (closest) {
          callbacksRef.current.onEmployeeSelect(closest.employee);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let isDragging = false;
    let dragDistance = 0;
    let lastX = 0;
    let lastY = 0;
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    // Ground-anchored walking targets; use the same architectural collision map.
    const step = 0.5;
    const grid = new Map<string, {x:number;z:number}>();
    const key = (x:number,z:number) => x + ',' + z;
    for(let x=-24; x<=24; x+=step) for(let z=-20; z<=33; z+=step)
      if(isPointWalkable(x,z)) grid.set(key(x,z),{x,z});
    const clearSegment = (a:{x:number;z:number},b:{x:number;z:number}) => {
      const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.15));
      for(let i=1;i<=n;i++) if(!isPointWalkable(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n)) return false;
      return true;
    };
    const markers = new THREE.Group();
    scene.add(markers);
    const markerGeometry = new THREE.CircleGeometry(0.30,32);
    const markerMaterial = new THREE.MeshBasicMaterial({color:0x987b7b,transparent:true,opacity:0.56,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,side:THREE.DoubleSide});
    const dots: THREE.Mesh[] = [];
    for(let i=0;i<32;i++){
      const m=new THREE.Mesh(markerGeometry,markerMaterial);
      m.rotation.x=-Math.PI/2; m.visible=false; markers.add(m); dots.push(m);
    }
    let route: {x:number;z:number}[]=[];
    let lastMarkerUpdate=-Infinity;
    const updateMarkers=()=>{
      const p=camera.position;
      const candidates=[...grid.values()].filter(v=>{
        const d=Math.hypot(v.x-p.x,v.z-p.z);
        return d>1.15 && d<8.5 && Number.isInteger(v.x/2) && Number.isInteger(v.z/2) && clearSegment(p,v);
      }).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z));
      // Local visible targets are reachable by a collision-checked straight segment.
      dots.forEach((m,i)=>{
        const v=candidates[i];m.visible=!!v;
        if(v)m.position.set(v.x,v.z>27?-0.035:0.045,v.z);
      });
    };


    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDistance = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      dragDistance += Math.abs(dx) + Math.abs(dy);
      lastX = e.clientX;
      lastY = e.clientY;

      if (dragDistance > 4) {
        route = [];
        flightRef.current.active = false;
        guidedFlightRef.current.active = false;
      }

      if (viewModeRef.current === 'isometric') {
        isoOrbitAngle -= dx * 0.006;
        isoHeight = THREE.MathUtils.clamp(isoHeight + dy * 0.1, 10, 42);
      } else if (viewModeRef.current === 'walk') {
        yaw -= dx * 0.0042;
        pitch = THREE.MathUtils.clamp(pitch - dy * 0.0032, -0.78, 0.75);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;

      if (dragDistance < 6) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(employeesRig.hitProxies, false);
        if(viewModeRef.current==='walk' && markers.visible){
          const dotHit=raycaster.intersectObjects(dots.filter(m=>m.visible),false)[0];
          if(dotHit && (!hits.length || dotHit.distance<hits[0].distance)){
            const p=dotHit.object.position;
            if(clearSegment(camera.position,p)){
              route=[{x:p.x,z:p.z}];velFwd=0;velStrafe=0;
              flightRef.current.active=false;guidedFlightRef.current.active=false;
            }
            return;
          }
        }
        if (hits.length > 0) {
          const empId = hits[0].object.userData.employeeId as string | undefined;
          const actor = employeesRig.actors.find((a) => a.employee.id === empId);
          if (actor) {
            callbacksRef.current.onEmployeeSelect(actor.employee);
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (viewModeRef.current === 'isometric') {
        isoRadius = THREE.MathUtils.clamp(isoRadius + e.deltaY * 0.03, 18, 56);
        isoHeight = THREE.MathUtils.clamp(isoHeight + e.deltaY * 0.02, 10, 42);
      }
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.fov = computeResponsiveFov(w, h, quality.fovDesktop, quality.fovMaxMobile);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    let contextLost = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastReportedZone: ZoneId = 'atrium';
    let lastNearbyId: string | null = null;
    let lastHudPoll = 0;
    let lastDroneProgressReport = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || contextLost) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const hideEmpLabel = (item: (typeof empLabels)[number]) => {
      if (item.visible) {
        item.visible = false;
        item.el.style.display = 'none';
      }
    };

    const updateProjectedLabels = () => {
      camera.updateMatrixWorld();
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const isIso = viewModeRef.current === 'isometric';
      const isDrone = viewModeRef.current === 'drone';
      const dronePhase = activeDronePhaseRef.current;
      const droneZone = activeDroneZoneRef.current;
      const maxLabelDist = isDrone ? 14.5 : 11.5;

      for (const item of zoneLabels) {
        if (!isIso) {
          if (item.visible) {
            item.visible = false;
            item.el.style.display = 'none';
          }
          continue;
        }
        _proj.copy(item.pos).project(camera);
        if (_proj.z > 1 || !Number.isFinite(_proj.x) || !Number.isFinite(_proj.y)) {
          if (item.visible) {
            item.visible = false;
            item.el.style.display = 'none';
          }
          continue;
        }
        const sx = `${Math.round((_proj.x * 0.5 + 0.5) * w)}px`;
        const sy = `${Math.round((-_proj.y * 0.5 + 0.5) * h)}px`;
        if (!item.visible) {
          item.visible = true;
          item.el.style.display = 'block';
        }
        if (item.left !== sx) {
          item.left = sx;
          item.el.style.left = sx;
        }
        if (item.top !== sy) {
          item.top = sy;
          item.el.style.top = sy;
        }
      }

      const visibleEmpCandidates: Array<{
        item: (typeof empLabels)[number];
        sx: number;
        sy: number;
        dist: number;
        isSelected: boolean;
      }> = [];

      for (const item of empLabels) {
        if (isIso) {
          hideEmpLabel(item);
          continue;
        }
        const isSelected = selectedEmpRef.current === item.actor.employee.id;
        if (isDrone && dronePlayingRef.current && !isSelected) {
          if (dronePhase === 'entrance' || dronePhase === 'transit') {
            hideEmpLabel(item);
            continue;
          }
          if (item.actor.employee.zoneId !== droneZone) {
            hideEmpLabel(item);
            continue;
          }
        }
        const dist = camera.position.distanceTo(item.actor.headWorldPos);
        if ((dist > maxLabelDist && !isSelected) || !Number.isFinite(dist)) {
          hideEmpLabel(item);
          continue;
        }
        _proj
          .set(item.actor.headWorldPos.x, item.actor.headWorldPos.y + 0.42, item.actor.headWorldPos.z)
          .project(camera);

        if (_proj.z > 1 || _proj.z < -1 || !Number.isFinite(_proj.x) || !Number.isFinite(_proj.y)) {
          hideEmpLabel(item);
          continue;
        }
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        if (sx < -60 || sx > w + 60 || sy < -30 || sy > h + 30) {
          hideEmpLabel(item);
          continue;
        }
        visibleEmpCandidates.push({ item, sx, sy, dist, isSelected });
      }

      // Closest-first screen-space collision de-overlap so stacked rows remain readable
      visibleEmpCandidates.sort((a, b) => a.dist - b.dist);
      const placedBoxes: Array<{ x: number; y: number }> = [];
      const minW = w < 640 ? 155 : 185;
      const minH = 32;
      for (const cand of visibleEmpCandidates) {
        let finalY = cand.sy;
        const finalX = THREE.MathUtils.clamp(cand.sx, 74, Math.max(74, w - 74));
        for (let attempt = 0; attempt < 4; attempt++) {
          const hit = placedBoxes.find(
            (p) => Math.abs(p.x - finalX) < minW && Math.abs(p.y - finalY) < minH
          );
          if (!hit) break;
          finalY -= minH;
        }
        finalY = Math.max(82, finalY);
        placedBoxes.push({ x: finalX, y: finalY });

        const { item } = cand;
        const leftStr = `${Math.round(finalX)}px`;
        const topStr = `${Math.round(finalY)}px`;
        const opStr = cand.isSelected
          ? '1'
          : THREE.MathUtils.clamp(1.35 - cand.dist / maxLabelDist, 0.88, 1).toFixed(2);

        if (!item.visible) {
          item.visible = true;
          item.el.style.display = 'block';
        }
        if (item.left !== leftStr) {
          item.left = leftStr;
          item.el.style.left = leftStr;
        }
        if (item.top !== topStr) {
          item.top = topStr;
          item.el.style.top = topStr;
        }
        if (item.opacity !== opStr) {
          item.opacity = opStr;
          item.el.style.opacity = opStr;
        }
      }
    };

    const tick = () => {
      if (disposed || contextLost) return;
      const now = performance.now();
      const rawDt = Math.max(0.016, (now - lastTime) / 1000);
      const dt = Math.min(rawDt, 0.1);
      lastTime = now;
      elapsed += dt;

      employeesRig.updateAnimations(elapsed, camera.position);
      building.updateAnimations(elapsed);

      const intent = movementIntentRef.current;
      const hasManualInput =
        keys['KeyW'] ||
        keys['KeyS'] ||
        keys['KeyA'] ||
        keys['KeyD'] ||
        keys['ArrowUp'] ||
        keys['ArrowDown'] ||
        keys['ArrowLeft'] ||
        keys['ArrowRight'] ||
        intent.forward ||
        intent.backward ||
        intent.left ||
        intent.right;

      if(hasManualInput || viewModeRef.current!=='walk' || flightRef.current.active || guidedFlightRef.current.active) route=[];
      markers.visible=viewModeRef.current==='walk' && camera.position.y<3 && !flightRef.current.active && !guidedFlightRef.current.active;
      if(markers.visible && now-lastMarkerUpdate>350){lastMarkerUpdate=now;updateMarkers();}
      if (guidedFlightRef.current.active && guidedFlightRef.current.curve) {
        const gf = guidedFlightRef.current;
        const curve = gf.curve;

        if (hasManualInput || !curve) {
          gf.active = false;
        } else {
          gf.elapsed += isSoftwareGl ? Math.max(dt, gf.durationSec) : dt;
          const rawT = THREE.MathUtils.clamp(gf.elapsed / gf.durationSec, 0, 1);
          const u = rawT * rawT * (3 - 2 * rawT);

          curve.getPointAt(u, _splinePos);
          const lookAheadU = Math.min(1, u + 0.08);
          curve.getPointAt(lookAheadU, _splineLook);

          if (
            !Number.isFinite(_splinePos.x) ||
            !Number.isFinite(_splinePos.y) ||
            !Number.isFinite(_splinePos.z) ||
            !Number.isFinite(_splineLook.x) ||
            !Number.isFinite(_splineLook.y) ||
            !Number.isFinite(_splineLook.z)
          ) {
            gf.active = false;
          } else {
            const smoothPosAlpha = isSoftwareGl ? 1 : 1 - Math.exp(-10.5 * dt);
            camera.position.lerp(_splinePos, smoothPosAlpha);

            _splineLook.y -= 0.14;
            const blendToFinal = THREE.MathUtils.smoothstep(u, 0.68, 1.0);
            _splineLook.lerp(gf.finalLookAt, blendToFinal);
            lookTarget.lerp(_splineLook, isSoftwareGl ? 1 : 1 - Math.exp(-8.5 * dt));
            camera.lookAt(lookTarget);
            syncAnglesFromLookTarget();

            if (rawT >= 1) {
              curve.getPointAt(1, _splinePos);
              if (Number.isFinite(_splinePos.x) && Number.isFinite(_splinePos.y) && Number.isFinite(_splinePos.z)) {
                camera.position.copy(_splinePos);
              }
              lookTarget.copy(gf.finalLookAt);
              camera.lookAt(lookTarget);
              syncAnglesFromLookTarget();
              gf.active = false;
              callbacksRef.current.onGuidedFlightComplete?.(gf.targetZoneId);
            }
          }
        }
      } else if (flightRef.current.active && (!hasManualInput || flightRef.current.isIsometric)) {
        if (hasManualInput && viewModeRef.current === 'isometric') {
          flightRef.current.active = false;
        } else {
          const alpha = isSoftwareGl ? 0.94 : 1 - Math.exp(-7.2 * dt);
          camera.position.lerp(flightRef.current.targetPos, alpha);
          lookTarget.lerp(flightRef.current.targetLook, alpha);
          camera.lookAt(lookTarget);
          syncAnglesFromLookTarget();

          if (
            isSoftwareGl ||
            (camera.position.distanceTo(flightRef.current.targetPos) < 0.22 &&
              lookTarget.distanceTo(flightRef.current.targetLook) < 0.22)
          ) {
            camera.position.copy(flightRef.current.targetPos);
            lookTarget.copy(flightRef.current.targetLook);
            camera.lookAt(lookTarget);
            syncAnglesFromLookTarget();
            flightRef.current.active = false;
          }
        }
      } else if (viewModeRef.current === 'drone') {
        if (flightRef.current.active) flightRef.current.active = false;
        // Exact 120-second guided first-person drone tour: main entrance -> signs -> office interiors -> staff
        const splineDt = isSoftwareGl ? Math.min(rawDt, 0.45) : dt;
        if (droneJustEnteredRef.current) {
          droneJustEnteredRef.current = false;
          const initSample = sampleDroneTimeline(droneTimeRef.current);
          _splinePos.set(initSample.pos.x, initSample.pos.y, initSample.pos.z);
          _splineLook.set(initSample.lookAt.x, initSample.lookAt.y, initSample.lookAt.z);
          if (
            Number.isFinite(_splinePos.x) &&
            Number.isFinite(_splineLook.x) &&
            (camera.position.distanceTo(_splinePos) > 4.5 || isSoftwareGl)
          ) {
            camera.position.copy(_splinePos);
            lookTarget.copy(_splineLook);
          }
        } else if (dronePlayingRef.current) {
          droneTimeRef.current = (droneTimeRef.current + splineDt) % DRONE_DURATION_SEC;
        }

        const sample = sampleDroneTimeline(droneTimeRef.current);
        activeDroneZoneRef.current = sample.keyframe.zoneId;
        activeDronePhaseRef.current = sample.keyframe.phase;
        _splinePos.set(sample.pos.x, sample.pos.y, sample.pos.z);
        _splineLook.set(sample.lookAt.x, sample.lookAt.y, sample.lookAt.z);

        if (Number.isFinite(_splinePos.x) && Number.isFinite(_splineLook.x)) {
          const smoothAlpha = isSoftwareGl ? 0.92 : 1 - Math.exp(-5.8 * splineDt);
          camera.position.lerp(_splinePos, smoothAlpha);
          lookTarget.lerp(_splineLook, smoothAlpha);
          camera.lookAt(lookTarget);
          syncAnglesFromLookTarget();
        }

        if (sample.keyframeIndex !== lastDroneReportedIdxRef.current) {
          lastDroneReportedIdxRef.current = sample.keyframeIndex;
          callbacksRef.current.onDroneKeyframeChange(sample.keyframeIndex);
        }
        if (now - lastDroneProgressReport > 180) {
          lastDroneProgressReport = now;
          callbacksRef.current.onDroneProgress?.(droneTimeRef.current, sample.keyframeIndex);
        }
      } else if (viewModeRef.current === 'isometric') {
        if (flightRef.current.active) flightRef.current.active = false;
        const isoTurn =
          (keys['KeyD'] || keys['ArrowRight'] || intent.right ? 1 : 0) -
          (keys['KeyA'] || keys['ArrowLeft'] || intent.left ? 1 : 0);
        const isoZoomDir =
          (keys['KeyW'] || keys['ArrowUp'] || intent.forward ? 1 : 0) -
          (keys['KeyS'] || keys['ArrowDown'] || intent.backward ? 1 : 0);
        if (isoTurn !== 0) {
          isoOrbitAngle += isoTurn * 1.15 * dt;
        }
        if (isoZoomDir !== 0) {
          isoRadius = THREE.MathUtils.clamp(isoRadius - isoZoomDir * 12 * dt, 13, 56);
          isoHeight = THREE.MathUtils.clamp(isoHeight - isoZoomDir * 8 * dt, 8, 42);
        }
        const centerZ = 2.5;
        const targetX = Math.sin(isoOrbitAngle) * isoRadius;
        const targetZ = centerZ + Math.cos(isoOrbitAngle) * isoRadius;
        const alpha = 1 - Math.exp(-6 * dt);
        camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, alpha);
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, isoHeight, alpha);
        camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, alpha);
        lookTarget.set(0, 0.5, centerZ);
        camera.lookAt(lookTarget);
      } else {
        if (flightRef.current.active) flightRef.current.active = false;
        // Walk mode — smooth damped first-person camera at realistic 1.68m human eye level
        const walkIntent = movementIntentRef.current;
        const moveFwd =
          (keys['KeyW'] || keys['ArrowUp'] || walkIntent.forward ? 1 : 0) -
          (keys['KeyS'] || keys['ArrowDown'] || walkIntent.backward ? 1 : 0);
        const moveStrafe =
          (keys['KeyD'] || keys['ArrowRight'] || walkIntent.right ? 1 : 0) -
          (keys['KeyA'] || keys['ArrowLeft'] || walkIntent.left ? 1 : 0);

        const dampAlpha = isSoftwareGl ? 1 : 1 - Math.exp(-12 * dt);
        velFwd = THREE.MathUtils.lerp(velFwd, moveFwd, dampAlpha);
        velStrafe = THREE.MathUtils.lerp(velStrafe, moveStrafe, dampAlpha);

        if (Math.abs(velFwd) > 0.01 || Math.abs(velStrafe) > 0.01) {
          _forward.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
          _right.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

          const speed = 5.4 * dt;
          const nextX =
            camera.position.x + (_forward.x * velFwd + _right.x * velStrafe) * speed;
          const nextZ =
            camera.position.z + (_forward.z * velFwd + _right.z * velStrafe) * speed;

          const resolved = resolveMovementCollision(
            camera.position.x,
            camera.position.z,
            nextX,
            nextZ
          );
          camera.position.x = resolved.x;
          camera.position.z = resolved.z;
        }

        if(route.length && !hasManualInput){
          const p=route[0], dx=p.x-camera.position.x,dz=p.z-camera.position.z;
          const d=Math.hypot(dx,dz);
          if(d<0.045){route.shift();}
          else{
            const amount=Math.min(d,2.6*dt);
            const nx=camera.position.x+dx/d*amount,nz=camera.position.z+dz/d*amount;
            if(isPointWalkable(nx,nz)){camera.position.x=nx;camera.position.z=nz;}
            else route=[];
          }
        }
        // Maintain true eye height (1.68m) when inside/at entrance, without overriding aerial overview preset
        if (camera.position.y < 6.0) {
          camera.position.y = THREE.MathUtils.lerp(camera.position.y, 1.68, 1 - Math.exp(-8 * dt));
        }

        lookTarget.set(
          camera.position.x - Math.sin(yaw) * Math.cos(pitch) * 4,
          camera.position.y + Math.sin(pitch) * 4,
          camera.position.z - Math.cos(yaw) * Math.cos(pitch) * 4
        );
        camera.lookAt(lookTarget);
      }

      if (Math.abs(camera.zoom - targetCamZoom) > 0.002) {
        camera.zoom = THREE.MathUtils.lerp(
          camera.zoom,
          targetCamZoom,
          isSoftwareGl ? 0.92 : 1 - Math.exp(-8 * dt)
        );
        camera.updateProjectionMatrix();
      }

      cameraPosRef.current.copy(camera.position);

      // Throttled HUD updates
      if (now - lastHudPoll > 140) {
        lastHudPoll = now;
        const zId = getZoneAtPosition(camera.position.x, camera.position.z);
        if (zId !== lastReportedZone) {
          lastReportedZone = zId;
          callbacksRef.current.onZoneChange(zId);
        }

        if (viewModeRef.current === 'walk' && camera.position.y < 5) {
          let nearest: EmployeeActor | null = null;
          let minD = 3.8;
          for (const actor of employeesRig.actors) {
            const d = actor.deskWorldPos.distanceTo(camera.position);
            if (d < minD) {
              minD = d;
              nearest = actor;
            }
          }
          const nearId = nearest ? nearest.employee.id : null;
          if (nearId !== lastNearbyId) {
            lastNearbyId = nearId;
            callbacksRef.current.onNearbyEmployeeChange(nearest ? nearest.employee : null);
          }
        } else if (lastNearbyId !== null) {
          lastNearbyId = null;
          callbacksRef.current.onNearbyEmployeeChange(null);
        }
      }

      // Hide overhead skylight trusses only in elevated isometric/overview mode so 3x3 offices stay unobstructed
      building.skylightRoofGroup.visible =
        viewModeRef.current !== 'isometric' && camera.position.y < 12.0;

      updateProjectedLabels();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      setContextLostNotice(true);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    const onContextRestored = () => {
      contextLost = false;
      setContextLostNotice(false);
      lastTime = performance.now();
      tick();
    };
    domEl.addEventListener('webglcontextlost', onContextLost);
    domEl.addEventListener('webglcontextrestored', onContextRestored);

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      domEl.removeEventListener('webglcontextlost', onContextLost);
      domEl.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('resize', onResize);
      cleanupFreeModels?.();
      realismCancelled = true;
      cleanupRealismSurfaces?.();
      cleanupRealismGlass?.();
      cleanupSurfaceMaterials?.();
      scene.remove(markers);
      markerGeometry.dispose();
      markerMaterial.dispose();
      employeesRig.dispose();
      building.dispose();
      envRig.dispose();
      textures.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, [movementIntentRef, retryNonce]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-stone-950" data-testid="office-3d-viewport">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      <div
        ref={labelsContainerRef}
        className="pointer-events-none absolute inset-0 overflow-hidden z-10"
        aria-hidden="false"
      />
      {(renderError || contextLostNotice) && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/85 px-6 text-center"
          role="alert"
        >
          <div className="max-w-sm rounded-2xl bg-white/95 p-5 text-stone-900 shadow-2xl border border-amber-500/60 space-y-3">
            <p className="text-sm font-bold text-stone-900">
              {renderError ?? 'توقف العرض ثلاثي الأبعاد مؤقتًا بسبب ضغط الذاكرة الرسومية.'}
            </p>
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs cursor-pointer shadow-sm"
            >
              إعادة تشغيل العرض
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
