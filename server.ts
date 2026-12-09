import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality, type Session } from '@google/genai';
import { EMPLOYEES, type EmployeeSpec } from './src/data/organization';
import {
  buildCompleteVoiceManualMarkdown,
  buildEmployeeLiveGreetingPrompt,
  buildEmployeeSystemInstruction,
  resolveVoiceForEmployee,
} from './src/data/employeeVoiceManual';
import { matchVoiceNavigationTarget } from './src/architecture/voiceNavMatch';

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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      liveModel: 'gemini-4-live',
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get('/api/voice-manual', (req, res) => {
    const markdown = buildCompleteVoiceManualMarkdown();
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    if (req.query.download === '1') {
      res.setHeader(
        'Content-Disposition',
        "attachment; filename=\"employees-voice-manual.md\"; filename*=UTF-8''%D9%86%D8%B5%D9%88%D8%B5-%D8%A7%D9%84%D9%85%D9%88%D8%B8%D9%81%D9%8A%D9%86-%D8%A7%D9%84%D8%B5%D9%88%D8%AA%D9%8A%D8%A9.md"
      );
    }
    res.send(markdown);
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

  app.post('/api/voice-nav', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'مفتاح التعرف الصوتي غير مهيأ على الخادم.' });
      return;
    }

    const { audioBase64, mimeType } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    if (!audioBase64 || audioBase64.length < 100) {
      res.status(400).json({ error: 'لم يتم التقاط مقطع صوتي واضح، حاول التحدث مرة أخرى.' });
      return;
    }

    try {
      const audioPart = {
        inlineData: {
          mimeType: mimeType || 'audio/wav',
          data: audioBase64,
        },
      };

      let transcript = '';
      for (const model of ['gemini-3.5-transcribe', 'gemini-4-hydrogen']) {
        try {
          const resp = await ai.models.generateContent({
            model,
            contents: {
              parts: [
                audioPart,
                {
                  text: 'فرّغ الكلام العربي السعودي المسموع في هذا التسجيل بدقة تامة كنص عربي صافي فقط بدون علامات تنصيص أو شرح. إذا لم يوجد كلام واضح أعد نصًا فارغًا.',
                },
              ],
            },
          });
          const txt = resp.text?.trim();
          if (txt) {
            transcript = txt;
            break;
          }
        } catch {
          // Try fallback model
        }
      }

      if (!transcript) {
        res.status(422).json({
          error: 'لم أسمع أمرًا واضحًا، اضغط زر المايك وقل مثلًا: وديني إدارة المراجعة القانونية.',
        });
        return;
      }

      const matched = matchVoiceNavigationTarget(transcript);
      if (!matched) {
        res.status(404).json({
          transcript,
          error: `سمعت «${transcript}» ولم يتم تحديد الإدارة المطلوبة، جرب قول اسم الإدارة مثل: إدارة المراجعة القانونية أو إدارة التحصيل.`,
        });
        return;
      }

      res.json({
        transcript,
        zoneId: matched.zoneId,
        employeeId: matched.employeeId,
        label: matched.label,
      });
    } catch (err) {
      console.error('[/api/voice-nav] Error:', err);
      res.status(502).json({ error: 'تعذر تحليل الأمر الصوتي حاليًا، حاول مرة أخرى.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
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
            text: buildEmployeeLiveGreetingPrompt(emp),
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
