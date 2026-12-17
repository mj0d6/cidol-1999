import { useCallback, useEffect, useState } from 'react';

const API = 'https://xkoggxlusqxijfopppbk.supabase.co';
const KEY = 'sb_publishable_fIkW7GpozbB7UM2oXEQIdA_nT7-pGM4';
type Agent = { id: string; title?: string; status?: string; department_id?: string };
type SyncState = { loading: boolean; agents: Agent[]; error: string | null; updatedAt: string | null };

function getToken(): string | null {
  try {
    const raw = localStorage.getItem('dc_session') || sessionStorage.getItem('dc_session');
    const session = raw ? JSON.parse(raw) : null;
    return typeof session?.access_token === 'string' ? session.access_token : null;
  } catch {
    return null;
  }
}

function extractAgents(value: unknown): Agent[] {
  if (!value || typeof value !== 'object') return [];
  const root = value as Record<string, unknown>;
  const nested = root.data && typeof root.data === 'object' ? root.data as Record<string, unknown> : {};
  const data = [root.agents, nested.agents, root.employees].find(Array.isArray);
  if (!Array.isArray(data)) return [];
  return data.filter((a): a is Agent => Boolean(a && typeof a === 'object' && typeof a.id === 'string'));
}

/** Rendered only in the unified owner portal; the 3D scene itself stays unchanged. */
export function OwnerPortalBridge({ agentId }: { agentId: string | null }) {
  const enabled = typeof window !== 'undefined' && window.location.pathname === '/virtual-tour.html';
  const [state, setState] = useState<SyncState>({ loading: false, agents: [], error: null, updatedAt: null });
  const refresh = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setState({ loading: false, agents: [], error: 'سجّل الدخول إلى المنظومة أولًا.', updatedAt: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const response = await fetch(API + '/functions/v1/owner-dashboard', {
        headers: { apikey: KEY, Authorization: 'Bearer ' + token },
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'صلاحية المالك مطلوبة.' : 'تعذر الاتصال بقاعدة البيانات.');
      const data = await response.json() as unknown;
      const agents = extractAgents(data);
      setState({ loading: false, agents, error: agents.length ? null : 'لم تُرجع الخدمة قائمة الوكلاء.', updatedAt: new Date().toLocaleTimeString('ar-SA') });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: err instanceof Error ? err.message : 'تعذر جلب البيانات.', updatedAt: null }));
    }
  }, []);

  useEffect(() => { if (enabled) void refresh(); }, [enabled, refresh]);
  if (!enabled) return null;

  const agent = state.agents.find((a) => a.id === agentId);
  return (
    <aside dir="rtl" aria-label="الربط التشغيلي المباشر" style={{
      position: 'fixed', top: 90, right: 12, zIndex: 40,
      maxWidth: 'min(92vw, 330px)', padding: '9px 12px', borderRadius: 12,
      color: '#f4faf9', background: 'rgba(13,36,52,.89)', border: '1px solid rgba(44,181,148,.45)',
      boxShadow: '0 8px 24px rgba(0,0,0,.2)', font: '12px Tahoma,Arial,sans-serif',
      backdropFilter: 'blur(10px)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <strong>المنظومة التشغيلية الموحدة</strong>
        <button type="button" onClick={() => void refresh()} disabled={state.loading} style={{
          background: '#087c69', color: '#fff', border: 0, borderRadius: 6, padding: '5px 9px', cursor: 'pointer',
        }}>{state.loading ? 'جاري التحديث' : 'تحديث'}</button>
      </div>
      <p style={{ margin: '7px 0 0', lineHeight: 1.7 }}>
        {state.error || (state.agents.length ? `الوكلاء المتصلون بالسجل: ${state.agents.length}` : 'جاري التحقق من بيانات الوكلاء')}
      </p>
      {agentId && <p style={{ margin: '5px 0', lineHeight: 1.7 }}>
        {agent ? `${agent.title || agent.id} — ${agent.status || 'الحالة غير محددة'}` : `الوكيل ${agentId}: لم يُتحقق من بياناته`}
      </p>}
      <a href="/orchestration.html" style={{ color: '#93f5d7', display: 'inline-block', marginTop: 6 }}>
        فتح إدارة الوكلاء والتفويض داخل المنظومة
      </a>
      {state.updatedAt && <small style={{ display: 'block', opacity: .66, marginTop: 4 }}>آخر تحقق: {state.updatedAt}</small>}
    </aside>
  );
}
