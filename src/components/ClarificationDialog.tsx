import { X } from 'lucide-react';
import { useRef, useState } from 'react';
import { CULINARY_UNIT_OPTIONS, formatMetricEstimate } from '../domain/measurements';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';
import type { IngredientItem } from '../types/recipe';

interface ClarificationDialogProps {
  ingredient: IngredientItem | null;
  defaultKatoriMl: number;
  onClose: () => void;
  onConfirm: (update: {
    quantity: number | null;
    unit: string;
    keepUnknown?: boolean;
    katoriMl?: number;
    userNote?: string;
  }) => void;
}

export function ClarificationDialog({
  ingredient,
  defaultKatoriMl,
  onClose,
  onConfirm,
}: ClarificationDialogProps) {
  const [quantityText, setQuantityText] = useState('');
  const [unit, setUnit] = useState('g');
  const [katoriMl, setKatoriMl] = useState(defaultKatoriMl);
  const [userNote, setUserNote] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const qtyInputRef = useRef<HTMLInputElement | null>(null);

  const dialogSyncKey = ingredient ? `${ingredient.id}:${defaultKatoriMl}` : null;
  const [prevDialogSyncKey, setPrevDialogSyncKey] = useState<string | null>(null);
  if (dialogSyncKey !== prevDialogSyncKey) {
    setPrevDialogSyncKey(dialogSyncKey);
    if (ingredient) {
      setQuantityText(ingredient.quantity !== null ? String(ingredient.quantity) : '');
      setUnit(
        CULINARY_UNIT_OPTIONS.some((opt) => opt.value === ingredient.unit)
          ? ingredient.unit
          : 'g'
      );
      setKatoriMl(defaultKatoriMl);
      setUserNote(ingredient.userNote || '');
      setValidationError(null);
    }
  }

  useDialogFocusTrap({
    active: Boolean(ingredient),
    containerRef: dialogRef,
    initialFocusRef: qtyInputRef,
    onClose,
  });

  if (!ingredient) return null;

  const handleConfirmEstimate = () => {
    if (ingredient.quantity === null || ingredient.quantity <= 0) {
      setValidationError('No base numeric quantity exists to confirm. Enter an amount or keep it unknown.');
      return;
    }
    const clampedKatori = Math.min(400, Math.max(60, Math.round(katoriMl || defaultKatoriMl)));
    onConfirm({
      quantity: ingredient.quantity,
      unit: ingredient.unit,
      katoriMl: clampedKatori,
      userNote: userNote.trim(),
    });
  };

  const handleSaveCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(quantityText);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setValidationError('Enter a positive number, or choose "Leave Unknown / To Taste".');
      return;
    }
    const clampedKatori = Math.min(400, Math.max(60, Math.round(katoriMl || defaultKatoriMl)));
    onConfirm({
      quantity: parsed,
      unit,
      katoriMl: clampedKatori,
      userNote: userNote.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#231C18]/50 flex items-center justify-center p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="clarify-dialog-title"
        className="w-full max-w-lg bg-white border border-[#E6DFD5] rounded-xl p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <p className="text-xs font-medium text-[#735743] mb-1">Measurement Verification</p>
            <h2 id="clarify-dialog-title" className="font-display text-xl font-semibold text-[#231C18]">
              {ingredient.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close clarification dialog"
            className="w-11 h-11 inline-flex items-center justify-center rounded-lg border border-[#E6DFD5] text-[#5C4D43] hover:bg-[#FAF8F4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg p-4 mb-5 space-y-2">
          <p className="text-xs text-[#5C4D43]">
            Spoken expression: <strong className="text-[#231C18]">"{ingredient.originalExpression}"</strong>
          </p>
          {ingredient.clarificationQuestion && (
            <p className="text-sm text-[#231C18] leading-relaxed">
              {ingredient.clarificationQuestion}
            </p>
          )}
          {formatMetricEstimate(ingredient, 'plain') && (
            <p className="text-xs text-[#5C4D43] tabular-nums">
              Current ingredient-density estimate: {formatMetricEstimate(ingredient, 'plain')}
            </p>
          )}
        </div>

        <form onSubmit={handleSaveCustom} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="clarify-qty" className="block text-xs font-medium text-[#5C4D43] mb-1">
                Quantity
              </label>
              <input
                ref={qtyInputRef}
                id="clarify-qty"
                type="number"
                step="any"
                min="0.05"
                aria-invalid={Boolean(validationError)}
                aria-describedby={validationError ? 'clarify-error' : undefined}
                value={quantityText}
                onChange={(e) => {
                  setQuantityText(e.target.value);
                  setValidationError(null);
                }}
                placeholder="e.g. 1.5"
                className="w-full h-11 px-3 rounded-lg border border-[#D4C7B8] bg-white text-sm text-[#231C18] tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="clarify-unit" className="block text-xs font-medium text-[#5C4D43] mb-1">
                Unit or household measure
              </label>
              <select
                id="clarify-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-[#D4C7B8] bg-white text-sm text-[#231C18]"
              >
                {CULINARY_UNIT_OPTIONS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {unit === 'katori' && (
            <div>
              <label htmlFor="clarify-katori" className="block text-xs font-medium text-[#5C4D43] mb-1">
                Your katori bowl capacity (ml)
              </label>
              <div className="flex items-center gap-2">
                {[100, 150, 200].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={katoriMl === preset}
                    onClick={() => setKatoriMl(preset)}
                    className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer tabular-nums ${
                      katoriMl === preset
                        ? 'bg-[#231C18] text-white border-[#231C18]'
                        : 'bg-white text-[#231C18] border-[#D4C7B8] hover:bg-[#FAF8F4]'
                    }`}
                  >
                    {preset} ml
                  </button>
                ))}
                <input
                  id="clarify-katori"
                  type="number"
                  min={60}
                  max={400}
                  aria-label="Custom katori capacity in milliliters"
                  value={katoriMl}
                  onChange={(e) => setKatoriMl(Number(e.target.value) || 150)}
                  className="w-24 h-10 px-2.5 rounded-lg border border-[#D4C7B8] text-xs tabular-nums"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="clarify-note" className="block text-xs font-medium text-[#5C4D43] mb-1">
              Family note (optional)
            </label>
            <input
              id="clarify-note"
              type="text"
              maxLength={200}
              value={userNote}
              onChange={(e) => setUserNote(e.target.value)}
              placeholder="e.g. Use Grandma's small steel katori"
              className="w-full h-11 px-3 rounded-lg border border-[#D4C7B8] bg-white text-sm text-[#231C18]"
            />
          </div>

          {validationError && (
            <p id="clarify-error" role="alert" className="text-xs text-[#8C2F2B] font-medium">
              {validationError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6DFD5]">
            <button
              type="button"
              onClick={() =>
                onConfirm({
                  quantity: null,
                  unit: 'unknown',
                  keepUnknown: true,
                  userNote: userNote.trim(),
                })
              }
              className="min-h-[44px] px-3.5 py-2.5 text-xs font-medium text-[#5C4D43] border border-[#D4C7B8] rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
            >
              Leave Unknown / To Taste
            </button>

            <div className="flex items-center gap-2">
              {ingredient.quantity !== null && ingredient.provenance === 'estimated' && (
                <button
                  type="button"
                  onClick={handleConfirmEstimate}
                  className="min-h-[44px] px-3.5 py-2.5 text-xs font-medium text-[#2D6A4F] border border-[#2D6A4F]/40 rounded-lg hover:bg-[#2D6A4F]/5 cursor-pointer"
                >
                  Confirm Estimate
                </button>
              )}
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2.5 text-xs font-medium bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] cursor-pointer"
              >
                Save Measurement
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
