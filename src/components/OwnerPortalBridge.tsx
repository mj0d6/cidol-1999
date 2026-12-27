import { useCallback, useEffect, useState } from 'react';
import {
  PORTAL_MODE, portalAgents, portalAgentMonitoring,
  type PortalAgent, type PortalMonitor,
} from '../lib/portalAgentApi';

type SyncState = {
  loading: boolean;
  agents: PortalAgent[];
  monitoring: PortalMonitor[];
  error: string | null;
  updatedAt: string | null;
};

/** Read-only status panel for the owner; office 3D geometry is unchanged. */
export function OwnerPortalBridge({ agentId }: { agentId: string | null }) {
  const [state, setState] = useState<SyncState>({
    loading: false, agents: [], monitoring: [], error: null, updatedAt: null,
  });
  const refresh = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    const [agents, monitoring] = await Promise.allSettled([
      portalAgents(), portalAgentMonitoring(),
    ]);
    const errors = [agents, monitoring]
      .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
      .map((result) => result.reason instanceof Error ? result.reason.message : 'تعذر جلب البيانات.');
    setState({
      loading: false,
      agents: agents.status === 'fulfilled' ? agents.value : [],
      monitoring: monitoring.status === 'fulfilled' ? monitoring.value : [],
      error: errors.length ? errors.join(' — ') : null,
      updatedAt: new Date().toLocaleTimeString('ar-SA'),
    });
  }, []);

  useEffect(() => { if (PORTAL_MODE) void refresh(); }, [refresh]);
  if (!PORTAL_MODE) return null;

  const agent = state.agents.find((item) => item.id === agentId);
  const monitor = state.monitoring.find((item) => item.agent_id === agentId);
  const warnings = state.monitoring.filter((item) => item.attention_required).length;
  return (
    <aside dir="rtl" aria-label="الربط التشغيلي للمالك" style={{
      position: 'fixed', top: 82, right: 10, zIndex: 40,
      width: 'min(91vw, 320px)', padding: '9px 11px', borderRadius: 12,
      color: '#f4faf9', background: 'rgba(13,36,52,.91)',
      border: '1px solid rgba(44,181,148,.48)', font: '12px Tahoma,Arial,sans-serif',
      boxShadow: '0 8px 24px rgba(0,0,0,.2)', backdropFilter: 'blur(10px)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <strong>المنظومة التشغيلية الموحدة</strong>
        <button type="button" onClick={() => void refresh()} disabled={state.loading} style={{
          background: '#087c69', color: '#fff', border: 0, borderRadius: 6,
          padding: '5px 9px', cursor: 'pointer',
        }}>{state.loading ? 'جارٍ التحديث' : 'تحديث'}</button>
      </div>
      {state.error && <p role="alert" style={{ margin: '7px 0', lineHeight: 1.6, color: '#ffd0bd' }}>{state.error}</p>}
      <p style={{ margin: '7px 0 0', lineHeight: 1.7 }}>
        الوكلاء المسجّلون: <strong>{state.agents.length || '—'}</strong>
        {' · '}سجلات المتابعة: <strong>{state.monitoring.length || '—'}</strong>
      </p>
      {!!state.monitoring.length && <p style={{ margin: '3px 0', color: warnings ? '#ffe3a4' : '#a3f0d0' }}>
        يحتاج متابعة: {warnings} · بيانات آخر متابعة يومية
      </p>}
      {agentId && <p style={{ margin: '7px 0 2px', lineHeight: 1.6 }}>
        <strong>{agent?.title || monitor?.role_title || agentId}</strong>
        {' — '}{agent?.status === 'active' ? 'مسجّل ونشط' : agent?.status || 'لم تؤكد حالة التشغيل'}
        {monitor && <span style={{ display: 'block', fontSize: 11, opacity: .82 }}>
          متابعة {monitor.local_day}: {monitor.attention_required ? 'تحتاج مراجعة' : 'لا توجد ملاحظة عاجلة'}
        </span>}
      </p>}
      <a href="/orchestration.html" style={{ color: '#93f5d7', display: 'inline-block', marginTop: 6 }}>
        إدارة التفويضات والاعتماد
      </a>
      {state.updatedAt && <small style={{ display: 'block', opacity: .66, marginTop: 4 }}>
        آخر جلب للبيانات: {state.updatedAt} · الردود لا تنفّذ عمليات مصرفية.
      </small>}
    </aside>
  );
}
