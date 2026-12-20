import type { User } from 'firebase/auth';
import { CheckCircle2, LogOut, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { parseFriendlyErrorMessage } from '../lib/errorMessage';
import type { RecipeLanguage, UnitSystem, UserPreferences } from '../types/recipe';

interface SettingsPageProps {
  user: User | null;
  preferences: Omit<UserPreferences, 'ownerId' | 'updatedAt'>;
  saving: boolean;
  onSavePreferences: (
    next: Omit<UserPreferences, 'ownerId' | 'updatedAt'>
  ) => Promise<void>;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsPage({
  user,
  preferences,
  saving,
  onSavePreferences,
  onSignIn,
  onSignOut,
}: SettingsPageProps) {
  const [prevPreferences, setPrevPreferences] = useState(preferences);
  const [form, setForm] = useState(preferences);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (preferences !== prevPreferences) {
    setPrevPreferences(preferences);
    setForm(preferences);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);

    if (!Number.isFinite(form.katoriMl) || form.katoriMl < 60 || form.katoriMl > 400) {
      setError('Katori capacity must be between 60 ml and 400 ml.');
      return;
    }
    if (!Number.isFinite(form.defaultServings) || form.defaultServings < 1 || form.defaultServings > 24) {
      setError('Default serving count must be between 1 and 24.');
      return;
    }

    const sanitized = {
      ...form,
      katoriMl: Math.round(form.katoriMl),
      defaultServings: Math.round(form.defaultServings),
    };

    try {
      await onSavePreferences(sanitized);
      setForm(sanitized);
      setSavedNotice(
        user
          ? 'Preferences saved to your Firestore profile.'
          : 'Preferences updated for this session. Sign in with Google to sync across devices.'
      );
    } catch (err) {
      setError(parseFriendlyErrorMessage(err, 'Unable to save preferences.'));
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <p className="text-xs font-medium text-[#735743]">Settings &amp; Privacy</p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#231C18]">
          Measurement calibration &amp; account controls
        </h1>
      </div>

      {/* Account Card */}
      <section className="bg-white border border-[#E6DFD5] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#231C18]">
            {user ? `Signed in as ${user.displayName || user.email}` : 'Not signed in'}
          </h2>
          <p className="text-xs text-[#5C4D43] mt-1">
            {user
              ? `${user.email} · Saved recipes and preferences sync privately in Firestore.`
              : 'Sign in with Google to persist saved recipes and calibrated katori preferences across sessions.'}
          </p>
        </div>

        {user ? (
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium border border-[#D4C7B8] rounded-lg text-[#231C18] hover:bg-[#FAF8F4] cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] cursor-pointer"
          >
            Sign in with Google
          </button>
        )}
      </section>

      {/* Working Preferences Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-[#E6DFD5] rounded-xl p-6 space-y-6"
      >
        <h2 className="font-display text-xl font-semibold text-[#231C18]">
          Cooking &amp; Accessibility Preferences
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label htmlFor="pref-language" className="block text-xs font-medium text-[#5C4D43] mb-1.5">
              Default recording language
            </label>
            <select
              id="pref-language"
              value={form.preferredLanguage}
              onChange={(e) =>
                setForm({ ...form, preferredLanguage: e.target.value as RecipeLanguage })
              }
              className="w-full h-11 px-3 rounded-lg border border-[#D4C7B8] text-sm text-[#231C18] bg-white"
            >
              <option value="hinglish">Hinglish (Hindi + English)</option>
              <option value="hi">Hindi</option>
              <option value="en">English</option>
              <option value="auto">Auto-detect</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-units" className="block text-xs font-medium text-[#5C4D43] mb-1.5">
              Preferred unit display
            </label>
            <select
              id="pref-units"
              value={form.unitSystem}
              onChange={(e) =>
                setForm({ ...form, unitSystem: e.target.value as UnitSystem })
              }
              className="w-full h-11 px-3 rounded-lg border border-[#D4C7B8] text-sm text-[#231C18] bg-white"
            >
              <option value="both">Both household &amp; metric (g / ml)</option>
              <option value="metric">Metric estimates (g / ml)</option>
              <option value="household">Household measures (katori / chammach)</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-katori" className="block text-xs font-medium text-[#5C4D43] mb-1.5">
              Your kitchen katori capacity (ml)
            </label>
            <input
              id="pref-katori"
              type="number"
              min={60}
              max={400}
              value={form.katoriMl}
              onChange={(e) => {
                setForm({ ...form, katoriMl: e.target.value === '' ? 0 : Number(e.target.value) });
                if (error) setError(null);
              }}
              className="w-full h-11 px-3 rounded-lg border border-[#D4C7B8] text-sm text-[#231C18] tabular-nums"
            />
            <p className="text-xs text-[#5C4D43] mt-1">
              Standard Indian steel katori averages 150 ml (small: 100 ml, large: 200 ml).
            </p>
          </div>

          <div>
            <label htmlFor="pref-servings" className="block text-xs font-medium text-[#5C4D43] mb-1.5">
              Default serving count when unstated
            </label>
            <input
              id="pref-servings"
              type="number"
              min={1}
              max={24}
              value={form.defaultServings}
              onChange={(e) => {
                setForm({
                  ...form,
                  defaultServings: e.target.value === '' ? 0 : Number(e.target.value),
                });
                if (error) setError(null);
              }}
              className="w-full h-11 px-3 rounded-lg border border-[#D4C7B8] text-sm text-[#231C18] tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-[#E6DFD5]">
          <label className="flex items-center gap-3 min-h-[44px] py-1 cursor-pointer">
            <input
              type="checkbox"
              checked={form.storeTranscriptHistory}
              onChange={(e) => setForm({ ...form, storeTranscriptHistory: e.target.checked })}
              className="w-4 h-4 accent-[#B55233] shrink-0"
            />
            <span className="text-sm text-[#231C18]">
              Save transcript text (original and corrected) with recipes — when unchecked, only
              structured ingredients and cooking steps are stored
            </span>
          </label>

          <label className="flex items-center gap-3 min-h-[44px] py-1 cursor-pointer">
            <input
              type="checkbox"
              checked={form.reducedMotion}
              onChange={(e) => setForm({ ...form, reducedMotion: e.target.checked })}
              className="w-4 h-4 accent-[#B55233] shrink-0"
            />
            <span className="text-sm text-[#231C18]">
              Minimize interface transitions and waveform motion
            </span>
          </label>
        </div>

        {error && (
          <p role="alert" className="text-sm text-[#8C2F2B] font-medium">
            {error}
          </p>
        )}

        {savedNotice && (
          <p role="status" className="text-sm text-[#2D6A4F] font-medium inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>{savedNotice}</span>
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* Honest Privacy & Audio Processing Disclosure */}
      <section className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-[#231C18]">
          <ShieldCheck className="w-5 h-5 text-[#2D6A4F]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">
            Audio &amp; Recipe Privacy Disclosure
          </h2>
        </div>
        <ul className="space-y-2 text-xs text-[#5C4D43] leading-relaxed list-disc pl-5">
          <li>
            <strong>In-browser audio lifecycle:</strong> Your microphone recording stays in browser
            memory for playback and is cleared immediately when you click Delete Recording or close
            the studio.
          </li>
          <li>
            <strong>Stateless server processing:</strong> Audio is transmitted over HTTPS to our
            Express server and processed via Google Gemini (<code>gemini-3.5-transcribe</code> and{' '}
            <code>gemini-4-hydrogen</code>) with <code>store: false</code> so raw audio is not
            retained on disk or in external object storage.
          </li>
          <li>
            <strong>Your saved library:</strong> Only recipes and preferences you explicitly choose to
            save are written to Firebase Firestore under your authenticated UID. Disabling
            transcript storage clears both original and corrected transcripts when saving while
            keeping structured recipe data intact, and deleting a recipe permanently removes it.
          </li>
        </ul>
      </section>
    </div>
  );
}
