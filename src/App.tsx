import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { parseFriendlyErrorMessage } from './lib/errorMessage';
import { auth, googleProvider } from './lib/firebase';
import { HomePage } from './pages/HomePage';

const RecipeDetailPage = lazy(() =>
  import('./pages/RecipeDetailPage').then((m) => ({ default: m.RecipeDetailPage }))
);
const RecipeLibraryPage = lazy(() =>
  import('./pages/RecipeLibraryPage').then((m) => ({ default: m.RecipeLibraryPage }))
);
const RecipeResultPage = lazy(() =>
  import('./pages/RecipeResultPage').then((m) => ({ default: m.RecipeResultPage }))
);
const RecordStudioPage = lazy(() =>
  import('./pages/RecordStudioPage').then((m) => ({ default: m.RecordStudioPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const TranscriptReviewPage = lazy(() =>
  import('./pages/TranscriptReviewPage').then((m) => ({ default: m.TranscriptReviewPage }))
);
import { DEFAULT_PREFERENCES } from './lib/preferencesDefaults';

function loadRecipeRepository() {
  return import('./services/recipeRepository');
}
import type { RecipePageCursor } from './services/recipeRepository';
import type {
  AppPage,
  RecipeImageRecord,
  StructuredRecipe,
  TranscriptionResult,
  UserPreferences,
} from './types/recipe';

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>('home');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [preferences, setPreferences] =
    useState<Omit<UserPreferences, 'ownerId' | 'updatedAt'>>(DEFAULT_PREFERENCES);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Active recording -> transcription -> extraction workflow state
  const [transcription, setTranscription] = useState<TranscriptionResult | null>(null);
  const [reviewAudioUrl, setReviewAudioUrl] = useState<string | null>(null);
  const [activeRecipe, setActiveRecipe] = useState<StructuredRecipe | null>(null);
  const [isEditingSavedRecipe, setIsEditingSavedRecipe] = useState(false);

  // Recipe photography state (non-blocking, tracked per recipe ID)
  const [generatingImageForId, setGeneratingImageForId] = useState<string | null>(null);
  const [recipeImagesById, setRecipeImagesById] = useState<
    Record<string, Omit<RecipeImageRecord, 'ownerId' | 'createdAt' | 'updatedAt'>>
  >({});
  const imageAbortRef = useRef<AbortController | null>(null);

  // Saving state on Result page
  const [savingRecipe, setSavingRecipe] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const savingRecipeInFlightRef = useRef(false);

  // Library state
  const [libraryRecipes, setLibraryRecipes] = useState<StructuredRecipe[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryLoadingMore, setLibraryLoadingMore] = useState(false);
  const [libraryHasMore, setLibraryHasMore] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [libraryLoadMoreError, setLibraryLoadMoreError] = useState<string | null>(null);
  const [selectedDetailRecipe, setSelectedDetailRecipe] = useState<StructuredRecipe | null>(null);
  const libraryCursorRef = useRef<RecipePageCursor>(null);

  const currentAuthUidRef = useRef<string | null>(null);
  const hasLoadedRecipeImagesRef = useRef(false);
  const transcriptionRef = useRef<TranscriptionResult | null>(null);
  const activeRecipeRef = useRef<StructuredRecipe | null>(null);
  const selectedDetailRecipeRef = useRef<StructuredRecipe | null>(null);
  const reducedMotionRef = useRef<boolean>(false);

  const refreshLibrary = useCallback(async (uid: string) => {
    setLibraryLoading(true);
    setLibraryError(null);
    setLibraryLoadMoreError(null);
    try {
      const repo = await loadRecipeRepository();
      const page = await repo.listUserRecipesPage(uid, { pageSize: 25 });
      if (currentAuthUidRef.current !== uid) {
        return;
      }
      const aiRecipes = page.recipes.filter(
        (recipe) => recipe.imageMetadata?.source === 'ai_generated'
      );
      let imagesMap: Record<string, RecipeImageRecord> = {};
      if (aiRecipes.length > 0) {
        const targetIds = aiRecipes
          .map((recipe) => recipe.imageMetadata?.imageId)
          .filter((id): id is string => Boolean(id));
        const allHaveImageIds = targetIds.length === aiRecipes.length;
        imagesMap = await repo
          .listUserRecipeImages(uid, allHaveImageIds ? targetIds : undefined)
          .catch(() => ({} as Record<string, RecipeImageRecord>));
      }
      if (currentAuthUidRef.current !== uid) {
        return;
      }
      setLibraryRecipes(page.recipes);
      libraryCursorRef.current = page.nextCursor;
      setLibraryHasMore(page.hasMore);
      if (aiRecipes.length > 0) {
        hasLoadedRecipeImagesRef.current = aiRecipes.some((r) => !r.imageMetadata?.imageId);
        setRecipeImagesById((prev) => ({ ...prev, ...imagesMap }));
      } else {
        hasLoadedRecipeImagesRef.current = false;
      }
    } catch (err) {
      if (currentAuthUidRef.current !== uid) {
        return;
      }
      setLibraryError(
        parseFriendlyErrorMessage(err, 'Unable to load saved recipes from Firestore.')
      );
    } finally {
      if (currentAuthUidRef.current === uid) {
        setLibraryLoading(false);
      }
    }
  }, []);

  const loadMoreLibraryRecipes = useCallback(async () => {
    const uid = currentAuthUidRef.current;
    if (!uid || !libraryHasMore || libraryLoadingMore || !libraryCursorRef.current) {
      return;
    }
    setLibraryLoadingMore(true);
    setLibraryLoadMoreError(null);
    try {
      const repo = await loadRecipeRepository();
      const page = await repo.listUserRecipesPage(uid, {
        pageSize: 25,
        cursor: libraryCursorRef.current,
      });
      if (currentAuthUidRef.current !== uid) {
        return;
      }
      setLibraryRecipes((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        const merged = [...prev];
        for (const item of page.recipes) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      });
      const aiRecipes = page.recipes.filter(
        (item) => item.imageMetadata?.source === 'ai_generated'
      );
      if (aiRecipes.length > 0) {
        const targetIds = aiRecipes
          .map((item) => item.imageMetadata?.imageId)
          .filter((id): id is string => Boolean(id));
        const allHaveImageIds = targetIds.length === aiRecipes.length;
        if (allHaveImageIds || !hasLoadedRecipeImagesRef.current) {
          const imagesMap = await repo
            .listUserRecipeImages(uid, allHaveImageIds ? targetIds : undefined)
            .catch(() => ({} as Record<string, RecipeImageRecord>));
          if (currentAuthUidRef.current === uid) {
            if (!allHaveImageIds) {
              hasLoadedRecipeImagesRef.current = true;
            }
            setRecipeImagesById((prev) => ({ ...prev, ...imagesMap }));
          }
        }
      }
      libraryCursorRef.current = page.nextCursor;
      setLibraryHasMore(page.hasMore);
    } catch (err) {
      if (currentAuthUidRef.current !== uid) {
        return;
      }
      setLibraryLoadMoreError(
        parseFriendlyErrorMessage(err, 'Unable to load additional recipes right now.')
      );
    } finally {
      if (currentAuthUidRef.current === uid) {
        setLibraryLoadingMore(false);
      }
    }
  }, [libraryHasMore, libraryLoadingMore]);

  const prefsModifiedLocallyRef = useRef(false);
  const prefsDocExistsRef = useRef<boolean | null>(null);
  const activeRecipeVersionRef = useRef(0);
  const reviewAudioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    reviewAudioUrlRef.current = reviewAudioUrl;
    transcriptionRef.current = transcription;
    activeRecipeRef.current = activeRecipe;
    selectedDetailRecipeRef.current = selectedDetailRecipe;
    reducedMotionRef.current = preferences.reducedMotion;
  }, [
    reviewAudioUrl,
    transcription,
    activeRecipe,
    selectedDetailRecipe,
    preferences.reducedMotion,
  ]);

  const updateReviewAudioUrl = useCallback((nextUrl: string | null) => {
    const prevUrl = reviewAudioUrlRef.current;
    if (prevUrl && prevUrl !== nextUrl && prevUrl.startsWith('blob:')) {
      URL.revokeObjectURL(prevUrl);
    }
    setReviewAudioUrl(nextUrl);
  }, []);

  const focusMainContent = useCallback(() => {
    window.requestAnimationFrame(() => {
      document.getElementById('main-content')?.focus({ preventScroll: true });
    });
  }, []);

  useEffect(() => {
    return () => {
      imageAbortRef.current?.abort();
      if (reviewAudioUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(reviewAudioUrlRef.current);
      }
    };
  }, []);

  const clearSessionState = useCallback(() => {
    imageAbortRef.current?.abort();
    updateReviewAudioUrl(null);
    prefsModifiedLocallyRef.current = false;
    prefsDocExistsRef.current = null;
    hasLoadedRecipeImagesRef.current = false;
    activeRecipeVersionRef.current += 1;
    libraryCursorRef.current = null;
    setPreferences(DEFAULT_PREFERENCES);
    setSelectedDetailRecipe(null);
    setActiveRecipe(null);
    setTranscription(null);
    setIsEditingSavedRecipe(false);
    setRecipeImagesById({});
    setGeneratingImageForId(null);
    setLibraryRecipes([]);
    setLibraryLoading(false);
    setLibraryLoadingMore(false);
    setLibraryHasMore(false);
    setLibraryError(null);
    setLibraryLoadMoreError(null);
    savingRecipeInFlightRef.current = false;
    setSavingRecipe(false);
    setSaveError(null);
    setSavedNotice(null);
    setCurrentPage((prev) =>
      prev === 'detail' || prev === 'result' || prev === 'transcript' ? 'library' : prev
    );
  }, [updateReviewAudioUrl]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      const prevUid = currentAuthUidRef.current;
      const nextUid = nextUser?.uid ?? null;
      currentAuthUidRef.current = nextUid;
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        if (prevUid === nextUser.uid) {
          return;
        }
        const uid = nextUser.uid;
        void refreshLibrary(uid);
        void loadRecipeRepository()
          .then((repo) => repo.loadUserPreferences(uid))
          .then(({ preferences: loaded, exists }) => {
            if (currentAuthUidRef.current !== uid) {
              return;
            }
            prefsDocExistsRef.current = exists;
            if (!exists || prefsModifiedLocallyRef.current) {
              return;
            }
            setPreferences({
              preferredLanguage: loaded.preferredLanguage,
              unitSystem: loaded.unitSystem,
              defaultServings: loaded.defaultServings,
              katoriMl: loaded.katoriMl,
              storeTranscriptHistory: loaded.storeTranscriptHistory,
              reducedMotion: loaded.reducedMotion,
            });
          })
          .catch(() => {
            // Keep defaults or session edits if preferences cannot be fetched
          });
      } else if (prevUid !== null) {
        clearSessionState();
      } else {
        prefsDocExistsRef.current = null;
        setLibraryRecipes([]);
        setLibraryHasMore(false);
        setLibraryError(null);
        setLibraryLoadMoreError(null);
      }
    });

    return unsubscribe;
  }, [clearSessionState, refreshLibrary]);

  const triggerRecipeImageGeneration = useCallback(
    async (
      targetRecipe: StructuredRecipe,
      options: { confirmedDishName?: string; forceRegenerate?: boolean } = {}
    ) => {
      if (!currentAuthUidRef.current) {
        return;
      }
      const nextTitle = options.confirmedDishName?.trim() || targetRecipe.title;
      const effectiveRecipe: StructuredRecipe = { ...targetRecipe, title: nextTitle };

      imageAbortRef.current?.abort();
      const controller = new AbortController();
      imageAbortRef.current = controller;

      setGeneratingImageForId(effectiveRecipe.id);

      try {
        const [{ computeRecipeVisualFingerprint }, { requestRecipeImageGeneration }] =
          await Promise.all([
            import('./domain/recipeImagePrompt'),
            import('./services/voiceApi'),
          ]);
        if (controller.signal.aborted || !currentAuthUidRef.current) {
          return;
        }
        const nextFingerprint = computeRecipeVisualFingerprint({
          title: effectiveRecipe.title,
          cuisine: effectiveRecipe.cuisine,
          ingredients: effectiveRecipe.ingredients,
          steps: effectiveRecipe.steps,
          uncertainties: effectiveRecipe.uncertainties,
        });

        // Prevent duplicate generation for identical recipe version
        if (
          !options.forceRegenerate &&
          !options.confirmedDishName &&
          effectiveRecipe.imageMetadata?.fingerprint === nextFingerprint &&
          (effectiveRecipe.imageMetadata.status === 'ready' ||
            effectiveRecipe.imageMetadata.errorCode === 'PAID_KEY_REQUIRED')
        ) {
          return;
        }

        const result = await requestRecipeImageGeneration({
          recipe: effectiveRecipe,
          confirmedDishName: options.confirmedDishName,
          forceRegenerate: options.forceRegenerate,
          signal: controller.signal,
        });

        const nextMetadata = {
          imageId: result.imageRecord?.id ?? null,
          status: result.status,
          source:
            result.status === 'ready' && result.imageRecord
              ? ('ai_generated' as const)
              : ('curated_reference' as const),
          provider: result.provider,
          model: result.model,
          prompt: result.prompt,
          altText: result.altText,
          fingerprint: result.fingerprint,
          ...(result.cameraAngle ? { cameraAngle: result.cameraAngle } : {}),
          ...(result.lensSpec ? { lensSpec: result.lensSpec } : {}),
          latencyMs: result.latencyMs,
          ...(result.errorCode ? { errorCode: result.errorCode } : {}),
          ...(result.errorMessage ? { errorMessage: result.errorMessage } : {}),
          updatedAt: new Date().toISOString(),
        };

        if (result.imageRecord) {
          setRecipeImagesById((prev) => ({
            ...prev,
            [effectiveRecipe.id]: result.imageRecord!,
          }));
        }

        setActiveRecipe((prev) =>
          prev && prev.id === effectiveRecipe.id
            ? {
                ...prev,
                ...(options.confirmedDishName ? { title: nextTitle } : {}),
                imageMetadata: nextMetadata,
              }
            : prev
        );
        setSelectedDetailRecipe((prev) =>
          prev && prev.id === effectiveRecipe.id
            ? {
                ...prev,
                ...(options.confirmedDishName ? { title: nextTitle } : {}),
                imageMetadata: nextMetadata,
              }
            : prev
        );
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      } finally {
        setGeneratingImageForId((prev) => (prev === effectiveRecipe.id ? null : prev));
      }
    },
    []
  );

  const handleSignIn = useCallback(async () => {
    setSaveError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.'
      );
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    imageAbortRef.current?.abort();
    currentAuthUidRef.current = null;
    await signOut(auth);
    clearSessionState();
  }, [clearSessionState]);

  const handleSaveRecipe = useCallback(
    async (recipeToSave: StructuredRecipe) => {
      if (!user) {
        await handleSignIn();
        return;
      }

      if (savingRecipeInFlightRef.current) {
        return;
      }

      const uid = user.uid;
      savingRecipeInFlightRef.current = true;
      setSavingRecipe(true);
      setSaveError(null);
      setSavedNotice(null);
      const saveVersion = activeRecipeVersionRef.current;

      try {
        const prepared: StructuredRecipe = preferences.storeTranscriptHistory
          ? recipeToSave
          : {
              ...recipeToSave,
              originalTranscript: '',
              correctedTranscript: '',
            };

        const pendingImage =
          recipeToSave.imageMetadata?.source === 'ai_generated'
            ? recipeImagesById[recipeToSave.id] ?? null
            : null;

        const repo = await loadRecipeRepository();
        const saved = await repo.saveUserRecipe(
          prepared,
          uid,
          isEditingSavedRecipe,
          pendingImage,
          isEditingSavedRecipe ? undefined : { skipStaleImageCheck: true }
        );
        if (currentAuthUidRef.current !== uid) {
          return;
        }
        setActiveRecipe((prev) => {
          if (!prev || prev.id !== saved.id) return saved;
          if (activeRecipeVersionRef.current !== saveVersion) {
            // Preserve newer in-session user edits while recording Firestore ownership/timestamps
            return {
              ...prev,
              ownerId: saved.ownerId,
              createdAt: saved.createdAt,
              updatedAt: saved.updatedAt,
            };
          }
          return saved;
        });
        setSelectedDetailRecipe((prev) => (prev && prev.id === saved.id ? saved : prev));
        setIsEditingSavedRecipe(true);
        const imageOmitted =
          pendingImage !== null &&
          recipeToSave.imageMetadata?.source === 'ai_generated' &&
          saved.imageMetadata?.source !== 'ai_generated';
        setSavedNotice(
          imageOmitted
            ? `"${saved.title}" saved to your library. The generated photo exceeded the cloud storage limit, so a curated reference photo is saved instead.`
            : `"${saved.title}" saved to your recipe library.`
        );
        setLibraryRecipes((prev) => [
          saved,
          ...prev.filter((item) => item.id !== saved.id),
        ]);
        if (
          pendingImage &&
          saved.imageMetadata?.source === 'ai_generated' &&
          saved.imageMetadata.imageId === pendingImage.id
        ) {
          setRecipeImagesById((prev) => ({
            ...prev,
            [saved.id]: pendingImage,
          }));
        }
      } catch (err) {
        if (currentAuthUidRef.current !== uid) {
          return;
        }
        setSaveError(parseFriendlyErrorMessage(err, 'Unable to save recipe to Firestore.'));
      } finally {
        savingRecipeInFlightRef.current = false;
        if (currentAuthUidRef.current === uid) {
          setSavingRecipe(false);
        }
      }
    },
    [
      user,
      handleSignIn,
      preferences.storeTranscriptHistory,
      recipeImagesById,
      isEditingSavedRecipe,
    ]
  );

  const handleDeleteRecipe = useCallback(
    async (recipeId: string) => {
      if (!user?.uid) {
        throw new Error('Sign in with Google to delete saved recipes.');
      }
      const uid = user.uid;
      const knownRecipe =
        libraryRecipes.find((r) => r.id === recipeId) ??
        (selectedDetailRecipe?.id === recipeId ? selectedDetailRecipe : null) ??
        (activeRecipe?.id === recipeId ? activeRecipe : null);
      const mayHaveAiImage =
        !knownRecipe ||
        knownRecipe.imageMetadata?.source === 'ai_generated' ||
        Boolean(recipeImagesById[recipeId]);

      const repo = await loadRecipeRepository();
      await repo.deleteUserRecipe(
        recipeId,
        uid,
        mayHaveAiImage ? undefined : { skipImageLookup: true }
      );
      if (currentAuthUidRef.current !== uid) {
        return;
      }
      setLibraryRecipes((prev) => prev.filter((r) => r.id !== recipeId));
      setRecipeImagesById((prev) => {
        const next = { ...prev };
        delete next[recipeId];
        return next;
      });
      if (selectedDetailRecipe?.id === recipeId) {
        setSelectedDetailRecipe(null);
        setCurrentPage('library');
        focusMainContent();
      }
      if (activeRecipe?.id === recipeId) {
        setActiveRecipe(null);
        setIsEditingSavedRecipe(false);
      }
    },
    [
      user,
      libraryRecipes,
      recipeImagesById,
      selectedDetailRecipe,
      activeRecipe,
      focusMainContent,
    ]
  );

  const handleSavePreferences = useCallback(
    async (next: Omit<UserPreferences, 'ownerId' | 'updatedAt'>) => {
      const previousPrefs = preferences;
      const hadLocalMod = prefsModifiedLocallyRef.current;
      prefsModifiedLocallyRef.current = true;
      setPreferences(next);
      if (!user) return;
      const uid = user.uid;
      setSavingPrefs(true);
      try {
        const repo = await loadRecipeRepository();
        await repo.saveUserPreferences(uid, next, prefsDocExistsRef.current);
        if (currentAuthUidRef.current === uid) {
          prefsDocExistsRef.current = true;
        }
      } catch (err) {
        if (currentAuthUidRef.current === uid) {
          prefsModifiedLocallyRef.current = hadLocalMod;
          setPreferences(previousPrefs);
        }
        throw err;
      } finally {
        if (currentAuthUidRef.current === uid) {
          setSavingPrefs(false);
        }
      }
    },
    [preferences, user]
  );

  const navigate = useCallback(
    (page: AppPage) => {
      setSaveError(null);
      setSavedNotice(null);

      if (page === 'transcript' && !transcriptionRef.current) {
        setCurrentPage('record');
        focusMainContent();
        return;
      }
      if (page === 'result' && !activeRecipeRef.current) {
        setCurrentPage('record');
        focusMainContent();
        return;
      }
      if (page === 'detail' && !selectedDetailRecipeRef.current) {
        setCurrentPage('library');
        focusMainContent();
        return;
      }
      setCurrentPage(page);
      window.scrollTo({
        top: 0,
        behavior: reducedMotionRef.current ? 'auto' : 'smooth',
      });
      focusMainContent();
    },
    [focusMainContent]
  );

  return (
    <div
      className={`min-h-screen bg-[#FAF8F4] text-[#231C18] ${
        preferences.reducedMotion ? 'reduce-motion' : ''
      }`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#231C18] focus:text-white focus:rounded-lg focus:text-sm focus:font-medium"
      >
        Skip to main content
      </a>

      <TopBar currentPage={currentPage} onNavigate={navigate} />

      <main id="main-content" tabIndex={-1} className="outline-none">
        <Suspense
          fallback={
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 text-sm text-[#5C4D43]" role="status">
              Loading view...
            </div>
          }
        >
          {currentPage === 'home' && (
            <HomePage onNavigate={navigate} reducedMotion={preferences.reducedMotion} />
          )}

          {currentPage === 'record' && (
            <RecordStudioPage
              defaultLanguage={preferences.preferredLanguage}
              katoriMl={preferences.katoriMl}
              defaultServings={preferences.defaultServings}
              reducedMotion={preferences.reducedMotion}
              user={user}
              onSignIn={handleSignIn}
              onTranscribed={({ transcription: result, audioUrl }) => {
                setTranscription(result);
                updateReviewAudioUrl(audioUrl);
                setActiveRecipe(null);
                setIsEditingSavedRecipe(false);
                setSaveError(null);
                setSavedNotice(null);
                setCurrentPage('transcript');
              }}
              onRecipeExtractedDirect={({ recipe, transcription: writtenMeta }) => {
                setTranscription(writtenMeta);
                updateReviewAudioUrl(null);
                setActiveRecipe(recipe);
                setIsEditingSavedRecipe(false);
                setSaveError(null);
                setSavedNotice(null);
                setCurrentPage('result');
                void triggerRecipeImageGeneration(recipe);
              }}
            />
          )}

          {currentPage === 'transcript' && transcription && (
            <TranscriptReviewPage
              transcription={transcription}
              audioUrl={reviewAudioUrl}
              katoriMl={preferences.katoriMl}
              defaultServings={preferences.defaultServings}
              existingRecipe={activeRecipe}
              user={user}
              onSignIn={handleSignIn}
              onBackToRecord={() => navigate('record')}
              onRecipeGenerated={(recipe) => {
                setActiveRecipe(recipe);
                setIsEditingSavedRecipe(false);
                setSaveError(null);
                setSavedNotice(null);
                setCurrentPage('result');
                void triggerRecipeImageGeneration(recipe);
              }}
            />
          )}

          {currentPage === 'result' && activeRecipe && (
            <RecipeResultPage
              recipe={activeRecipe}
              user={user}
              katoriMl={preferences.katoriMl}
              saving={savingRecipe}
              saveError={saveError}
              savedNotice={savedNotice}
              generatingImage={generatingImageForId === activeRecipe.id}
              generatedImageDataUrl={recipeImagesById[activeRecipe.id]?.dataUrl}
              onRetryImage={() =>
                void triggerRecipeImageGeneration(activeRecipe, { forceRegenerate: true })
              }
              onConfirmDishNameForImage={(confirmedName) =>
                void triggerRecipeImageGeneration(activeRecipe, {
                  confirmedDishName: confirmedName,
                  forceRegenerate: true,
                })
              }
              onUpdateRecipe={(updated) => {
                activeRecipeVersionRef.current += 1;
                setActiveRecipe(updated);
              }}
              onSaveRecipe={handleSaveRecipe}
              onSignIn={handleSignIn}
              onBackToTranscript={transcription ? () => navigate('transcript') : undefined}
              onOpenLibrary={() => navigate('library')}
            />
          )}

          {currentPage === 'library' && (
            <RecipeLibraryPage
              user={user}
              authReady={authReady}
              recipes={libraryRecipes}
              recipeImagesById={recipeImagesById}
              loading={libraryLoading}
              loadingMore={libraryLoadingMore}
              hasMore={libraryHasMore}
              error={libraryError}
              loadMoreError={libraryLoadMoreError}
              onRetryLoad={() => user && void refreshLibrary(user.uid)}
              onLoadMore={() => void loadMoreLibraryRecipes()}
              onSignIn={handleSignIn}
              onOpenRecipe={(recipe) => {
                setSelectedDetailRecipe(recipe);
                setCurrentPage('detail');
                focusMainContent();
              }}
              onEditRecipe={(recipe) => {
                activeRecipeVersionRef.current += 1;
                setActiveRecipe(recipe);
                setIsEditingSavedRecipe(true);
                setTranscription(null);
                setSaveError(null);
                setSavedNotice(null);
                setCurrentPage('result');
                focusMainContent();
              }}
              onDeleteRecipe={handleDeleteRecipe}
              onGoRecord={() => navigate('record')}
            />
          )}

          {currentPage === 'detail' && selectedDetailRecipe && (
            <RecipeDetailPage
              recipe={selectedDetailRecipe}
              generatedImageDataUrl={recipeImagesById[selectedDetailRecipe.id]?.dataUrl}
              defaultUnitSystem={preferences.unitSystem}
              onBackToLibrary={() => navigate('library')}
              onEditRecipe={(recipe) => {
                activeRecipeVersionRef.current += 1;
                setActiveRecipe(recipe);
                setIsEditingSavedRecipe(true);
                setTranscription(null);
                setSaveError(null);
                setSavedNotice(null);
                setCurrentPage('result');
                focusMainContent();
              }}
              onDeleteRecipe={handleDeleteRecipe}
            />
          )}

          {currentPage === 'settings' && (
            <SettingsPage
              user={user}
              preferences={preferences}
              saving={savingPrefs}
              onSavePreferences={handleSavePreferences}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
            />
          )}
        </Suspense>
      </main>
    </div>
  );
}
