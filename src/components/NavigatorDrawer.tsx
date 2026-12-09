import { useMemo, useState } from 'react';
import { Building2, Download, MapPin, Minus, Plus, Search, Users, X } from 'lucide-react';
import {
  DEPARTMENTS,
  EMPLOYEES,
  getDepartmentById,
  getEmployeesByDepartment,
  type EmployeeSpec,
  type ZoneId,
} from '../data/organization';
import { buildCompleteVoiceManualMarkdown } from '../data/employeeVoiceManual';

interface NavigatorDrawerProps {
  open: boolean;
  initialTab: 'departments' | 'employees' | 'floorplan';
  activeZoneId: ZoneId;
  onClose: () => void;
  onSelectZone: (zoneId: ZoneId) => void;
  onSelectEmployee: (employee: EmployeeSpec) => void;
}

export function NavigatorDrawer({
  open,
  initialTab,
  activeZoneId,
  onClose,
  onSelectZone,
  onSelectEmployee,
}: NavigatorDrawerProps) {
  const [tab, setTab] = useState<'departments' | 'employees' | 'floorplan'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState<ZoneId | 'all'>('all');
  const [floorplanZoom, setFloorplanZoom] = useState<number>(1);

  // Sync tab when drawer opens with a specific requested tab
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevInitTab, setPrevInitTab] = useState(initialTab);
  if (open !== prevOpen || initialTab !== prevInitTab) {
    setPrevOpen(open);
    setPrevInitTab(initialTab);
    if (open) {
      setTab(initialTab);
    }
  }

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EMPLOYEES.filter((emp) => {
      if (deptFilter !== 'all' && emp.zoneId !== deptFilter) return false;
      if (!q) return true;
      const dept = getDepartmentById(emp.zoneId);
      return (
        emp.firstName.toLowerCase().includes(q) ||
        emp.title.toLowerCase().includes(q) ||
        emp.agentId.toLowerCase().includes(q) ||
        emp.departmentId.toLowerCase().includes(q) ||
        dept.name.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, deptFilter]);

  if (!open) return null;

  return (
    <aside
      className="fixed top-16 bottom-24 right-4 z-30 w-[min(430px,calc(100vw-2rem))] bg-stone-950/95 border border-stone-800 rounded-xl shadow-2xl flex flex-col overflow-hidden"
      aria-label="دليل المبنى والإدارات والموظفين"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-stone-800">
        <h2 className="text-sm font-bold text-stone-100">دليل منظومة التحصيل الرقمي</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق الدليل"
          className="p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-stone-800 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Tabs */}
      <div className="grid grid-cols-3 gap-1 p-2 bg-stone-900/70 border-b border-stone-800">
        <button
          type="button"
          onClick={() => setTab('departments')}
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'departments'
              ? 'bg-amber-600 text-stone-950 font-semibold'
              : 'text-stone-300 hover:bg-stone-800'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>الإدارات والمرافق</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('employees')}
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'employees'
              ? 'bg-amber-600 text-stone-950 font-semibold'
              : 'text-stone-300 hover:bg-stone-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>الموظفون (34)</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('floorplan')}
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'floorplan'
              ? 'bg-amber-600 text-stone-950 font-semibold'
              : 'text-stone-300 hover:bg-stone-800'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>المخطط</span>
        </button>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto custom-scroll p-3 space-y-2.5">
        {tab === 'departments' && (
          <div className="space-y-2">
            {DEPARTMENTS.map((dept) => {
              const isActive = dept.id === activeZoneId;
              const staff = getEmployeesByDepartment(dept.id);
              return (
                <button
                  key={dept.id}
                  type="button"
                  onClick={() => onSelectZone(dept.id)}
                  className={`w-full text-right p-3 rounded-lg border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-stone-800/95 border-amber-500/70'
                      : 'bg-stone-900/70 border-stone-800 hover:border-stone-700 hover:bg-stone-900'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-800 text-amber-300 border border-stone-700 shrink-0">
                        {dept.code}
                      </span>
                      <span className="text-sm font-semibold text-stone-100 truncate">{dept.name}</span>
                    </div>
                    {dept.deskCount > 0 && (
                      <span className="text-xs text-amber-400 tabular-nums shrink-0">
                        {dept.deskCount} {dept.deskCount === 1 ? 'مكتب' : 'مكاتب'}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-stone-400 flex items-center gap-1.5">
                    <span>{dept.locationLabel}</span>
                    {staff.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">
                          {staff.map((s) => s.firstName).join('، ')}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {tab === 'employees' && (
          <div className="space-y-3">
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بالاسم الأول أو المسمى الوظيفي..."
                  aria-label="بحث عن موظف"
                  className="w-full pr-9 pl-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500"
                />
              </div>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value as ZoneId | 'all')}
                aria-label="تصفية حسب الإدارة"
                className="w-full px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-xs text-stone-200 focus:outline-none focus:border-amber-500"
              >
                <option value="all">جميع الإدارات (34 موظفًا وموظفة)</option>
                {DEPARTMENTS.filter((d) => d.deskCount > 0).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.deskCount})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const md = buildCompleteVoiceManualMarkdown();
                  const blob = new Blob([`\uFEFF${md}`], { type: 'text/markdown;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = 'نصوص-الموظفين-الصوتية-الكاملة.md';
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-amber-600/15 hover:bg-amber-600/25 border border-amber-500/40 text-amber-300 text-xs font-medium transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>تحميل ملف النصوص الصوتية لجميع الموظفين (34)</span>
              </button>
            </div>

            <div className="space-y-1.5">
              {filteredEmployees.map((emp) => {
                const dept = getDepartmentById(emp.zoneId);
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => onSelectEmployee(emp)}
                    className="w-full text-right p-2.5 rounded-lg bg-stone-900/70 border border-stone-800 hover:border-amber-500/60 hover:bg-stone-800/80 transition-colors cursor-pointer"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-800 text-amber-300 border border-stone-700 shrink-0">
                          {emp.agentId}
                        </span>
                        <span className="text-sm font-bold text-stone-100">{emp.firstName}</span>
                      </div>
                      <span className="text-xs text-amber-400">{emp.title}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-stone-400">
                      {emp.departmentId} · {dept.name} · {dept.locationLabel}
                    </div>
                  </button>
                );
              })}
              {filteredEmployees.length === 0 && (
                <p className="text-xs text-stone-400 text-center py-6">
                  لا توجد نتائج مطابقة للبحث الحالي.
                </p>
              )}
            </div>
          </div>
        )}

        {tab === 'floorplan' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-stone-400 leading-relaxed">
                المخطط المعماري للمبنى (شبكة 3×3):
              </p>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="تكبير المخطط"
                  onClick={() => setFloorplanZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
                  className="w-7 h-7 rounded-md bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-100 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] text-amber-300 tabular-nums w-10 text-center">
                  {Math.round(floorplanZoom * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="تصغير المخطط"
                  onClick={() => setFloorplanZoom((z) => Math.max(0.8, Number((z - 0.25).toFixed(2))))}
                  className="w-7 h-7 rounded-md bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-100 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="bg-stone-900 border border-stone-800 rounded-lg p-2.5 overflow-auto max-h-[60vh]">
              <div
                style={{
                  width: `${Math.round(floorplanZoom * 100)}%`,
                  minWidth: '100%',
                  transition: 'width 150ms ease',
                }}
              >
                <div className="text-[11px] text-stone-400 text-center pb-2">▲ الصف الخلفي (الواجهة الزجاجية الخلفية)</div>

              <div className="grid grid-cols-3 gap-2 text-[11px] leading-tight">
                {/* Back row (-Z, RTL order: Right -> Center -> Left) */}
                <button
                  type="button"
                  onClick={() => onSelectZone('financial')}
                  className={`p-2 rounded border text-center cursor-pointer transition-colors ${
                    activeZoneId === 'financial'
                      ? 'border-amber-400 bg-stone-800'
                      : 'border-stone-700 bg-stone-800/50 hover:border-amber-400'
                  }`}
                >
                  <div className="font-semibold text-stone-100">المعالجات المالية</div>
                  <div className="text-amber-400 text-[10px] tabular-nums">4 مكاتب</div>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectZone('planning')}
                  className={`p-2 rounded border text-center cursor-pointer transition-colors ${
                    activeZoneId === 'planning'
                      ? 'border-amber-400 bg-stone-800'
                      : 'border-stone-700 bg-stone-800/50 hover:border-amber-400'
                  }`}
                >
                  <div className="font-semibold text-stone-100">التخطيط والأداء</div>
                  <div className="text-amber-400 text-[10px] tabular-nums">D8 · 3 مكاتب</div>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectZone('ceo')}
                  className={`p-2 rounded border text-center cursor-pointer transition-colors ${
                    activeZoneId === 'ceo'
                      ? 'border-amber-400 bg-amber-950/40'
                      : 'border-amber-600/60 bg-amber-950/25 hover:border-amber-400'
                  }`}
                >
                  <div className="font-semibold text-amber-200">الرئيس التنفيذي</div>
                  <div className="text-amber-400 text-[10px]">CEO-01 · ماجد</div>
                </button>

                {/* Middle row (Z = 0, RTL order: Right -> Center -> Left) */}
                <button
                  type="button"
                  onClick={() => onSelectZone('cx')}
                  className={`p-2 rounded border text-center cursor-pointer transition-colors ${
                    activeZoneId === 'cx'
                      ? 'border-amber-400 bg-stone-800'
                      : 'border-stone-700 bg-stone-800/50 hover:border-amber-400'
                  }`}
                >
                  <div className="font-semibold text-stone-100">تجربة العملاء</div>
                  <div className="text-amber-400 text-[10px] tabular-nums">D4 · 4 مكاتب</div>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectZone('legal')}
                  className={`p-2 rounded border text-center cursor-pointer transition-colors ${
                    activeZoneId === 'legal'
                      ? 'border-amber-400 bg-stone-800'
                      : 'border-stone-700 bg-stone-800/50 hover:border-amber-400'
                  }`}
                >
                  <div className="font-semibold text-stone-100">الشؤون القانونية</div>
                  <div className="text-amber-400 text-[10px] tabular-nums">D7 · 3 مكاتب</div>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectZone('quality')}
                  className={`p-2 rounded border text-center cursor-pointer transition-colors ${
                    activeZoneId === 'quality'
                      ? 'border-amber-400 bg-stone-800'
                      : 'border-stone-700 bg-stone-800/50 hover:border-amber-400'
                  }`}
                >
                  <div className="font-semibold text-stone-100">الجودة والرقابة</div>
                  <div className="text-amber-400 text-[10px] tabular-nums">D5 · 3 مكاتب</div>
                </button>

                {/* Front row (+Z, RTL order: Right -> Center -> Left) */}
                <button
                  type="button"
                  onClick={() => onSelectZone('collections')}
                  className={`p-2 rounded border text-center cursor-pointer transition-colors ${
                    activeZoneId === 'collections'
                      ? 'border-amber-400 bg-stone-800'
                      : 'border-stone-700 bg-stone-800/50 hover:border-amber-400'
                  }`}
                >
                  <div className="font-semibold text-stone-100">التحصيل الرقمي</div>
                  <div className="text-amber-400 text-[10px] tabular-nums">D1 · 8 مكاتب</div>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectZone('tech_ai')}
                  className={`p-2 rounded border text-center cursor-pointer transition-colors ${
                    activeZoneId === 'tech_ai'
                      ? 'border-amber-400 bg-stone-800'
                      : 'border-stone-700 bg-stone-800/50 hover:border-amber-400'
                  }`}
                >
                  <div className="font-semibold text-stone-100">التقنية والذكاء</div>
                  <div className="text-amber-400 text-[10px] tabular-nums">D6 · 4 مكاتب</div>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectZone('analytics')}
                  className={`p-2 rounded border text-center cursor-pointer transition-colors ${
                    activeZoneId === 'analytics'
                      ? 'border-amber-400 bg-stone-800'
                      : 'border-stone-700 bg-stone-800/50 hover:border-amber-400'
                  }`}
                >
                  <div className="font-semibold text-stone-100">البيانات والتحليل</div>
                  <div className="text-amber-400 text-[10px] tabular-nums">D2 · 4 مكاتب</div>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onSelectZone('atrium')}
                className={`w-full mt-2.5 py-2 rounded border text-center text-[11px] cursor-pointer transition-colors ${
                  activeZoneId === 'atrium'
                    ? 'border-amber-400 bg-stone-800 text-amber-200'
                    : 'border-stone-700 bg-stone-950 hover:border-amber-400 text-stone-300'
                }`}
              >
                ▼ البهو الرئيسي والممرات الرخامية
              </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
