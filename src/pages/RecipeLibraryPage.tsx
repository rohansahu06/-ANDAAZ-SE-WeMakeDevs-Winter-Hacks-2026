import type { User } from 'firebase/auth';
import { BookOpen, Mic, Search, Trash2 } from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CulinaryImage } from '../components/CulinaryImage';
import { isSafeImageDataUrl } from '../lib/culinaryAssets';
import { parseFriendlyErrorMessage } from '../lib/errorMessage';
import type { RecipeImageRecord, RecipeLanguage, StructuredRecipe } from '../types/recipe';

interface RecipeLibraryPageProps {
  user: User | null;
  authReady: boolean;
  recipes: StructuredRecipe[];
  recipeImagesById?: Record<string, Omit<RecipeImageRecord, 'ownerId' | 'createdAt' | 'updatedAt'>>;
  loading: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  error: string | null;
  loadMoreError?: string | null;
  onRetryLoad: () => void;
  onLoadMore?: () => void;
  onSignIn: () => Promise<void>;
  onOpenRecipe: (recipe: StructuredRecipe) => void;
  onEditRecipe: (recipe: StructuredRecipe) => void;
  onDeleteRecipe: (recipeId: string) => Promise<void>;
  onGoRecord: () => void;
}

type SortOption = 'newest' | 'title' | 'quickest';

const TITLE_COLLATOR = new Intl.Collator(undefined, { sensitivity: 'base' });

