import { useCallback, useEffect, useRef, useState } from 'react';

export type RecorderStatus =
  | 'idle'
  | 'requesting_permission'
  | 'recording'
  | 'paused'
  | 'recorded'
  | 'error';

export type MicPermissionState =
  | 'unknown'
  | 'granted'
  | 'denied'
  | 'unsupported';

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const mime of PREFERRED_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

const MAX_RECORDING_BYTES = 19 * 1024 * 1024; // Stop safely below server 20 MB limit
const MAX_RECORDING_SECONDS = 15 * 60; // 15 minute max voice clip
const WAVEFORM_BAR_COUNT = 28;
const IDLE_WAVEFORM_LEVEL = 0.08;

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

function createEmptyWaveformBars(): number[] {
  return Array.from({ length: WAVEFORM_BAR_COUNT }, () => IDLE_WAVEFORM_LEVEL);
}

export function useVoiceRecorder() {
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [permission, setPermission] = useState<MicPermissionState>(() => {
    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      return 'unsupported';
    }
    return 'unknown';
  });
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [waveformBars, setWaveformBars] = useState<number[]>(createEmptyWaveformBars);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('cooking_recording.webm');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const totalBytesRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const metadataAudioRef = useRef<HTMLAudioElement | null>(null);
  const autoStopNoticeRef = useRef<string | null>(null);
  const autoStoppingRef = useRef(false);
  const isMountedRef = useRef(true);
  const isStartingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let permStatus: PermissionStatus | null = null;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((result) => {
          if (cancelled) return;
          permStatus = result;
          if (result.state === 'granted') setPermission('granted');
          if (result.state === 'denied') setPermission('denied');
          result.onchange = () => {
            if (cancelled) return;
            if (result.state === 'granted') setPermission('granted');
            else if (result.state === 'denied') setPermission('denied');
            else setPermission('unknown');
          };
        })
        .catch(() => {
          // Permissions API optional in some browsers
        });
    }
    return () => {
      cancelled = true;
      if (permStatus) {
        permStatus.onchange = null;
      }
    };
  }, []);

  const stopMeteringLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopMetering = useCallback(() => {
    stopMeteringLoop();
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  }, [stopMeteringLoop]);

  const stopStreamTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cleanupMetadataProbe = useCallback(() => {
    if (metadataAudioRef.current) {
      metadataAudioRef.current.onloadedmetadata = null;
      metadataAudioRef.current.onerror = null;
      metadataAudioRef.current.src = '';
      metadataAudioRef.current = null;
    }
  }, []);

  const detachRecorderHandlers = useCallback((recorder: MediaRecorder | null) => {
    if (!recorder) return;
    recorder.ondataavailable = null;
    recorder.onstop = null;
    recorder.onerror = null;
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    timerRef.current = window.setInterval(() => {
      setDurationSeconds((prev) => {
        const next = prev + 1;
        if (next >= MAX_RECORDING_SECONDS) {
          const recorder = mediaRecorderRef.current;
          if (
            !autoStoppingRef.current &&
            recorder &&
            (recorder.state === 'recording' || recorder.state === 'paused')
          ) {
            autoStoppingRef.current = true;
            autoStopNoticeRef.current =
              'Recording stopped automatically at the 15-minute safety limit. You can transcribe this clip now.';
            try {
              recorder.stop();
            } catch {
              // Ignore stop race
            }
          }
          return MAX_RECORDING_SECONDS;
        }
        return next;
      });
    }, 1000);
  }, [stopTimer]);

  const startMeteringLoop = useCallback(() => {
    if (!analyserRef.current) return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const buffer = new Uint8Array(analyserRef.current.frequencyBinCount);
    let lastEmitAt = 0;

    const tick = (now: number) => {
      const analyser = analyserRef.current;
      if (!analyser) {
        rafRef.current = null;
        return;
      }
      if (now - lastEmitAt >= 70) {
        lastEmitAt = now;
        analyser.getByteTimeDomainData(buffer);

        let sumSquares = 0;
        for (let i = 0; i < buffer.length; i++) {
          const normalized = (buffer[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / buffer.length);
        const level = Math.min(1, rms * 3.2);
        setAudioLevel(level);
        setWaveformBars((prev) => [...prev.slice(1), Math.max(0.08, level)]);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startMetering = useCallback(
    (stream: MediaStream) => {
      const webkitWindow = window as WindowWithWebkitAudio;
      const AudioCtx = window.AudioContext || webkitWindow.webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.75;
      source.connect(analyser);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      startMeteringLoop();
    },
    [startMeteringLoop]
  );

  const revokeCurrentUrl = useCallback(() => {
    cleanupMetadataProbe();
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, [cleanupMetadataProbe]);

  const teardownRecorderSession = useCallback(() => {
    stopTimer();
    stopMetering();
    stopStreamTracks();
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      detachRecorderHandlers(recorder);
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore stop race
        }
      }
      mediaRecorderRef.current = null;
    }
    chunksRef.current = [];
    totalBytesRef.current = 0;
    revokeCurrentUrl();
  }, [detachRecorderHandlers, revokeCurrentUrl, stopMetering, stopStreamTracks, stopTimer]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      isStartingRef.current = false;
      teardownRecorderSession();
    };
  }, [teardownRecorderSession]);

  const startRecording = useCallback(async () => {
    if (
      isStartingRef.current ||
      (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive')
    ) {
      return;
    }

    if (permission === 'unsupported' || !navigator.mediaDevices?.getUserMedia) {
      setPermission('unsupported');
      setErrorMessage('Audio recording is not supported in this browser. You can upload an audio file instead.');
      setStatus('error');
      return;
    }

    isStartingRef.current = true;
    autoStoppingRef.current = false;
    setErrorMessage(null);
    autoStopNoticeRef.current = null;
    setStatus('requesting_permission');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (!isMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      setPermission('granted');
      streamRef.current = stream;
      chunksRef.current = [];
      totalBytesRef.current = 0;

      revokeCurrentUrl();
      setAudioBlob(null);
      setAudioUrl(null);
      setDurationSeconds(0);
      setWaveformBars(createEmptyWaveformBars());

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          const nextBytes = totalBytesRef.current + event.data.size;
          if (nextBytes > MAX_RECORDING_BYTES) {
            if (!autoStoppingRef.current) {
              autoStoppingRef.current = true;
              autoStopNoticeRef.current =
                'Recording stopped automatically before exceeding the 20 MB upload limit. You can transcribe this clip now.';
              if (recorder.state !== 'inactive') {
                try {
                  recorder.stop();
                } catch {
                  // Ignore stop race
                }
              }
            }
            return;
          }
          totalBytesRef.current = nextBytes;
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        stopTimer();
        stopMetering();
        stopStreamTracks();
        detachRecorderHandlers(recorder);
        mediaRecorderRef.current = null;
        chunksRef.current = [];
        totalBytesRef.current = 0;
        setErrorMessage('Microphone capture was interrupted. Please try recording again.');
        setStatus('error');
      };

      recorder.onstop = () => {
        stopTimer();
        stopMetering();
        stopStreamTracks();
        detachRecorderHandlers(recorder);
        mediaRecorderRef.current = null;

        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        chunksRef.current = [];
        totalBytesRef.current = 0;

        if (blob.size < 256) {
          setErrorMessage('Recording was empty. Please speak clearly and try again.');
          setStatus('error');
          return;
        }

        const ext = finalMime.includes('ogg')
          ? 'ogg'
          : finalMime.includes('mp4')
            ? 'm4a'
            : 'webm';
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;
        setFileName(`andaaz_recipe_${Date.now()}.${ext}`);
        setAudioBlob(blob);
        setAudioUrl(url);
        if (autoStopNoticeRef.current) {
          setErrorMessage(autoStopNoticeRef.current);
          autoStopNoticeRef.current = null;
        }
        setStatus('recorded');
      };

      recorder.start(250);
      startMetering(stream);
      startTimer();
      setStatus('recording');
    } catch (err) {
      stopTimer();
      stopMetering();
      stopStreamTracks();

      const domErr = err as DOMException | undefined;
      if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
        setPermission('denied');
        setErrorMessage(
          'Microphone permission was denied. Enable microphone access in your browser settings or upload a recorded audio file below.'
        );
      } else if (domErr?.name === 'NotFoundError') {
        setErrorMessage('No microphone was detected on this device. You can upload an audio file instead.');
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to access microphone. Please check device permissions.'
        );
      }
      setStatus('error');
    } finally {
      isStartingRef.current = false;
    }
  }, [
    detachRecorderHandlers,
    permission,
    revokeCurrentUrl,
    startMetering,
    startTimer,
    stopMetering,
    stopStreamTracks,
    stopTimer,
  ]);

  const pauseRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === 'recording') {
      recorder.pause();
      stopTimer();
      stopMeteringLoop();
      setStatus('paused');
    }
  }, [stopMeteringLoop, stopTimer]);

  const resumeRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === 'paused') {
      recorder.resume();
      startTimer();
      startMeteringLoop();
      setStatus('recording');
    }
  }, [startMeteringLoop, startTimer]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && (recorder.state === 'recording' || recorder.state === 'paused')) {
      recorder.stop();
    }
  }, []);

  const loadUploadedAudio = useCallback(
    (file: File) => {
      setErrorMessage(null);
      autoStopNoticeRef.current = null;
      if (file.size < 256) {
        setErrorMessage('Selected file is empty or too small to contain speech.');
        setStatus('error');
        return;
      }
      if (file.size > 20 * 1024 * 1024) {
        setErrorMessage('Selected audio exceeds the 20 MB upload limit.');
        setStatus('error');
        return;
      }

      const mime = (file.type || '').toLowerCase().split(';')[0].trim();
      const hasSupportedExtension = /\.(webm|wav|mp3|mpeg|ogg|m4a|mp4|aac|flac)$/i.test(file.name);
      const hasSupportedMime =
        !mime || mime.startsWith('audio/') || mime === 'video/webm' || mime === 'application/ogg';
      if (!hasSupportedMime || (!mime && !hasSupportedExtension)) {
        setErrorMessage(
          'Unsupported file format. Please select a WebM, WAV, MP3, OGG, M4A, or FLAC audio recording.'
        );
        setStatus('error');
        return;
      }

      teardownRecorderSession();
      const url = URL.createObjectURL(file);
      audioUrlRef.current = url;
      setAudioBlob(file);
      setAudioUrl(url);
      setFileName(file.name);
      setDurationSeconds(0);
      setStatus('recorded');

      if (typeof Audio !== 'undefined') {
        try {
          const probe = new Audio();
          probe.preload = 'metadata';
          metadataAudioRef.current = probe;
          probe.onloadedmetadata = () => {
            if (audioUrlRef.current === url && Number.isFinite(probe.duration) && probe.duration > 0) {
              setDurationSeconds(Math.round(probe.duration));
            }
            cleanupMetadataProbe();
          };
          probe.onerror = () => {
            cleanupMetadataProbe();
          };
          probe.src = url;
        } catch {
          cleanupMetadataProbe();
        }
      }
    },
    [cleanupMetadataProbe, teardownRecorderSession]
  );

  const resetRecording = useCallback(() => {
    autoStoppingRef.current = false;
    autoStopNoticeRef.current = null;
    teardownRecorderSession();
    setAudioBlob(null);
    setAudioUrl(null);
    setDurationSeconds(0);
    setWaveformBars(createEmptyWaveformBars());
    setErrorMessage(null);
    setStatus('idle');
  }, [teardownRecorderSession]);

  return {
    status,
    permission,
    durationSeconds,
    audioLevel,
    waveformBars,
    audioBlob,
    audioUrl,
    fileName,
    errorMessage,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    loadUploadedAudio,
    resetRecording,
  };
}
