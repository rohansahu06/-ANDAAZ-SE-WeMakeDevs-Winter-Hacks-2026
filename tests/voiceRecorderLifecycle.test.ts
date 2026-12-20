// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useVoiceRecorder } from '../src/hooks/useVoiceRecorder';

type RecorderApi = ReturnType<typeof useVoiceRecorder>;

class MockTrack {
  stop = vi.fn();
}

class MockMediaStream {
  tracks: MockTrack[];
  constructor(track = new MockTrack()) {
    this.tracks = [track];
  }
  getTracks() {
    return this.tracks;
  }
}

class MockMediaRecorder {
  static instances: MockMediaRecorder[] = [];
  static isTypeSupported = vi.fn((mime: string) => mime === 'audio/webm;codecs=opus');

  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  mimeType: string;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;

  start = vi.fn(() => {
    this.state = 'recording';
  });
  pause = vi.fn(() => {
    this.state = 'paused';
  });
  resume = vi.fn(() => {
    this.state = 'recording';
  });
  stop = vi.fn(() => {
    this.state = 'inactive';
    this.onstop?.();
  });

  constructor(_stream: MediaStream, options?: { mimeType?: string }) {
    this.mimeType = options?.mimeType ?? 'audio/webm';
    MockMediaRecorder.instances.push(this);
  }
}

class MockAudioContext {
  static instances: MockAudioContext[] = [];
  close = vi.fn(() => Promise.resolve());
  createMediaStreamSource = vi.fn(() => ({ connect: vi.fn() }));
  createAnalyser = vi.fn(() => ({
    fftSize: 128,
    smoothingTimeConstant: 0.75,
    frequencyBinCount: 64,
    getByteTimeDomainData: (arr: Uint8Array) => arr.fill(128),
  }));
  constructor() {
    MockAudioContext.instances.push(this);
  }
}