export const RecipeLibraryPage = memo(function RecipeLibraryPage({
  user,
  authReady,
  recipes,
  recipeImagesById = {},
  loading,
  loadingMore = false,
  hasMore = false,
  error,
  loadMoreError = null,
  onRetryLoad,
  onLoadMore,
  onSignIn,
  onOpenRecipe,
  onEditRecipe,
  onDeleteRecipe,
  onGoRecord,
}: RecipeLibraryPageProps) {
  const [rawSearch, setRawSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'all' | RecipeLanguage>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [pendingDelete, setPendingDelete] = useState<StructuredRecipe | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [failedLibraryThumbs, setFailedLibraryThumbs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(rawSearch.trim().toLowerCase());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [rawSearch]);

  const indexedRecipes = useMemo(
    () =>
      recipes.map((recipe) => ({
        recipe,
        haystack: `${recipe.title} ${recipe.cuisine} ${recipe.ingredients.map((i) => i.name).join(' ')}`.toLowerCase(),
        totalMinutes: recipe.prepTimeMinutes + recipe.cookTimeMinutes,
        unknownCount: recipe.ingredients.reduce(
          (count, ing) =>
            count + (ing.provenance === 'unknown' || ing.needsClarification ? 1 : 0),
          0
        ),
      })),
    [recipes]
  );

  const filteredRecipes = useMemo(() => {
    const matches = indexedRecipes.filter((entry) => {
      if (languageFilter !== 'all' && entry.recipe.language !== languageFilter) return false;
      if (!searchQuery) return true;
      return entry.haystack.includes(searchQuery);
    });

    matches.sort((a, b) => {
      if (sortBy === 'title') {
        return TITLE_COLLATOR.compare(a.recipe.title, b.recipe.title);
      }
      if (sortBy === 'quickest') {
        return a.totalMinutes - b.totalMinutes;
      }
      return (b.recipe.updatedAt ?? '').localeCompare(a.recipe.updatedAt ?? '');
    });

    return matches;
  }, [indexedRecipes, languageFilter, searchQuery, sortBy]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteRecipe(pendingDelete.id);
      setPendingDelete(null);
    } catch (err) {
      setDeleteError(parseFriendlyErrorMessage(err, 'Unable to delete recipe. Please try again.'));
    } finally {
      setDeleting(false);
    }
  };

  if (!authReady) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
        <p className="text-sm text-[#5C4D43]">Checking your library session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="bg-white border border-[#E6DFD5] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col bg-[#EFE9DF]">
            <div className="flex-1 min-h-[240px]">
              <CulinaryImage
                imageKey="uploaded_biryani_journal"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="px-4 py-2.5 text-[11px] text-[#735743] bg-[#FAF8F4] border-t border-[#E6DFD5]">
              Uploaded Archive Photo · Preserving handwritten family notebooks
            </p>
          </div>
          <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-center space-y-5">
            <BookOpen className="w-8 h-8 text-[#B55233]" aria-hidden="true" />
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#231C18]">
              Sign in to access your saved family recipes
            </h1>
            <p className="text-sm text-[#5C4D43] leading-relaxed">
              ANDAAZ SE stores your saved recipes privately in Firebase Firestore under your Google
              account so you can revisit, edit, and scale them across sessions and devices. We never
              pre-fill fake recipes into your personal library.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] cursor-pointer"
              >
                Sign in with Google
              </button>
              <button
                type="button"
                onClick={onGoRecord}
                className="min-h-[44px] px-5 py-2.5 text-sm font-medium bg-white border border-[#D4C7B8] text-[#231C18] rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
              >
                Record a Recipe First
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#735743]">
            My Recipe Library · {user.email}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#231C18]">
            Saved Family Recipes ({recipes.length})
          </h1>
        </div>
        <button
          type="button"
          onClick={onGoRecord}
          className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] cursor-pointer"
        >
          <Mic className="w-4 h-4" aria-hidden="true" />
          <span>Record New Recipe</span>
        </button>
      </div>

      {/* Search, Filter, Sort */}
      <div className="bg-white border border-[#E6DFD5] rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-[#735743] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={rawSearch}
            onChange={(e) => setRawSearch(e.target.value)}
            placeholder="Search by dish, cuisine, or ingredient..."
            aria-label="Search saved recipes"
            className="w-full h-11 pl-10 pr-3 rounded-lg border border-[#D4C7B8] text-sm text-[#231C18]"
          />
        </div>
        <div className="md:col-span-3">
          <select
            aria-label="Filter by language"
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value as 'all' | RecipeLanguage)}
            className="w-full h-11 px-3 rounded-lg border border-[#D4C7B8] text-sm text-[#231C18] bg-white"
          >
            <option value="all">All languages</option>
            <option value="hinglish">Hinglish</option>
            <option value="hi">Hindi</option>
            <option value="en">English</option>
            <option value="auto">Auto-detect</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            aria-label="Sort recipes"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="w-full h-11 px-3 rounded-lg border border-[#D4C7B8] text-sm text-[#231C18] bg-white"
          >
            <option value="newest">Newest updated</option>
            <option value="title">Title A–Z</option>
            <option value="quickest">Quickest to cook</option>
          </select>
        </div>
      </div>

      {/* Loading / Error / Empty / Grid */}
      {loading && (
        <div role="status" className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-[#E6DFD5] rounded-xl h-72 animate-pulse"
            />
          ))}
        </div>
      )}

      {!loading && error && (
        <div role="alert" className="bg-[#FDF4F3] border border-[#E6B8B5] rounded-xl p-6 space-y-3">
          <p className="text-sm font-medium text-[#8C2F2B]">{error}</p>
          <button
            type="button"
            onClick={onRetryLoad}
            className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#8C2F2B] text-white rounded-lg cursor-pointer"
          >
            Retry Loading Library
          </button>
        </div>
      )}

      {!loading && !error && recipes.length === 0 && (
        <div className="bg-white border border-[#E6DFD5] rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-5 min-h-[220px] bg-[#EFE9DF]">
            <CulinaryImage
              imageKey="uploaded_chulha_roti"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#231C18]">
              Your recipe library is empty
            </h2>
            <p className="text-sm text-[#5C4D43] max-w-md leading-relaxed">
              Record your first spoken recipe in the Voice Studio and save it here to build your
              family archive.
            </p>
            <div>
              <button
                type="button"
                onClick={onGoRecord}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] cursor-pointer"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                <span>Record Your First Recipe</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!loading && !error && recipes.length > 0 && filteredRecipes.length === 0 && (
        <div className="bg-white border border-[#E6DFD5] rounded-xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-[#231C18]">
            No saved recipes match &ldquo;{rawSearch}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setRawSearch('');
              setLanguageFilter('all');
            }}
            className="inline-flex items-center justify-center min-h-[44px] px-3 text-xs font-medium text-[#9C4429] underline cursor-pointer"
          >
            Clear search &amp; filters
          </button>
        </div>
      )}

      {!loading && !error && filteredRecipes.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredRecipes.map(({ recipe, unknownCount }) => {
            const generatedThumb = recipeImagesById[recipe.id];
            const hasGeneratedImg =
              recipe.imageMetadata?.source === 'ai_generated' &&
              isSafeImageDataUrl(generatedThumb?.dataUrl) &&
              !failedLibraryThumbs[recipe.id];
            return (
              <article
                key={recipe.id}
                className="bg-white border border-[#E6DFD5] rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenRecipe(recipe)}
                    aria-label={`Open ${recipe.title}`}
                    className="block w-full aspect-[4/3] bg-[#EFE9DF] overflow-hidden cursor-pointer"
                  >
                    {hasGeneratedImg ? (
                      <img
                        src={generatedThumb.dataUrl}
                        width={generatedThumb.width ?? 1200}
                        height={generatedThumb.height ?? 900}
                        alt={recipe.imageMetadata?.altText || recipe.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setFailedLibraryThumbs((prev) => ({ ...prev, [recipe.id]: true }))
                        }
                        className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                      />
                    ) : (
                      <CulinaryImage
                        imageKey={recipe.imageKey}
                        altOverride={recipe.title}
                        className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                      />
                    )}
                  </button>
                  <div className="p-5 space-y-2">
                    <p className="text-xs text-[#735743]">
                      {recipe.cuisine} · {recipe.language}
                      {hasGeneratedImg ? ' · AI-generated image' : ''}
                    </p>
                    <h2 className="font-display text-lg font-semibold text-[#231C18]">
                      <button
                        type="button"
                        onClick={() => onOpenRecipe(recipe)}
                        className="text-left hover:text-[#9C4429] cursor-pointer"
                      >
                        {recipe.title}
                      </button>
                    </h2>
                    <p className="text-xs text-[#5C4D43] tabular-nums">
                      {recipe.servings} servings · {recipe.prepTimeMinutes + recipe.cookTimeMinutes} min ·{' '}
                      {recipe.ingredients.length} ingredients
                      {unknownCount > 0 ? ` · ${unknownCount} to clarify` : ''}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-[#E6DFD5] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenRecipe(recipe)}
                    className="min-h-[36px] text-xs font-semibold text-[#9C4429] hover:underline cursor-pointer"
                  >
                    Open &amp; Cook
                  </button>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onEditRecipe(recipe)}
                      className="min-h-[36px] px-1 text-xs font-medium text-[#5C4D43] hover:text-[#231C18] cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setPendingDelete(recipe);
                      }}
                      aria-label={`Delete ${recipe.title}`}
                      className="min-h-[36px] px-1 text-xs font-medium text-[#8C2F2B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && !error && hasMore && onLoadMore && (
        <div className="flex flex-col items-center gap-2 pt-2">
          {loadMoreError && (
            <p role="alert" className="text-xs font-medium text-[#8C2F2B]">
              {loadMoreError}
            </p>
          )}
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="min-h-[44px] px-5 py-2 text-sm font-medium bg-white border border-[#D4C7B8] text-[#231C18] rounded-lg hover:bg-[#FAF8F4] disabled:opacity-60 cursor-pointer"
          >
            {loadingMore ? 'Loading more recipes...' : 'Load More Recipes'}
          </button>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        titleId="lib-delete-title"
        title={pendingDelete ? `Delete "${pendingDelete.title}"?` : 'Delete recipe?'}
        description="This permanently removes the recipe from your cloud library."
        confirmLabel="Confirm Delete"
        confirmingLabel="Deleting..."
        busy={deleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => {
          setPendingDelete(null);
          setDeleteError(null);
        }}
      />
    </div>
  );
});
