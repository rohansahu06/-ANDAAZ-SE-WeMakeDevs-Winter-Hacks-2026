import {
  AlertCircle,
  ArrowRight,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { CulinaryImage } from '../components/CulinaryImage';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { FileText } from 'lucide-react';
import { analyzeTranscriptUncertainties } from '../domain/transcriptAnalyzer';
import { extractRecipeFromTranscript, transcribeAudioRecording } from '../services/voiceApi';
import type { RecipeLanguage, StructuredRecipe, TranscriptionResult } from '../types/recipe';

import type { User } from 'firebase/auth';

interface RecordStudioPageProps {
  defaultLanguage: RecipeLanguage;
  katoriMl: number;
  defaultServings: number;
  reducedMotion?: boolean;
  user?: User | null;
  onSignIn?: () => Promise<void>;
  onTranscribed: (params: {
    transcription: TranscriptionResult;
    audioUrl: string | null;
  }) => void;
  onRecipeExtractedDirect: (params: {
    recipe: StructuredRecipe;
    transcription: TranscriptionResult;
  }) => void;
}

const LANGUAGE_OPTIONS: Array<{ value: RecipeLanguage; label: string }> = [
  { value: 'hinglish', label: 'Hinglish (Hindi + English)' },
  { value: 'hi', label: 'Hindi' },
  { value: 'en', label: 'English' },
  { value: 'auto', label: 'Auto-detect' },
];

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface WaveformMeterProps {
  reducedMotion: boolean;
  status: string;
  audioLevel: number;
  waveformBars: number[];
}

const WaveformMeter = memo(function WaveformMeter({
  reducedMotion,
  status,
  audioLevel,
  waveformBars,
}: WaveformMeterProps) {
  return (
    <div
      role="img"
      aria-label="Live microphone input waveform"
      className="h-24 bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg px-4 flex items-center justify-between gap-1"
    >
      {reducedMotion ? (
        <div className="w-full flex items-center justify-between gap-4 text-xs text-[#5C4D43]">
          <span>
            {status === 'recording'
              ? 'Microphone active (reduced-motion meter)'
              : 'Reduced-motion audio indicator'}
          </span>
          <div aria-hidden="true" className="w-40 h-3 rounded-full bg-[#E6DFD5] overflow-hidden">
            <div
              className="h-full bg-[#B55233]"
              style={{ width: `${Math.round(Math.max(8, audioLevel * 100))}%` }}
            />
          </div>
        </div>
      ) : (
        waveformBars.map((level, idx) => (
          <div
            key={idx}
            aria-hidden="true"
            className="flex-1 rounded-sm transition-[height] duration-75"
            style={{
              height: `${Math.round(Math.max(10, level * 80))}%`,
              backgroundColor:
                status === 'recording'
                  ? level > 0.45
                    ? '#B55233'
                    : '#735743'
                  : '#D4C7B8',
            }}
          />
        ))
      )}
    </div>
  );
});

const StudioTipsAside = memo(function StudioTipsAside() {
  return (
    <aside className="lg:col-span-5 space-y-6">
      <div className="bg-white border border-[#E6DFD5] rounded-xl overflow-hidden">
        <div className="aspect-[4/3] bg-[#EFE9DF]">
          <CulinaryImage
            imageKey="uploaded_devanagari_masala"
            sizes="(max-width: 1024px) 92vw, 440px"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="px-6 py-2.5 bg-[#FAF8F4] border-y border-[#E6DFD5] text-[11px] text-[#735743]">
          Uploaded Archive Photo · Devanagari spice weights (&ldquo;Kachcha Masala&rdquo;)
        </div>
        <div className="p-6 space-y-3">
          <h2 className="font-display text-lg font-semibold text-[#231C18]">
            Tips for voice notes &amp; family notebooks
          </h2>
          <ul className="space-y-2 text-sm text-[#5C4D43] list-disc pl-5">
            <li>Hold the phone 20–30 cm from the speaker, away from running water or exhaust fans.</li>
            <li>Say household amounts naturally: <em>&ldquo;do katori&rdquo;</em>, <em>&ldquo;aadha chammach&rdquo;</em>, or <em>&ldquo;250 gram&rdquo;</em>.</li>
            <li>Use Pause whenever stirring or tempering spices, then Resume to finish the recipe.</li>
            <li>Reading from handwritten Devanagari or English family diaries? Speak aloud or paste lines into the written converter.</li>
          </ul>
        </div>
      </div>
    </aside>
  );
});

export function RecordStudioPage({
  defaultLanguage,
  katoriMl,
  defaultServings,
  reducedMotion = false,
  user,
  onSignIn,
  onTranscribed,
  onRecipeExtractedDirect,
}: RecordStudioPageProps) {
  const recorder = useVoiceRecorder();
  const [language, setLanguage] = useState<RecipeLanguage>(defaultLanguage);
  const [submitting, setSubmitting] = useState(false);
  const [processingStage, setProcessingStage] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showTextOption, setShowTextOption] = useState(false);
  const [writtenText, setWrittenText] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [prevDefaultLanguage, setPrevDefaultLanguage] = useState<RecipeLanguage>(defaultLanguage);
  if (defaultLanguage !== prevDefaultLanguage) {
    setPrevDefaultLanguage(defaultLanguage);
    setLanguage(defaultLanguage);
  }

  // Warn before closing tab if an unsubmitted recording or active recording exists
  useEffect(() => {
    const hasUnsavedAudio =
      recorder.status === 'recording' ||
      recorder.status === 'paused' ||
      (recorder.status === 'recorded' && recorder.audioBlob !== null);

    if (!hasUnsavedAudio) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [recorder.status, recorder.audioBlob]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleUploadChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSubmitError(null);
      recorder.loadUploadedAudio(file);
    }
    e.target.value = '';
  };

  const handleSubmitAudio = async () => {
    if (submitting || !recorder.audioBlob) return;

    setSubmitting(true);
    setSubmitError(null);
    setProcessingStage('Validating and uploading audio to speech engine...');

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const transcription = await transcribeAudioRecording({
        blob: recorder.audioBlob,
        fileName: recorder.fileName,
        language,
        durationSeconds: recorder.durationSeconds,
        signal: controller.signal,
      });

      onTranscribed({
        transcription,
        audioUrl: recorder.audioUrl,
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Audio transcription failed. You can retry without losing your recording.'
      );
    } finally {
      setSubmitting(false);
      setProcessingStage('');
    }
  };

  const handleTextExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = writtenText.trim();
    if (trimmed.length < 5) {
      setSubmitError('Please enter or paste at least a short cooking instruction.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setProcessingStage('Extracting ingredients and evaluating household measurements...');

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const analysis = analyzeTranscriptUncertainties(trimmed);
      const recipe = await extractRecipeFromTranscript({
        transcript: trimmed,
        originalTranscript: trimmed,
        language,
        katoriMl,
        defaultServings,
        signal: controller.signal,
      });

      onRecipeExtractedDirect({
        recipe,
        transcription: {
          originalTranscript: trimmed,
          detectedLanguage: language,
          confidence: analysis.warnings.length > 0 ? 'medium' : 'high',
          uncertainTokens: analysis.uncertainTokens,
          warnings: analysis.warnings,
          durationSeconds: 0,
          provider: 'written-input',
        },
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to extract structured recipe from text.'
      );
    } finally {
      setSubmitting(false);
      setProcessingStage('');
    }
  };

  const statusAnnouncement =
    recorder.status === 'recording'
      ? recorder.durationSeconds > 0 && recorder.durationSeconds % 60 === 0
        ? `Recording in progress, ${Math.floor(recorder.durationSeconds / 60)} minute${recorder.durationSeconds === 60 ? '' : 's'} elapsed.`
        : 'Recording started.'
      : recorder.status === 'paused'
        ? `Recording paused at ${formatDuration(recorder.durationSeconds)}.`
        : recorder.status === 'recorded'
          ? 'Recording ready for playback and transcription.'
          : recorder.status === 'requesting_permission'
            ? 'Requesting microphone permission.'
            : '';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div aria-live="polite" className="sr-only">
        {statusAnnouncement || processingStage}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Studio Panel */}
        <section className="lg:col-span-7 bg-white border border-[#E6DFD5] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#735743]">Voice Recording Studio</p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#231C18]">
              Record a spoken family recipe
            </h1>
            <p className="text-sm text-[#5C4D43] leading-relaxed">
              Speak naturally as you would in the kitchen—mention ingredients, katori or mutthi
              measures, flame cues, and order of steps.
            </p>
          </div>

          {/* Language Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E6DFD5]">
            <label htmlFor="studio-language" className="text-sm font-medium text-[#231C18]">
              Spoken language
            </label>
            <select
              id="studio-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as RecipeLanguage)}
              disabled={recorder.status === 'recording' || submitting}
              className="h-11 px-3 rounded-lg border border-[#D4C7B8] bg-white text-sm text-[#231C18]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Permission Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C4D43] bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg px-4 py-3">
            <span>
              Microphone permission:{' '}
              <strong className="text-[#231C18] capitalize">{recorder.permission}</strong>
            </span>
            <span className="tabular-nums">
              Elapsed: <strong className="text-[#231C18] font-mono">{formatDuration(recorder.durationSeconds)}</strong>
            </span>
          </div>

          {/* Live Audio Waveform Meter */}
          <WaveformMeter
            reducedMotion={reducedMotion}
            status={recorder.status}
            audioLevel={recorder.audioLevel}
            waveformBars={recorder.waveformBars}
          />

          {/* Primary Microphone Controls */}
          <div className="flex flex-wrap items-center gap-3">
            {(recorder.status === 'idle' || recorder.status === 'error') && (
              <button
                type="button"
                onClick={() => void recorder.startRecording()}
                disabled={submitting || recorder.permission === 'unsupported'}
                className="inline-flex items-center justify-center gap-2.5 min-h-[52px] px-7 py-3 text-sm font-semibold bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Mic className="w-5 h-5" aria-hidden="true" />
                <span>Start Recording</span>
              </button>
            )}

            {recorder.status === 'requesting_permission' && (
              <button
                type="button"
                disabled
                className="inline-flex items-center justify-center gap-2.5 min-h-[52px] px-7 py-3 text-sm font-semibold bg-[#B55233]/70 text-white rounded-lg"
              >
                <Mic className="w-5 h-5" aria-hidden="true" />
                <span>Requesting Microphone...</span>
              </button>
            )}

            {recorder.status === 'recording' && (
              <>
                <button
                  type="button"
                  onClick={recorder.pauseRecording}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 text-sm font-medium bg-white border border-[#D4C7B8] text-[#231C18] rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
                >
                  <Pause className="w-4 h-4" aria-hidden="true" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  onClick={recorder.stopRecording}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 text-sm font-semibold bg-[#231C18] text-white rounded-lg hover:bg-[#3A2F28] cursor-pointer"
                >
                  <Square className="w-4 h-4" aria-hidden="true" />
                  <span>Stop Recording</span>
                </button>
              </>
            )}

            {recorder.status === 'paused' && (
              <>
                <button
                  type="button"
                  onClick={recorder.resumeRecording}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 text-sm font-medium bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] cursor-pointer"
                >
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={recorder.stopRecording}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 text-sm font-semibold bg-[#231C18] text-white rounded-lg hover:bg-[#3A2F28] cursor-pointer"
                >
                  <Square className="w-4 h-4" aria-hidden="true" />
                  <span>Stop Recording</span>
                </button>
              </>
            )}

            {recorder.status === 'recorded' && (
              <>
                <button
                  type="button"
                  onClick={() => void recorder.startRecording()}
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium bg-white border border-[#D4C7B8] text-[#231C18] rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Re-record</span>
                </button>
                <button
                  type="button"
                  onClick={recorder.resetRecording}
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium bg-white border border-[#D4C7B8] text-[#8C2F2B] rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>Delete Recording</span>
                </button>
              </>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              tabIndex={-1}
              onChange={handleUploadChange}
              className="sr-only"
              aria-label="Upload pre-recorded cooking audio file"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={recorder.status === 'recording' || submitting}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium bg-white border border-[#D4C7B8] text-[#5C4D43] rounded-lg hover:text-[#231C18] hover:bg-[#FAF8F4] disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload Audio</span>
            </button>
          </div>

          {/* Recorded Playback & Submit */}
          {recorder.status === 'recorded' && recorder.audioUrl && (
            <div className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[#231C18]">
                  Ready: <span className="font-mono text-xs text-[#5C4D43]">{recorder.fileName}</span>
                </p>
                {recorder.audioBlob && (
                  <span className="text-xs text-[#5C4D43] tabular-nums">
                    {(recorder.audioBlob.size / 1024).toFixed(1)} KB
                  </span>
                )}
              </div>

              <audio
                controls
                src={recorder.audioUrl}
                className="w-full"
                aria-label="Recorded cooking instruction playback"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-[#5C4D43]">
                  Next step: Transcribe speech verbatim so you can verify ingredients before recipe generation.
                </p>
                <button
                  type="button"
                  onClick={() => void handleSubmitAudio()}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>{submitting ? 'Transcribing...' : 'Transcribe Recording'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Processing Feedback */}
          {submitting && processingStage && (
            <div role="status" className="text-sm text-[#231C18] bg-[#F5EFE6] border border-[#D4C7B8] rounded-lg px-4 py-3">
              {processingStage}
            </div>
          )}

          {/* Error Display with Recovery */}
          {(recorder.errorMessage || submitError) && (
            <div
              id="studio-submit-error"
              role="alert"
              className="flex items-start gap-3 bg-[#FDF4F3] border border-[#E6B8B5] rounded-lg p-4 text-sm text-[#8C2F2B]"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-medium">{submitError || recorder.errorMessage}</p>
                {submitError && !user && onSignIn && (
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="mr-3 text-xs font-semibold text-[#B55233] underline hover:no-underline cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                )}
                {submitError && recorder.audioBlob && (
                  <button
                    type="button"
                    onClick={() => void handleSubmitAudio()}
                    className="text-xs font-semibold underline hover:no-underline cursor-pointer"
                  >
                    Retry transcription with saved audio
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Accessible Written / Paste Recipe Option */}
          <div className="pt-4 border-t border-[#E6DFD5]">
            <button
              type="button"
              onClick={() => setShowTextOption((prev) => !prev)}
              aria-expanded={showTextOption}
              className="inline-flex items-center gap-2 text-xs font-medium text-[#5C4D43] hover:text-[#231C18] underline cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {showTextOption
                  ? 'Hide written recipe option'
                  : 'Prefer to type or paste instructions? Enter written Hindi, English, or Hinglish text'}
              </span>
            </button>

            {showTextOption && (
              <form onSubmit={(e) => void handleTextExtract(e)} className="mt-4 space-y-3 bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg p-4">
                <div>
                  <label htmlFor="written-recipe-input" className="block text-xs font-semibold text-[#231C18]">
                    Type or paste your cooking instructions
                  </label>
                  <p className="text-xs text-[#5C4D43] mt-0.5">
                    Useful when you cannot speak aloud or want to convert written family notes or WhatsApp messages.
                  </p>
                </div>
                <textarea
                  id="written-recipe-input"
                  rows={4}
                  value={writtenText}
                  onChange={(e) => {
                    setWrittenText(e.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  disabled={submitting}
                  aria-invalid={Boolean(submitError && showTextOption)}
                  aria-describedby={submitError && showTextOption ? 'studio-submit-error' : undefined}
                  placeholder="Example: Do mutthi chawal lena, ek chammach tel dalna, thoda sa namak aur zaroorat ke hisaab se paani dalna. Phir medium flame par achhe se paka lena."
                  className="w-full p-3 rounded-lg border border-[#D4C7B8] text-sm text-[#231C18] bg-white"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      setWrittenText(
                        'Do mutthi chawal lena, ek chammach tel dalna, aadha chammach jeera dalna, thoda sa namak aur zaroorat ke hisaab se paani dalna. Phir medium flame par dhak kar achhe se paka lena.'
                      )
                    }
                    className="min-h-[44px] px-2 text-xs font-medium text-[#5C4D43] hover:text-[#231C18] underline cursor-pointer"
                  >
                    Insert sample Hinglish recipe
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold bg-[#231C18] text-white rounded-lg hover:bg-[#3A2F28] disabled:opacity-60 cursor-pointer"
                  >
                    <span>{submitting ? 'Converting...' : 'Convert Text to Structured Recipe'}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        {/* Right Side: Context & Tips */}
        <StudioTipsAside />
      </div>
    </div>
  );
}
