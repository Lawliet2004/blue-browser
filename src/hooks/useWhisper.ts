import { useCallback, useEffect, useRef, useState } from 'react';

type Status = 'idle' | 'loading-model' | 'recording' | 'transcribing' | 'error';

interface UseWhisperResult {
  status: Status;
  error: string | null;
  /** Live partial transcript while recording (filled when recording stops). */
  text: string;
  /** Modal-friendly hint: how loaded the model is on first run (0–100). */
  modelProgress: number;
  start: () => Promise<void>;
  stop: () => void;
}

/**
 * Local speech-recognition hook backed by OpenAI's Whisper-tiny.en model
 * running in WebAssembly via @xenova/transformers.
 *
 * Why not the Web Speech API?
 *   Electron's Chromium does not ship Google's speech API keys, so
 *   `webkitSpeechRecognition` always fails with a "network" error in our
 *   build. Whisper runs fully on-device — first use downloads ~40 MB of
 *   model weights, after which the recogniser works offline forever.
 *
 * Pipeline:
 *   1. Lazy-load the Whisper pipeline (cached in IndexedDB after first run).
 *   2. Record from the user's mic with MediaRecorder.
 *   3. On stop, decode the recorded blob to a Float32Array via AudioContext.
 *   4. Feed the audio to Whisper, return the recognised text.
 */
export function useWhisper(): UseWhisperResult {
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [modelProgress, setModelProgress] = useState(0);

  const mountedRef = useRef(true);
  const transcriberRef = useRef<((data: Float32Array) => Promise<{ text: string }>) | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const safeSetStatus = (s: Status) => { if (mountedRef.current) setStatus(s); };
  const safeSetError = (e: string | null) => { if (mountedRef.current) setError(e); };
  const safeSetText = (t: string) => { if (mountedRef.current) setText(t); };
  const safeSetModelProgress = (p: number) => { if (mountedRef.current) setModelProgress(p); };

  // Lazy-load the Whisper model. Cached in IndexedDB after first download.
  const ensureModel = useCallback(async () => {
    if (transcriberRef.current) return transcriberRef.current;
    safeSetStatus('loading-model');
    safeSetError(null);

    // Dynamic import keeps the 40 MB+ runtime out of the initial bundle.
    const { pipeline, env } = await import('@xenova/transformers');
    // Allow the library to fetch its weights from the Hugging Face CDN.
    env.allowLocalModels = false;
    env.useBrowserCache = true;

    const transcriber = (await pipeline(
      'automatic-speech-recognition',
      'Xenova/whisper-tiny.en',
      {
        progress_callback: (info: { status: string; progress?: number }) => {
          if (info.status === 'progress' && typeof info.progress === 'number') {
            safeSetModelProgress(Math.round(info.progress));
          }
        },
      },
    )) as unknown as (data: Float32Array) => Promise<{ text: string }>;

    transcriberRef.current = transcriber;
    return transcriber;
  }, []);

  const start = useCallback(async () => {
    try {
      safeSetError(null);
      safeSetText('');

      // Mic permission first — fail fast with a clear message if denied.
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            noiseSuppression: true,
            echoCancellation: true,
          },
        });
      } catch {
        safeSetError('Microphone permission denied. Allow mic access and try again.');
        safeSetStatus('error');
        return;
      }
      streamRef.current = stream;

      // Then ensure the model is ready (will download on first run).
      await ensureModel();

      // Set up MediaRecorder. Default codec (webm/opus) is decoded by Web
      // Audio in step 3, so we don't need to force a specific mimeType here.
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        // Tear down mic stream right away — no point keeping it open.
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        if (audioChunksRef.current.length === 0) {
          safeSetStatus('idle');
          return;
        }
        safeSetStatus('transcribing');
        try {
          const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType });
          const audio = await blobToFloat32(blob);
          const transcriber = transcriberRef.current!;
          const out = await transcriber(audio);
          if (!mountedRef.current) return;
          safeSetText(out.text.trim());
          safeSetStatus('idle');
        } catch (err) {
          console.error('Whisper transcribe failed:', err);
          safeSetError('Could not transcribe audio. Try again.');
          safeSetStatus('error');
        }
      };

      recorder.start();
      safeSetStatus('recording');
    } catch (err) {
      console.error('useWhisper.start failed:', err);
      safeSetError(err instanceof Error ? err.message : 'Failed to start recording.');
      safeSetStatus('error');
    }
  }, [ensureModel]);

  const stop = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  }, []);

  // Cleanup on unmount.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try { recorder.stop(); } catch { /* ignore */ }
      }
    };
  }, []);

  return { status, error, text, modelProgress, start, stop };
}

/**
 * Decode an audio Blob (webm/opus, etc.) into a 16 kHz mono Float32Array
 * — Whisper's expected input format.
 */
async function blobToFloat32(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer();
  // Use a 16 kHz AudioContext so AudioBuffer.getChannelData returns the
  // sample rate Whisper expects without us having to manually resample.
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctor({ sampleRate: 16000 });
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    // Whisper wants mono. If stereo, average the channels.
    if (decoded.numberOfChannels === 1) {
      return decoded.getChannelData(0).slice();
    }
    const left = decoded.getChannelData(0);
    const right = decoded.getChannelData(1);
    const mono = new Float32Array(left.length);
    for (let i = 0; i < left.length; i++) {
      mono[i] = (left[i] + right[i]) / 2;
    }
    return mono;
  } finally {
    ctx.close();
  }
}
