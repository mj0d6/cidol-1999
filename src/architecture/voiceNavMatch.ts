import { DEPARTMENTS, EMPLOYEES, type ZoneId } from '../data/organization';

export interface VoiceNavMatch {
  zoneId: ZoneId;
  employeeId?: string;
  label: string;
}

export function normalizeArabicText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // Strip diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0600-\u06FFa-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const ZONE_KEYWORDS: Array<{ zoneId: ZoneId; patterns: string[] }> = [
  {
    zoneId: 'legal',
    patterns: [
      'الشؤون القانونيه',
      'اداره الشؤون القانونيه',
      'المراجعه القانونيه',
      'مراجعه قانونيه',
      'القانونيه',
      'القانون',
      'قانوني',
    ],
  },
  {
    zoneId: 'collections',
    patterns: [
      'اداره التحصيل الرقمي',
      'اداره التحصيل',
      'قسم التحصيل',
      'التحصيل الرقمي',
      'التحصيل',
      'المحصلين',
    ],
  },
  {
    zoneId: 'financial',
    patterns: [
      'المعالجات الماليه',
      'معالجات ماليه',
      'الماليه',
      'التسويات',
      'الحسابات',
    ],
  },
  {
    zoneId: 'planning',
    patterns: [
      'اداره التخطيط والاداء',
      'التخطيط والاداء',
      'التخطيط ومؤشرات الاداء',
      'التخطيط',
      'مؤشرات الاداء',
      'المؤشرات',
      'الخطط',
    ],
  },
  {
    zoneId: 'quality',
    patterns: [
      'اداره الجوده والرقابه',
      'الجوده والرقابه الداخليه',
      'الجوده والرقابه',
      'الجوده',
      'الرقابه الداخليه',
      'الرقابه',
    ],
  },
  {
    zoneId: 'cx',
    patterns: [
      'اداره تجربه العملاء',
      'تجربه العملاء والشكاوي',
      'تجربه العملاء',
      'تجربه العميل',
      'الشكاوي',
      'العملاء',
      'خدمه العملاء',
    ],
  },
  {
    zoneId: 'analytics',
    patterns: [
      'اداره البيانات والتحليل',
      'البيانات والتحليل',
      'تحليل المحافظ وجوده البيانات',
      'تحليل المحافظ',
      'جوده البيانات',
      'المحافظ',
      'البيانات',
      'التحليل',
    ],
  },
  {
    zoneId: 'tech_ai',
    patterns: [
      'التقنيه والذكاء الاصطناعي',
      'الذكاء الاصطناعي',
      'التقنيه',
      'تطوير الانظمه',
      'الدعم التقني',
      'اي اي',
    ],
  },
  {
    zoneId: 'ceo',
    patterns: [
      'الرئيس التنفيذي',
      'المدير التنفيذي',
      'مكتب الرئيس',
      'مكتب المدير',
      'الرئيس',
    ],
  },
  {
    zoneId: 'atrium',
    patterns: [
      'البهو الرئيسي',
      'البهو',
      'الاستقبال',
      'الممر الرئيسي',
      'الممرات',
      'البوابه',
      'المدخل',
      'الصاله',
    ],
  },
];

export function matchVoiceNavigationTarget(transcript: string): VoiceNavMatch | null {
  const norm = normalizeArabicText(transcript);
  if (!norm) return null;

  // 1. Check specific department / zone phrases first (longest / most specific matches first)
  let bestZone: { zoneId: ZoneId; score: number } | null = null;
  for (const entry of ZONE_KEYWORDS) {
    for (const rawPattern of entry.patterns) {
      const p = normalizeArabicText(rawPattern);
      if (norm.includes(p)) {
        const score = p.length + (norm.includes('اداره') ? 4 : 0);
        if (!bestZone || score > bestZone.score) {
          bestZone = { zoneId: entry.zoneId, score };
        }
      }
    }
  }

  if (bestZone) {
    const dept = DEPARTMENTS.find((d) => d.id === bestZone.zoneId);
    return {
      zoneId: bestZone.zoneId,
      label: dept?.name ?? 'الإدارة المطلوبة',
    };
  }

  // 2. Fallback: check if the CEO asked to go to a specific employee or manager by name or agentId
  for (const emp of EMPLOYEES) {
    const firstNorm = normalizeArabicText(emp.firstName);
    const agentNorm = emp.agentId.toLowerCase();
    const words = norm.split(' ');
    if (
      words.includes(firstNorm) ||
      norm.includes(`عند ${firstNorm}`) ||
      norm.includes(`ل ${firstNorm}`) ||
      norm.includes(agentNorm)
    ) {
      const dept = DEPARTMENTS.find((d) => d.id === emp.zoneId);
      return {
        zoneId: emp.zoneId,
        employeeId: emp.id,
        label: `${emp.firstName} (${emp.agentId}) — ${dept?.name ?? ''}`.trim(),
      };
    }
  }

  return null;
}
