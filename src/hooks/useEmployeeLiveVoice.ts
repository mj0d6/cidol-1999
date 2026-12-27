import { useCallback, useEffect, useRef, useState } from 'react';
import { EMPLOYEES } from '../data/organization';
import { askPortalAgent, PORTAL_MODE } from '../lib/portalAgentApi';

interface PortalSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

export type VoiceCallStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'speaking'
  | 'error';

export interface LiveVoiceCallbacks {
  onInputTranscript?: (chunk: string) => void;
  onOutputTranscript?: (chunk: string) => void;
  onTurnComplete?: () => void;
  onInterrupted?: () => void;
}

function pcmToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const s = view.getInt16(i * 2, true);
    float32[i] = s / 32768;
  }
  return float32;
}

export function useEmployeeLiveVoice(callbacks: LiveVoiceCallbacks) {
  const [status, setStatus] = useState<VoiceCallStatus>('idle');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [micActiveLevel, setMicActiveLevel] = useState<number>(0);

  const callbacksRef = useRef<LiveVoiceCallbacks>(callbacks);
  callbacksRef.current = callbacks;

  const wsRef = useRef<WebSocket | null>(null);
  const portalSpeechRef = useRef<PortalSpeechRecognition | null>(null);
  const portalAgentIdRef = useRef<string | null>(null);
  const readyRef = useRef<boolean>(false);
  const mutedRef = useRef<boolean>(false);
  const statusRef = useRef<VoiceCallStatus>('idle');

  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);

  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const sessionTokenRef = useRef<number>(0);
  const lastLevelTickRef = useRef<number>(0);

  const updateStatus = useCallback((next: VoiceCallStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const stopAllPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already-stopped nodes
      }
      try {
        src.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
    activeSourcesRef.current.clear();
    const outCtx = outputAudioCtxRef.current;
    nextStartTimeRef.current = outCtx ? outCtx.currentTime : 0;
  }, []);

  const stopVoice = useCallback(() => {
    sessionTokenRef.current += 1;
    readyRef.current = false;
    if (portalSpeechRef.current) {
      const recognition = portalSpeechRef.current;
      portalSpeechRef.current = null;
      recognition.onresult = null;
      recognition.onend = null;
      recognition.onerror = null;
      try { recognition.stop(); } catch { /* already stopped */ }
    }
    portalAgentIdRef.current = null;
    if (PORTAL_MODE && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (wsRef.current) {
      try {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        if (
          wsRef.current.readyState === WebSocket.OPEN ||
          wsRef.current.readyState === WebSocket.CONNECTING
        ) {
          wsRef.current.close();
        }
      } catch {
        // Ignore ws close errors
      }
      wsRef.current = null;
    }

    stopAllPlayback();

    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }

    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceNodeRef.current = null;
    }

    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      silentGainRef.current = null;
    }

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
      mediaStreamRef.current = null;
    }

    if (inputAudioCtxRef.current) {
      try {
        void inputAudioCtxRef.current.close();
      } catch {
        // Ignore
      }
      inputAudioCtxRef.current = null;
    }

    if (outputAudioCtxRef.current) {
      try {
        void outputAudioCtxRef.current.close();
      } catch {
        // Ignore
      }
      outputAudioCtxRef.current = null;
    }

    setMicActiveLevel(0);
    mutedRef.current = false;
    setIsMuted(false);
    updateStatus('idle');
  }, [stopAllPlayback, updateStatus]);

  const schedulePlaybackChunk = useCallback(
    (base64Audio: string) => {
      const outCtx = outputAudioCtxRef.current;
      if (!outCtx || outCtx.state === 'closed') return;
      if (outCtx.state === 'suspended') {
        void outCtx.resume();
      }

      const samples = base64ToFloat32(base64Audio);
      if (samples.length === 0) return;

      const buffer = outCtx.createBuffer(1, samples.length, 24000);
      buffer.getChannelData(0).set(samples);

      const src = outCtx.createBufferSource();
      src.buffer = buffer;
      src.connect(outCtx.destination);

      const startAt = Math.max(outCtx.currentTime, nextStartTimeRef.current);
      nextStartTimeRef.current = startAt + buffer.duration;

      activeSourcesRef.current.add(src);
      if (statusRef.current !== 'speaking') {
        updateStatus('speaking');
      }

      src.onended = () => {
        activeSourcesRef.current.delete(src);
        if (
          activeSourcesRef.current.size === 0 &&
          readyRef.current &&
          statusRef.current === 'speaking'
        ) {
          updateStatus('listening');
        }
      };

      src.start(startAt);
    },
    [updateStatus]
  );

  /** Browser speech mode: provides local voice input/output without inventing a Live WebSocket backend. */
  const portalAskAndSpeak = useCallback(async (agentId: string, text: string, sessionToken: number) => {
    updateStatus('connecting');
    try {
      const reply = await askPortalAgent(agentId, text);
      if (sessionTokenRef.current !== sessionToken || !readyRef.current) return;
      callbacksRef.current.onOutputTranscript?.(reply);
      if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
        callbacksRef.current.onTurnComplete?.();
        updateStatus('listening');
        if (!mutedRef.current) { try { portalSpeechRef.current?.start(); } catch { /* already active */ } }
        return;
      }
      updateStatus('speaking');
      const utterance = new SpeechSynthesisUtterance(reply.slice(0, 1900));
      utterance.lang = 'ar-SA';
      utterance.rate = 0.96;
      const voices = window.speechSynthesis.getVoices();
      utterance.voice = voices.find(v => v.lang.toLowerCase() === 'ar-sa')
        || voices.find(v => v.lang.toLowerCase().startsWith('ar')) || null;
      const done = () => {
        if (sessionTokenRef.current !== sessionToken || !readyRef.current) return;
        callbacksRef.current.onTurnComplete?.();
        updateStatus('listening');
        if (!mutedRef.current) { try { portalSpeechRef.current?.start(); } catch { /* already active */ } }
      };
      utterance.onend = done;
      utterance.onerror = done;
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      if (sessionTokenRef.current !== sessionToken) return;
      setErrorMessage(error instanceof Error ? error.message : 'تعذر تشغيل الرد الصوتي.');
      updateStatus('error');
    }
  }, [updateStatus]);

  const startVoice = useCallback(
    async (employeeId: string) => {
      stopVoice();
      const currentToken = sessionTokenRef.current;
      setErrorMessage(null);
      updateStatus('connecting');

      if (PORTAL_MODE) {
        const employee = EMPLOYEES.find((person) => person.id === employeeId);
        const agentId = employee?.agentId;
        if (!agentId) {
          setErrorMessage('الوكيل غير معروف في قاعدة البيانات.');
          updateStatus('error');
          return;
        }
        const speechWindow = window as unknown as {
          SpeechRecognition?: new () => PortalSpeechRecognition;
          webkitSpeechRecognition?: new () => PortalSpeechRecognition;
        };
        const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
        if (!SpeechRecognition) {
          setErrorMessage('متصفحك لا يدعم التعرف الصوتي المحلي. استخدم المحادثة الكتابية، أو متصفحًا يدعم الإملاء الصوتي.');
          updateStatus('error');
          return;
        }
        const recognition = new SpeechRecognition();
        recognition.lang = 'ar-SA';
        recognition.continuous = false;
        recognition.interimResults = false;
        portalSpeechRef.current = recognition;
        portalAgentIdRef.current = agentId;
        readyRef.current = true;
        recognition.onresult = (event) => {
          if (sessionTokenRef.current !== currentToken || mutedRef.current || !readyRef.current) return;
          const first = event.results[0];
          if (!first?.isFinal) return;
          const utterance = first[0]?.transcript?.trim();
          if (!utterance) return;
          callbacksRef.current.onInputTranscript?.(utterance);
          activeSourcesRef.current.clear();
          void portalAskAndSpeak(agentId, utterance, currentToken);
        };
        recognition.onerror = (event) => {
          if (sessionTokenRef.current !== currentToken || event.error === 'aborted') return;
          setErrorMessage('تعذر التعرف على الكلام من الجهاز. استخدم الكتابة أو أعد المحاولة.');
          updateStatus('error');
        };
        recognition.onend = () => {
          if (sessionTokenRef.current !== currentToken || !readyRef.current) return;
          // Restarting is handled after a response, not while the model processes audio.
          if (statusRef.current === 'listening' && !mutedRef.current) {
            try { recognition.start(); } catch { /* browser recognizer still active */ }
          }
        };
        try {
          recognition.start(); // Explicit user click starts this branch.
          updateStatus('listening');
        } catch {
          readyRef.current = false;
          setErrorMessage('تعذر بدء التعرف الصوتي؛ تحقق من صلاحية الميكروفون.');
          updateStatus('error');
        }
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMessage('المتصفح الحالي لا يدعم الميكروفون، يمكنك كتابة سؤالك بالأسفل.');
        updateStatus('error');
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (err) {
        if (sessionTokenRef.current !== currentToken) return;
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMessage(
            'يرجى السماح بصلاحية الميكروفون من المتصفح ثم الضغط على "بدء المحادثة الصوتية"، أو يمكنك الكتابة بالأسفل.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorMessage(
            'لم يتم العثور على ميكروفون متصل، يمكنك كتابة سؤالك للموظف بالأسفل وسيرد عليك فورًا.'
          );
        } else {
          setErrorMessage('تعذر تشغيل الميكروفون حاليًا، يمكنك المحاولة مجددًا أو الكتابة بالأسفل.');
        }
        updateStatus('error');
        return;
      }

      if (sessionTokenRef.current !== currentToken) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      const inputAudioCtx = new AudioCtx({ sampleRate: 16000 });
      const outputAudioCtx = new AudioCtx({ sampleRate: 24000 });
      inputAudioCtxRef.current = inputAudioCtx;
      outputAudioCtxRef.current = outputAudioCtx;
      nextStartTimeRef.current = outputAudioCtx.currentTime;

      void inputAudioCtx.resume();
      void outputAudioCtx.resume();

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/api/live?employeeId=${encodeURIComponent(employeeId)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const source = inputAudioCtx.createMediaStreamSource(stream);
      const processor = inputAudioCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = inputAudioCtx.createGain();
      silentGain.gain.value = 0;

      sourceNodeRef.current = source;
      processorRef.current = processor;
      silentGainRef.current = silentGain;

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputAudioCtx.destination);

      processor.onaudioprocess = (event) => {
        if (
          sessionTokenRef.current !== currentToken ||
          !readyRef.current ||
          mutedRef.current ||
          wsRef.current?.readyState !== WebSocket.OPEN
        ) {
          return;
        }
        const channel = event.inputBuffer.getChannelData(0);

        const now = performance.now();
        if (now - lastLevelTickRef.current > 90) {
          lastLevelTickRef.current = now;
          let sumSq = 0;
          for (let i = 0; i < channel.length; i += 8) {
            sumSq += channel[i] * channel[i];
          }
          const rms = Math.sqrt(sumSq / Math.max(1, Math.floor(channel.length / 8)));
          setMicActiveLevel(Math.min(1, rms * 6));
        }

        const base64 = pcmToBase64(channel);
        wsRef.current.send(JSON.stringify({ audio: base64 }));
      };

      ws.onmessage = (event) => {
        if (sessionTokenRef.current !== currentToken) return;
        try {
          const msg = JSON.parse(event.data as string) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            turnComplete?: boolean;
            error?: string;
            closed?: boolean;
          };

          if (msg.error) {
            setErrorMessage(msg.error);
            updateStatus('error');
            return;
          }

          if (msg.ready) {
            readyRef.current = true;
            updateStatus('listening');
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ greet: true }));
            }
            return;
          }

          if (msg.interrupted) {
            stopAllPlayback();
            callbacksRef.current.onInterrupted?.();
            if (readyRef.current) {
              updateStatus('listening');
            }
            return;
          }

          if (msg.inputTranscript) {
            callbacksRef.current.onInputTranscript?.(msg.inputTranscript);
          }

          if (msg.outputTranscript) {
            callbacksRef.current.onOutputTranscript?.(msg.outputTranscript);
          }

          if (msg.audio) {
            schedulePlaybackChunk(msg.audio);
          }

          if (msg.turnComplete) {
            callbacksRef.current.onTurnComplete?.();
            if (activeSourcesRef.current.size === 0 && readyRef.current) {
              updateStatus('listening');
            }
          }

          if (msg.closed && statusRef.current !== 'idle') {
            readyRef.current = false;
            updateStatus('idle');
          }
        } catch (err) {
          console.error('[LiveVoice] Parse error:', err);
        }
      };

      ws.onerror = () => {
        if (sessionTokenRef.current !== currentToken) return;
        setErrorMessage('تعذر الاتصال بخدمة الصوت المباشرة حاليًا.');
        updateStatus('error');
      };

      ws.onclose = () => {
        if (sessionTokenRef.current !== currentToken) return;
        readyRef.current = false;
        if (statusRef.current !== 'error' && statusRef.current !== 'idle') {
          updateStatus('idle');
        }
      };
    },
    [portalAskAndSpeak, schedulePlaybackChunk, stopAllPlayback, stopVoice, updateStatus]
  );

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setIsMuted(next);
    if (next) {
      setMicActiveLevel(0);
      if (portalSpeechRef.current) {
        try { portalSpeechRef.current.stop(); } catch { /* ignore */ }
      }
    } else if (portalSpeechRef.current && readyRef.current && statusRef.current === 'listening') {
      try { portalSpeechRef.current.start(); } catch { /* already started */ }
    }
  }, []);

  const sendTextDuringCall = useCallback((text: string): boolean => {
    if (PORTAL_MODE && portalSpeechRef.current && portalAgentIdRef.current && readyRef.current) {
      try { portalSpeechRef.current.stop(); } catch { /* already stopped */ }
      void portalAskAndSpeak(portalAgentIdRef.current, text, sessionTokenRef.current);
      return true;
    }
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !readyRef.current) {
      return false;
    }
    ws.send(JSON.stringify({ text }));
    return true;
  }, [portalAskAndSpeak]);

  useEffect(() => {
    return () => {
      stopVoice();
    };
  }, [stopVoice]);

  return {
    status,
    isMuted,
    errorMessage,
    micActiveLevel,
    startVoice,
    stopVoice,
    toggleMute,
    sendTextDuringCall,
  };
}
