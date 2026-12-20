import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Edit3,
  Minus,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ProvenanceLabel } from '../components/ProvenanceBadge';
import { RecipePhotoCard } from '../components/RecipePhotoCard';
import {
  formatCulinaryQuantity,
  formatMetricEstimate,
  scaleIngredientsDeterministically,
} from '../domain/measurements';
import { parseFriendlyErrorMessage } from '../lib/errorMessage';
import type { StructuredRecipe, UnitSystem } from '../types/recipe';

interface RecipeDetailPageProps {
  recipe: StructuredRecipe;
  generatedImageDataUrl?: string | null;
  defaultUnitSystem: UnitSystem;
  onBackToLibrary: () => void;
  onEditRecipe: (recipe: StructuredRecipe) => void;
  onDeleteRecipe: (recipeId: string) => Promise<void>;
}

export function RecipeDetailPage({
  recipe,
  generatedImageDataUrl,
  defaultUnitSystem,
  onBackToLibrary,
  onEditRecipe,
  onDeleteRecipe,
}: RecipeDetailPageProps) {
  const [targetServings, setTargetServings] = useState<number>(recipe.servings || 4);
  const [unitSystem, setUnitSystem] = useState<UnitSystem>(defaultUnitSystem);
  const [checkedIngredients, setCheckedIngredients] = useState<Record<string, boolean>>({});
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const recipeSyncKey = `${recipe.id}:${recipe.servings}`;
  const [prevRecipeSyncKey, setPrevRecipeSyncKey] = useState(recipeSyncKey);
  if (recipeSyncKey !== prevRecipeSyncKey) {
    setPrevRecipeSyncKey(recipeSyncKey);
    setTargetServings(recipe.servings || 4);
  }

  const scaled = useMemo(
    () => scaleIngredientsDeterministically(recipe.ingredients, recipe.servings || 4, targetServings),
    [recipe.ingredients, recipe.servings, targetServings]
  );

  const completedCount = Object.values(completedSteps).filter(Boolean).length;

  const toggleIngredient = (id: string) => {
    setCheckedIngredients((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleStep = (stepNum: number) => {
    setCompletedSteps((prev) => ({ ...prev, [stepNum]: !prev[stepNum] }));
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteRecipe(recipe.id);
    } catch (err) {
      setDeleteError(parseFriendlyErrorMessage(err, 'Unable to delete recipe.'));
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Top Bar Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToLibrary}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white border border-[#D4C7B8] text-[#231C18] rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Library</span>
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onEditRecipe(recipe)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white border border-[#D4C7B8] text-[#231C18] rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
          >
            <Edit3 className="w-4 h-4" aria-hidden="true" />
            <span>Edit Recipe</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white border border-[#E6B8B5] text-[#8C2F2B] rounded-lg hover:bg-[#FDF4F3] cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Hero Recipe Header */}
      <section className="bg-white border border-[#E6DFD5] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 min-h-[260px]">
          <RecipePhotoCard
            title={recipe.title}
            fallbackImageKey={recipe.imageKey}
            generatedDataUrl={generatedImageDataUrl}
            imageMetadata={recipe.imageMetadata}
          />
        </div>
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-5">
          <div>
            <p className="text-xs font-medium text-[#735743] mb-1">
              {recipe.cuisine} · Spoken in {recipe.language}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#231C18]">
              {recipe.title}
            </h1>
            {recipe.description && (
              <p className="text-sm text-[#5C4D43] leading-relaxed mt-2">
                {recipe.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm text-[#5C4D43] tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#735743]" aria-hidden="true" />
              Prep {recipe.prepTimeMinutes}m · Cook {recipe.cookTimeMinutes}m
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#735743]" aria-hidden="true" />
              Original: {recipe.servings} servings
            </span>
          </div>

          {/* Deterministic Serving Adjuster */}
          <div className="pt-3 border-t border-[#E6DFD5] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-[#231C18]">Scale servings:</span>
              <div className="inline-flex items-center border border-[#D4C7B8] rounded-lg bg-[#FAF8F4]">
                <button
                  type="button"
                  onClick={() => setTargetServings((s) => Math.max(1, s - 1))}
                  aria-label="Decrease servings"
                  className="w-10 h-10 inline-flex items-center justify-center text-[#231C18] hover:bg-[#EFE9DF] rounded-l-lg cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span
                  aria-live="polite"
                  aria-label={`${targetServings} servings`}
                  className="px-4 text-sm font-semibold text-[#231C18] tabular-nums"
                >
                  {targetServings}
                </span>
                <button
                  type="button"
                  onClick={() => setTargetServings((s) => Math.min(24, s + 1))}
                  aria-label="Increase servings"
                  className="w-10 h-10 inline-flex items-center justify-center text-[#231C18] hover:bg-[#EFE9DF] rounded-r-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              {targetServings !== recipe.servings && (
                <button
                  type="button"
                  onClick={() => setTargetServings(recipe.servings)}
                  className="min-h-[36px] px-2 text-xs font-medium text-[#9C4429] hover:underline cursor-pointer"
                >
                  Reset ({recipe.servings})
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Measurement unit display mode"
              className="flex items-center gap-1 p-1 bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg"
            >
              {(['both', 'metric', 'household'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={unitSystem === mode}
                  onClick={() => setUnitSystem(mode)}
                  className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                    unitSystem === mode
                      ? 'bg-white text-[#231C18] shadow-xs'
                      : 'text-[#5C4D43] hover:text-[#231C18]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {scaled.scalingAdvisory && (
            <div
              role="note"
              className="bg-[#FDF8EE] border border-[#E5CF9F] rounded-lg p-3 text-xs text-[#6E4911] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{scaled.scalingAdvisory}</span>
            </div>
          )}
        </div>
      </section>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Ingredient Checklist */}
        <section className="lg:col-span-5 bg-white border border-[#E6DFD5] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#231C18]">
            Ingredients ({scaled.ingredients.length})
          </h2>

          <ul className="divide-y divide-[#E6DFD5]">
            {scaled.ingredients.map((item) => {
              const checked = Boolean(checkedIngredients[item.id]);
              return (
                <li key={item.id} className="py-3.5 first:pt-1 last:pb-1">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleIngredient(item.id)}
                      className="mt-1 w-4 h-4 accent-[#2D6A4F] rounded"
                    />
                    <div className="flex-1 space-y-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            checked ? 'line-through text-[#735743]' : 'text-[#231C18]'
                          }`}
                        >
                          {item.name}
                        </span>
                        <span className="text-sm font-semibold text-[#231C18] tabular-nums">
                          {item.quantity === null
                            ? 'To taste / Unknown'
                            : unitSystem === 'metric' && formatMetricEstimate(item, 'plain')
                              ? formatMetricEstimate(item, 'plain')
                              : `${formatCulinaryQuantity(item.quantity)} ${item.unit}`}
                        </span>
                      </div>

                      {unitSystem === 'both' && formatMetricEstimate(item, 'equivalent') && (
                        <p className="text-xs text-[#5C4D43] tabular-nums">
                          {formatMetricEstimate(item, 'equivalent')}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[#5C4D43]">
                          Spoken: &ldquo;{item.originalExpression}&rdquo;
                        </span>
                        <ProvenanceLabel provenance={item.provenance} />
                      </div>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Cooking Sequence & Transcript Audit */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-[#E6DFD5] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-[#231C18]">
                Cooking Steps
              </h2>
              <span aria-live="polite" className="text-xs font-medium text-[#5C4D43] tabular-nums">
                {completedCount} / {recipe.steps.length} completed
              </span>
            </div>

            <ol className="space-y-3">
              {recipe.steps.map((step) => {
                const done = Boolean(completedSteps[step.stepNumber]);
                return (
                  <li key={step.stepNumber}>
                    <button
                      type="button"
                      onClick={() => toggleStep(step.stepNumber)}
                      aria-pressed={done}
                      className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3.5 cursor-pointer ${
                        done
                          ? 'bg-[#EEF6F1] border-[#B5D6C3]'
                          : 'bg-[#FAF8F4] border-[#E6DFD5] hover:bg-white'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums ${
                          done
                            ? 'bg-[#2D6A4F] text-white'
                            : 'bg-white border border-[#D4C7B8] text-[#231C18]'
                        }`}
                      >
                        {done ? <Check className="w-4 h-4" /> : step.stepNumber}
                      </span>
                      <div className="space-y-1">
                        <p
                          className={`text-sm leading-relaxed ${
                            done ? 'text-[#2D6A4F] line-through' : 'text-[#231C18]'
                          }`}
                        >
                          {step.instruction}
                        </p>
                        <p className="text-xs text-[#5C4D43]">
                          {step.heatLevel !== 'unspecified'
                            ? `Heat: ${step.heatLevel}`
                            : 'Heat: as spoken'}
                          {step.durationMinutes !== null ? ` · ~${step.durationMinutes} min` : ''}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Original vs Reviewed Transcript */}
          <section className="bg-white border border-[#E6DFD5] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#231C18]">
              Preserved Spoken Words
            </h2>
            {!recipe.originalTranscript.trim() && !recipe.correctedTranscript.trim() ? (
              <p className="text-xs text-[#5C4D43] bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg p-4 leading-relaxed">
                Transcript text was not saved for this recipe because transcript storage was turned
                off in Settings &amp; Privacy. Your structured ingredients, provenance states, and
                cooking steps remain intact.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg p-4 space-y-1.5">
                  <p className="text-xs font-medium text-[#735743]">Original Recording Transcript</p>
                  <p className="text-xs text-[#5C4D43] leading-relaxed whitespace-pre-wrap">
                    {recipe.originalTranscript.trim() || 'Original transcript not stored.'}
                  </p>
                </div>
                <div className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg p-4 space-y-1.5">
                  <p className="text-xs font-medium text-[#735743]">User-Verified Transcript</p>
                  <p className="text-xs text-[#231C18] leading-relaxed whitespace-pre-wrap">
                    {recipe.correctedTranscript.trim() || 'Verified transcript not stored.'}
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={confirmDelete}
        titleId="delete-recipe-title"
        title={`Delete "${recipe.title}"?`}
        description="This permanently removes the saved recipe, measurements, and transcript from your Firestore library. This cannot be undone."
        confirmLabel="Delete Recipe"
        confirmingLabel="Deleting..."
        busy={deleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setConfirmDelete(false);
          setDeleteError(null);
        }}
      />
    </div>
  );
}
