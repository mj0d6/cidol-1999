/** Owner-authenticated bridge for the integrated virtual tour.
 * All model calls are executed by the existing governed Supabase Edge Function.
 * No privileged API keys or banking data are sent from the browser.
 */
export const PORTAL_MODE =
  typeof window !== 'undefined' && window.location.pathname === '/virtual-tour.html';
const API = 'https://xkoggxlusqxijfopppbk.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_fIkW7GpozbB7UM2oXEQIdA_nT7-pGM4';

export interface PortalAgent {
  id: string;
  title: string;
  status: string;
  department_id: string | null;
}
export interface PortalMonitor {
  agent_id: string;
  role_title: string;
  local_day: string;
  attention_required: boolean;
  observations: Record<string, unknown> | null;
}

function storedSession(): Record<string, unknown> | null {
  try {
    const v = localStorage.getItem('dc_session') || sessionStorage.getItem('dc_session');
    const session: unknown = v ? JSON.parse(v) : null;
    return session && typeof session === 'object' && !Array.isArray(session)
      ? session as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export async function ownerAccessToken(): Promise<string> {
  const session = storedSession();
  const token = session?.access_token;
  if (typeof token !== 'string' || !token) throw new Error('سجّل الدخول إلى المنظومة أولًا.');
  if (typeof session.expires_at === 'number' && session.expires_at < Date.now() / 1000 + 60) {
    if (typeof session.refresh_token !== 'string' || !session.refresh_token) throw new Error('انتهت جلسة الدخول؛ أعد تسجيل الدخول.');
    const r = await fetch(API + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { apikey: PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
      cache: 'no-store',
    });
    if (!r.ok) throw new Error('انتهت جلسة الدخول؛ أعد تسجيل الدخول.');
    const refreshed = await r.json() as Record<string, unknown>;
    if (typeof refreshed.access_token !== 'string') throw new Error('تعذر تجديد جلسة الدخول.');
    localStorage.setItem('dc_session', JSON.stringify(refreshed));
    return refreshed.access_token;
  }
  return token;
}

async function authHeaders(): Promise<Record<string, string>> {
  return { apikey: PUBLISHABLE_KEY, Authorization: 'Bearer ' + await ownerAccessToken() };
}

export async function portalAgents(): Promise<PortalAgent[]> {
  const r = await fetch(API + '/functions/v1/owner-dashboard', {
    headers: await authHeaders(), cache: 'no-store',
  });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403
    ? 'جلسة المالك غير صالحة أو غير مصرح لها.' : 'تعذر جلب بيانات الوكلاء.');
  const payload = await r.json() as { agents?: unknown };
  if (!Array.isArray(payload.agents)) throw new Error('لم تُرجع الخدمة قائمة الوكلاء.');
  return payload.agents.filter((x): x is PortalAgent =>
    !!x && typeof x === 'object' && typeof x.id === 'string' &&
    typeof x.title === 'string' && typeof x.status === 'string');
}

/** Owner-scoped security-invoker view; read only, never used for banking actions. */
export async function portalAgentMonitoring(): Promise<PortalMonitor[]> {
  const r = await fetch(API + '/rest/v1/owner_agent_autonomy_status_v1?select=agent_id,role_title,local_day,attention_required,observations&order=local_day.desc,agent_id.asc&limit=340', {
    headers: await authHeaders(), cache: 'no-store',
  });
  if (!r.ok) throw new Error('تعذر قراءة متابعة الوكلاء.');
  const payload: unknown = await r.json();
  if (!Array.isArray(payload)) return [];
  const newestByAgent = new Map<string, PortalMonitor>();
  for (const item of payload) {
    if (!item || typeof item !== 'object' || typeof item.agent_id !== 'string') continue;
    const monitor = item as PortalMonitor;
    if (!newestByAgent.has(monitor.agent_id)) newestByAgent.set(monitor.agent_id, monitor);
  }
  return [...newestByAgent.values()].sort((a, b) => a.agent_id.localeCompare(b.agent_id));
}

/** Internal AI run: the Edge Function audits the run and always requires owner review. */
export async function askPortalAgent(agentId: string, question: string): Promise<string> {
  if (!/^(CEO-01|D[1-8]-\d{2})$/.test(agentId)) throw new Error('معرّف الوكيل غير صالح.');
  const prompt = question.trim().slice(0, 3000);
  if (!prompt) throw new Error('اكتب سؤالًا أولًا.');
  const response = await fetch(API + '/functions/v1/agent-runtime', {
    method: 'POST',
    headers: { ...await authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent_id: agentId, prompt }),
    cache: 'no-store',
  });
  const payload = await response.json() as { ok?: boolean; reply?: string; error?: string; requires_human_review?: boolean };
  if (!response.ok || payload.ok !== true || !payload.reply) throw new Error(payload.error || 'تعذر استلام رد الوكيل.');
  return payload.reply;
}
