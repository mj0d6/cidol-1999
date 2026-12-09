import type { ZoneId } from '../data/organization';

export interface RectBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoomPlacement {
  id: ZoneId;
  bounds: RectBounds;
  hasWallScreen?: boolean;
  hasLoungeCorner?: boolean;
  isExecutive?: boolean;
  managerSplitX?: number;
  hasPrivacyCubicles?: boolean;
  hasTechCircuitWall?: boolean;
  hasQualityPosters?: boolean;
  hasWallSignCenter?: boolean;
  labelPos: { x: number; z: number };
  signPos: { x: number; z: number };
  cameraView: {
    pos: { x: number; y: number; z: number };
    lookAt: { x: number; y: number; z: number };
  };
}

export interface DeskPlacement {
  employeeId: string;
  departmentId: ZoneId;
  x: number;
  z: number;
  rotationY: number;
  isExecutiveDesk?: boolean;
}

export interface WallSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height: number;
  kind: 'curtain_glass' | 'pavilion_glass' | 'pavilion_back' | 'cubicle_divider';
  thickness: number;
}

export type DronePhase = 'entrance' | 'sign' | 'tour' | 'transit';

export interface DroneKeyframe {
  id: string;
  zoneId: ZoneId;
  phase: DronePhase;
  timeSec: number;
  title: string;
  subtitle: string;
  signTitle?: string;
  pos: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
}

export const DRONE_DURATION_SEC = 120;

// Grand sunlit marble atrium enclosing the 3x3 glass pavilions
export const ATRIUM_BOUNDS: RectBounds = {
  minX: -25.5,
  maxX: 25.5,
  minZ: -21.5,
  maxZ: 23.0,
};

// 3x3 Grid of freestanding glass-walled office pavilions separated by 3.5m marble corridors
export const ROOMS: RoomPlacement[] = [
  {
    id: 'atrium',
    bounds: ATRIUM_BOUNDS,
    labelPos: { x: 0, z: 18.8 },
    signPos: { x: 0, z: 21.5 },
    cameraView: {
      pos: { x: 7.25, y: 1.75, z: 20.5 },
      lookAt: { x: 7.25, y: 1.55, z: -8.0 },
    },
  },
  // --- BACK ROW (z: -15.5 to -7.5) ---
  {
    id: 'ceo',
    bounds: { minX: -20.0, maxX: -9.0, minZ: -15.5, maxZ: -7.5 },
    isExecutive: true,
    hasLoungeCorner: true,
    labelPos: { x: -14.5, z: -11.5 },
    signPos: { x: -14.5, z: -7.5 },
    cameraView: {
      pos: { x: -14.5, y: 1.72, z: -7.65 },
      lookAt: { x: -13.6, y: 1.25, z: -12.6 },
    },
  },
  {
    id: 'planning',
    bounds: { minX: -5.5, maxX: 5.5, minZ: -15.5, maxZ: -7.5 },
    hasWallScreen: true,
    managerSplitX: -1.15,
    labelPos: { x: 0, z: -11.5 },
    signPos: { x: 0, z: -7.5 },
    cameraView: {
      pos: { x: 0, y: 1.72, z: -7.65 },
      lookAt: { x: 0, y: 1.22, z: -12.6 },
    },
  },
  {
    id: 'financial',
    bounds: { minX: 9.0, maxX: 20.0, minZ: -15.5, maxZ: -7.5 },
    managerSplitX: 13.05,
    hasPrivacyCubicles: true,
    labelPos: { x: 14.5, z: -11.5 },
    signPos: { x: 14.5, z: -7.5 },
    cameraView: {
      pos: { x: 14.5, y: 1.72, z: -7.65 },
      lookAt: { x: 14.5, y: 1.22, z: -12.6 },
    },
  },

  // --- MIDDLE ROW (z: -4.0 to +4.0) ---
  {
    id: 'quality',
    bounds: { minX: -20.0, maxX: -9.0, minZ: -4.0, maxZ: 4.0 },
    managerSplitX: -15.3,
    hasPrivacyCubicles: true,
    hasQualityPosters: true,
    hasWallSignCenter: true,
    labelPos: { x: -14.5, z: 0 },
    signPos: { x: -14.5, z: 4.0 },
    cameraView: {
      pos: { x: -14.3, y: 1.72, z: 3.85 },
      lookAt: { x: -14.5, y: 1.22, z: -1.2 },
    },
  },
  {
    id: 'legal',
    bounds: { minX: -5.5, maxX: 5.5, minZ: -4.0, maxZ: 4.0 },
    managerSplitX: -1.1,
    hasPrivacyCubicles: true,
    labelPos: { x: 0, z: 0 },
    signPos: { x: 0, z: 4.0 },
    cameraView: {
      pos: { x: 0, y: 1.72, z: 3.85 },
      lookAt: { x: 0, y: 1.22, z: -1.2 },
    },
  },
  {
    id: 'cx',
    bounds: { minX: 9.0, maxX: 20.0, minZ: -4.0, maxZ: 4.0 },
    managerSplitX: 12.85,
    hasPrivacyCubicles: true,
    hasWallSignCenter: true,
    labelPos: { x: 14.5, z: 0 },
    signPos: { x: 14.5, z: 4.0 },
    cameraView: {
      pos: { x: 14.5, y: 1.72, z: 3.85 },
      lookAt: { x: 14.5, y: 1.22, z: -1.2 },
    },
  },

  // --- FRONT ROW (z: +7.5 to +15.5) ---
  {
    id: 'analytics',
    bounds: { minX: -20.0, maxX: -9.0, minZ: 7.5, maxZ: 15.5 },
    hasWallScreen: true,
    managerSplitX: -15.6,
    labelPos: { x: -14.5, z: 11.5 },
    signPos: { x: -14.5, z: 15.5 },
    cameraView: {
      pos: { x: -14.5, y: 1.72, z: 15.35 },
      lookAt: { x: -14.5, y: 1.22, z: 10.6 },
    },
  },
  {
    id: 'tech_ai',
    bounds: { minX: -5.5, maxX: 5.5, minZ: 7.5, maxZ: 15.5 },
    managerSplitX: -1.55,
    hasPrivacyCubicles: true,
    hasTechCircuitWall: true,
    hasWallSignCenter: true,
    labelPos: { x: 0, z: 11.5 },
    signPos: { x: 0, z: 15.5 },
    cameraView: {
      pos: { x: 0, y: 1.72, z: 15.35 },
      lookAt: { x: 0, y: 1.22, z: 10.6 },
    },
  },
  {
    id: 'collections',
    bounds: { minX: 9.0, maxX: 20.0, minZ: 7.5, maxZ: 15.5 },
    hasPrivacyCubicles: true,
    hasWallSignCenter: true,
    labelPos: { x: 14.5, z: 11.5 },
    signPos: { x: 14.5, z: 15.5 },
    cameraView: {
      pos: { x: 13.0, y: 1.72, z: 15.35 },
      lookAt: { x: 13.6, y: 1.22, z: 10.6 },
    },
  },
];

