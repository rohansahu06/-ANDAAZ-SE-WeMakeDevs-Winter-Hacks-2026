import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { CookingStep, HeatLevel } from '../../types/recipe';

interface CookingStepsSectionProps {
  steps: CookingStep[];
  aiSuggestions: string[];
  uncertainties: string[];
  onChangeSteps: (nextSteps: CookingStep[]) => void;
}

export function CookingStepsSection({
  steps,
  aiSuggestions,
  uncertainties,
  onChangeSteps,
}: CookingStepsSectionProps) {
  const [editingStepIdx, setEditingStepIdx] = useState<number | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);

  const updateStepAt = (idx: number, patch: Partial<CookingStep>) => {
    onChangeSteps(steps.map((step, i) => (i === idx ? { ...step, ...patch } : step)));
  };

  const addNewStep = () => {
    const nextSteps: CookingStep[] = [
      ...steps,
      {
        stepNumber: steps.length + 1,
        instruction: '',
        durationMinutes: null,
        heatLevel: 'unspecified',
        tip: null,
      },
    ];
    onChangeSteps(nextSteps);
    setStepError(null);
    setEditingStepIdx(nextSteps.length - 1);
  };

  const finishEditingStep = (step: CookingStep) => {
    if (!step.instruction.trim()) {
      setStepError('Please enter a cooking instruction before saving this step.');
      return;
    }
    setStepError(null);
    setEditingStepIdx(null);
  };

  const removeStepAt = (idx: number) => {
    if (steps.length <= 1) return;
    const nextSteps = steps
      .filter((_, i) => i !== idx)
      .map((s, i) => ({ ...s, stepNumber: i + 1 }));
    onChangeSteps(nextSteps);
    setStepError(null);
    setEditingStepIdx(null);
  };

  return (
    <section className="lg:col-span-6 space-y-6">
      <div className="bg-white border border-[#E6DFD5] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-[#231C18]">Cooking Sequence</h2>
          <button
            type="button"
            onClick={addNewStep}
            className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 text-xs font-medium border border-[#D4C7B8] text-[#231C18] rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Step</span>
          </button>
        </div>
        <ol className="space-y-4">
          {steps.map((step, idx) => (
            <li key={step.stepNumber} className="flex gap-3.5 items-start">
              <span className="w-7 h-7 rounded-lg bg-[#FAF8F4] border border-[#E6DFD5] text-xs font-semibold text-[#231C18] flex items-center justify-center shrink-0 tabular-nums mt-0.5">
                {step.stepNumber}
              </span>
              {editingStepIdx === idx ? (
                <div className="flex-1 space-y-2 bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg p-3">
                  <label htmlFor={`edit-step-${idx}`} className="sr-only">
                    Step {step.stepNumber} instruction
                  </label>
                  <textarea
                    id={`edit-step-${idx}`}
                    rows={2}
                    maxLength={600}
                    value={step.instruction}
                    onChange={(e) => {
                      updateStepAt(idx, { instruction: e.target.value });
                      if (stepError) setStepError(null);
                    }}
                    aria-invalid={Boolean(stepError)}
                    aria-describedby={stepError ? `edit-step-error-${idx}` : undefined}
                    className="w-full p-2 rounded border border-[#D4C7B8] bg-white text-sm text-[#231C18]"
                  />
                  {stepError && (
                    <p id={`edit-step-error-${idx}`} role="alert" className="text-xs font-medium text-[#8C2F2B]">
                      {stepError}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Step ${step.stepNumber} heat level`}
                      value={step.heatLevel}
                      onChange={(e) => updateStepAt(idx, { heatLevel: e.target.value as HeatLevel })}
                      className="h-9 px-2 rounded border border-[#D4C7B8] bg-white text-xs text-[#231C18]"
                    >
                      <option value="unspecified">Heat: as spoken</option>
                      <option value="low">Low heat</option>
                      <option value="medium">Medium heat</option>
                      <option value="high">High heat</option>
                      <option value="simmer">Simmer</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={720}
                      aria-label={`Step ${step.stepNumber} duration in minutes`}
                      placeholder="Minutes"
                      value={step.durationMinutes ?? ''}
                      onChange={(e) =>
                        updateStepAt(idx, {
                          durationMinutes:
                            e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-24 h-9 px-2 rounded border border-[#D4C7B8] bg-white text-xs text-[#231C18] tabular-nums"
                    />
                    <div className="ml-auto flex items-center gap-2">
                      {steps.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeStepAt(idx)}
                          aria-label={`Remove step ${step.stepNumber}`}
                          className="p-2 text-xs text-[#8C2F2B] hover:bg-white rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => finishEditingStep(step)}
                        className="px-3 h-9 text-xs font-semibold bg-[#231C18] text-white rounded cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-sm text-[#231C18] leading-relaxed">
                      {step.instruction || 'Untitled cooking step'}
                    </p>
                    <p className="text-xs text-[#5C4D43]">
                      {step.heatLevel !== 'unspecified' ? `Heat: ${step.heatLevel}` : 'Heat: as spoken'}
                      {step.durationMinutes !== null ? ` · ~${step.durationMinutes} min` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStepError(null);
                      setEditingStepIdx(idx);
                    }}
                    aria-label={`Edit step ${step.stepNumber}`}
                    className="min-h-[36px] px-2 text-xs font-medium text-[#5C4D43] hover:text-[#231C18] cursor-pointer shrink-0"
                  >
                    Edit
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>

      {aiSuggestions.length > 0 && (
        <div className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-xl p-6 space-y-2">
          <h3 className="text-sm font-semibold text-[#231C18]">
            Optional Beginner Notes (AI Suggestions — Not Spoken by Cook)
          </h3>
          <ul className="space-y-1.5 text-xs text-[#5C4D43] list-disc pl-4">
            {aiSuggestions.map((tip, i) => (
              <li key={i}>{tip}</li>
            ))}
          </ul>
        </div>
      )}

      {uncertainties.length > 0 && (
        <div className="bg-white border border-[#E6DFD5] rounded-xl p-6 space-y-2">
          <h3 className="text-sm font-semibold text-[#231C18]">Flagged Uncertainties</h3>
          <ul className="space-y-1.5 text-xs text-[#5C4D43] list-disc pl-4">
            {uncertainties.map((u, i) => (
              <li key={i}>{u}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
