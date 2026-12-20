import { describe, expect, it } from 'vitest';
import { analyzeTranscriptUncertainties } from '../src/domain/transcriptAnalyzer';

describe('Transcript Uncertainty Analyzer', () => {
  it('flags inaudible speech markers and qualitative Hinglish phrases', () => {
    const result = analyzeTranscriptUncertainties(
      'Do mutthi chawal lena, [inaudible] aur thoda sa namak dalna.'
    );

    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.uncertainTokens.some((t) => t.category === 'speech')).toBe(true);
    expect(result.uncertainTokens.some((t) => t.text.toLowerCase().includes('mutthi'))).toBe(true);
    expect(result.uncertainTokens.some((t) => t.text.toLowerCase().includes('thoda'))).toBe(true);
  });

  it('warns on empty or ultra-short transcripts', () => {
    const empty = analyzeTranscriptUncertainties('   ');
    expect(empty.warnings[0]).toContain('No speech');

    const brief = analyzeTranscriptUncertainties('Add rice');
    expect(brief.warnings[0]).toContain('very short');
  });

  it('deduplicates bracketed speech markers like [inaudible] and flags regional Hinglish quantities', () => {
    const res = analyzeTranscriptUncertainties(
      'Lagbhag ek pao paneer aur ek gaddi palak lena, [inaudible] halka sa namak dalna.'
    );

    const speechTokens = res.uncertainTokens.filter((t) => t.category === 'speech');
    expect(speechTokens).toHaveLength(1);
    expect(speechTokens[0].text.toLowerCase()).toBe('[inaudible]');

    const texts = res.uncertainTokens.map((t) => t.text.toLowerCase());
    expect(texts).toContain('lagbhag');
    expect(texts).toContain('pao');
    expect(texts).toContain('gaddi');
    expect(texts).toContain('halka sa');
  });

  it('detects Devanagari Hindi household vessels and vague cues cleanly', () => {
    const res = analyzeTranscriptUncertainties(
      '१ कटोरी अरहर दाल, थोड़ा सा नमक, [inaudible] स्वादानुसार हल्दी और अंदाज़ से पानी डालें।'
    );

    const texts = res.uncertainTokens.map((t) => t.text);
    expect(texts).toContain('कटोरी');
    expect(texts).toContain('थोड़ा सा');
    expect(texts).toContain('स्वादानुसार');
    expect(texts).toContain('अंदाज़ से');
    expect(res.uncertainTokens.some((t) => t.category === 'speech')).toBe(true);
    expect(res.warnings.length).toBeGreaterThanOrEqual(1);
  });

  it('flags precomposed Devanagari nukta variants (U+095C) emitted by speech transcription', () => {
    const res = analyzeTranscriptUncertainties(
      'दो कटोरी पोहा, थो\u095cा क\u095dी पत्ता और स्वादानुसार नमक डालें।'
    );

    const texts = res.uncertainTokens.map((t) => t.text.normalize('NFD'));
    expect(texts).toContain('थोड़ा'.normalize('NFD'));
    expect(texts).toContain('कटोरी'.normalize('NFD'));
    expect(texts).toContain('स्वादानुसार'.normalize('NFD'));
  });
});
