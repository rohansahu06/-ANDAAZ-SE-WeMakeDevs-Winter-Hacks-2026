import { AlertTriangle, ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CulinaryImage } from '../components/CulinaryImage';
import { analyzeTranscriptUncertainties } from '../domain/transcriptAnalyzer';
import { extractRecipeFromTranscript } from '../services/voiceApi';
import type {
  RecipeLanguage,
  StructuredRecipe,
  TranscriptionResult,
} from '../types/recipe';

import type { User } from 'firebase/auth';

interface TranscriptReviewPageProps {
  transcription: TranscriptionResult;
  audioUrl: string | null;
  katoriMl: number;
  defaultServings: number;
  existingRecipe?: StructuredRecipe | null;
  user?: User | null;
  onSignIn?: () => Promise<void>;
  onBackToRecord: () => void;
  onRecipeGenerated: (recipe: StructuredRecipe) => void;
}

export function TranscriptReviewPage({
  transcription,
  audioUrl,
  katoriMl,
  defaultServings,
  existingRecipe,
  user,
  onSignIn,
  onBackToRecord,
  onRecipeGenerated,
}: TranscriptReviewPageProps) {
  const [correctedText, setCorrectedText] = useState(
    existingRecipe?.correctedTranscript || transcription.originalTranscript
  );
  const [language, setLanguage] = useState<RecipeLanguage>(transcription.detectedLanguage);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const liveAnalysis = useMemo(
    () => analyzeTranscriptUncertainties(correctedText),
    [correctedText]
  );

  const hasCorrections =
    correctedText.trim() !== transcription.originalTranscript.trim();

  const handleGenerate = async () => {
    if (generating) return;
    const trimmed = correctedText.trim();
    if (trimmed.length < 5) {
      setError('Transcript is too short to extract a recipe. Please add spoken details.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setGenerating(true);
    setError(null);

    try {
      const recipe = await extractRecipeFromTranscript({
        transcript: trimmed,
        originalTranscript: transcription.originalTranscript,
        language,
        katoriMl,
        defaultServings,
        existingIngredients: existingRecipe?.ingredients,
        signal: controller.signal,
      });
      onRecipeGenerated(recipe);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to extract structured recipe. Please retry.'
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#735743]">Step 2 · Transcription Review</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#231C18]">
            Verify what ANDAAZ SE heard
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackToRecord}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium bg-white border border-[#D4C7B8] text-[#231C18] rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Studio</span>
        </button>
      </div>

      {/* Audio Replay */}
      {audioUrl && (
        <div className="bg-white border border-[#E6DFD5] rounded-xl p-5 space-y-2">
          <p className="text-xs font-medium text-[#5C4D43]">
            Original Recording Playback · Language: {language} · Provider: {transcription.provider}
          </p>
          <audio controls src={audioUrl} className="w-full" aria-label="Replay recorded audio" />
        </div>
      )}

      {/* Warnings */}
      {transcription.warnings.length > 0 && (
        <div
          role="status"
          className="bg-[#FDF8EE] border border-[#E5CF9F] rounded-xl p-4 flex items-start gap-3 text-sm text-[#6E4911]"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            {transcription.warnings.map((warn, i) => (
              <p key={i}>{warn}</p>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Editable Corrected Transcript */}
        <section className="lg:col-span-7 bg-white border border-[#E6DFD5] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="corrected-transcript" className="text-sm font-semibold text-[#231C18]">
              Reviewed Transcript {hasCorrections ? '(Edited by you)' : '(Matches original)'}
            </label>
            <div className="flex items-center gap-3">
              <select
                aria-label="Transcript language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as RecipeLanguage)}
                className="h-9 px-2.5 rounded-lg border border-[#D4C7B8] text-xs bg-white text-[#231C18]"
              >
                <option value="hinglish">Hinglish</option>
                <option value="hi">Hindi</option>
                <option value="en">English</option>
                <option value="auto">Auto</option>
              </select>
              {hasCorrections && (
                <button
                  type="button"
                  onClick={() => setCorrectedText(transcription.originalTranscript)}
                  className="inline-flex items-center gap-1 min-h-[36px] px-2 text-xs font-medium text-[#5C4D43] hover:text-[#231C18] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          <textarea
            id="corrected-transcript"
            rows={7}
            value={correctedText}
            onChange={(e) => {
              setCorrectedText(e.target.value);
              if (error) setError(null);
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'transcript-error' : undefined}
            className="w-full p-3.5 rounded-lg border border-[#D4C7B8] bg-white text-sm text-[#231C18] leading-relaxed"
          />

          <p className="text-xs text-[#5C4D43]">
            Correct any misheard spice names, replace <code>[inaudible]</code> markers, or add
            clarifications before generating the recipe. The original transcript below is always preserved.
          </p>

          {error && (
            <div id="transcript-error" role="alert" className="text-sm text-[#8C2F2B] font-medium space-y-1">
              <p>{error}</p>
              {!user && onSignIn && (
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="text-xs font-semibold text-[#B55233] underline hover:no-underline cursor-pointer"
                >
                  Sign in with Google
                </button>
              )}
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={generating}
              className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 text-sm font-semibold bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] disabled:opacity-60 cursor-pointer"
            >
              <span>{generating ? 'Extracting Structured Recipe...' : 'Generate Structured Recipe'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Preserved Original & Detected Uncertainties */}
        <aside className="lg:col-span-5 space-y-6">
          <div className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-xl p-5 space-y-2">
            <p className="text-xs font-medium text-[#735743]">
              Preserved Original Transcript (Read-Only)
            </p>
            <p className="text-sm text-[#5C4D43] leading-relaxed whitespace-pre-wrap">
              {transcription.originalTranscript}
            </p>
          </div>

          <div className="bg-white border border-[#E6DFD5] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#231C18]">
              Flagged Expressions &amp; Uncertain Terms ({liveAnalysis.uncertainTokens.length})
            </h2>
            {liveAnalysis.uncertainTokens.length === 0 ? (
              <p className="text-xs text-[#5C4D43]">
                No ambiguous terms or inaudible markers detected in the current text.
              </p>
            ) : (
              <ul className="divide-y divide-[#E6DFD5]">
                {liveAnalysis.uncertainTokens.map((token, idx) => (
                  <li key={`${token.text}-${idx}`} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-xs font-semibold text-[#231C18]">
                      &ldquo;{token.text}&rdquo;{' '}
                      <span className="font-normal text-[#735743]">· {token.category}</span>
                    </p>
                    <p className="text-xs text-[#5C4D43] mt-0.5">{token.reason}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white border border-[#E6DFD5] rounded-xl overflow-hidden flex items-stretch">
            <div className="w-28 shrink-0 bg-[#EFE9DF]">
              <CulinaryImage
                imageKey="uploaded_cookbook_mutton_notes"
                sizes="112px"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-4 space-y-1">
              <p className="text-xs font-semibold text-[#231C18]">
                Why original phrasing stays intact
              </p>
              <p className="text-xs text-[#5C4D43] leading-relaxed">
                Notes like &ldquo;shallow fry till oil separates&rdquo; carry crucial cooking cues that
                sit alongside structured weights.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
