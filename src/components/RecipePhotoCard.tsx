import { AlertCircle, Camera, ChevronDown, ChevronUp, Loader2, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import {
  CULINARY_IMAGES,
  getImageAuthenticitySummary,
  isSafeImageDataUrl,
} from '../lib/culinaryAssets';
import type { CulinaryImageKey, RecipeImageMetadata } from '../types/recipe';
import { CulinaryImage } from './CulinaryImage';

interface RecipePhotoCardProps {
  title: string;
  fallbackImageKey: CulinaryImageKey;
  generatedDataUrl?: string | null;
  imageMetadata?: RecipeImageMetadata;
  generating?: boolean;
  materiallyChanged?: boolean;
  onRetry?: () => void;
  onConfirmDishName?: (confirmedName: string) => void;
}

export function RecipePhotoCard({
  title,
  fallbackImageKey,
  generatedDataUrl,
  imageMetadata,
  generating = false,
  materiallyChanged = false,
  onRetry,
  onConfirmDishName,
}: RecipePhotoCardProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [prevTitle, setPrevTitle] = useState(title);
  const [dishInput, setDishInput] = useState(title);
  const [dishValidationError, setDishValidationError] = useState<string | null>(null);

  if (title !== prevTitle) {
    setPrevTitle(title);
    setDishInput(title);
    setDishValidationError(null);
  }

  const fallbackAsset = CULINARY_IMAGES[fallbackImageKey] ?? CULINARY_IMAGES.indian_spices_ingredients;

  const imgLoadFailed = Boolean(generatedDataUrl && failedUrl === generatedDataUrl);
  const hasValidGeneratedImage =
    imageMetadata?.source === 'ai_generated' &&
    isSafeImageDataUrl(generatedDataUrl) &&
    !imgLoadFailed;

  if (generating) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="h-full min-h-[260px] bg-[#FAF8F4] flex flex-col items-center justify-center p-6 text-center space-y-3"
      >
        <Loader2 className="w-7 h-7 text-[#9C4429] animate-spin" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[#231C18]">
            Creating your recipe photograph...
          </p>
          <p className="text-xs text-[#5C4D43] max-w-xs">
            You can review ingredients, adjust measurements, or save your recipe while this completes.
          </p>
        </div>
      </div>
    );
  }

  if (hasValidGeneratedImage) {
    return (
      <div className="h-full flex flex-col bg-[#FAF8F4]">
        <div className="aspect-[4/3] w-full overflow-hidden bg-[#EFE9DF]">
          <img
            src={generatedDataUrl}
            width={1200}
            height={900}
            alt={imageMetadata?.altText || `${title} — AI-generated dish image`}
            referrerPolicy="no-referrer"
            decoding="async"
            onError={() => setFailedUrl(generatedDataUrl ?? null)}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="px-4 py-2.5 border-t border-[#E6DFD5] space-y-2 text-xs text-[#5C4D43]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#2D6A4F]">
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>AI-generated image</span>
            </span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[36px] inline-flex items-center gap-1 font-medium text-[#9C4429] hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>{materiallyChanged ? 'Update photo for edited recipe' : 'Regenerate Photo'}</span>
              </button>
            )}
          </div>
          {imageMetadata?.cameraAngle && (
            <p className="text-[11px] text-[#735743]">
              Framing: {imageMetadata.cameraAngle}
              {imageMetadata.lensSpec ? ` · ${imageMetadata.lensSpec}` : ''}
            </p>
          )}
        </div>
      </div>
    );
  }

  const isAmbiguous = imageMetadata?.status === 'ambiguous';
  const isPaidGate = imageMetadata?.errorCode === 'PAID_KEY_REQUIRED';
  const isRealUploadedPhoto = fallbackAsset.imageType === 'uploaded';
  const honestyLabel = isRealUploadedPhoto
    ? getImageAuthenticitySummary(fallbackAsset)
    : `AI-generated image · Reference`;

  return (
    <div className="h-full flex flex-col bg-[#FAF8F4]">
      <div className="aspect-[4/3] w-full overflow-hidden bg-[#EFE9DF]">
        <CulinaryImage
          imageKey={fallbackAsset.key}
          sizes="(max-width: 768px) 92vw, 480px"
          altOverride={
            isRealUploadedPhoto
              ? `${title} — ${fallbackAsset.alt}`
              : `${title} — AI-generated culinary reference image`
          }
          className="w-full h-full object-cover"
        />
      </div>

      <div className="p-4 border-t border-[#E6DFD5] space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`font-medium ${
              isRealUploadedPhoto ? 'text-[#2D6A4F]' : 'text-[#735743]'
            }`}
          >
            {honestyLabel}
            {imgLoadFailed ? ' · Image delivery fallback' : ''}
          </span>
          {onRetry && !isAmbiguous && !isPaidGate && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[36px] inline-flex items-center gap-1 font-semibold text-[#9C4429] hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Photo</span>
            </button>
          )}
        </div>

        {isAmbiguous && onConfirmDishName && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = dishInput.trim();
              if (trimmed.length < 3) {
                setDishValidationError('Please enter at least 3 characters to identify the dish.');
                return;
              }
              setDishValidationError(null);
              onConfirmDishName(trimmed);
            }}
            className="bg-white border border-[#E5CF9F] rounded-lg p-3 space-y-2"
          >
            <p className="text-[#6E4911] font-medium">
              {imageMetadata?.errorMessage ||
                'Confirm the exact dish name before creating a photograph.'}
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={dishInput}
                onChange={(e) => {
                  setDishInput(e.target.value);
                  if (dishValidationError) setDishValidationError(null);
                }}
                aria-label="Confirm dish name for photograph"
                aria-invalid={Boolean(dishValidationError)}
                aria-describedby={dishValidationError ? 'dish-confirm-error' : undefined}
                placeholder="e.g. Chhattisgarhi Chicken Curry"
                className="flex-1 h-11 px-3 rounded border border-[#D4C7B8] text-xs text-[#231C18]"
              />
              <button
                type="submit"
                className="px-3.5 min-h-[44px] text-xs font-semibold bg-[#B55233] text-white rounded hover:bg-[#9C4429] cursor-pointer"
              >
                Confirm
              </button>
            </div>
            {dishValidationError && (
              <p id="dish-confirm-error" role="alert" className="text-xs font-medium text-[#8C2F2B]">
                {dishValidationError}
              </p>
            )}
          </form>
        )}

        {!isAmbiguous && (imageMetadata?.errorMessage || imgLoadFailed) && (
          <div className="flex items-start gap-2 text-[#5C4D43]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#735743]" aria-hidden="true" />
            <p className="leading-relaxed">
              {imgLoadFailed
                ? 'Generated photograph could not be displayed, so a reference image is shown.'
                : imageMetadata?.errorMessage}
            </p>
          </div>
        )}

        {imageMetadata?.prompt && (
          <div>
            <button
              type="button"
              onClick={() => setShowPrompt((prev) => !prev)}
              aria-expanded={showPrompt}
              className="inline-flex items-center gap-1 font-medium text-[#5C4D43] hover:text-[#231C18] cursor-pointer"
            >
              <span>{showPrompt ? 'Hide dish photography prompt' : 'View dish photography prompt'}</span>
              {showPrompt ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
            {showPrompt && (
              <div className="mt-2 p-2.5 bg-white border border-[#E6DFD5] rounded text-[11px] text-[#5C4D43] leading-relaxed space-y-1">
                {imageMetadata.cameraAngle && (
                  <p className="font-medium text-[#231C18]">
                    Composition: {imageMetadata.cameraAngle}
                    {imageMetadata.lensSpec ? ` · ${imageMetadata.lensSpec}` : ''}
                  </p>
                )}
                <p>{imageMetadata.prompt}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
