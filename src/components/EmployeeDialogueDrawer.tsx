import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  PhoneOff,
  Send,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import { EMPLOYEES, getDepartmentById, type EmployeeSpec } from '../data/organization';
import { useEmployeeLiveVoice } from '../hooks/useEmployeeLiveVoice';
import { askPortalAgent, PORTAL_MODE } from '../lib/portalAgentApi';
import {
  getInitialMessages,
  getSuggestedPrompts,
  type DialogueMessage,
} from '../simulation/dialogue';

interface EmployeeDialogueDrawerProps {
  employee: EmployeeSpec | null;
  onClose: () => void;
}

export function EmployeeDialogueDrawer({ employee, onClose }: EmployeeDialogueDrawerProps) {
  const [messages, setMessages] = useState<DialogueMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSendingText, setIsSendingText] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const [detailsExpanded, setDetailsExpanded] = useState(true);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const activeVoiceMsgIdRef = useRef<{ sender: 'visitor' | 'employee'; id: string } | null>(null);
  const messagesRef = useRef<DialogueMessage[]>([]);
  messagesRef.current = messages;

  const appendLiveTranscript = useCallback(
    (sender: 'visitor' | 'employee', chunk: string) => {
      if (!chunk) return;
      setMessages((prev) => {
        const active = activeVoiceMsgIdRef.current;
        if (active && active.sender === sender) {
          const idx = prev.findIndex((m) => m.id === active.id);
          if (idx !== -1) {
            const updated = [...prev];
            const existing = updated[idx].text;
            const needsSpace =
              existing.length > 0 &&
              !/\s$/.test(existing) &&
              !/^\s/.test(chunk);
            updated[idx] = {
              ...updated[idx],
              text: `${existing}${needsSpace ? ' ' : ''}${chunk}`,
            };
            return updated;
          }
        }

        const newId = `voice-${sender}-${Date.now()}-${Math.random()}`;
        activeVoiceMsgIdRef.current = { sender, id: newId };
        return [
          ...prev,
          {
            id: newId,
            sender,
            text: chunk.trimStart(),
            timestamp: 'صوتي الآن',
          },
        ];
      });
    },
    []
  );

  const {
    status: voiceStatus,
    isMuted,
    errorMessage: voiceError,
    micActiveLevel,
    startVoice,
    stopVoice,
    toggleMute,
    sendTextDuringCall,
  } = useEmployeeLiveVoice({
    onInputTranscript: (chunk) => appendLiveTranscript('visitor', chunk),
    onOutputTranscript: (chunk) => appendLiveTranscript('employee', chunk),
    onTurnComplete: () => {
      if (activeVoiceMsgIdRef.current?.sender === 'employee') {
        activeVoiceMsgIdRef.current = null;
      }
    },
    onInterrupted: () => {
      activeVoiceMsgIdRef.current = null;
    },
  });

  useEffect(() => {
    if (!employee) {
      stopVoice();
      setMessages([]);
      setInputText('');
      setTextError(null);
      activeVoiceMsgIdRef.current = null;
      return;
    }

    setMessages(getInitialMessages(employee));
    setInputText('');
    setTextError(null);
    setDetailsExpanded(true);
    activeVoiceMsgIdRef.current = null;

    // The original Gemini Live websocket only exists in the standalone Node server.
    // In the owner portal, microphone permissions must be requested by an explicit tap.
    if (!PORTAL_MODE) void startVoice(employee.id);

    return () => {
      stopVoice();
    };
  }, [employee, startVoice, stopVoice]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!employee) return null;

  const dept = getDepartmentById(employee.zoneId);
  const manager = employee.managerAgentId
    ? EMPLOYEES.find((e) => e.agentId === employee.managerAgentId) ?? null
    : null;
  const prompts = getSuggestedPrompts(employee);
  const isFemale = employee.gender === 'female';
  const isLiveConnected = voiceStatus === 'listening' || voiceStatus === 'speaking';

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isSendingText) return;

    setTextError(null);
    setInputText('');
    activeVoiceMsgIdRef.current = null;

    const visitorMsg: DialogueMessage = {
      id: `v-${Date.now()}-${Math.random()}`,
      sender: 'visitor',
      text: trimmed,
      timestamp: 'الآن',
    };
    setMessages((prev) => [...prev, visitorMsg]);

    // If live voice session is open, route the question through the voice channel so the employee responds aloud
    if (sendTextDuringCall(trimmed)) {
      return;
    }

    setIsSendingText(true);
    try {
      let reply: string;
      if (PORTAL_MODE) {
        // Authenticated, audited agent run; output stays a draft requiring human review.
        reply = await askPortalAgent(employee.agentId, trimmed);
      } else {
        const resp = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employeeId: employee.id,
            message: trimmed,
            history: messagesRef.current.slice(-8).map((m) => ({
              sender: m.sender,
              text: m.text,
            })),
          }),
        });
        const data = (await resp.json()) as { reply?: string; error?: string };
        if (!resp.ok || !data.reply) {
          setTextError(data.error || 'تعذر وصول الرد الآن، يرجى المحاولة مرة أخرى.');
          return;
        }
        reply = data.reply;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}-${Math.random()}`,
          sender: 'employee',
          text: reply,
          timestamp: 'الآن',
        },
      ]);
    } catch (err) {
      setTextError(err instanceof Error ? err.message : 'حدث خطأ في الاتصال بالخادم، حاول مرة أخرى.');
    } finally {
      setIsSendingText(false);
    }
  };

  const handleClose = () => {
    stopVoice();
    onClose();
  };

  const statusHeadline = (() => {
    if (voiceStatus === 'connecting') return 'جاري فتح الاتصال الصوتي المباشر...';
    if (voiceStatus === 'speaking') {
      return isFemale
        ? `${employee.firstName} تتحدث معك الآن بالصوت...`
        : `${employee.firstName} يتحدث معك الآن بالصوت...`;
    }
    if (voiceStatus === 'listening') {
      if (isMuted) return 'الميكروفون مكتوم مؤقتًا';
      return isFemale
        ? `تسمعك الآن — تكلّم بالصوت مع ${employee.firstName}`
        : `يسمعك الآن — تكلّم بالصوت مع ${employee.firstName}`;
    }
    if (voiceStatus === 'error') return 'المحادثة الصوتية متوقفة';
    return 'اضغط لبدء التحدث الصوتي المباشر';
  })();

  return (
    <section
      className="fixed top-4 bottom-24 left-4 z-30 w-[min(430px,calc(100vw-2rem))] bg-stone-950/95 border border-stone-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      aria-label={`محادثة مع ${employee.firstName}`}
      data-testid="employee-dialogue-drawer"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-stone-800 flex items-start justify-between gap-3">
        <div>
          <div className="flex items-baseline flex-wrap gap-2">
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-800 text-amber-300 border border-stone-700">
              {employee.agentId}
            </span>
            <h2 className="text-base font-bold text-stone-100">{employee.firstName}</h2>
            <span className="text-xs font-medium text-amber-400">{employee.title}</span>
          </div>
          <p className="text-xs text-stone-400 mt-0.5">
            {employee.departmentId} · {dept.name} · {dept.locationLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="العودة للجولة"
          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-stone-900 text-stone-300 border border-stone-700 hover:bg-stone-800 hover:text-stone-100 transition-colors cursor-pointer flex items-center gap-1 shrink-0"
        >
          <X className="w-3.5 h-3.5" />
          <span>إغلاق</span>
        </button>
      </div>

      {PORTAL_MODE && <div dir="rtl" className="px-3 py-1.5 text-[10px] text-amber-200 bg-amber-950/35 border-b border-stone-800">
        الوكيل يقدم مسودات تحليلية تخضع للمراجعة، ولا ينفّذ قرارات مصرفية. الصوت يستخدم إمكانات جهازك عند توفرها.
      </div>}

      {/* Live Saudi Voice Conversation Controls */}
      <div
        className="px-4 py-3 bg-gradient-to-l from-stone-900 via-stone-900/95 to-amber-950/35 border-b border-stone-800"
        data-testid="voice-conversation-bar"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all ${
                voiceStatus === 'speaking'
                  ? 'bg-amber-500 text-stone-950 shadow-lg shadow-amber-500/30 animate-pulse'
                  : voiceStatus === 'listening' && !isMuted
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/60'
                    : voiceStatus === 'connecting'
                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40'
                      : 'bg-stone-800 text-stone-400 border border-stone-700'
              }`}
              style={
                voiceStatus === 'listening' && !isMuted
                  ? {
                      boxShadow: `0 0 0 ${Math.round(micActiveLevel * 6)}px rgba(16, 185, 129, 0.25)`,
                    }
                  : undefined
              }
            >
              {voiceStatus === 'connecting' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : voiceStatus === 'speaking' ? (
                <Volume2 className="w-4 h-4" />
              ) : isMuted ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </div>

            <div className="min-w-0">
              <p className="text-xs font-semibold text-stone-100 truncate">
                {statusHeadline}
              </p>
              <p className="text-[11px] text-stone-400 truncate">
                تحدث مباشرة بالصوت — محادثة باللهجة السعودية البيضاء
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isLiveConnected ? (
              <>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
                  data-testid="voice-mute-toggle"
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer flex items-center gap-1 ${
                    isMuted
                      ? 'bg-amber-500 text-stone-950 border-amber-400'
                      : 'bg-stone-800 text-stone-200 border-stone-700 hover:bg-stone-700'
                  }`}
                >
                  {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{isMuted ? 'تفعيل' : 'كتم'}</span>
                </button>
                <button
                  type="button"
                  onClick={stopVoice}
                  aria-label="إنهاء المكالمة الصوتية"
                  data-testid="voice-stop-button"
                  className="p-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900/80 text-rose-300 border border-rose-800/70 transition-colors cursor-pointer"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={voiceStatus === 'connecting'}
                onClick={() => void startVoice(employee.id)}
                data-testid="voice-start-button"
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-stone-950 font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>بدء المحادثة الصوتية</span>
              </button>
            )}
          </div>
        </div>

        {(voiceError || textError) && (
          <p className="mt-2 text-[11px] leading-relaxed text-amber-300 bg-amber-950/40 border border-amber-700/40 rounded-lg px-2.5 py-1.5">
            {voiceError || textError}
          </p>
        )}
      </div>

      {/* Full Employee Details & Workstation Summary */}
      <div className="px-4 py-2 bg-stone-900/75 border-b border-stone-800 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-stone-200 min-w-0">
            <Monitor className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{employee.screenFocus}</span>
          </div>
          <button
            type="button"
            onClick={() => setDetailsExpanded((v) => !v)}
            aria-expanded={detailsExpanded}
            className="text-[11px] font-medium text-amber-300 hover:text-amber-200 flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>{detailsExpanded ? 'إخفاء التفاصيل' : 'كل التفاصيل'}</span>
            {detailsExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-stone-400 tabular-nums">
          <span>{employee.screenMetrics[0]}</span>
          <span aria-hidden="true">·</span>
          <span>{employee.screenMetrics[1]}</span>
        </div>

        {detailsExpanded && (
          <div
            className="pt-2 border-t border-stone-800/80 space-y-2 text-[11px] max-h-40 overflow-y-auto custom-scroll"
            data-testid="employee-full-details"
          >
            <div className="grid grid-cols-2 gap-1.5 text-stone-300">
              <div className="rounded-lg bg-stone-950/60 border border-stone-800/90 px-2.5 py-1.5">
                <span className="text-stone-500 block text-[10px]">الاسم والمعرّف</span>
                <span className="font-semibold text-stone-100">
                  {employee.firstName} ({employee.agentId})
                </span>
              </div>
              <div className="rounded-lg bg-stone-950/60 border border-stone-800/90 px-2.5 py-1.5">
                <span className="text-stone-500 block text-[10px]">المرجع الإداري</span>
                <span className="font-semibold text-stone-100 flex items-center gap-1 truncate">
                  <UserCheck className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="truncate">
                    {manager ? `${manager.firstName} (${manager.agentId})` : 'القيادة العليا'}
                  </span>
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-stone-950/60 border border-stone-800/90 px-2.5 py-1.5">
              <span className="text-stone-500 block text-[10px] mb-1">المهام والمسؤوليات</span>
              <ul className="space-y-1 text-stone-200 list-disc list-inside leading-relaxed">
                {employee.responsibilities.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Messages Feed (Voice Transcripts & Text) */}
      <div className="flex-1 overflow-y-auto custom-scroll p-3.5 space-y-2.5">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.sender === 'visitor' ? 'justify-start' : 'justify-end'}`}
          >
            <div
              className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                m.sender === 'visitor'
                  ? 'bg-amber-600 text-stone-950 font-medium'
                  : 'bg-stone-900 text-stone-200 border border-stone-800'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {isSendingText && (
          <div className="flex justify-end">
            <div className="rounded-xl px-3.5 py-2 text-xs bg-stone-900 text-stone-400 border border-stone-800 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
              <span>يكتب الرد...</span>
            </div>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Suggested Conversation Starters */}
      <div className="px-3 py-2 border-t border-stone-800 bg-stone-900/50 flex flex-wrap gap-1.5">
        {prompts.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => void sendQuestion(p.query)}
            className="px-2.5 py-1.5 rounded-md bg-stone-900 border border-stone-700 hover:border-amber-500/70 text-[11px] text-stone-200 transition-colors cursor-pointer"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Message Input (works via Voice session when active, or /api/chat) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(inputText);
        }}
        className="p-2.5 border-t border-stone-800 bg-stone-950 flex items-center gap-2"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={`تكلّم بالصوت أو اكتب سؤالك لـ ${employee.firstName}...`}
          aria-label="اكتب رسالتك للموظف"
          className="flex-1 px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500"
        />
        <button
          type="submit"
          disabled={isSendingText}
          aria-label="إرسال الرسالة"
          className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-stone-950 font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1 shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>إرسال</span>
        </button>
      </form>
    </section>
  );
}
