import { Utensils } from 'lucide-react';
import { useState } from 'react';
import { CULINARY_IMAGES } from '../lib/culinaryAssets';
import type { CulinaryImageKey } from '../types/recipe';

interface CulinaryImageProps {
  imageKey: CulinaryImageKey;
  altOverride?: string;
  className?: string;
  priority?: boolean;
  sizes?: string;
}

export function CulinaryImage({
  imageKey,
  altOverride,
  className = '',
  priority = false,
  sizes = '(max-width: 768px) 92vw, 600px',
}: CulinaryImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const asset = CULINARY_IMAGES[imageKey] ?? CULINARY_IMAGES.indian_spices_ingredients;
  const failed = failedSrc === asset.src;

  if (failed) {
    return (
      <div
        role="img"
        aria-label={altOverride ?? asset.alt}
        className={`bg-[#EFE9DF] border border-[#E0D6C8] flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        <Utensils className="w-7 h-7 text-[#735743] mb-2" aria-hidden="true" />
        <p className="text-xs font-medium text-[#5C4D43] max-w-xs">{asset.caption}</p>
      </div>
    );
  }

  return (
    <picture className="contents">
      <source type="image/webp" srcSet={asset.webpSrcSet} sizes={sizes} />
      <img
        src={asset.src}
        width={asset.width}
        height={asset.height}
        alt={altOverride ?? asset.alt}
        referrerPolicy="no-referrer"
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onError={() => setFailedSrc(asset.src)}
        className={className}
      />
    </picture>
  );
}
