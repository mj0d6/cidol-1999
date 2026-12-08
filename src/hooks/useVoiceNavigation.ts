import { useCallback, useEffect, useRef, useState } from 'react';
import type { ZoneId } from '../data/organization';

export type VoiceNavState = 'idle' | 'listening' | 'processing' | 'error';

export interface VoiceNavResult {
  transcript: string;
  zoneId: ZoneId;
  employeeId?: string;
  label: string;
}

function encodeWavBase64(chunks: Float32Array[], sampleRate = 16000): string {
  let totalSamples = 0;
  for (const c of chunks) totalSamples += c.length;

  const byteLength = 44 + totalSamples * 2;
  const buffer = new ArrayBuffer(byteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const clamped = Math.max(-1, Math.min(1, chunk[i]));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const sliceLen = 0x4000;
  for (let i = 0; i < bytes.length; i += sliceLen) {
    binary += String.fromCharCode(...bytes.subarray(i, i + sliceLen));
  }
  return btoa(binary);
}

export function useVoiceNavigation(onNavigate: (result: VoiceNavResult) => void) {
  const [state, setState] = useState<VoiceNavState>('idle');
  const [feedback, setFeedback] = useState<string | null>(null);

  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;

  const stateRef = useRef<VoiceNavState>('idle');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const maxTimerRef = useRef<number | null>(null);
  const clearFeedbackTimerRef = useRef<number | null>(null);
  const speechStartedAtRef = useRef<number>(0);
  const lastSpeechAtRef = useRef<number>(0);
  const startedAtRef = useRef<number>(0);
  const finalizingRef = useRef<boolean>(false);

  const setStatus = useCallback((next: VoiceNavState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const scheduleFeedbackClear = useCallback((ms = 4200) => {
    if (clearFeedbackTimerRef.current) {
      window.clearTimeout(clearFeedbackTimerRef.current);
    }
    clearFeedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, ms);
  }, []);

  const cleanupCapture = useCallback(() => {
    if (maxTimerRef.current) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceRef.current = null;
    }
    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      silentGainRef.current = null;
    }
    if (streamRef.current) {
      for (const t of streamRef.current.getTracks()) {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      }
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore
      }
      audioCtxRef.current = null;
    }
  }, []);

  const finishAndRecognize = useCallback(async () => {
    if (finalizingRef.current) return;
    finalizingRef.current = true;

    const captured = chunksRef.current;
    const sampleRate = audioCtxRef.current?.sampleRate || 16000;
    chunksRef.current = [];
    cleanupCapture();

    const totalLen = captured.reduce((acc, c) => acc + c.length, 0);
    if (totalLen < sampleRate * 0.25) {
      setStatus('error');
      setFeedback('لم يتم التقاط صوت كافٍ، اضغط زر المايك وقل مثلًا: وديني إدارة المراجعة القانونية.');
      scheduleFeedbackClear(4500);
      finalizingRef.current = false;
      return;
    }

    setStatus('processing');
    setFeedback('جاري فهم الأمر الصوتي...');

    try {
      const audioBase64 = encodeWavBase64(captured, sampleRate);
      const resp = await fetch('/api/voice-nav', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64, mimeType: 'audio/wav' }),
      });
      const data = (await resp.json()) as {
        transcript?: string;
        zoneId?: ZoneId;
        employeeId?: string;
        label?: string;
        error?: string;
      };

      if (!resp.ok || !data.zoneId || !data.label) {
        setStatus('error');
        setFeedback(
          data.error || 'تعذر تحديد الإدارة المطلوبة، جرب قول: وديني إدارة المراجعة القانونية.'
        );
        scheduleFeedbackClear(5000);
        finalizingRef.current = false;
        return;
      }

      const result: VoiceNavResult = {
        transcript: data.transcript || data.label,
        zoneId: data.zoneId,
        employeeId: data.employeeId,
        label: data.label,
      };
      setStatus('idle');
      setFeedback(`«${result.transcript}» — جاري التوجه إلى ${result.label}`);
      scheduleFeedbackClear(5500);
      onNavigateRef.current(result);
    } catch {
      setStatus('error');
      setFeedback('تعذر الاتصال بخدمة التوجيه الصوتي، حاول مرة أخرى.');
      scheduleFeedbackClear(4500);
    } finally {
      finalizingRef.current = false;
    }
  }, [cleanupCapture, scheduleFeedbackClear, setStatus]);

  const startListening = useCallback(async () => {
    if (clearFeedbackTimerRef.current) {
      window.clearTimeout(clearFeedbackTimerRef.current);
      clearFeedbackTimerRef.current = null;
    }
    finalizingRef.current = false;
    chunksRef.current = [];
    speechStartedAtRef.current = 0;
    lastSpeechAtRef.current = 0;

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setFeedback('المتصفح الحالي لا يدعم الميكروفون للتوجيه الصوتي.');
      scheduleFeedbackClear(4500);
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
    } catch {
      setStatus('error');
      setFeedback('يرجى السماح بصلاحية الميكروفون للتحدث بأمر الانتقال.');
      scheduleFeedbackClear(4500);
      return;
    }

    streamRef.current = stream;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ sampleRate: 16000 });
    audioCtxRef.current = ctx;
    void ctx.resume();

    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    sourceRef.current = source;
    processorRef.current = processor;
    silentGainRef.current = silentGain;

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);

    startedAtRef.current = performance.now();
    setStatus('listening');
    setFeedback('تكلّم الآن... مثال: «وديني إدارة المراجعة القانونية»');

    processor.onaudioprocess = (e) => {
      if (stateRef.current !== 'listening' || finalizingRef.current) return;
      const input = e.inputBuffer.getChannelData(0);
      chunksRef.current.push(new Float32Array(input));

      let sumSq = 0;
      for (let i = 0; i < input.length; i += 4) {
        sumSq += input[i] * input[i];
      }
      const rms = Math.sqrt(sumSq / Math.max(1, Math.floor(input.length / 4)));
      const now = performance.now();

      if (rms > 0.016) {
        if (!speechStartedAtRef.current) {
          speechStartedAtRef.current = now;
        }
        lastSpeechAtRef.current = now;
      } else if (
        speechStartedAtRef.current > 0 &&
        now - speechStartedAtRef.current > 450 &&
        now - lastSpeechAtRef.current > 1050
      ) {
        void finishAndRecognize();
      }
    };

    maxTimerRef.current = window.setTimeout(() => {
      if (stateRef.current === 'listening') {
        void finishAndRecognize();
      }
    }, 5500);
  }, [finishAndRecognize, scheduleFeedbackClear, setStatus]);

  const toggleVoiceNav = useCallback(() => {
    if (stateRef.current === 'listening') {
      void finishAndRecognize();
      return;
    }
    if (stateRef.current === 'processing') return;
    void startListening();
  }, [finishAndRecognize, startListening]);

  useEffect(() => {
    return () => {
      cleanupCapture();
      if (clearFeedbackTimerRef.current) {
        window.clearTimeout(clearFeedbackTimerRef.current);
      }
    };
  }, [cleanupCapture]);

  return {
    state,
    feedback,
    toggleVoiceNav,
    clearFeedback: () => setFeedback(null),
  };
}
