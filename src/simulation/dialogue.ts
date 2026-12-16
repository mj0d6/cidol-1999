import { EMPLOYEES, getDepartmentById, type EmployeeSpec } from '../data/organization';

export interface DialogueMessage {
  id: string;
  sender: 'employee' | 'visitor';
  text: string;
  timestamp: string;
}

export interface SuggestedPrompt {
  id: string;
  label: string;
  query: string;
}

export function getSuggestedPrompts(employee: EmployeeSpec): SuggestedPrompt[] {
  const dept = getDepartmentById(employee.zoneId);
  return [
    {
      id: 'role',
      label: 'ملخص مهامك اليوم',
      query: `عطني ملخص سريع عن سير عملك اليوم بصفتك ${employee.title}.`,
    },
    {
      id: 'dept',
      label: `مستجدات ${dept.name}`,
      query: `كيف ماشي الشغل في ${dept.name} وش أبرز إنجازات الفريق؟`,
    },
    {
      id: 'screen',
      label: 'مؤشرات شاشتك الآن',
      query: 'وش أبرز الأرقام والمؤشرات اللي تتابعها على شاشتك الحين؟',
    },
    {
      id: 'collab',
      label: 'التنسيق مع الإدارات',
      query: 'هل فيه أي تحديات أو تنسيق مطلوب مع باقي الإدارات الثماني؟',
    },
  ];
}

export function generateSimulatedReply(employee: EmployeeSpec, userQuestion: string): string {
  const dept = getDepartmentById(employee.zoneId);
  const q = userQuestion.trim();
  // This is the offline explanatory fallback, NOT a live operations connector.
  // Never turn fixed mockup KPI figures into factual achievements.
  if (/مهام|عملك|تعمل|مسؤول|دورك|وظيفتك|اختصاص/.test(q)) {
    return `حياك الله. أنا ${employee.firstName}، ${employee.title} في ${dept.name}. من اختصاصي: ${employee.responsibilities.join('؛ ')}. هذه مسؤولياتي الوظيفية، وليست تقريراً لحظياً عن إنجاز اليوم.`;
  }
  if (/موقع|مكان|وين|أين|مكاتبها|كم مكتب|وين الإدارة/.test(q)) {
    return `أهلاً بك في ${dept.name}، وموقعها في الجولة ${dept.locationLabel}. عدد المكاتب في التصميم ${dept.deskCount}، وهذا وصف للمنظومة الافتراضية وليس مؤشراً تشغيلياً.`;
  }
  if (/شاشة|شاشتك|لوحة|مؤشر|الارقام|الأرقام|نسبة|مبلغ|كم|إنجاز|مستجد|اليوم|الآن|حالي|حقق|متابعة|حال/.test(q)) {
    return `شاشتي مخصصة لـ«${employee.screenFocus}»، لكن الأرقام في هذه الجولة بيانات توضيحية، وليست قياسات مباشرة من الأنظمة. المعلومة التشغيلية الحالية غير متاحة من مصدر موثوق، لذلك ما راح أعطيك رقماً غير متحقق منه.`;
  }
  if (/تعاون|تنسيق|إدارات|تكامل|فريق|تحدي/.test(q)) {
    return `من اختصاص ${dept.name} التنسيق في الموضوعات المتعلقة بـ${dept.description}. ما أقدر أؤكد مستجدات أو تحديات فعلية دون الاستعلام من مصدر معتمد.`;
  }
  if (/إدارة|قسم|مكتب/.test(q)) {
    return `هذه ${dept.name}، واختصاصها ${dept.description}. وتقدر تستعرض معي الوصف الوظيفي للموظفين دون بيانات عملاء أو مؤشرات حية.`;
  }
  if (/شكر|أهل|مرحب|سلام|كيف حال/.test(q)) {
    return `يا هلا ومرحباً، شرفتنا في ${dept.name}. أنا ${employee.firstName} وأقدر أوضح لك نطاق مهامي في هذه الجولة الافتراضية.`;
  }
  if (/ذكاء اصطناعي|إنسان|بشري|حقيقي|روبوت/.test(q)) {
    return `أنا وكيل ذكاء اصطناعي افتراضي أمثّل دور ${employee.title} ضمن الجولة، ولست موظفاً بشرياً حقيقياً.`;
  }
  return `أنا ${employee.firstName}، ${employee.title} في ${dept.name}. أقدر أوضح لك اختصاصي ومهامي الموثقة، أما التفاصيل التشغيلية أو الأرقام غير الموصولة بمصدر مباشر فغير متاحة حالياً.`;
}

export function getInitialMessages(employee: EmployeeSpec): DialogueMessage[] {
  const dept = getDepartmentById(employee.zoneId);
  const roleLine =
    employee.gender === 'female'
      ? `حياك الله يا سعادة المدير التنفيذي، شرفتنا في «${dept.name}». أنا ${employee.firstName} (${employee.title})، وجاهزة لأي استفسار أو توجيه من سعادتك حول سير العمل والمؤشرات.`
      : `حياك الله يا سعادة المدير التنفيذي، شرفتنا في «${dept.name}». أنا ${employee.firstName} (${employee.title})، وجاهز لأي استفسار أو توجيه من سعادتك حول سير العمل والمؤشرات.`;

  return [
    {
      id: `init-${employee.id}`,
      sender: 'employee',
      text: `${employee.greeting}\n\n${roleLine}`,
      timestamp: 'الآن',
    },
  ];
}

export function validateOrganizationIntegrity(): {
  employeeCount: number;
  operationalDepartments: number;
  hasRevansBrand: boolean;
} {
  const serialized = JSON.stringify(EMPLOYEES).toLowerCase();
  return {
    employeeCount: EMPLOYEES.length,
    operationalDepartments: 8,
    hasRevansBrand: serialized.includes('revans'),
  };
}
