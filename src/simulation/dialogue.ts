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
  const dept = getDepartmentById(employee.departmentId);
  return [
    {
      id: 'role',
      label: 'ما مهامك اليومية؟',
      query: `حدثني عن مهامك اليومية بصفتك ${employee.title}.`,
    },
    {
      id: 'dept',
      label: `دور ${dept.name}`,
      query: `كيف تساهم ${dept.name} في عمل منظومة التحصيل الرقمي؟`,
    },
    {
      id: 'screen',
      label: 'ماذا تتابع على شاشتك الآن؟',
      query: 'ما أبرز المؤشرات والبيانات التي تتابعها على شاشة الحاسب الآن؟',
    },
    {
      id: 'collab',
      label: 'التعاون مع الإدارات الأخرى',
      query: 'كيف تتكامل أعمالكم مع الإدارات الثماني ومكتب الرئيس التنفيذي؟',
    },
  ];
}

export function generateSimulatedReply(employee: EmployeeSpec, userQuestion: string): string {
  const dept = getDepartmentById(employee.departmentId);
  const q = userQuestion.trim();

  if (/مهام|عملك|تعمل|مسؤول|دورك|وظيفتك/.test(q)) {
    return `بصفتي ${employee.title} في ${dept.name}، تتركز مهامي الأساسية حول ثلاث ركائز:\n• ${employee.responsibilities.join('\n• ')}`;
  }

  if (/شاشة|شاشتك|مؤشر|بيانات|تتابع|لوحة/.test(q)) {
    return `أتابع حاليًا على شاشتي "${employee.screenFocus}". أبرز ما يظهر أمامي الآن: ${employee.screenMetrics.join('، ')}. هذه القراءات تساعدنا في ${dept.name} على اتخاذ قرارات فورية دقيقة.`;
  }

  if (/تعاون|إدارة|إدارات|تكامل|فريق|رئيس|ماجد/.test(q)) {
    if (employee.departmentId === 'ceo') {
      return `نتواصل يوميًا مع قادة الإدارات الثماني لضمان تناغم التحصيل مع التقنية والمعالجات المالية والقانونية وتجربة العميل، ونعقد اجتماعات المتابعة في قاعة الاجتماعات الرئيسية خلف هذا المكتب.`;
    }
    return `نعمل في ${dept.name} (${dept.locationLabel}) بتنسيق مستمر عبر الممرات والأنظمة الموحدة مع باقي الإدارات الثماني، ونرفع مؤشراتنا الدورية لمكتب الرئيس التنفيذي الرقمي (ماجد) وإدارة التخطيط ومؤشرات الأداء.`;
  }

  if (/إدارة|قسم|مكتب|موقع|مكان/.test(q)) {
    return `${dept.name} تقع في (${dept.locationLabel}) وتضم ${dept.deskCount} ${dept.deskCount === 1 ? 'مكتب واحد' : dept.deskCount <= 10 ? 'مكاتب' : 'مكتبًا'}. مهمتنا الرئيسية: ${dept.description}`;
  }

  if (/شكر|أهل|مرحب|سلام|كيف حال/.test(q)) {
    return `أهلًا ومرحبًا بك في ${dept.name}! يسعدني وجودك في جولة منظومة التحصيل الرقمي. يمكنك سؤالي عن مهامي كـ ${employee.title} أو عن البيانات التي أتابعها على شاشتي الآن.`;
  }

  // Contextual fallback combining role & department
  const firstResp = employee.responsibilities[0] ?? dept.description;
  return `في ${dept.name}، أعمل كـ ${employee.title} على ${firstResp} وحاليًا أتابع "${employee.screenFocus}" (${employee.screenMetrics[0]}). إذا رغبت في تفاصيل أكثر حول سير العمل أو التكامل مع الإدارات الأخرى يسعدني توضيح ذلك.`;
}

export function getInitialMessages(employee: EmployeeSpec): DialogueMessage[] {
  const dept = getDepartmentById(employee.departmentId);
  const roleLine =
    employee.gender === 'female'
      ? `حياك الله في «${dept.name}»! أنا ${employee.firstName}، ${employee.title}. تفضل تكلّم معي بالصوت مباشرة أو اسألني عن أي شيء يخص عملنا هنا.`
      : `حياك الله في «${dept.name}»! أنا ${employee.firstName}، ${employee.title}. تفضل تكلّم معي بالصوت مباشرة أو اسألني عن أي شيء يخص عملنا هنا.`;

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