// Exact 34 desks placed identically to the reference visual layout inside each 11m x 8m glass pavilion
export const DESKS: DeskPlacement[] = [
  // 01. CEO Office (1 desk) — Back Left (lounge corner on left, grand curved desk center-right)
  { employeeId: 'emp-majed', departmentId: 'ceo', x: -13.0, z: -12.6, rotationY: 0, isExecutiveDesk: true },

  // 09. Planning & KPIs (3 desks) — Back Center (1 manager desk left, 2 cubicles right)
  { employeeId: 'emp-ahmed', departmentId: 'planning', x: -3.2, z: -12.6, rotationY: 0, isExecutiveDesk: true },
  { employeeId: 'emp-mona', departmentId: 'planning', x: 0.6, z: -12.5, rotationY: 0 },
  { employeeId: 'emp-talal', departmentId: 'planning', x: 3.4, z: -12.5, rotationY: 0 },

  // 04. Financial Treatments (4 desks) — Back Right (1 manager desk left, 3 workstations right)
  { employeeId: 'emp-maha', departmentId: 'financial', x: 11.2, z: -12.6, rotationY: 0, isExecutiveDesk: true },
  { employeeId: 'emp-rakan', departmentId: 'financial', x: 14.6, z: -12.9, rotationY: 0 },
  { employeeId: 'emp-bader', departmentId: 'financial', x: 17.8, z: -12.9, rotationY: 0 },
  { employeeId: 'emp-dana', departmentId: 'financial', x: 16.2, z: -9.8, rotationY: 0 },

  // 06. Quality & Internal Control (3 desks) — Middle Left (1 manager desk left, 2 cubicles right)
  { employeeId: 'emp-mohammed', departmentId: 'quality', x: -17.4, z: -1.2, rotationY: 0, isExecutiveDesk: true },
  { employeeId: 'emp-amal', departmentId: 'quality', x: -13.5, z: -1.1, rotationY: 0 },
  { employeeId: 'emp-sami', departmentId: 'quality', x: -10.8, z: -1.1, rotationY: 0 },

  // 08. Legal Review (3 desks) — Middle Center (1 manager desk left, 2 cubicles right)
  { employeeId: 'emp-yousef', departmentId: 'legal', x: -3.2, z: -1.2, rotationY: 0, isExecutiveDesk: true },
  { employeeId: 'emp-ghaida', departmentId: 'legal', x: 0.8, z: -1.1, rotationY: 0 },
  { employeeId: 'emp-ibrahim', departmentId: 'legal', x: 3.5, z: -1.1, rotationY: 0 },

  // 05. Customer Experience & Complaints (4 desks) — Middle Right (1 manager desk left, 3 cubicles right)
  { employeeId: 'emp-haya', departmentId: 'cx', x: 11.2, z: -1.2, rotationY: 0, isExecutiveDesk: true },
  { employeeId: 'emp-ghada', departmentId: 'cx', x: 14.2, z: -1.1, rotationY: 0 },
  { employeeId: 'emp-mashael', departmentId: 'cx', x: 16.5, z: -1.1, rotationY: 0 },
  { employeeId: 'emp-lamia', departmentId: 'cx', x: 18.7, z: -1.1, rotationY: 0 },

  // 03. Portfolio Analytics & Data Quality (4 desks) — Front Left
  { employeeId: 'emp-abdulaziz', departmentId: 'analytics', x: -17.4, z: 10.3, rotationY: 0, isExecutiveDesk: true },
  { employeeId: 'emp-layan', departmentId: 'analytics', x: -11.8, z: 9.8, rotationY: 0 },
  { employeeId: 'emp-faisal', departmentId: 'analytics', x: -14.2, z: 13.0, rotationY: 0 },
  { employeeId: 'emp-omar', departmentId: 'analytics', x: -10.8, z: 13.0, rotationY: 0 },

  // 07. Tech & AI (4 desks) — Front Center (1 manager desk left, 3 cubicles right)
  { employeeId: 'emp-arwa', departmentId: 'tech_ai', x: -3.2, z: 10.3, rotationY: 0, isExecutiveDesk: true },
  { employeeId: 'emp-mansour', departmentId: 'tech_ai', x: -0.2, z: 10.4, rotationY: 0 },
  { employeeId: 'emp-ziyad', departmentId: 'tech_ai', x: 2.0, z: 10.4, rotationY: 0 },
  { employeeId: 'emp-abdulrahman', departmentId: 'tech_ai', x: 4.1, z: 10.4, rotationY: 0 },

  // 02. Collections (8 desks) — Front Right (6 open workstations left 2x3 + 2 enclosed offices right)
  { employeeId: 'emp-khalid', departmentId: 'collections', x: 17.8, z: 9.4, rotationY: -Math.PI / 2, isExecutiveDesk: true },
  { employeeId: 'emp-nawaf', departmentId: 'collections', x: 17.8, z: 13.4, rotationY: -Math.PI / 2, isExecutiveDesk: true },
  { employeeId: 'emp-fahad', departmentId: 'collections', x: 10.8, z: 9.3, rotationY: 0 },
  { employeeId: 'emp-turki', departmentId: 'collections', x: 13.8, z: 9.3, rotationY: 0 },
  { employeeId: 'emp-sara', departmentId: 'collections', x: 10.8, z: 11.6, rotationY: 0 },
  { employeeId: 'emp-noura', departmentId: 'collections', x: 13.8, z: 11.6, rotationY: 0 },
  { employeeId: 'emp-reem', departmentId: 'collections', x: 10.8, z: 13.9, rotationY: 0 },
  { employeeId: 'emp-joud', departmentId: 'collections', x: 13.8, z: 13.9, rotationY: 0 },
];

