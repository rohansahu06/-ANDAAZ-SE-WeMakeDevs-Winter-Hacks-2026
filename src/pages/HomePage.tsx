import { ArrowRight, Mic } from 'lucide-react';
import { memo } from 'react';
import { CulinaryImage } from '../components/CulinaryImage';
import { HeroPhotoCarousel } from '../components/HeroPhotoCarousel';
import { ProvenanceLabel } from '../components/ProvenanceBadge';
import type { AppPage } from '../types/recipe';

interface HomePageProps {
  onNavigate: (page: AppPage) => void;
  reducedMotion?: boolean;
}

export const HomePage = memo(function HomePage({ onNavigate, reducedMotion = false }: HomePageProps) {
  return (
    <div className="space-y-20 pb-20">
      {/* Hero Section — Real Intergenerational Indian Home Cooking */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium tracking-wide text-[#735743]">
              Traditional Indian Home Cooking · Voice-First Recipe Intelligence
            </p>
            <h1
              className="font-display text-4xl sm:text-5xl font-semibold text-[#231C18] leading-[1.12] tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              From Grandma&apos;s Andaaz to Perfect Measurements.
            </h1>
            <p className="text-base text-[#5C4D43] leading-relaxed max-w-xl">
              Record spoken cooking instructions in Hindi, English, or Hinglish. ANDAAZ SE transcribes
              every ingredient and step verbatim, converts household vessels using ingredient-specific
              density, and clearly separates spoken facts from estimates.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('record')}
                className="inline-flex items-center gap-2 min-h-[44px] px-6 py-3 text-sm font-medium bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                <span>Record a Recipe</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="inline-flex items-center gap-2 min-h-[44px] px-6 py-3 text-sm font-medium bg-white text-[#231C18] border border-[#D4C7B8] rounded-lg hover:bg-[#F3EFE8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Explore Recipes</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroPhotoCarousel reducedMotion={reducedMotion} />
          </div>
        </div>
      </section>

      {/* Three Deliberate Stages — Grounded in Real Kitchen Craft & Handwritten Notebooks */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 border-t border-[#E6DFD5] pt-14">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#231C18] mb-2">
            Three deliberate stages from kitchen voice to reliable recipe
          </h2>
          <p className="text-sm text-[#5C4D43] leading-relaxed">
            Built so home cooks can share oral craft and family notebooks naturally without pausing to
            weigh every pinch on a digital scale.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article className="bg-white border border-[#E6DFD5] rounded-xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-[#EFE9DF]">
              <CulinaryImage
                imageKey="uploaded_chulha_roti"
                sizes="(max-width: 768px) 92vw, 380px"
                className="w-full h-full object-cover object-center"
              />
            </div>
            <div className="p-6 space-y-2 flex-1 flex flex-col justify-between">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#735743] tabular-nums">01. Capture</p>
                <h3 className="font-display text-lg font-semibold text-[#231C18]">
                  Record lived kitchen intuition
                </h3>
                <p className="text-sm text-[#5C4D43] leading-relaxed">
                  Capture spoken Hindi, English, or Hinglish instructions in the studio with pause,
                  resume, and playback—or transcribe a family voice note.
                </p>
              </div>
              <p className="pt-3 text-[11px] text-[#735743]">
                Real Kitchen Process Photo · Chulha flatbread craft
              </p>
            </div>
          </article>

          <article className="bg-white border border-[#E6DFD5] rounded-xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-[#EFE9DF]">
              <CulinaryImage
                imageKey="uploaded_cookbook_mutton_notes"
                sizes="(max-width: 768px) 92vw, 380px"
                className="w-full h-full object-cover object-center"
              />
            </div>
            <div className="p-6 space-y-2 flex-1 flex flex-col justify-between">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#735743] tabular-nums">02. Understand</p>
                <h3 className="font-display text-lg font-semibold text-[#231C18]">
                  Keep handwritten &amp; spoken context
                </h3>
                <p className="text-sm text-[#5C4D43] leading-relaxed">
                  Every quantity retains its original expression alongside density-based katori,
                  mutthi, and cup conversions—never flattening recipes into vague averages.
                </p>
              </div>
              <p className="pt-3 text-[11px] text-[#735743]">
                Uploaded Archive Photo · Regional cookbook &amp; handwritten curry notes
              </p>
            </div>
          </article>

          <article className="bg-white border border-[#E6DFD5] rounded-xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-[#EFE9DF]">
              <CulinaryImage
                imageKey="uploaded_chicken_masala_kadai"
                sizes="(max-width: 768px) 92vw, 380px"
                className="w-full h-full object-center object-cover"
              />
            </div>
            <div className="p-6 space-y-2 flex-1 flex flex-col justify-between">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#735743] tabular-nums">03. Preserve</p>
                <h3 className="font-display text-lg font-semibold text-[#231C18]">
                  Cook, verify, and scale cleanly
                </h3>
                <p className="text-sm text-[#5C4D43] leading-relaxed">
                  Clarify uncertain cues without losing the dish, save privately to your family
                  library, and scale servings deterministically at stove time.
                </p>
              </div>
              <p className="pt-3 text-[11px] text-[#735743]">
                Real Dish Photograph · Slow-simmered kadai chicken masala
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* Informal-to-Structured Example */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 border-t border-[#E6DFD5] pt-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-medium text-[#735743]">Measurement Integrity in Practice</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#231C18]">
              Informal spoken Hindi becomes transparent, verifiable kitchen math
            </h2>
            <p className="text-sm text-[#5C4D43] leading-relaxed">
              Instead of silently inventing exact gram weights for phrases like &ldquo;thoda namak&rdquo;,
              ANDAAZ SE marks uncertain items honestly and asks you when clarification helps.
            </p>
            <div className="bg-white border border-[#E6DFD5] rounded-xl p-5 space-y-2">
              <p className="text-xs font-medium text-[#735743]">Original Spoken Instruction</p>
              <blockquote className="font-display text-lg text-[#231C18] leading-snug">
                &ldquo;Ek mutthi chawal lena, thoda namak dalna aur achhe se paka lena.&rdquo;
              </blockquote>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#E6DFD5] rounded-xl divide-y divide-[#E6DFD5]">
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#231C18]">Basmati / Raw Rice (Chawal)</p>
                <p className="text-xs text-[#5C4D43]">
                  Spoken: &ldquo;Ek mutthi chawal&rdquo; · Converted using raw rice density (0.85 g/ml)
                </p>
              </div>
              <div className="sm:text-right space-y-1">
                <p className="text-sm font-semibold text-[#231C18] tabular-nums">
                  1 mutthi (~28–42 g)
                </p>
                <ProvenanceLabel provenance="estimated" />
              </div>
            </div>

            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#231C18]">Salt (Namak)</p>
                <p className="text-xs text-[#5C4D43]">
                  Spoken: &ldquo;Thoda namak&rdquo; · Qualitative cue, not fabricated as grams
                </p>
              </div>
              <div className="sm:text-right space-y-1">
                <p className="text-sm font-semibold text-[#231C18]">To taste / Needs confirmation</p>
                <ProvenanceLabel provenance="unknown" />
              </div>
            </div>

            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#231C18]">Cooking Direction</p>
                <p className="text-xs text-[#5C4D43]">
                  Spoken: &ldquo;Achhe se paka lena&rdquo; · Preserved step with clarity
                </p>
              </div>
              <p className="text-sm text-[#231C18] sm:text-right">
                Cook thoroughly until grains are tender
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Living Family Archive — Handwritten Devanagari & English Journals */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 border-t border-[#E6DFD5] pt-14">
        <div className="bg-white border border-[#E6DFD5] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 border-b lg:border-b-0 lg:border-r border-[#E6DFD5]">
            <figure className="flex flex-col border-b sm:border-b-0 sm:border-r border-[#E6DFD5]">
              <div className="aspect-[4/3] sm:aspect-auto sm:flex-1 bg-[#EFE9DF]">
                <CulinaryImage
                  imageKey="uploaded_devanagari_masala"
                  sizes="(max-width: 640px) 92vw, 280px"
                  className="w-full h-full object-cover"
                />
              </div>
              <figcaption className="px-4 py-2.5 text-[11px] text-[#735743] bg-[#FAF8F4] border-t border-[#E6DFD5]">
                Uploaded Archive Photo · Devanagari &ldquo;Kachcha Masala&rdquo; spice ratios
              </figcaption>
            </figure>

            <figure className="flex flex-col">
              <div className="aspect-[4/3] sm:aspect-auto sm:flex-1 bg-[#EFE9DF]">
                <CulinaryImage
                  imageKey="uploaded_biryani_journal"
                  sizes="(max-width: 640px) 92vw, 280px"
                  className="w-full h-full object-cover"
                />
              </div>
              <figcaption className="px-4 py-2.5 text-[11px] text-[#735743] bg-[#FAF8F4] border-t border-[#E6DFD5]">
                Uploaded Archive Photo · Aged Chicken Biryani &amp; Sindhi Fried notebook
              </figcaption>
            </figure>
          </div>

          <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center space-y-4">
            <p className="text-xs font-medium text-[#735743]">Built for Real Households</p>
            <h2 className="font-display text-2xl font-semibold text-[#231C18]">
              Keep the cook&apos;s own words alongside measurements a beginner can trust
            </h2>
            <p className="text-sm text-[#5C4D43] leading-relaxed">
              Whether a recipe arrives as spoken Hinglish over the stove or ink on aging ruled paper
              in Devanagari or English, ANDAAZ SE preserves original notes separately from verified
              edits and household vessel calibration.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('record')}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium bg-[#231C18] text-white rounded-lg hover:bg-[#3A2F28] transition-colors cursor-pointer"
              >
                <span>Open Voice Recording Studio</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="max-w-6xl mx-auto px-4 sm:px-6 border-t border-[#E6DFD5] pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#5C4D43]">
        <div>
          <span className="font-display font-semibold text-[#231C18]">ANDAAZ SE</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span>From Grandma&apos;s Andaaz to Perfect Measurements</span>
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="min-h-[44px] px-2 inline-flex items-center hover:text-[#231C18] cursor-pointer"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('record')}
            className="min-h-[44px] px-2 inline-flex items-center hover:text-[#231C18] cursor-pointer"
          >
            Record Studio
          </button>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="min-h-[44px] px-2 inline-flex items-center hover:text-[#231C18] cursor-pointer"
          >
            Recipe Library
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="min-h-[44px] px-2 inline-flex items-center hover:text-[#231C18] cursor-pointer"
          >
            Settings &amp; Privacy
          </button>
        </nav>
      </footer>
    </div>
  );
});
