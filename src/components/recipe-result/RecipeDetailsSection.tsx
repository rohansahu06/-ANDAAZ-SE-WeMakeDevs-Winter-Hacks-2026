import { Clock, Edit3, HelpCircle, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { inferRecipeImageKey } from '../../lib/culinaryAssets';
import type { StructuredRecipe } from '../../types/recipe';
import { RecipePhotoCard } from '../RecipePhotoCard';

interface RecipeDetailsSectionProps {
  recipe: StructuredRecipe;
  pendingClarificationCount: number;
  generatingImage: boolean;
  generatedImageDataUrl?: string | null;
  materiallyChanged: boolean;
  onRetryImage?: () => void;
  onConfirmDishNameForImage?: (confirmedName: string) => void;
  onUpdateRecipe: (updated: StructuredRecipe) => void;
}

export function RecipeDetailsSection({
  recipe,
  pendingClarificationCount,
  generatingImage,
  generatedImageDataUrl,
  materiallyChanged,
  onRetryImage,
  onConfirmDishNameForImage,
  onUpdateRecipe,
}: RecipeDetailsSectionProps) {
  const [editingDetails, setEditingDetails] = useState(false);

  const fallbackImageKey = useMemo(
    () =>
      inferRecipeImageKey(
        recipe.title,
        recipe.ingredients.map((i) => `${i.name} ${i.spokenName}`).join(' ')
      ) || recipe.imageKey,
    [recipe.title, recipe.ingredients, recipe.imageKey]
  );

  return (
    <section className="bg-white border border-[#E6DFD5] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
      <div className="lg:col-span-5 min-h-[260px]">
        <RecipePhotoCard
          title={recipe.title}
          fallbackImageKey={fallbackImageKey}
          generatedDataUrl={generatedImageDataUrl}
          imageMetadata={recipe.imageMetadata}
          generating={generatingImage}
          materiallyChanged={materiallyChanged}
          onRetry={onRetryImage}
          onConfirmDishName={onConfirmDishNameForImage}
        />
      </div>
      <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-4">
        <p className="text-xs font-medium text-[#735743]">
          {recipe.cuisine} · Language: {recipe.language}
        </p>

        {editingDetails ? (
          <div className="space-y-3 bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg p-4">
            <div>
              <label htmlFor="edit-recipe-title" className="block text-xs font-medium text-[#5C4D43] mb-1">
                Recipe Title
              </label>
              <input
                id="edit-recipe-title"
                type="text"
                value={recipe.title}
                maxLength={160}
                onChange={(e) => onUpdateRecipe({ ...recipe, title: e.target.value })}
                className="w-full h-11 px-3 rounded-lg border border-[#D4C7B8] bg-white text-base font-display font-semibold text-[#231C18]"
              />
            </div>
            <div>
              <label htmlFor="edit-recipe-desc" className="block text-xs font-medium text-[#5C4D43] mb-1">
                Short Description
              </label>
              <textarea
                id="edit-recipe-desc"
                rows={2}
                maxLength={400}
                value={recipe.description ?? ''}
                onChange={(e) => onUpdateRecipe({ ...recipe, description: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-[#D4C7B8] bg-white text-sm text-[#231C18]"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label htmlFor="edit-recipe-cuisine" className="block text-xs font-medium text-[#5C4D43] mb-1">
                  Cuisine
                </label>
                <input
                  id="edit-recipe-cuisine"
                  type="text"
                  maxLength={80}
                  value={recipe.cuisine}
                  onChange={(e) => onUpdateRecipe({ ...recipe, cuisine: e.target.value })}
                  className="w-full h-10 px-2.5 rounded-lg border border-[#D4C7B8] bg-white text-xs text-[#231C18]"
                />
              </div>
              <div>
                <label htmlFor="edit-recipe-servings" className="block text-xs font-medium text-[#5C4D43] mb-1">
                  Servings
                </label>
                <input
                  id="edit-recipe-servings"
                  type="number"
                  min={1}
                  max={100}
                  value={recipe.servings}
                  onChange={(e) =>
                    onUpdateRecipe({
                      ...recipe,
                      servings: Math.min(100, Math.max(1, Number(e.target.value) || 1)),
                    })
                  }
                  className="w-full h-10 px-2.5 rounded-lg border border-[#D4C7B8] bg-white text-xs text-[#231C18] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="edit-recipe-prep" className="block text-xs font-medium text-[#5C4D43] mb-1">
                  Prep (min)
                </label>
                <input
                  id="edit-recipe-prep"
                  type="number"
                  min={0}
                  max={1440}
                  value={recipe.prepTimeMinutes}
                  onChange={(e) =>
                    onUpdateRecipe({
                      ...recipe,
                      prepTimeMinutes: Math.min(1440, Math.max(0, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full h-10 px-2.5 rounded-lg border border-[#D4C7B8] bg-white text-xs text-[#231C18] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="edit-recipe-cook" className="block text-xs font-medium text-[#5C4D43] mb-1">
                  Cook (min)
                </label>
                <input
                  id="edit-recipe-cook"
                  type="number"
                  min={0}
                  max={1440}
                  value={recipe.cookTimeMinutes}
                  onChange={(e) =>
                    onUpdateRecipe({
                      ...recipe,
                      cookTimeMinutes: Math.min(1440, Math.max(0, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full h-10 px-2.5 rounded-lg border border-[#D4C7B8] bg-white text-xs text-[#231C18] tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setEditingDetails(false)}
                className="px-4 h-10 text-xs font-semibold bg-[#231C18] text-white rounded-lg cursor-pointer"
              >
                Done Editing Details
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#231C18]">
              {recipe.title}
            </h1>
            <button
              type="button"
              onClick={() => setEditingDetails(true)}
              aria-label="Edit recipe details"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-[#E6DFD5] text-xs font-medium text-[#5C4D43] hover:text-[#231C18] hover:bg-[#FAF8F4] cursor-pointer shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit Details</span>
            </button>
          </div>
        )}

        {!editingDetails && recipe.description && (
          <p className="text-sm text-[#5C4D43] leading-relaxed">{recipe.description}</p>
        )}

        <div className="flex flex-wrap items-center gap-6 text-sm text-[#5C4D43] pt-1 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#735743]" aria-hidden="true" />
            {recipe.servings} servings
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#735743]" aria-hidden="true" />
            Prep {recipe.prepTimeMinutes} min · Cook {recipe.cookTimeMinutes} min
          </span>
        </div>

        {pendingClarificationCount > 0 && (
          <div className="bg-[#FDF8EE] border border-[#E5CF9F] rounded-lg p-3.5 text-xs text-[#6E4911] flex items-start gap-2.5">
            <HelpCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>{pendingClarificationCount} measurement(s)</strong> are estimated from
              household expressions or left unknown. You can clarify them below or save as-is.
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