// Build glass pavilion walls + grand atrium curtain walls dynamically from the 9 pavilions
function generateWalls(): WallSegment[] {
  const walls: WallSegment[] = [
    // Grand Sunlit Atrium Curtain Walls (Left, Right, Rear, Front) rising to 13.8m skylight truss
    { x1: -25.5, z1: -21.5, x2: -25.5, z2: 23.0, height: 13.8, kind: 'curtain_glass', thickness: 0.28 },
    { x1: 25.5, z1: -21.5, x2: 25.5, z2: 23.0, height: 13.8, kind: 'curtain_glass', thickness: 0.28 },
    { x1: -25.5, z1: -21.5, x2: 25.5, z2: -21.5, height: 13.8, kind: 'curtain_glass', thickness: 0.28 },
    // Front entrance curtain wall with wide 6.8m main open glass portal (x: -3.4..+3.4)
    { x1: -25.5, z1: 23.0, x2: -3.4, z2: 23.0, height: 13.8, kind: 'curtain_glass', thickness: 0.28 },
    { x1: 3.4, z1: 23.0, x2: 25.5, z2: 23.0, height: 13.8, kind: 'curtain_glass', thickness: 0.28 },
  ];

  for (const room of ROOMS) {
    if (room.id === 'atrium') continue;
    const { minX, maxX, minZ, maxZ } = room.bounds;
    const cx = (minX + maxX) / 2;
    const doorHalf = 1.35; // 2.7m wide open doorway in front of every pavilion

    // Back solid architectural wood-slat & backlit shelving wall (-Z edge)
    walls.push({
      x1: minX,
      z1: minZ,
      x2: maxX,
      z2: minZ,
      height: 3.35,
      kind: 'pavilion_back',
      thickness: 0.18,
    });

    // Left & Right full clear glass walls
    walls.push({
      x1: minX,
      z1: minZ,
      x2: minX,
      z2: maxZ,
      height: 3.35,
      kind: 'pavilion_glass',
      thickness: 0.1,
    });
    walls.push({
      x1: maxX,
      z1: minZ,
      x2: maxX,
      z2: maxZ,
      height: 3.35,
      kind: 'pavilion_glass',
      thickness: 0.1,
    });

    // Front glass wall (+Z edge) with centered 2.7m open doorway
    const doorCenterX = room.id === 'collections' ? cx - 1.5 : cx;
    walls.push({
      x1: minX,
      z1: maxZ,
      x2: doorCenterX - doorHalf,
      z2: maxZ,
      height: 3.35,
      kind: 'pavilion_glass',
      thickness: 0.1,
    });
    walls.push({
      x1: doorCenterX + doorHalf,
      z1: maxZ,
      x2: maxX,
      z2: maxZ,
      height: 3.35,
      kind: 'pavilion_glass',
      thickness: 0.1,
    });

    // Internal glass manager office partition (left bay of each operational department)
    if (room.managerSplitX !== undefined) {
      const mx = room.managerSplitX;
      walls.push({
        x1: mx,
        z1: minZ,
        x2: mx,
        z2: minZ + 4.3,
        height: 3.35,
        kind: 'pavilion_glass',
        thickness: 0.07,
      });
      // 1.55m doorway gap between z = minZ+4.3 and minZ+5.85
      walls.push({
        x1: mx,
        z1: minZ + 5.85,
        x2: mx,
        z2: maxZ,
        height: 3.35,
        kind: 'pavilion_glass',
        thickness: 0.07,
      });
    }

    // Collections internal glass divider separating the 2 right-side enclosed manager offices
    if (room.id === 'collections') {
      const splitX = 15.8;
      walls.push({
        x1: splitX,
        z1: minZ,
        x2: splitX,
        z2: minZ + 1.0,
        height: 3.35,
        kind: 'pavilion_glass',
        thickness: 0.08,
      });
      walls.push({
        x1: splitX,
        z1: minZ + 2.6,
        x2: splitX,
        z2: minZ + 5.2,
        height: 3.35,
        kind: 'pavilion_glass',
        thickness: 0.08,
      });
      walls.push({
        x1: splitX,
        z1: minZ + 6.8,
        x2: splitX,
        z2: maxZ,
        height: 3.35,
        kind: 'pavilion_glass',
        thickness: 0.08,
      });
      walls.push({
        x1: splitX,
        z1: (minZ + maxZ) / 2,
        x2: maxX,
        z2: (minZ + maxZ) / 2,
        height: 3.35,
        kind: 'pavilion_glass',
        thickness: 0.08,
      });
    }
  }

  return walls;
}

export const WALL_SEGMENTS: WallSegment[] = generateWalls();

