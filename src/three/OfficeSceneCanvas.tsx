import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildGuidedDronePath,
  DRONE_DURATION_SEC,
  DRONE_KEYFRAMES,
  ROOMS,
  type DronePhase,
  getRoomById,
  getZoneAtPosition,
  resolveMovementCollision,
  sampleDroneTimeline,
} from '../architecture/floorplan';
import { getDepartmentById, type EmployeeSpec, type ZoneId } from '../data/organization';
import { buildArchitecturalBuilding } from './building';
import { buildEmployeesAndDesks, type EmployeeActor } from './employees';
import { createTextureLibrary } from './textures';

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

function computeResponsiveFov(width: number, height: number): number {
  const aspect = width / Math.max(1, height);
  if (aspect >= 1) return 54;
  return THREE.MathUtils.clamp(54 / Math.pow(aspect, 0.42), 54, 74);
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

  // Sync camera flights when viewMode or droneIndex jumps manually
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
      if (droneIndex !== lastDroneReportedIdxRef.current) {
        const kf = DRONE_KEYFRAMES[droneIndex % DRONE_KEYFRAMES.length];
        droneTimeRef.current = kf.timeSec;
        lastDroneReportedIdxRef.current = droneIndex;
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
  }, [viewMode, droneIndex]);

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
      const pts = guided.waypoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
      flightRef.current.active = false;
      guidedFlightRef.current = {
        active: true,
        curve: new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.45),
        finalLookAt: new THREE.Vector3(
          guided.finalLookAt.x,
          guided.finalLookAt.y,
          guided.finalLookAt.z
        ),
        elapsed: 0,
        durationSec: guided.durationSec,
        targetZoneId: targetRequest.zoneId,
      };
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

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.84;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc8d8e6);
    scene.fog = null;

    const camera = new THREE.PerspectiveCamera(
      computeResponsiveFov(width, height),
      width / height,
      0.15,
      240
    );
    // Start at grand concourse distance framing entrance doors, curved reception, turnstiles, waiting lounges & soaring skylight
    camera.position.set(0, 2.25, 30.8);
    const lookTarget = new THREE.Vector3(0, 3.6, 2.0);
    camera.lookAt(lookTarget);

    // Studio PBR Reflections calibrated so ambient reflection never washes out walls or glass
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.45;
    pmremGenerator.dispose();

    // Calibrated Architectural Contrast: Crisp Skylight vs Warm Interior Tungsten Glow (Zero Haze/Overexposure)
    const hemiLight = new THREE.HemisphereLight(0xeef5fc, 0x6e5b47, 0.28);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 0.78);
    sunLight.position.set(18, 34, 24);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 96;
    const d = 29;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.00035;
    sunLight.shadow.normalBias = 0.015;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xcce2f8, 0.28);
    rimLight.position.set(-22, 18, -24);
    scene.add(rimLight);

    // Balanced warm golden tungsten interior fill lights (crisp richness without washing out marble walls)
    const warmFills: Array<[number, number, number, number]> = [
      [-14.5, 3.0, -11.5, 0.56],
      [0, 3.0, -11.5, 0.56],
      [14.5, 3.0, -11.5, 0.56],
      [-14.5, 3.0, 0, 0.56],
      [0, 3.0, 0, 0.56],
      [14.5, 3.0, 0, 0.56],
      [-14.5, 3.0, 11.5, 0.56],
      [0, 3.0, 11.5, 0.56],
      [14.5, 3.0, 11.5, 0.56],
      [-7.25, 4.3, -13.5, 0.52],
      [7.25, 4.3, -13.5, 0.52],
      [-7.25, 4.3, 2.0, 0.52],
      [7.25, 4.3, 2.0, 0.52],
      [0, 4.2, 21.4, 0.62],
    ];
    for (const [lx, ly, lz, intensity] of warmFills) {
      const pt = new THREE.PointLight(0xffc978, intensity, 15, 1.8);
      pt.position.set(lx, ly, lz);
      scene.add(pt);
    }

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createTextureLibrary(maxAniso);
    const building = buildArchitecturalBuilding(textures, isSoftwareGl);
    scene.add(building.root);

    const employeesRig = buildEmployeesAndDesks(textures);
    scene.add(employeesRig.root);
    actorsRef.current = employeesRig.actors;
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // DOM Overlay Labels Pool
    const labelContainer = labelsContainerRef.current;
    const empLabels: Array<{ actor: EmployeeActor; el: HTMLButtonElement }> = [];
    const zoneLabels: Array<{ zoneId: ZoneId; pos: THREE.Vector3; el: HTMLButtonElement }> = [];

    if (labelContainer) {
      labelContainer.innerHTML = '';

      for (const actor of employeesRig.actors) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'absolute top-0 left-0 px-2.5 py-1 rounded-md bg-stone-950/95 text-stone-100 border border-amber-400/55 shadow-lg text-xs pointer-events-auto cursor-pointer transition-opacity duration-150 hover:bg-stone-900 hover:border-amber-300 whitespace-nowrap';
        btn.style.display = 'none';
        btn.style.transform = 'translate(-50%, -100%)';
        btn.setAttribute('aria-label', `مقابلة ${actor.employee.firstName} - ${actor.employee.title}`);
        btn.innerHTML = `<span class="font-bold text-amber-300">${actor.employee.firstName}</span> <span class="text-stone-200">· ${actor.employee.title}</span>`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          callbacksRef.current.onEmployeeSelect(actor.employee);
        });
        labelContainer.appendChild(btn);
        empLabels.push({ actor, el: btn });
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
        });
      }
    }

    let yaw = 0;
    let pitch = -0.35;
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
      camera.fov = computeResponsiveFov(w, h);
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
          item.el.style.display = 'none';
          continue;
        }
        _proj.copy(item.pos).project(camera);
        if (_proj.z > 1) {
          item.el.style.display = 'none';
          continue;
        }
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        item.el.style.display = 'block';
        item.el.style.left = `${sx}px`;
        item.el.style.top = `${sy}px`;
      }

      const visibleEmpCandidates: Array<{
        el: HTMLButtonElement;
        sx: number;
        sy: number;
        dist: number;
        isSelected: boolean;
      }> = [];

      for (const item of empLabels) {
        if (isIso) {
          item.el.style.display = 'none';
          continue;
        }
        const isSelected = selectedEmpRef.current === item.actor.employee.id;
        if (isDrone && dronePlayingRef.current && !isSelected) {
          if (dronePhase === 'entrance' || dronePhase === 'transit') {
            item.el.style.display = 'none';
            continue;
          }
          if (item.actor.employee.departmentId !== droneZone) {
            item.el.style.display = 'none';
            continue;
          }
        }
        const dist = camera.position.distanceTo(item.actor.headWorldPos);
        if (dist > maxLabelDist && !isSelected) {
          item.el.style.display = 'none';
          continue;
        }
        _proj
          .set(item.actor.headWorldPos.x, item.actor.headWorldPos.y + 0.42, item.actor.headWorldPos.z)
          .project(camera);

        if (_proj.z > 1 || _proj.z < -1) {
          item.el.style.display = 'none';
          continue;
        }
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        if (sx < -60 || sx > w + 60 || sy < -30 || sy > h + 30) {
          item.el.style.display = 'none';
          continue;
        }
        visibleEmpCandidates.push({ el: item.el, sx, sy, dist, isSelected });
      }

      // Closest-first screen-space collision de-overlap so stacked rows remain readable
      visibleEmpCandidates.sort((a, b) => a.dist - b.dist);
      const placedBoxes: Array<{ x: number; y: number }> = [];
      const minW = w < 640 ? 148 : 172;
      const minH = 32;
      for (const cand of visibleEmpCandidates) {
        let finalY = cand.sy;
        let finalX = THREE.MathUtils.clamp(cand.sx, 74, Math.max(74, w - 74));
        for (let attempt = 0; attempt < 4; attempt++) {
          const hit = placedBoxes.find(
            (p) => Math.abs(p.x - finalX) < minW && Math.abs(p.y - finalY) < minH
          );
          if (!hit) break;
          finalY -= minH;
        }
        finalY = Math.max(82, finalY);
        placedBoxes.push({ x: finalX, y: finalY });
        cand.el.style.display = 'block';
        cand.el.style.left = `${finalX}px`;
        cand.el.style.top = `${finalY}px`;
        cand.el.style.opacity = cand.isSelected
          ? '1'
          : String(THREE.MathUtils.clamp(1.35 - cand.dist / maxLabelDist, 0.88, 1));
      }
    };

    const tick = () => {
      if (disposed || contextLost) return;
      const now = performance.now();
      const rawDt = Math.max(0.016, (now - lastTime) / 1000);
      const dt = Math.min(rawDt, 0.1);
      lastTime = now;
      elapsed += dt;

      employeesRig.updateAnimations(elapsed);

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
          const smoothPosAlpha = isSoftwareGl ? 1 : 1 - Math.exp(-10.5 * dt);
          camera.position.lerp(_splinePos, smoothPosAlpha);

          const lookAheadU = Math.min(1, u + 0.08);
          curve.getPointAt(lookAheadU, _splineLook);
          _splineLook.y -= 0.14;
          const blendToFinal = THREE.MathUtils.smoothstep(u, 0.68, 1.0);
          _splineLook.lerp(gf.finalLookAt, blendToFinal);
          lookTarget.lerp(_splineLook, isSoftwareGl ? 1 : 1 - Math.exp(-8.5 * dt));
          camera.lookAt(lookTarget);
          syncAnglesFromLookTarget();

          if (rawT >= 1) {
            camera.position.copy(curve.getPointAt(1));
            lookTarget.copy(gf.finalLookAt);
            camera.lookAt(lookTarget);
            syncAnglesFromLookTarget();
            gf.active = false;
            callbacksRef.current.onGuidedFlightComplete?.(gf.targetZoneId);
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
          if (camera.position.distanceTo(_splinePos) > 4.5 || isSoftwareGl) {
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

        const smoothAlpha = isSoftwareGl ? 0.92 : 1 - Math.exp(-5.8 * splineDt);
        camera.position.lerp(_splinePos, smoothAlpha);
        lookTarget.lerp(_splineLook, smoothAlpha);
        camera.lookAt(lookTarget);
        syncAnglesFromLookTarget();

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
        // Walk mode
        const intent = movementIntentRef.current;
        const moveFwd =
          (keys['KeyW'] || keys['ArrowUp'] || intent.forward ? 1 : 0) -
          (keys['KeyS'] || keys['ArrowDown'] || intent.backward ? 1 : 0);
        const moveStrafe =
          (keys['KeyD'] || keys['ArrowRight'] || intent.right ? 1 : 0) -
          (keys['KeyA'] || keys['ArrowLeft'] || intent.left ? 1 : 0);

        if (moveFwd !== 0 || moveStrafe !== 0) {
          _forward.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
          _right.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

          const speed = 5.4 * dt;
          const nextX =
            camera.position.x + (_forward.x * moveFwd + _right.x * moveStrafe) * speed;
          const nextZ =
            camera.position.z + (_forward.z * moveFwd + _right.z * moveStrafe) * speed;

          const resolved = resolveMovementCollision(
            camera.position.x,
            camera.position.z,
            nextX,
            nextZ
          );
          camera.position.x = resolved.x;
          camera.position.z = resolved.z;
        }

        // Maintain true eye height when inside/at entrance, without overriding aerial overview preset
        if (camera.position.y < 6.0) {
          camera.position.y = THREE.MathUtils.lerp(camera.position.y, 1.72, 1 - Math.exp(-8 * dt));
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
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    const onContextRestored = () => {
      contextLost = false;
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
      employeesRig.dispose();
      building.dispose();
      textures.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, [movementIntentRef]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-stone-950" data-testid="office-3d-viewport">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      <div
        ref={labelsContainerRef}
        className="pointer-events-none absolute inset-0 overflow-hidden z-10"
        aria-hidden="false"
      />
    </div>
  );
}
