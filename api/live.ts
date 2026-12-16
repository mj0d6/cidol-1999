/**
 * Native Vercel Function with a WebSocket upgrade.
 * The original server.ts is retained for local development.
 * Vercel deploys this endpoint independently from the Vite static frontend.
 */
import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, type LiveServerMessage, Modality, type Session } from '@google/genai';
import { EMPLOYEES } from '../src/data/organization';
import {
  buildEmployeeLiveGreetingPrompt,
  buildEmployeeSystemInstruction,
  resolveVoiceForEmployee,
} from '../src/data/employeeVoiceManual';

const server = http.createServer((_req, res) => {
  res.writeHead(426, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'WebSocket upgrade required' }));
});
const wss = new WebSocketServer({ server, maxPayload: 256 * 1024 });

wss.on('connection', async (clientWs: WebSocket, req) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.host) {
        clientWs.close(1008, 'Origin mismatch');
        return;
      }
    } catch {
      clientWs.close(1008, 'Invalid origin');
      return;
    }
  }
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

  const liveAi = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, apiVersion: 'v1beta' });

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
      if (pendingClientMessages.length < 32) pendingClientMessages.push(rawStr);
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


export default server;