// Full 120-Second Guided First-Person Drone Tour: Main Entrance -> Signboard -> Interior Tour of all 9 Units
export const DRONE_KEYFRAMES: DroneKeyframe[] = [
  // 00:00 – 00:08 Main Entrance & Lobby Reception
  {
    id: 'drone-main-door',
    zoneId: 'atrium',
    phase: 'entrance',
    timeSec: 0,
    title: 'البوابة الرئيسية — منظومة التحصيل الرقمي',
    subtitle: 'الدخول المباشر من البوابة الزجاجية إلى البهو الرئيسي',
    signTitle: 'منظومة التحصيل الرقمي',
    pos: { x: 0, y: 1.72, z: 27.6 },
    lookAt: { x: 0, y: 1.78, z: 16.0 },
  },
  {
    id: 'drone-reception',
    zoneId: 'atrium',
    phase: 'entrance',
    timeSec: 4.2,
    title: 'صالة الاستقبال والبهو الرخامي',
    subtitle: 'تجاوز بوابة الدخول والانطلاق نحو الممر الرئيسي',
    pos: { x: 2.8, y: 1.72, z: 22.2 },
    lookAt: { x: 6.5, y: 1.65, z: 10.0 },
  },
  {
    id: 'drone-corridor-east-entry',
    zoneId: 'atrium',
    phase: 'transit',
    timeSec: 7.5,
    title: 'الممر الرخامي الأيمن',
    subtitle: 'التوجه إلى إدارة التحصيل الرقمي — الجناح الأمامي يمين',
    pos: { x: 7.25, y: 1.75, z: 18.6 },
    lookAt: { x: 11.5, y: 1.85, z: 15.0 },
  },

  // 00:08 – 00:21 — D1. Collections (8 employees)
  {
    id: 'drone-collections-sign',
    zoneId: 'collections',
    phase: 'sign',
    timeSec: 10.2,
    title: 'D1 · إدارة التحصيل الرقمي (8 موظفين)',
    subtitle: 'عرض لوحة الإدارة قبل الدخول لاستعراض المكاتب',
    signTitle: 'إدارة التحصيل الرقمي',
    pos: { x: 13.0, y: 1.92, z: 17.35 },
    lookAt: { x: 13.4, y: 2.38, z: 10.0 },
  },
  {
    id: 'drone-collections-mgrs',
    zoneId: 'collections',
    phase: 'tour',
    timeSec: 13.6,
    title: 'إدارة التحصيل الرقمي — مكاتب الإدارة والإشراف',
    subtitle: 'خالد (مدير التحصيل الرقمي) · نواف (مشرف التحصيل الرقمي)',
    pos: { x: 13.0, y: 1.72, z: 14.6 },
    lookAt: { x: 16.8, y: 1.25, z: 11.4 },
  },
  {
    id: 'drone-collections-staff',
    zoneId: 'collections',
    phase: 'tour',
    timeSec: 17.6,
    title: 'إدارة التحصيل الرقمي — المحصلون الرقميون 01 إلى 06',
    subtitle: 'فهد · تركي · سارة · نورة · ريم · جود',
    pos: { x: 10.3, y: 1.88, z: 14.7 },
    lookAt: { x: 13.1, y: 1.12, z: 10.6 },
  },
  {
    id: 'drone-collections-exit',
    zoneId: 'atrium',
    phase: 'transit',
    timeSec: 20.6,
    title: 'الانتقال إلى إدارة التقنية والذكاء الاصطناعي',
    subtitle: 'الخروج إلى الممر الأمامي نحو الجناح الأوسط',
    pos: { x: 9.2, y: 1.76, z: 17.4 },
    lookAt: { x: 0.5, y: 1.88, z: 15.0 },
  },

  // 00:21 – 00:34 — 07. Tech & AI (4 employees)
  {
    id: 'drone-tech-sign',
    zoneId: 'tech_ai',
    phase: 'sign',
    timeSec: 23.2,
    title: 'إدارة التقنية والذكاء الاصطناعي (4 موظفين)',
    subtitle: 'عرض لوحة الإدارة ومدخل التقنية السحابية',
    signTitle: 'إدارة التقنية والذكاء الاصطناعي',
    pos: { x: 0, y: 1.88, z: 17.6 },
    lookAt: { x: 0, y: 2.1, z: 10.5 },
  },
  {
    id: 'drone-tech-mgr',
    zoneId: 'tech_ai',
    phase: 'tour',
    timeSec: 26.6,
    title: 'إدارة التقنية والذكاء الاصطناعي — مكتب المدير',
    subtitle: 'أروى (مدير التقنية والذكاء الاصطناعي)',
    pos: { x: 0.1, y: 1.72, z: 14.2 },
    lookAt: { x: -3.0, y: 1.32, z: 10.2 },
  },
  {
    id: 'drone-tech-staff',
    zoneId: 'tech_ai',
    phase: 'tour',
    timeSec: 30.2,
    title: 'إدارة التقنية — المهندسون والأخصائيون',
    subtitle: 'منصور · زياد · عبدالرحمن',
    pos: { x: 0.7, y: 1.72, z: 14.3 },
    lookAt: { x: 2.0, y: 1.22, z: 10.2 },
  },
  {
    id: 'drone-tech-exit',
    zoneId: 'atrium',
    phase: 'transit',
    timeSec: 33.2,
    title: 'الانتقال إلى إدارة البيانات والتحليل',
    subtitle: 'التوجه غربًا عبر الممر الأمامي',
    pos: { x: -5.4, y: 1.76, z: 17.4 },
    lookAt: { x: -14.5, y: 1.9, z: 15.2 },
  },

  // 00:34 – 00:46 — D2. Data & Analytics (4 employees)
  {
    id: 'drone-analytics-sign',
    zoneId: 'analytics',
    phase: 'sign',
    timeSec: 35.8,
    title: 'D2 · إدارة البيانات والتحليل (4 موظفين)',
    subtitle: 'عرض لوحة الإدارة فوق البوابة الزجاجية',
    signTitle: 'إدارة البيانات والتحليل',
    pos: { x: -14.5, y: 1.94, z: 17.6 },
    lookAt: { x: -14.5, y: 2.4, z: 15.0 },
  },
  {
    id: 'drone-analytics-mgr',
    zoneId: 'analytics',
    phase: 'tour',
    timeSec: 39.2,
    title: 'البيانات والتحليل — مكتب المدير وشاشات المؤشرات',
    subtitle: 'عبدالعزيز (مدير البيانات والتحليل)',
    pos: { x: -14.4, y: 1.72, z: 14.5 },
    lookAt: { x: -17.2, y: 1.38, z: 10.1 },
  },
  {
    id: 'drone-analytics-staff',
    zoneId: 'analytics',
    phase: 'tour',
    timeSec: 42.6,
    title: 'البيانات والتحليل — فريق المحللين',
    subtitle: 'فيصل · ليان · عمر',
    pos: { x: -13.8, y: 1.72, z: 14.6 },
    lookAt: { x: -12.0, y: 1.2, z: 11.2 },
  },
  {
    id: 'drone-corridor-west-north',
    zoneId: 'atrium',
    phase: 'transit',
    timeSec: 46.0,
    title: 'الممر الرخامي الأيسر',
    subtitle: 'الانتقال إلى الصف الأوسط — إدارة الجودة والرقابة',
    pos: { x: -7.25, y: 1.78, z: 12.0 },
    lookAt: { x: -12.5, y: 1.85, z: 4.5 },
  },

  // 00:46 – 00:59 — D5. Quality & Control (3 employees)
  {
    id: 'drone-quality-sign',
    zoneId: 'quality',
    phase: 'sign',
    timeSec: 49.0,
    title: 'D5 · إدارة الجودة والرقابة (3 موظفين)',
    subtitle: 'عرض لوحة الإدارة والواجهات الداخلية',
    signTitle: 'إدارة الجودة والرقابة',
    pos: { x: -14.3, y: 1.88, z: 6.2 },
    lookAt: { x: -14.5, y: 2.12, z: -1.0 },
  },
  {
    id: 'drone-quality-mgr',
    zoneId: 'quality',
    phase: 'tour',
    timeSec: 52.4,
    title: 'الجودة والرقابة — مكتب المدير',
    subtitle: 'محمد (مدير الجودة والرقابة)',
    pos: { x: -14.2, y: 1.72, z: 3.1 },
    lookAt: { x: -17.2, y: 1.3, z: -1.2 },
  },
  {
    id: 'drone-quality-staff',
    zoneId: 'quality',
    phase: 'tour',
    timeSec: 55.8,
    title: 'الجودة والرقابة — فريق الرقابة والتدقيق',
    subtitle: 'أمل · سامي',
    pos: { x: -13.4, y: 1.72, z: 3.1 },
    lookAt: { x: -12.0, y: 1.22, z: -1.2 },
  },
  {
    id: 'drone-mid-transit-1',
    zoneId: 'atrium',
    phase: 'transit',
    timeSec: 58.8,
    title: 'الممر الأوسط — نحو الشؤون القانونية',
    subtitle: 'الانتقال السلس بين الأجنحة الوسطى',
    pos: { x: -6.8, y: 1.76, z: 5.8 },
    lookAt: { x: 0, y: 2.0, z: 3.5 },
  },

  // 00:59 – 01:11 — D7. Legal Affairs (3 employees)
  {
    id: 'drone-legal-sign',
    zoneId: 'legal',
    phase: 'sign',
    timeSec: 61.4,
    title: 'D7 · إدارة الشؤون القانونية (3 موظفين)',
    subtitle: 'عرض لوحة الإدارة وبوابة الشؤون القانونية',
    signTitle: 'إدارة الشؤون القانونية',
    pos: { x: 0, y: 1.94, z: 6.2 },
    lookAt: { x: 0, y: 2.38, z: 3.5 },
  },
  {
    id: 'drone-legal-mgr',
    zoneId: 'legal',
    phase: 'tour',
    timeSec: 64.6,
    title: 'الشؤون القانونية — مكتب المدير',
    subtitle: 'يوسف (مدير الشؤون القانونية)',
    pos: { x: 0.1, y: 1.72, z: 3.1 },
    lookAt: { x: -3.0, y: 1.3, z: -1.2 },
  },
  {
    id: 'drone-legal-staff',
    zoneId: 'legal',
    phase: 'tour',
    timeSec: 68.0,
    title: 'الشؤون القانونية — فريق البحث والتنفيذ',
    subtitle: 'إبراهيم · غيداء',
    pos: { x: 0.8, y: 1.72, z: 3.1 },
    lookAt: { x: 2.1, y: 1.22, z: -1.2 },
  },
  {
    id: 'drone-mid-transit-2',
    zoneId: 'atrium',
    phase: 'transit',
    timeSec: 71.0,
    title: 'الممر الأوسط — نحو تجربة العملاء',
    subtitle: 'الانتقال إلى الجناح الأوسط يمين',
    pos: { x: 7.25, y: 1.76, z: 5.8 },
    lookAt: { x: 14.5, y: 1.95, z: 3.5 },
  },

  // 01:11 – 01:24 — D4. Customer Experience (4 employees)
  {
    id: 'drone-cx-sign',
    zoneId: 'cx',
    phase: 'sign',
    timeSec: 73.6,
    title: 'D4 · إدارة تجربة العملاء (4 موظفين)',
    subtitle: 'عرض لوحة الإدارة واستعراض مكاتب الخدمة',
    signTitle: 'إدارة تجربة العملاء',
    pos: { x: 14.5, y: 1.88, z: 6.2 },
    lookAt: { x: 14.5, y: 2.1, z: -1.0 },
  },
  {
    id: 'drone-cx-mgr',
    zoneId: 'cx',
    phase: 'tour',
    timeSec: 76.8,
    title: 'تجربة العملاء — مكتب المدير',
    subtitle: 'هيا (مدير تجربة العملاء)',
    pos: { x: 14.2, y: 1.72, z: 3.1 },
    lookAt: { x: 11.4, y: 1.3, z: -1.2 },
  },
  {
    id: 'drone-cx-staff',
    zoneId: 'cx',
    phase: 'tour',
    timeSec: 80.2,
    title: 'تجربة العملاء — فريق الشكاوى والرضا',
    subtitle: 'غادة · مشاعل · لمياء',
    pos: { x: 15.0, y: 1.72, z: 3.1 },
    lookAt: { x: 16.5, y: 1.22, z: -1.2 },
  },
  {
    id: 'drone-corridor-east-rear',
    zoneId: 'atrium',
    phase: 'transit',
    timeSec: 83.2,
    title: 'الممر الأيمن — نحو الصف الخلفي',
    subtitle: 'التوجه إلى إدارة المعالجات المالية',
    pos: { x: 7.25, y: 1.78, z: -0.5 },
    lookAt: { x: 12.5, y: 1.95, z: -6.8 },
  },

  // 01:24 – 01:36 — D3. Financial Treatments (4 employees)
  {
    id: 'drone-financial-sign',
    zoneId: 'financial',
    phase: 'sign',
    timeSec: 86.0,
    title: 'D3 · إدارة المعالجات المالية (4 موظفين)',
    subtitle: 'عرض لوحة الإدارة وبوابة المعالجات المالية',
    signTitle: 'إدارة المعالجات المالية',
    pos: { x: 14.5, y: 1.94, z: -5.3 },
    lookAt: { x: 14.5, y: 2.4, z: -7.8 },
  },
  {
    id: 'drone-financial-mgr',
    zoneId: 'financial',
    phase: 'tour',
    timeSec: 89.2,
    title: 'المعالجات المالية — مكتب المدير',
    subtitle: 'مها (مدير المعالجات المالية)',
    pos: { x: 14.4, y: 1.72, z: -8.3 },
    lookAt: { x: 11.4, y: 1.3, z: -12.6 },
  },
  {
    id: 'drone-financial-staff',
    zoneId: 'financial',
    phase: 'tour',
    timeSec: 92.6,
    title: 'المعالجات المالية — فريق التسويات والجدولة',
    subtitle: 'راكان · بدر · دانة',
    pos: { x: 15.0, y: 1.72, z: -8.3 },
    lookAt: { x: 16.2, y: 1.2, z: -11.4 },
  },
  {
    id: 'drone-rear-transit-1',
    zoneId: 'atrium',
    phase: 'transit',
    timeSec: 95.6,
    title: 'الممر الخلفي — نحو التخطيط والأداء',
    subtitle: 'الانتقال إلى الجناح الخلفي الأوسط',
    pos: { x: 7.25, y: 1.76, z: -5.75 },
    lookAt: { x: 0, y: 1.95, z: -7.6 },
  },

  // 01:36 – 01:48 — D8. Planning & Performance (3 employees)
  {
    id: 'drone-planning-sign',
    zoneId: 'planning',
    phase: 'sign',
    timeSec: 98.2,
    title: 'D8 · إدارة التخطيط والأداء (3 موظفين)',
    subtitle: 'عرض لوحة الإدارة ومدخل التخطيط الاستراتيجي',
    signTitle: 'إدارة التخطيط والأداء',
    pos: { x: 0, y: 1.94, z: -5.3 },
    lookAt: { x: 0, y: 2.38, z: -7.8 },
  },
  {
    id: 'drone-planning-mgr',
    zoneId: 'planning',
    phase: 'tour',
    timeSec: 101.4,
    title: 'التخطيط والأداء — مكتب المدير ولوحة KPIs',
    subtitle: 'أحمد (مدير التخطيط والأداء)',
    pos: { x: 0.1, y: 1.72, z: -8.3 },
    lookAt: { x: -3.0, y: 1.38, z: -12.6 },
  },
  {
    id: 'drone-planning-staff',
    zoneId: 'planning',
    phase: 'tour',
    timeSec: 104.8,
    title: 'التخطيط والأداء — فريق المؤشرات والتطوير',
    subtitle: 'منى · طلال',
    pos: { x: 0.8, y: 1.72, z: -8.3 },
    lookAt: { x: 2.0, y: 1.22, z: -12.5 },
  },
  {
    id: 'drone-rear-transit-2',
    zoneId: 'atrium',
    phase: 'transit',
    timeSec: 107.8,
    title: 'الممر الخلفي — نحو مكتب الرئيس التنفيذي الرقمي',
    subtitle: 'الوصول إلى المقر القيادي للمنظومة',
    pos: { x: -7.25, y: 1.76, z: -5.75 },
    lookAt: { x: -14.5, y: 1.95, z: -7.6 },
  },

  // 01:48 – 02:00 — 01. CEO Office (ماجد)
  {
    id: 'drone-ceo-sign',
    zoneId: 'ceo',
    phase: 'sign',
    timeSec: 110.4,
    title: 'مكتب الرئيس التنفيذي الرقمي (ماجد)',
    subtitle: 'عرض لوحة القيادة التنفيذية قبل الدخول',
    signTitle: 'المدير التنفيذي',
    pos: { x: -14.5, y: 1.94, z: -5.3 },
    lookAt: { x: -14.5, y: 2.4, z: -7.8 },
  },
  {
    id: 'drone-ceo-lounge',
    zoneId: 'ceo',
    phase: 'tour',
    timeSec: 114.0,
    title: 'مكتب الرئيس التنفيذي الرقمي — ماجد',
    subtitle: 'استعراض جلسة الاستقبال التنفيذية ومكتب القيادة',
    pos: { x: -14.8, y: 1.72, z: -8.8 },
    lookAt: { x: -13.4, y: 1.25, z: -12.5 },
  },
  {
    id: 'drone-ceo-majed',
    zoneId: 'ceo',
    phase: 'tour',
    timeSec: 117.5,
    title: 'ماجد — الرئيس التنفيذي الرقمي',
    subtitle: 'ختام الجولة القيادية داخل منظومة التحصيل الرقمي',
    pos: { x: -13.4, y: 1.65, z: -9.8 },
    lookAt: { x: -13.0, y: 1.25, z: -12.6 },
  },
  {
    id: 'drone-ceo-close',
    zoneId: 'ceo',
    phase: 'tour',
    timeSec: 120.0,
    title: 'اكتمال جولة منظومة التحصيل الرقمي (120 ثانية)',
    subtitle: 'مكتب الرئيس التنفيذي الرقمي · جميع الإدارات والموظفين الـ 34',
    pos: { x: -13.4, y: 1.65, z: -9.8 },
    lookAt: { x: -13.0, y: 1.25, z: -12.6 },
  },
];

