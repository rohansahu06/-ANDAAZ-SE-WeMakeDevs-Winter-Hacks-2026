import type { UserPreferences } from '../types/recipe';

export const DEFAULT_PREFERENCES: Omit<UserPreferences, 'ownerId'> = {
  preferredLanguage: 'hinglish',
  unitSystem: 'both',
  defaultServings: 4,
  katoriMl: 150,
  storeTranscriptHistory: true,
  reducedMotion: false,
};
