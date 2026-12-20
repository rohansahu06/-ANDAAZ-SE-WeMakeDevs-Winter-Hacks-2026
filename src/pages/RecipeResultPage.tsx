import type { User } from 'firebase/auth';
import { AlertCircle, ArrowLeft, CheckCircle2, Save } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ClarificationDialog } from '../components/ClarificationDialog';
import { CookingStepsSection } from '../components/recipe-result/CookingStepsSection';
import { IngredientsSection } from '../components/recipe-result/IngredientsSection';
import { RecipeDetailsSection } from '../components/recipe-result/RecipeDetailsSection';
import { applyUserMeasurementConfirmation } from '../domain/measurements';
import { computeRecipeVisualFingerprint } from '../domain/recipeImagePrompt';
import type { IngredientItem, StructuredRecipe } from '../types/recipe';

interface RecipeResultPageProps {
  recipe: StructuredRecipe;
  user: User | null;
  katoriMl: number;
  saving: boolean;
  saveError: string | null;
  savedNotice: string | null;
  generatingImage?: boolean;
  generatedImageDataUrl?: string | null;
  onRetryImage?: () => void;
  onConfirmDishNameForImage?: (confirmedName: string) => void;
  onUpdateRecipe: (updated: StructuredRecipe) => void;
  onSaveRecipe: (recipe: StructuredRecipe) => Promise<void>;
  onSignIn: () => Promise<void>;
  onBackToTranscript?: () => void;
  onOpenLibrary: () => void;
}

export function RecipeResultPage({
  recipe,
  user,
  katoriMl,
  saving,
  saveError,
  savedNotice,
  generatingImage = false,
  generatedImageDataUrl,
  onRetryImage,
  onConfirmDishNameForImage,
  onUpdateRecipe,
  onSaveRecipe,
  onSignIn,
  onBackToTranscript,
  onOpenLibrary,
}: RecipeResultPageProps) {
  const [clarifyingItem, setClarifyingItem] = useState<IngredientItem | null>(null);

  const currentFingerprint = useMemo(
    () =>
      computeRecipeVisualFingerprint({
        title: recipe.title,
        cuisine: recipe.cuisine,
        ingredients: recipe.ingredients,
        steps: recipe.steps,
        uncertainties: recipe.uncertainties,
      }),
    [recipe.title, recipe.cuisine, recipe.ingredients, recipe.steps, recipe.uncertainties]
  );

  const materiallyChanged = Boolean(
    recipe.imageMetadata?.fingerprint && recipe.imageMetadata.fingerprint !== currentFingerprint
  );

  const pendingClarifications = useMemo(
    () =>
      recipe.ingredients.filter(
        (ing) => ing.needsClarification || ing.provenance === 'unknown'
      ),
    [recipe.ingredients]
  );

  const handleConfirmIngredient = (update: {
    quantity: number | null;
    unit: string;
    keepUnknown?: boolean;
    katoriMl?: number;
    userNote?: string;
  }) => {
    if (!clarifyingItem) return;
    const nextIngredients = recipe.ingredients.map((item) =>
      item.id === clarifyingItem.id ? applyUserMeasurementConfirmation(item, update) : item
    );
    onUpdateRecipe({
      ...recipe,
      ingredients: nextIngredients,
    });
    setClarifyingItem(null);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {onBackToTranscript && (
            <button
              type="button"
              onClick={onBackToTranscript}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#D4C7B8] text-[#231C18] rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Review Transcript</span>
            </button>
          )}
          <p className="text-xs font-medium text-[#735743]">
            Structured Recipe · Measurement Verification
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!user ? (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 text-sm font-semibold bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] cursor-pointer"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Sign in with Google to Save</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSaveRecipe(recipe)}
              disabled={saving}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 text-sm font-semibold bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? 'Saving to Library...' : 'Save to Recipe Library'}</span>
            </button>
          )}
        </div>
      </div>

      {saveError && (
        <div
          role="alert"
          className="bg-[#FDF4F3] border border-[#E6B8B5] rounded-xl p-4 flex items-center gap-3 text-sm text-[#8C2F2B]"
        >
          <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{saveError}</span>
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          className="bg-[#EEF6F1] border border-[#B5D6C3] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[#2D6A4F]"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="font-medium">{savedNotice}</span>
          </div>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="text-xs font-semibold underline hover:no-underline cursor-pointer"
          >
            Open My Recipe Library
          </button>
        </div>
      )}

      <RecipeDetailsSection
        recipe={recipe}
        pendingClarificationCount={pendingClarifications.length}
        generatingImage={generatingImage}
        generatedImageDataUrl={generatedImageDataUrl}
        materiallyChanged={materiallyChanged}
        onRetryImage={onRetryImage}
        onConfirmDishNameForImage={onConfirmDishNameForImage}
        onUpdateRecipe={onUpdateRecipe}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <IngredientsSection
          ingredients={recipe.ingredients}
          katoriMl={katoriMl}
          onClarifyIngredient={setClarifyingItem}
          onChangeIngredients={(nextIngredients) =>
            onUpdateRecipe({ ...recipe, ingredients: nextIngredients })
          }
        />

        <CookingStepsSection
          steps={recipe.steps}
          aiSuggestions={recipe.aiSuggestions}
          uncertainties={recipe.uncertainties}
          onChangeSteps={(nextSteps) => onUpdateRecipe({ ...recipe, steps: nextSteps })}
        />
      </div>

      <ClarificationDialog
        ingredient={clarifyingItem}
        defaultKatoriMl={katoriMl}
        onClose={() => setClarifyingItem(null)}
        onConfirm={handleConfirmIngredient}
      />
    </div>
  );
}
