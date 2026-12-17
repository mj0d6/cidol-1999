import { Component, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Film,
  Layers,
  Loader2,
  Map as MapIcon,
  MessageSquare,
  Mic,
  Minus,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Users,
} from 'lucide-react';
import { DRONE_DURATION_SEC, DRONE_KEYFRAMES } from './architecture/floorplan';
import { EmployeeDialogueDrawer } from './components/EmployeeDialogueDrawer';
import { OwnerPortalBridge } from './components/OwnerPortalBridge';
import { NavigatorDrawer } from './components/NavigatorDrawer';
import { useVoiceNavigation, type VoiceNavResult } from './hooks/useVoiceNavigation';
import {
  TOTAL_EMPLOYEES,
  type EmployeeSpec,
  type ZoneId,
} from './data/organization';
import {
  OfficeSceneCanvas,
  type CameraTargetRequest,
  type DroneSeekRequest,
  type MovementIntent,
  type ViewMode,
  type ZoomRequest,
} from './three/OfficeSceneCanvas';

function formatTimer(sec: number): string {
  const clamped = Math.max(0, Math.min(DRONE_DURATION_SEC, Math.floor(sec)));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface SceneErrorBoundaryState {
  hasError: boolean;
}

class SceneErrorBoundary extends Component<
  { children: ReactNode },
  SceneErrorBoundaryState
> {
  state: SceneErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): SceneErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-stone-950 px-6 text-center">
          <div className="max-w-sm rounded-2xl bg-white/95 p-5 text-stone-900 shadow-2xl space-y-3">
            <p className="text-sm font-bold">تعذّر عرض المشهد ثلاثي الأبعاد حاليًا.</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false })}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [viewMode, setViewMode] = useState<ViewMode>('walk');
  const [dronePlaying, setDronePlaying] = useState<boolean>(false);
  const [droneIndex, setDroneIndex] = useState<number>(0);
  const [droneTimeSec, setDroneTimeSec] = useState<number>(0);
  const [droneSeekRequest, setDroneSeekRequest] = useState<DroneSeekRequest | null>(null);
  const [activeZoneId, setActiveZoneId] = useState<ZoneId>('atrium');
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeSpec | null>(null);
  const [nearbyEmployee, setNearbyEmployee] = useState<EmployeeSpec | null>(null);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<'departments' | 'employees' | 'floorplan'>('departments');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [targetRequest, setTargetRequest] = useState<CameraTargetRequest | null>(null);
  const [zoomRequest, setZoomRequest] = useState<ZoomRequest | null>(null);
  const [padOffset, setPadOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const padRef = useRef<HTMLDivElement | null>(null);
  const padDraggingRef = useRef<boolean>(false);
  const padDownAtRef = useRef<number>(0);
  const tapTimerRef = useRef<number | null>(null);
  const droneIndexRef = useRef<number>(0);
  droneIndexRef.current = droneIndex;

  const movementIntentRef = useRef<MovementIntent>({
    forward: false,
    backward: false,
    left: false,
    right: false,
  });

  const issueTarget = useCallback(
    (req: Omit<CameraTargetRequest, 'id'>) => {
      setTargetRequest({ ...req, id: Date.now() + Math.random() });
    },
    []
  );

  // Sync autostart inside main marble corridor if requested
  useEffect(() => {
    if (isAutostart) {
      issueTarget({ kind: 'corridor' });
    }
  }, [isAutostart, issueTarget]);

  const clearMovementIntent = useCallback(() => {
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
    }
    movementIntentRef.current.forward = false;
    movementIntentRef.current.backward = false;
    movementIntentRef.current.left = false;
    movementIntentRef.current.right = false;
    setPadOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const onBlur = () => {
      padDraggingRef.current = false;
      clearMovementIntent();
    };
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
      }
    };
  }, [clearMovementIntent]);

  const ensureWalkModeForPad = useCallback(() => {
    if (viewMode === 'drone') {
      setDronePlaying(false);
      setViewMode('walk');
    }
  }, [viewMode]);

  const handleEnterCorridors = () => {
    setViewMode('walk');
    setDronePlaying(false);
    issueTarget({ kind: 'corridor' });
  };

  const handleStepDrone = (delta: number) => {
    const nextIdx = (droneIndexRef.current + delta + DRONE_KEYFRAMES.length) % DRONE_KEYFRAMES.length;
    const targetSec = DRONE_KEYFRAMES[nextIdx].timeSec;
    droneIndexRef.current = nextIdx;
    setDroneIndex(nextIdx);
    setDroneTimeSec(targetSec);
    setDroneSeekRequest({ id: Date.now() + Math.random(), timeSec: targetSec });
  };

  const handleDroneProgress = useCallback((timeSec: number, kfIdx: number) => {
    droneIndexRef.current = kfIdx;
    setDroneTimeSec(timeSec);
    setDroneIndex(kfIdx);
  }, []);

  const handleSelectZone = (zoneId: ZoneId) => {
    setSelectedEmployee(null);
    setDronePlaying(false);
    setViewMode('walk');
    setActiveZoneId(zoneId);
    issueTarget({ kind: 'guided_zone', zoneId });
    setDrawerOpen(false);
  };

  const handleVoiceNavigate = useCallback(
    (result: VoiceNavResult) => {
      setSelectedEmployee(null);
      setDronePlaying(false);
      setViewMode('walk');
      setDrawerOpen(false);
      setActiveZoneId(result.zoneId);
      issueTarget({
        kind: 'guided_zone',
        zoneId: result.zoneId,
        employeeId: result.employeeId,
      });
    },
    [issueTarget]
  );

  const voiceNav = useVoiceNavigation(handleVoiceNavigate);

  const handleSelectEmployee = useCallback(
    (emp: EmployeeSpec) => {
      setDronePlaying(false);
      setViewMode('walk');
      setSelectedEmployee(emp);
      setActiveZoneId(emp.zoneId);
      setDrawerOpen(false);
      issueTarget({ kind: 'employee', employeeId: emp.id });
    },
    [issueTarget]
  );

  const openDrawerTab = (tab: 'departments' | 'employees' | 'floorplan') => {
    if (drawerOpen && drawerTab === tab) {
      setDrawerOpen(false);
    } else {
      setDrawerTab(tab);
      setDrawerOpen(true);
    }
  };

  const updatePadFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
    }
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const maxR = rect.width * 0.32;
    const dist = Math.hypot(dx, dy);
    const scale = dist > maxR && dist > 0 ? maxR / dist : 1;
    setPadOffset({ x: dx * scale, y: dy * scale });

    const threshold = 5;
    movementIntentRef.current.forward = dy < -threshold;
    movementIntentRef.current.backward = dy > threshold;
    movementIntentRef.current.right = dx > threshold;
    movementIntentRef.current.left = dx < -threshold;
  };

  const triggerStepPulse = (dir: keyof MovementIntent, ox: number, oy: number) => {
    ensureWalkModeForPad();
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
    }
    movementIntentRef.current.forward = dir === 'forward';
    movementIntentRef.current.backward = dir === 'backward';
    movementIntentRef.current.left = dir === 'left';
    movementIntentRef.current.right = dir === 'right';
    setPadOffset({ x: ox, y: oy });
    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      if (!padDraggingRef.current) {
        clearMovementIntent();
      }
    }, 240);
  };

  const bindDirectionButton = (dir: keyof MovementIntent, ox: number, oy: number) => ({
    onPointerDown: () => {
      ensureWalkModeForPad();
      movementIntentRef.current.forward = dir === 'forward';
      movementIntentRef.current.backward = dir === 'backward';
      movementIntentRef.current.left = dir === 'left';
      movementIntentRef.current.right = dir === 'right';
      setPadOffset({ x: ox, y: oy });
    },
    onClick: () => {
      if (performance.now() - padDownAtRef.current > 180) return;
      triggerStepPulse(dir, ox, oy);
    },
  });

  const currentKeyframe = DRONE_KEYFRAMES[droneIndex % DRONE_KEYFRAMES.length];

  return (
    <main
      className="relative w-full h-full overflow-hidden bg-stone-950 text-stone-900"
      data-zone={activeZoneId}
      data-mode={viewMode}
    >
      <OwnerPortalBridge agentId={selectedEmployee?.agentId ?? null} />
      {/* Full-Viewport 3D Architectural Canvas */}
      <SceneErrorBoundary>
        <OfficeSceneCanvas
          viewMode={viewMode}
          dronePlaying={dronePlaying}
          droneIndex={droneIndex}
          selectedEmployeeId={selectedEmployee?.id ?? null}
          targetRequest={targetRequest}
          droneSeekRequest={droneSeekRequest}
          zoomRequest={zoomRequest}
          movementIntentRef={movementIntentRef}
          onZoneChange={setActiveZoneId}
          onEmployeeSelect={handleSelectEmployee}
          onDroneKeyframeChange={(idx) => {
            droneIndexRef.current = idx;
            setDroneIndex(idx);
          }}
          onDroneProgress={handleDroneProgress}
          onNearbyEmployeeChange={setNearbyEmployee}
        />
      </SceneErrorBoundary>

      {/* Architectural Department Signboard Callout during Drone Sign / Entrance Phases */}
      {viewMode === 'drone' && currentKeyframe.signTitle && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-5 py-2 rounded-xl bg-white/85 border border-amber-500/70 shadow-xl text-center"
          data-testid="drone-signboard-banner"
        >
          <p className="text-[11px] font-semibold text-amber-700">
            {currentKeyframe.phase === 'entrance' ? 'مدخل المقر الرئيسي' : 'لوحة الإدارة'}
          </p>
          <p className="text-sm sm:text-base font-bold text-stone-900 whitespace-nowrap">
            {currentKeyframe.signTitle}
          </p>
        </div>
      )}

      {/* Proximity Prompt when near an employee desk */}
      {nearbyEmployee && !selectedEmployee && viewMode === 'walk' && (
        <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => handleSelectEmployee(nearbyEmployee)}
            className="px-4 py-2 rounded-xl bg-white/30 border border-white/65 text-white shadow-xl hover:bg-white/40 hover:border-white/90 transition-colors cursor-pointer flex items-center gap-2 text-xs whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4 text-white drop-shadow-sm" />
            <span className="font-semibold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.65)]">
              {nearbyEmployee.title} · اضغط لعرض التفاصيل (E)
            </span>
          </button>
        </div>
      )}

      {/* Voice Navigation Live Status Callout */}
      {voiceNav.feedback && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl border shadow-xl text-xs font-semibold text-center max-w-[min(90vw,440px)] ${
            voiceNav.state === 'error'
              ? 'bg-rose-950/90 border-rose-500/70 text-rose-100'
              : voiceNav.state === 'listening'
                ? 'bg-emerald-950/90 border-emerald-400/80 text-emerald-100'
                : 'bg-white/90 border-amber-500/70 text-stone-900'
          }`}
          data-testid="voice-nav-status"
        >
          {voiceNav.feedback}
        </div>
      )}

      {/* Drawers */}
      <NavigatorDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        activeZoneId={activeZoneId}
        onClose={() => setDrawerOpen(false)}
        onSelectZone={handleSelectZone}
        onSelectEmployee={handleSelectEmployee}
      />

      <EmployeeDialogueDrawer
        employee={selectedEmployee}
        onClose={() => setSelectedEmployee(null)}
      />

      {/* Bottom Translucent White Control Box + Side Map Zoom (+/-), Mic Voice Nav & Circular Mouse Pad */}
      <div className="fixed bottom-3 inset-x-3 z-20 flex items-end justify-center gap-2.5 pointer-events-none">
        {!drawerOpen && (
          <div className="pointer-events-auto shrink-0 flex flex-col items-center gap-2">
            {/* + / - Map Zoom Controls & Compact Voice Navigation Mic Button */}
            <div className="flex items-end gap-1.5">
              <div
                role="group"
                aria-label="أزرار تكبير وتصغير الخريطة"
                data-testid="map-zoom-controls"
                className="flex flex-col items-center rounded-full bg-white/75 border-2 border-white shadow-xl overflow-hidden divide-y divide-stone-300/70"
              >
                <button
                  type="button"
                  aria-label="تكبير الخريطة"
                  data-testid="map-zoom-in"
                  onClick={() => setZoomRequest({ id: Date.now() + Math.random(), delta: 1 })}
                  className="w-9 h-9 flex items-center justify-center text-stone-700 hover:text-stone-950 hover:bg-white/90 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </button>
                <button
                  type="button"
                  aria-label="تصغير الخريطة"
                  data-testid="map-zoom-out"
                  onClick={() => setZoomRequest({ id: Date.now() + Math.random(), delta: -1 })}
                  className="w-9 h-9 flex items-center justify-center text-stone-700 hover:text-stone-950 hover:bg-white/90 transition-colors cursor-pointer"
                >
                  <Minus className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>

              <button
                type="button"
                onClick={voiceNav.toggleVoiceNav}
                disabled={voiceNav.state === 'processing'}
                aria-label="التنقل الصوتي السريع إلى أي إدارة"
                title="اضغط وتحدث مثلاً: وديني إدارة المراجعة القانونية"
                data-testid="voice-nav-mic"
                className={`w-9 h-9 rounded-full border-2 shadow-xl flex items-center justify-center transition-all cursor-pointer ${
                  voiceNav.state === 'listening'
                    ? 'bg-rose-500 border-white text-white animate-pulse scale-105'
                    : voiceNav.state === 'processing'
                      ? 'bg-amber-500 border-white text-stone-950'
                      : 'bg-white/80 hover:bg-white border-white text-stone-700 hover:text-amber-700'
                }`}
              >
                {voiceNav.state === 'processing' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Mic className="w-4 h-4 stroke-[2.3]" />
                )}
              </button>
            </div>

            {/* Circular Translucent White Mouse / Directional Navigation Pad */}
            <div
              ref={padRef}
              role="group"
              aria-label="زر ماوس للتنقل والحركة"
              data-testid="mouse-nav-pad"
              onPointerDown={(e) => {
                padDraggingRef.current = true;
                padDownAtRef.current = performance.now();
                ensureWalkModeForPad();
                try {
                  (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                } catch {
                  // Ignore if pointer capture is unsupported
                }
                updatePadFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!padDraggingRef.current) return;
                updatePadFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                padDraggingRef.current = false;
                try {
                  if ((e.currentTarget as HTMLDivElement).hasPointerCapture(e.pointerId)) {
                    (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // Ignore
                }
                const heldMs = performance.now() - padDownAtRef.current;
                if (heldMs < 180) {
                  if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
                  tapTimerRef.current = window.setTimeout(() => {
                    tapTimerRef.current = null;
                    if (!padDraggingRef.current) clearMovementIntent();
                  }, 220);
                } else {
                  clearMovementIntent();
                }
              }}
              onPointerCancel={() => {
                padDraggingRef.current = false;
                clearMovementIntent();
              }}
              className="relative w-[86px] h-[86px] sm:w-24 sm:h-24 rounded-full bg-white/75 border-2 border-white shadow-2xl select-none touch-none flex items-center justify-center cursor-grab active:cursor-grabbing"
            >
              {/* Subtle Center Thumb Puck */}
              <div
                className="w-6 h-6 rounded-full bg-white/90 border border-stone-300/80 shadow-sm pointer-events-none transition-transform duration-75"
                style={{ transform: `translate(${padOffset.x}px, ${padOffset.y}px)` }}
              />

              {/* Top / Forward */}
              <button
                type="button"
                aria-label="تقدم للأمام"
                {...bindDirectionButton('forward', 0, -14)}
                className="absolute top-1 left-1/2 -translate-x-1/2 p-1 text-stone-600 hover:text-stone-950 cursor-pointer"
              >
                <ChevronUp className="w-4 h-4 stroke-[2.6]" />
              </button>

              {/* Bottom / Backward */}
              <button
                type="button"
                aria-label="تراجع للخلف"
                {...bindDirectionButton('backward', 0, 14)}
                className="absolute bottom-1 left-1/2 -translate-x-1/2 p-1 text-stone-600 hover:text-stone-950 cursor-pointer"
              >
                <ChevronDown className="w-4 h-4 stroke-[2.6]" />
              </button>

              {/* Right / Strafe Right */}
              <button
                type="button"
                aria-label="تحرك يمينًا"
                {...bindDirectionButton('right', 14, 0)}
                className="absolute right-1 top-1/2 -translate-y-1/2 p-1 text-stone-600 hover:text-stone-950 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 stroke-[2.6]" />
              </button>

              {/* Left / Strafe Left */}
              <button
                type="button"
                aria-label="تحرك يسارًا"
                {...bindDirectionButton('left', -14, 0)}
                className="absolute left-1 top-1/2 -translate-y-1/2 p-1 text-stone-600 hover:text-stone-950 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 stroke-[2.6]" />
              </button>
            </div>
          </div>
        )}

        {/* Main Collapsible Translucent White Dock */}
        <div
          className={`pointer-events-auto flex-1 max-w-[820px] transition-transform duration-300 ${
            dockCollapsed ? 'translate-y-[calc(100%-2.25rem)]' : 'translate-y-0'
          }`}
        >
          {/* Collapse Toggle Tab */}
          <div className="flex justify-center mb-1.5">
            <button
              type="button"
              onClick={() => setDockCollapsed((c) => !c)}
              aria-label={dockCollapsed ? 'إظهار شريط التحكم' : 'إخفاء شريط التحكم'}
              className="px-3.5 py-1 rounded-lg bg-stone-600/65 hover:bg-stone-700/75 border border-white/60 text-[11px] font-medium text-white flex items-center gap-1 cursor-pointer shadow-md"
            >
              {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>{dockCollapsed ? 'إظهار الأدوات' : 'إخفاء الأدوات'}</span>
            </button>
          </div>

          {/* Translucent White Glass Dock Surface */}
          <nav
            aria-label="أدوات التنقل والجولة الافتراضية"
            className="bg-white/62 border border-white/85 rounded-2xl px-2.5 py-2 shadow-2xl flex flex-wrap items-center justify-center sm:justify-between gap-1.5"
          >
            {/* View Mode Switcher */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDronePlaying(false);
                  setViewMode('walk');
                }}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-sm ${
                  viewMode === 'walk'
                    ? 'bg-amber-50/95 border-amber-500 text-amber-700 font-bold'
                    : 'bg-white/70 hover:bg-white/95 border-white text-stone-900'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>تجول حر</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedEmployee(null);
                  setViewMode('drone');
                  setDronePlaying(true);
                }}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-sm ${
                  viewMode === 'drone'
                    ? 'bg-amber-50/95 border-amber-500 text-amber-700 font-bold'
                    : 'bg-white/70 hover:bg-white/95 border-white text-stone-900'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>جولة الدرون</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDronePlaying(false);
                  setSelectedEmployee(null);
                  setViewMode('isometric');
                }}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-sm ${
                  viewMode === 'isometric'
                    ? 'bg-amber-50/95 border-amber-500 text-amber-700 font-bold'
                    : 'bg-white/70 hover:bg-white/95 border-white text-stone-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>منظور إيزومتري</span>
              </button>
            </div>

            {/* Drone Walkthrough Playback Controls OR Quick Location Jump */}
            {viewMode === 'drone' ? (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  aria-label="المشهد السابق"
                  onClick={() => handleStepDrone(-1)}
                  className="p-1.5 rounded-lg bg-white/75 hover:bg-white border border-white text-stone-900 cursor-pointer shadow-sm"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={dronePlaying ? 'إيقاف الجولة' : 'تشغيل الجولة'}
                  onClick={() => setDronePlaying((p) => !p)}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap shadow-sm"
                >
                  {dronePlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{dronePlaying ? 'إيقاف مؤقت' : 'استئناف'}</span>
                </button>
                <button
                  type="button"
                  aria-label="المشهد التالي"
                  onClick={() => handleStepDrone(1)}
                  className="p-1.5 rounded-lg bg-white/75 hover:bg-white border border-white text-stone-900 cursor-pointer shadow-sm"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <div className="hidden sm:flex items-center gap-2 px-1">
                  <input
                    type="range"
                    min={0}
                    max={DRONE_DURATION_SEC}
                    step={0.5}
                    value={droneTimeSec}
                    aria-label="الجدول الزمني لجولة الدرون"
                    onChange={(e) => {
                      const nextSec = Number(e.target.value);
                      setDroneTimeSec(nextSec);
                      setDroneSeekRequest({ id: Date.now() + Math.random(), timeSec: nextSec });
                    }}
                    className="w-24 accent-amber-600 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-stone-900 tabular-nums whitespace-nowrap" dir="ltr">
                    {formatTimer(droneTimeSec)} / 02:00
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setDronePlaying(false);
                    setViewMode('walk');
                    issueTarget({ kind: 'overview' });
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white/70 hover:bg-white/95 border border-white text-xs font-medium text-stone-900 cursor-pointer whitespace-nowrap shadow-sm"
                >
                  إطلالة علوية
                </button>
                <button
                  type="button"
                  onClick={handleEnterCorridors}
                  className="px-2.5 py-1.5 rounded-lg bg-white/70 hover:bg-white/95 border border-white text-xs font-medium text-stone-900 cursor-pointer whitespace-nowrap shadow-sm"
                >
                  الممرات
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectZone('ceo')}
                  className="px-2.5 py-1.5 rounded-lg bg-white/70 hover:bg-white/95 border border-white text-xs font-medium text-stone-900 cursor-pointer whitespace-nowrap shadow-sm"
                >
                  المدير التنفيذي
                </button>
              </div>
            )}

            {/* Directory Triggers */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => openDrawerTab('departments')}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-sm ${
                  drawerOpen && drawerTab === 'departments'
                    ? 'bg-amber-50/95 border-amber-500 text-amber-700 font-bold'
                    : 'bg-white/70 hover:bg-white/95 border-white text-stone-900'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>الإدارات (8)</span>
              </button>

              <button
                type="button"
                onClick={() => openDrawerTab('employees')}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-sm ${
                  drawerOpen && drawerTab === 'employees'
                    ? 'bg-amber-50/95 border-amber-500 text-amber-700 font-bold'
                    : 'bg-white/70 hover:bg-white/95 border-white text-stone-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span className="tabular-nums">الموظفون ({TOTAL_EMPLOYEES})</span>
              </button>

              <button
                type="button"
                onClick={() => openDrawerTab('floorplan')}
                aria-label="مخطط المبنى"
                className={`p-1.5 rounded-lg border text-xs font-medium flex items-center transition-colors cursor-pointer shadow-sm ${
                  drawerOpen && drawerTab === 'floorplan'
                    ? 'bg-amber-50/95 border-amber-500 text-amber-700'
                    : 'bg-white/70 hover:bg-white/95 border-white text-stone-900'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </nav>
        </div>
      </div>
    </main>
  );
}
