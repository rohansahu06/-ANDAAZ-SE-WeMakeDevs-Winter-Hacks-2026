import type { UncertainToken } from '../types/recipe';

const SPEECH_UNCERTAINTY_REGEX = /(\[inaudible\]|\[unclear\]|\binaudible\b|\bunclear\b)/gi;

const VAGUE_QUANTITY_PATTERNS: Array<{ regex: RegExp; reason: string; category: UncertainToken['category'] }> = [
  {
    regex: /\b(thoda\s*sa|thodi\s*si|thoda|thodi|halka\s*sa)\b/gi,
    reason: 'Qualitative Hindi expression ("a little") — requires confirmation or remains to-taste.',
    category: 'quantity',
  },
  {
    regex: /\b(swaad\s*anusar|swad\s*anusar|to\s*taste)\b/gi,
    reason: 'Seasoning to taste — intentionally left unscaled unless you enter an amount.',
    category: 'quantity',
  },
  {
    regex: /\b(zaroorat\s*ke\s*hisaab\s*se|zarurat\s*ke\s*hisab\s*se|jitna\s*chahiye|as\s*needed|andaaz\s*se|andaz\s*se|lagbhag|kareeb)\b/gi,
    reason: 'Approximate or intuitive home-cooking cue — exact quantity was not strictly measured.',
    category: 'quantity',
  },
  {
    regex: /\b(katori|mutthi|muthi|chutki|chammach|chamach|glass|gilas|pao|pav|gaddi|gathi)\b/gi,
    reason: 'Household vessel or regional measure — converted using ingredient density and katori calibration.',
    category: 'unit',
  },
  {
    regex: new RegExp('(थोड़ा\\s*सा|थोड़ी\\s*सी|हल्का\\s*सा|थोड़ा|थोड़ी)'.normalize('NFD'), 'g'),
    reason: 'Qualitative Hindi expression ("थोड़ा सा") — requires confirmation or remains to-taste.',
    category: 'quantity',
  },
  {
    regex: new RegExp('(स्वादानुसार|स्वाद\\s*अनुसार)'.normalize('NFD'), 'g'),
    reason: 'Seasoning to taste (स्वादानुसार) — intentionally left unscaled unless you enter an amount.',
    category: 'quantity',
  },
  {
    regex: new RegExp('(जरूरत\\s*के\\s*हिसाब\\s*से|अंदाज़\\s*से|अंदाज\\s*से|लगभग|करीब)'.normalize('NFD'), 'g'),
    reason: 'Approximate Hindi home-cooking cue — exact quantity was not strictly measured.',
    category: 'quantity',
  },
  {
    regex: new RegExp('(कटोरी|मुट्ठी|चुटकी|चम्मच|गिलास|पाव|गड्डी)'.normalize('NFD'), 'g'),
    reason: 'Household Indian vessel or regional measure — converted using ingredient density and katori calibration.',
    category: 'unit',
  },
];

export function analyzeTranscriptUncertainties(transcript: string): {
  uncertainTokens: UncertainToken[];
  warnings: string[];
} {
  const trimmed = transcript.trim();
  if (!trimmed) {
    return {
      uncertainTokens: [],
      warnings: ['No speech was detected in the audio recording.'],
    };
  }

  const tokens: UncertainToken[] = [];
  const seen = new Set<string>();
  const warnings: string[] = [];

  const speechMatches = trimmed.match(SPEECH_UNCERTAINTY_REGEX);
  if (speechMatches) {
    for (const match of speechMatches) {
      const normalized = match.toLowerCase().replace(/[[\]]/g, '');
      const key = `speech:${normalized}`;
      if (!seen.has(key)) {
        seen.add(key);
        tokens.push({
          text: match,
          reason: 'Audio segment was unclear or partially masked by background noise. Please review and edit.',
          category: 'speech',
        });
      }
    }
    warnings.push('Some spoken words were marked unclear due to audio noise or low volume.');
  }

  // NFD normalizes precomposed Devanagari nukta characters (e.g. U+095C vs U+0921+U+093C).
  const normalizedTranscript = trimmed.normalize('NFD');

  for (const pattern of VAGUE_QUANTITY_PATTERNS) {
    const matches = normalizedTranscript.match(pattern.regex);
    if (matches) {
      for (const match of matches) {
        const normalized = match.trim();
        const key = `${pattern.category}:${normalized.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          tokens.push({
            text: normalized,
            reason: pattern.reason,
            category: pattern.category,
          });
        }
      }
    }
  }

  if (trimmed.split(/\s+/).length < 4) {
    warnings.push('Transcript is very short; verify that all ingredients and cooking steps were captured.');
  }

  return {
    uncertainTokens: tokens,
    warnings: Array.from(new Set(warnings)),
  };
}