function mountRecorder() {
  let latest!: RecorderApi;
  function Harness() {
    latest = useVoiceRecorder();
    return null;
  }
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  act(() => {
    root.render(React.createElement(Harness));
  });
  return {
    get api() {
      return latest;
    },
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe('useVoiceRecorder lifecycle and security guards', () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalMediaRecorder = globalThis.MediaRecorder;
  const originalAudioContext = globalThis.AudioContext;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let createUrlSpy: ReturnType<typeof vi.fn<(obj: Blob | MediaSource) => string>>;
  let revokeUrlSpy: ReturnType<typeof vi.fn<(url: string) => void>>;
  let getUserMediaSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    MockMediaRecorder.instances = [];
    MockAudioContext.instances = [];
    getUserMediaSpy = vi.fn();
    createUrlSpy = vi.fn<(obj: Blob | MediaSource) => string>(() => 'blob:mock-audio-url');
    revokeUrlSpy = vi.fn<(url: string) => void>();

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaSpy },
    });
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      value: MockMediaRecorder,
    });
    Object.defineProperty(globalThis, 'AudioContext', {
      configurable: true,
      value: MockAudioContext,
    });
    URL.createObjectURL = createUrlSpy;
    URL.revokeObjectURL = revokeUrlSpy;
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      value: originalMediaRecorder,
    });
    Object.defineProperty(globalThis, 'AudioContext', {
      configurable: true,
      value: originalAudioContext,
    });
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('prevents double-start from leaking a second microphone stream', async () => {
    let resolveStream!: (stream: MediaStream) => void;
    getUserMediaSpy.mockReturnValue(
      new Promise<MediaStream>((resolve) => {
        resolveStream = resolve;
      })
    );

    const mounted = mountRecorder();
    const stream = new MockMediaStream();

    let firstPromise!: Promise<void>;
    let secondPromise!: Promise<void>;
    await act(async () => {
      firstPromise = mounted.api.startRecording();
      secondPromise = mounted.api.startRecording();
      resolveStream(stream as unknown as MediaStream);
      await Promise.all([firstPromise, secondPromise]);
    });

    expect(getUserMediaSpy).toHaveBeenCalledTimes(1);
    expect(MockMediaRecorder.instances).toHaveLength(1);
    expect(mounted.api.status).toBe('recording');

    // Calling startRecording again while actively recording must also be a no-op
    await act(async () => {
      await mounted.api.startRecording();
    });
    expect(getUserMediaSpy).toHaveBeenCalledTimes(1);

    mounted.unmount();
  });

  it('reports permission denied, missing microphone, and unsupported API safely', async () => {
    const deniedErr = new DOMException('Denied', 'NotAllowedError');
    getUserMediaSpy.mockRejectedValueOnce(deniedErr);
    const mounted = mountRecorder();

    await act(async () => {
      await mounted.api.startRecording();
    });
    expect(mounted.api.status).toBe('error');
    expect(mounted.api.permission).toBe('denied');
    expect(mounted.api.errorMessage).toContain('permission was denied');

    const notFoundErr = new DOMException('No mic', 'NotFoundError');
    getUserMediaSpy.mockRejectedValueOnce(notFoundErr);
    await act(async () => {
      await mounted.api.startRecording();
    });
    expect(mounted.api.status).toBe('error');
    expect(mounted.api.errorMessage).toContain('No microphone was detected');
    mounted.unmount();

    // Missing getUserMedia marks permission unsupported without throwing
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {},
    });
    const unsupportedMounted = mountRecorder();
    expect(unsupportedMounted.api.permission).toBe('unsupported');
    await act(async () => {
      await unsupportedMounted.api.startRecording();
    });
    expect(unsupportedMounted.api.status).toBe('error');
    expect(unsupportedMounted.api.errorMessage).toContain('not supported');
    unsupportedMounted.unmount();
  });

  it('handles pause, resume, stop, empty rejection, and URL cleanup on reset', async () => {
    const stream = new MockMediaStream();
    getUserMediaSpy.mockResolvedValue(stream);
    const mounted = mountRecorder();

    await act(async () => {
      await mounted.api.startRecording();
    });
    const recorder = MockMediaRecorder.instances[0];
    expect(mounted.api.status).toBe('recording');

    act(() => {
      mounted.api.pauseRecording();
    });
    expect(recorder.pause).toHaveBeenCalledTimes(1);
    expect(mounted.api.status).toBe('paused');

    act(() => {
      mounted.api.resumeRecording();
    });
    expect(recorder.resume).toHaveBeenCalledTimes(1);
    expect(mounted.api.status).toBe('recording');

    const payload = new Blob([new Uint8Array(512)], { type: 'audio/webm' });
    act(() => {
      recorder.ondataavailable?.({ data: payload });
      mounted.api.stopRecording();
    });

    expect(stream.tracks[0].stop).toHaveBeenCalledTimes(1);
    expect(MockAudioContext.instances[0].close).toHaveBeenCalledTimes(1);
    expect(mounted.api.status).toBe('recorded');
    expect(mounted.api.audioUrl).toBe('blob:mock-audio-url');
    expect(mounted.api.fileName).toMatch(/\.webm$/);

    act(() => {
      mounted.api.resetRecording();
    });
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-audio-url');
    expect(mounted.api.audioBlob).toBeNull();
    expect(mounted.api.status).toBe('idle');

    // Empty (<256 B) recording must be rejected
    const tinyStream = new MockMediaStream();
    getUserMediaSpy.mockResolvedValueOnce(tinyStream);
    await act(async () => {
      await mounted.api.startRecording();
    });
    const tinyRecorder = MockMediaRecorder.instances[1];
    act(() => {
      tinyRecorder.ondataavailable?.({ data: new Blob([new Uint8Array(10)], { type: 'audio/webm' }) });
      mounted.api.stopRecording();
    });
    expect(mounted.api.status).toBe('error');
    expect(mounted.api.errorMessage).toContain('empty');
    expect(tinyStream.tracks[0].stop).toHaveBeenCalledTimes(1);

    mounted.unmount();
  });

  it('stops active MediaRecorder, tracks, and AudioContext on unmount', async () => {
    const stream = new MockMediaStream();
    getUserMediaSpy.mockResolvedValue(stream);
    const mounted = mountRecorder();

    await act(async () => {
      await mounted.api.startRecording();
    });
    const recorder = MockMediaRecorder.instances[0];
    expect(recorder.state).toBe('recording');

    mounted.unmount();
    expect(recorder.stop).toHaveBeenCalledTimes(1);
    expect(stream.tracks[0].stop).toHaveBeenCalledTimes(1);
    expect(MockAudioContext.instances[0].close).toHaveBeenCalledTimes(1);
  });

  it('validates uploaded audio files strictly (size and MIME/extension)', () => {
    const mounted = mountRecorder();

    const tooSmall = new File([new Uint8Array(32)], 'tiny.webm', { type: 'audio/webm' });
    act(() => mounted.api.loadUploadedAudio(tooSmall));
    expect(mounted.api.status).toBe('error');
    expect(mounted.api.errorMessage).toContain('too small');

    const tooLarge = new File([new Uint8Array(20 * 1024 * 1024 + 1)], 'huge.wav', {
      type: 'audio/wav',
    });
    act(() => mounted.api.loadUploadedAudio(tooLarge));
    expect(mounted.api.status).toBe('error');
    expect(mounted.api.errorMessage).toContain('20 MB');

    const badMime = new File([new Uint8Array(512)], 'script.html', { type: 'text/html' });
    act(() => mounted.api.loadUploadedAudio(badMime));
    expect(mounted.api.status).toBe('error');
    expect(mounted.api.errorMessage).toContain('Unsupported file format');

    const validAudio = new File([new Uint8Array(1024)], 'recipe.m4a', { type: 'audio/mp4' });
    act(() => mounted.api.loadUploadedAudio(validAudio));
    expect(mounted.api.status).toBe('recorded');
    expect(mounted.api.fileName).toBe('recipe.m4a');

    mounted.unmount();
  });
});
