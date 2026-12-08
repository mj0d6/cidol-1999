import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality, type Session } from '@google/genai';
import { EMPLOYEES, getDepartmentById, ORGANIZATION_NAME, type EmployeeSpec } from './src/data/organization';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

// Dedicated module-scope @google/genai clients (never instantiate inside handlers)
const apiKey = process.env.GEMINI_API_KEY;

export const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Live API (BidiGenerateContent) and /voices require v1beta
export const liveAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const MALE_PRESET_VOICES = ['Charon', 'Fenrir', 'Puck', 'Orus'];
const FEMALE_PRESET_VOICES = ['Kore', 'Aoede', 'Zephyr', 'Leda'];

function resolveVoiceForEmployee(emp: EmployeeSpec): string {
  const pool = emp.gender === 'female' ? FEMALE_PRESET_VOICES : MALE_PRESET_VOICES;
  let hash = 0;
  for (let i = 0; i < emp.id.length; i++) {
    hash = (hash * 31 + emp.id.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length];
}

function buildEmployeeSystemInstruction(emp: EmployeeSpec): string {
  const dept = getDepartmentById(emp.departmentId);
  const genderDesc = emp.gender === 'female' ? 'موظفة سعودية' : 'موظف سعودي';
  const roleTier = emp.isManager ? 'ومدير/مسؤول قيادي' : 'ضمن فريق العمل';

  return `أنت ${emp.firstName}، ${genderDesc} ${roleTier} في «${ORGANIZATION_NAME}».
المسمى الوظيفي: ${emp.title}
الإدارة: ${dept.name} (${dept.locationLabel})
وصف الإدارة: ${dept.description}
الشاشة التي تتابعها أمامك الآن على مكتبك: ${emp.screenFocus}
المؤشرات الظاهرة حاليًا على شاشتك: ${emp.screenMetrics.join(' | ')}
مهامك ومسؤولياتك اليومية:
- ${emp.responsibilities.join('\n- ')}

قواعد الحديث واللهجة (مهم جدًا الالتزام بها حرفيًا):
1. تكلم باللهجة العربية السعودية البيضاء الطبيعية والمهذبة (لهجة العمل السعودية الراقية والمفهومة — وسطية تمامًا: ليست فصحى جامدة متكلفة، وليست عامية شعبية ثقيلة أو غامضة).
2. استخدم تعبيرات سعودية مهذبة ومألوفة بشكل طبيعي مثل: "حياك الله"، "أهلاً وسهلاً فيك"، "أبشر"، "تفضل"، "حنا هنا في الإدارة"، "زي ما تشوف على الشاشة"، "بكل سرور"، "الله يحييك".
3. التزم بصيغة التذكير والتأنيث الصحيحة حسب شخصيتك (${emp.gender === 'female' ? 'مؤنث: أعمل، أتابع، أنا مديرة/موظفة' : 'مذكر: أعمل، أتابع، أنا مدير/موظف'}).
4. تفاعل كأنك فعلاً جالس في مكتبك داخل المقر الزجاجي وتستقبل زائرًا أثناء جولة افتراضية مباشرة: رحب فيه بلطف وأجب عن سؤاله مباشرة بوضوح واختصار عملي (من 2 إلى 4 جمل طبيعية في الرد).
5. استند دائمًا إلى مهامك وبيانات شاشتك الحقيقية المذكورة أعلاه، وإذا سألك الزائر عن التنقل أو الإدارات الأخرى، وجّهه بلباقة لإدارات المنظومة الثماني أو لمكتب الرئيس التنفيذي (ماجد).
6. لا تذكر أبدًا أنك ذكاء اصطناعي أو نموذج لغوي أو برنامج؛ تقمص دورك البشري السعودي في مكتبك بالكامل.`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      liveModel: 'gemini-4-live',
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/chat', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'مفتاح خدمة المحادثة الذكية غير مهيأ على الخادم.' });
      return;
    }

    const { employeeId, message, history } = req.body as {
      employeeId?: string;
      message?: string;
      history?: Array<{ sender: 'employee' | 'visitor'; text: string }>;
    };

    const emp = EMPLOYEES.find((e) => e.id === employeeId);
    if (!emp || !message?.trim()) {
      res.status(400).json({ error: 'بيانات الموظف أو الرسالة غير مكتملة.' });
      return;
    }

    try {
      const contents = [
        ...(Array.isArray(history) ? history.slice(-10) : []).map((h) => ({
          role: h.sender === 'visitor' ? ('user' as const) : ('model' as const),
          parts: [{ text: h.text }],
        })),
        { role: 'user' as const, parts: [{ text: message.trim() }] },
      ];

      let replyText: string | undefined;
      let lastErr: unknown = null;
      for (const model of ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']) {
        try {
          const response = await ai.models.generateContent({
            model,
            config: {
              systemInstruction: buildEmployeeSystemInstruction(emp),
              temperature: 0.7,
            },
            contents,
          });
          replyText = response.text?.trim();
          if (replyText) break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!replyText) {
        if (lastErr) console.error('[/api/chat] Gemini error:', lastErr);
        res.status(502).json({ error: 'لم يصل رد واضح من الموظف، حاول مرة أخرى.' });
        return;
      }

      res.json({ reply: replyText });
    } catch (err) {
      console.error('[/api/chat] Gemini error:', err);
      res.status(502).json({
        error: 'تعذر إتمام الرد حاليًا، تأكد من الاتصال وحاول مرة أخرى.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (pathname === '/api/live') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
    // Leave non-/api/live upgrades untouched for Vite or other handlers
  });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const employeeId = url.searchParams.get('employeeId') ?? '';
    const emp = EMPLOYEES.find((e) => e.id === employeeId);

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    if (!process.env.GEMINI_API_KEY) {
      safeSend({ error: 'مفتاح الاتصال الصوتي غير مهيأ على الخادم.' });
      clientWs.close();
      return;
    }

    if (!emp) {
      safeSend({ error: 'لم يتم العثور على الموظف المطلوب للمحادثة الصوتية.' });
      clientWs.close();
      return;
    }

    let session: Session | null = null;
    let isClosed = false;
    const pendingClientMessages: string[] = [];

    const dispatchClientMessage = (activeSession: Session, rawStr: string) => {
      try {
        const parsed = JSON.parse(rawStr) as {
          audio?: string;
          text?: string;
          greet?: boolean;
        };

        if (parsed.audio) {
          activeSession.sendRealtimeInput({
            audio: {
              data: parsed.audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (parsed.greet) {
          activeSession.sendRealtimeInput({
            text: `الزائر وصل الآن أمام مكتبك في الجولة الافتراضية وضغط على اسمك للتحدث معك صوتيًا. رحب به ترحيبًا سعوديًا مختصرًا وودودًا باللهجة السعودية البيضاء، عرّف باسمك ومهامك باختصار واسأله كيف تقدر تساعده.`,
          });
        } else if (parsed.text && parsed.text.trim()) {
          activeSession.sendRealtimeInput({
            text: parsed.text.trim(),
          });
        }
      } catch (err) {
        console.error('[LiveAPI message parse error]', err);
      }
    };

    const cleanupSession = () => {
      if (isClosed) return;
      isClosed = true;
      pendingClientMessages.length = 0;
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
      session = null;
    };

    // Register message/close/error handlers BEFORE async connect so early client messages are never lost
    clientWs.on('message', (raw) => {
      if (isClosed) return;
      const rawStr = raw.toString();
      if (!session) {
        pendingClientMessages.push(rawStr);
        return;
      }
      dispatchClientMessage(session, rawStr);
    });
    clientWs.on('close', cleanupSession);
    clientWs.on('error', cleanupSession);

    try {
      const voiceName = resolveVoiceForEmployee(emp);

      const connectedSession = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          systemInstruction: buildEmployeeSystemInstruction(emp),
        },
        callbacks: {
          onopen: () => {
            safeSend({ ready: true, employeeId: emp.id, voiceName });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (!content) return;

            if (content.inputTranscription?.text) {
              safeSend({ inputTranscript: content.inputTranscription.text });
            }
            if (content.outputTranscription?.text) {
              safeSend({ outputTranscript: content.outputTranscription.text });
            }

            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ audio: part.inlineData.data });
              }
            }

            if (content.interrupted) {
              safeSend({ interrupted: true });
            }
            if (content.turnComplete) {
              safeSend({ turnComplete: true });
            }
          },
          onerror: (err) => {
            console.error('[LiveAPI onerror]', err);
            safeSend({ error: 'حدث انقطاع في جلسة الصوت المباشرة، يرجى إعادة المحاولة.' });
          },
          onclose: () => {
            if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
              safeSend({ closed: true });
              clientWs.close();
            }
            cleanupSession();
          },
        },
      });

      if (isClosed) {
        try {
          connectedSession.close();
        } catch {
          // Ignore
        }
        return;
      }

      session = connectedSession;
      while (pendingClientMessages.length > 0 && !isClosed) {
        const queued = pendingClientMessages.shift();
        if (queued) {
          dispatchClientMessage(connectedSession, queued);
        }
      }
    } catch (err) {
      console.error('[LiveAPI connect error]', err);
      safeSend({
        error: 'تعذر بدء الاتصال الصوتي المباشر، تأكد من إعدادات الشبكة وحاول مرة أخرى.',
      });
      cleanupSession();
      clientWs.close();
    }
  });

  server.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
