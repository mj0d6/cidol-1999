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
  const dept = getDepartmentById(employee.departmentId);
  const q = userQuestion.trim();

  if (/مهام|عملك|تعمل|مسؤول|دورك|وظيفتك/.test(q)) {
    return `حياك الله يا سعادة المدير التنفيذي. بصفتي ${employee.title} في ${dept.name}، أتابع حاليًا ثلاث ركائز أساسية:\n• ${employee.responsibilities.join('\n• ')}\nوكل الفريق جاهز لأي توجيه من سعادتك.`;
  }

  if (/شاشة|شاشتك|تتابعها|تتابعه|لوحة|الأرقام|الارقام/.test(q)) {
    return `يا هلا يا سعادة المدير، أتابع الآن على شاشتي "${employee.screenFocus}"، والظاهر أمامي حاليًا: ${employee.screenMetrics.join('، ')}. والأمور ماشية حسب المستهدف المعتمد في ${dept.name}.`;
  }

  if (/موقع|مكان|وين|أين|مكاتبها|كم مكتب/.test(q)) {
    return `نورتنا في ${dept.name} (${dept.locationLabel}) يا سعادة المدير التنفيذي، وتضم الإدارة ${dept.deskCount} ${dept.deskCount === 1 ? 'مكتب' : dept.deskCount <= 10 ? 'مكاتب' : 'مكتبًا'} تعمل على ${dept.description}`;
  }

  if (/تعاون|تنسيق|إدارات|تكامل|فريق|إنجازات|مستجدات|ماشي الشغل|تحدي/.test(q)) {
    if (employee.departmentId === 'ceo') {
      return `التنسيق يومي ومباشر بين قادة الإدارات الثماني لمتابعة التحصيل والمعالجات المالية والتقنية وتجربة العملاء، وجميع المؤشرات محدثة أولًا بأول.`;
    }
    return `العمل في ${dept.name} ماشي بوتيرة ممتازة يا سعادة المدير التنفيذي، والتنسيق مستمر مع باقي الإدارات الثماني عبر الممرات والأنظمة الموحدة، ونرفع تقاريرنا الدورية بشكل منتظم للإدارة العليا.`;
  }

  if (/إدارة|قسم|مكتب/.test(q)) {
    return `نورتنا في ${dept.name} (${dept.locationLabel}) يا سعادة المدير التنفيذي، وتضم الإدارة ${dept.deskCount} ${dept.deskCount === 1 ? 'مكتب' : dept.deskCount <= 10 ? 'مكاتب' : 'مكتبًا'} تعمل على ${dept.description}`;
  }

  if (/شكر|أهل|مرحب|سلام|كيف حال/.test(q)) {
    return `أهلًا وسهلًا يا سعادة المدير التنفيذي، شرفتنا بمرورك على ${dept.name}. المؤشرات عندنا مستقرة والعمل ماشي على أكمل وجه.`;
  }

  const firstResp = employee.responsibilities[0] ?? dept.description;
  return `حياك الله يا سعادة المدير التنفيذي في ${dept.name}. أركز اليوم على ${firstResp} وأتابع "${employee.screenFocus}" (${employee.screenMetrics[0]})، وننتظر أي توجيه أو ملاحظة من سعادتك.`;
}

export function getInitialMessages(employee: EmployeeSpec): DialogueMessage[] {
  const dept = getDepartmentById(employee.departmentId);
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