function catmullScalar(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export interface DroneSample {
  keyframeIndex: number;
  keyframe: DroneKeyframe;
  pos: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
}

export function sampleDroneTimeline(elapsedSec: number): DroneSample {
  const kfs = DRONE_KEYFRAMES;
  const clamped = ((elapsedSec % DRONE_DURATION_SEC) + DRONE_DURATION_SEC) % DRONE_DURATION_SEC;

  let i = 0;
  while (i < kfs.length - 2 && clamped >= kfs[i + 1].timeSec) {
    i++;
  }

  const k0 = kfs[Math.max(0, i - 1)];
  const k1 = kfs[i];
  const k2 = kfs[Math.min(kfs.length - 1, i + 1)];
  const k3 = kfs[Math.min(kfs.length - 1, i + 2)];

  const span = Math.max(0.001, k2.timeSec - k1.timeSec);
  const rawU = Math.max(0, Math.min(1, (clamped - k1.timeSec) / span));
  // Gentle smoothstep easing per segment for natural camera deceleration at signs/desks
  const u = rawU * rawU * (3 - 2 * rawU);

  return {
    keyframeIndex: rawU > 0.65 && i + 1 < kfs.length ? i + 1 : i,
    keyframe: rawU > 0.65 && i + 1 < kfs.length ? k2 : k1,
    pos: {
      x: catmullScalar(k0.pos.x, k1.pos.x, k2.pos.x, k3.pos.x, u),
      y: catmullScalar(k0.pos.y, k1.pos.y, k2.pos.y, k3.pos.y, u),
      z: catmullScalar(k0.pos.z, k1.pos.z, k2.pos.z, k3.pos.z, u),
    },
    lookAt: {
      x: catmullScalar(k0.lookAt.x, k1.lookAt.x, k2.lookAt.x, k3.lookAt.x, u),
      y: catmullScalar(k0.lookAt.y, k1.lookAt.y, k2.lookAt.y, k3.lookAt.y, u),
      z: catmullScalar(k0.lookAt.z, k1.lookAt.z, k2.lookAt.z, k3.lookAt.z, u),
    },
  };
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq === 0) {
    const ox = px - x1;
    const oz = pz - z1;
    return ox * ox + oz * oz;
  }
  let t = ((px - x1) * dx + (pz - z1) * dz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const projX = x1 + t * dx;
  const projZ = z1 + t * dz;
  const ox = px - projX;
  const oz = pz - projZ;
  return ox * ox + oz * oz;
}

export function isPointWalkable(x: number, z: number, radius = 0.42): boolean {
  if (x < -24.5 || x > 24.5 || z < -20.5 || z > 33.5) return false;

  for (const w of WALL_SEGMENTS) {
    const minDist = radius + w.thickness * 0.5;
    if (pointToSegmentDistSq(x, z, w.x1, w.z1, w.x2, w.z2) < minDist * minDist) {
      return false;
    }
  }

  for (const d of DESKS) {
    const halfW = d.isExecutiveDesk ? 1.0 : 0.72;
    const halfD = 0.45;
    if (Math.abs(x - d.x) < halfW + radius * 0.5 && Math.abs(z - d.z) < halfD + radius * 0.5) {
      return false;
    }
  }

  // Lobby curved reception counter & speed-gate turnstile banks
  if (Math.abs(x) < 2.35 && z > 20.15 && z < 21.8) {
    return false;
  }
  if (
    ((x > -5.9 && x < -3.35) || (x > 3.75 && x < 6.35)) &&
    z > 20.35 &&
    z < 21.35
  ) {
    return false;
  }

  return true;
}

export function resolveMovementCollision(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  radius = 0.42
): { x: number; z: number } {
  if (isPointWalkable(toX, toZ, radius)) {
    return { x: toX, z: toZ };
  }
  if (isPointWalkable(toX, fromZ, radius)) {
    return { x: toX, z: fromZ };
  }
  if (isPointWalkable(fromX, toZ, radius)) {
    return { x: fromX, z: toZ };
  }
  if (!isPointWalkable(fromX, fromZ, radius) && isPointWalkable(toX, toZ, 0.16)) {
    return { x: toX, z: toZ };
  }
  return { x: fromX, z: fromZ };
}

export function getZoneAtPosition(x: number, z: number): ZoneId {
  for (const room of ROOMS) {
    if (room.id === 'atrium') continue;
    const { minX, maxX, minZ, maxZ } = room.bounds;
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
      return room.id;
    }
  }
  return 'atrium';
}

export function getRoomById(id: ZoneId): RoomPlacement {
  return ROOMS.find((r) => r.id === id) ?? ROOMS[0];
}

export interface GuidedDronePath {
  waypoints: Array<{ x: number; y: number; z: number }>;
  finalLookAt: { x: number; y: number; z: number };
  durationSec: number;
}

function getDoorCenterX(room: RoomPlacement): number {
  if (room.id === 'collections') return 13.0;
  return (room.bounds.minX + room.bounds.maxX) / 2;
}

function getRowCorridorZ(room: RoomPlacement): number {
  if (room.id === 'atrium') return 18.2;
  return room.bounds.maxZ + 1.85;
}

export function buildGuidedDronePath(
  from: { x: number; y: number; z: number },
  targetZoneId: ZoneId,
  overrideDestination?: {
    pos: { x: number; y: number; z: number };
    lookAt: { x: number; y: number; z: number };
  }
): GuidedDronePath {
  const targetRoom = getRoomById(targetZoneId);
  const startZoneId = getZoneAtPosition(from.x, from.z);
  const rawPoints: Array<{ x: number; y: number; z: number }> = [];

  const pushUnique = (pt: { x: number; y: number; z: number }) => {
    const prev = rawPoints[rawPoints.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y, pt.z - prev.z) > 0.55) {
      rawPoints.push(pt);
    }
  };

  const startX = Number.isFinite(from.x) ? from.x : 0;
  const startZ = Number.isFinite(from.z) ? from.z : 30.8;
  const rawFromY = Number.isFinite(from.y) ? from.y : 2.25;
  const startY = Math.max(1.65, Math.min(rawFromY, 4.2));
  pushUnique({ x: startX, y: startY, z: startZ });

  // If starting from elevated aerial/isometric height, transition smoothly down toward corridor level
  if (rawFromY > 5.0) {
    pushUnique({
      x: startX * 0.45,
      y: 2.8,
      z: Math.max(-6, Math.min(18.5, startZ * 0.6)),
    });
  }

  let curX = startX;
  let curCorridorZ = 17.35;

  // 1. Exit current pavilion cleanly through its open doorway if inside one
  if (startZoneId !== 'atrium' && startZoneId !== targetZoneId) {
    const startRoom = getRoomById(startZoneId);
    const sDoorX = getDoorCenterX(startRoom);
    curCorridorZ = getRowCorridorZ(startRoom);
    pushUnique({ x: sDoorX, y: 1.78, z: startRoom.bounds.maxZ });
    pushUnique({ x: sDoorX, y: 1.92, z: curCorridorZ });
    curX = sDoorX;
  } else if (startZoneId === 'atrium') {
    // If outside reception / main entrance, pass smoothly around reception via turnstile corridor x = ±7.25
    if (startZ > 19.3) {
      const turnstileX = startX >= 0 ? 7.25 : -7.25;
      pushUnique({ x: turnstileX, y: 1.9, z: 22.6 });
      pushUnique({ x: turnstileX, y: 1.94, z: 18.8 });
      curX = turnstileX;
      curCorridorZ = 17.35;
    } else if (startZ < -4.5) {
      curCorridorZ = -5.65;
    } else if (startZ < 6.8) {
      curCorridorZ = 5.85;
    } else {
      curCorridorZ = 17.35;
    }
  }

  const destPos = overrideDestination?.pos ?? targetRoom.cameraView.pos;
  const destLook = overrideDestination?.lookAt ?? targetRoom.cameraView.lookAt;

  if (targetZoneId === 'atrium') {
    const aisleX = curX >= 0 ? 7.25 : -7.25;
    if (Math.abs(curCorridorZ - 17.35) > 0.6) {
      pushUnique({ x: aisleX, y: 1.94, z: curCorridorZ });
      pushUnique({ x: aisleX, y: 1.94, z: 17.35 });
    }
    pushUnique({ x: aisleX, y: 1.85, z: 18.8 });
    pushUnique({ x: destPos.x, y: destPos.y, z: destPos.z });
  } else {
    const tDoorX = getDoorCenterX(targetRoom);
    const tCorridorZ = getRowCorridorZ(targetRoom);

    if (startZoneId !== targetZoneId) {
      // Navigate via central marble corridor grid without cutting through glass pavilions
      const needCrossRow = Math.abs(curCorridorZ - tCorridorZ) > 0.6;
      const needCrossSpan = Math.abs(curX - tDoorX) > 6.0;

      if (needCrossRow || needCrossSpan) {
        const aisleLeft = -7.25;
        const aisleRight = 7.25;
        const costLeft = Math.abs(curX - aisleLeft) + Math.abs(tDoorX - aisleLeft);
        const costRight = Math.abs(curX - aisleRight) + Math.abs(tDoorX - aisleRight);
        const chosenAisle = costLeft <= costRight ? aisleLeft : aisleRight;

        pushUnique({ x: chosenAisle, y: 1.95, z: curCorridorZ });
        if (needCrossRow) {
          pushUnique({ x: chosenAisle, y: 1.96, z: tCorridorZ });
        }
      }

      // Approach directly in front of the department's obsidian & gold signboard, then glide inside
      pushUnique({ x: tDoorX, y: 1.92, z: tCorridorZ });
      pushUnique({ x: tDoorX, y: 1.78, z: targetRoom.bounds.maxZ });
    }

    pushUnique({ x: destPos.x, y: destPos.y, z: destPos.z });
  }

  // Ensure final point is distinct and non-degenerate if already at destination
  if (rawPoints.length < 2) {
    const last = rawPoints[rawPoints.length - 1];
    const dist = Math.hypot(destPos.x - last.x, destPos.y - last.y, destPos.z - last.z);
    if (dist > 0.05) {
      rawPoints.push({ x: destPos.x, y: destPos.y, z: destPos.z });
    } else {
      rawPoints.push({ x: destPos.x, y: destPos.y, z: destPos.z + 0.25 });
    }
  }

  let totalLen = 0;
  for (let i = 1; i < rawPoints.length; i++) {
    const a = rawPoints[i - 1];
    const b = rawPoints[i];
    totalLen += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }

  const durationSec = Math.max(1.2, Math.min(6.4, totalLen / 5.4));

  return {
    waypoints: rawPoints,
    finalLookAt: { ...destLook },
    durationSec,
  };
}

