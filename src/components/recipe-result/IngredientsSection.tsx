import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  CULINARY_UNIT_OPTIONS,
  formatCulinaryQuantity,
  formatMetricEstimate,
  resolveIngredientMeasurement,
} from '../../domain/measurements';
import type { IngredientItem } from '../../types/recipe';
import { ProvenanceLabel } from '../ProvenanceBadge';

interface IngredientsSectionProps {
  ingredients: IngredientItem[];
  katoriMl: number;
  onClarifyIngredient: (item: IngredientItem) => void;
  onChangeIngredients: (nextIngredients: IngredientItem[]) => void;
}

let userIngredientCounter = 0;

function createUserIngredientId(): string {
  const randomUuid = globalThis.crypto?.randomUUID?.();
  if (randomUuid) {
    return `ing_user_${randomUuid.replace(/-/g, '').slice(0, 12)}`;
  }
  userIngredientCounter += 1;
  return `ing_user_${Date.now()}_${userIngredientCounter}`;
}

export function IngredientsSection({
  ingredients,
  katoriMl,
  onClarifyIngredient,
  onChangeIngredients,
}: IngredientsSectionProps) {
  const [addingIngredient, setAddingIngredient] = useState(false);
  const [newIngName, setNewIngName] = useState('');
  const [newIngQty, setNewIngQty] = useState('');
  const [newIngUnit, setNewIngUnit] = useState('tsp');
  const [newIngPrep, setNewIngPrep] = useState('unspecified');
  const [newIngError, setNewIngError] = useState<string | null>(null);

  const [editingIngId, setEditingIngId] = useState<string | null>(null);
  const [editIngName, setEditIngName] = useState('');
  const [editIngPrep, setEditIngPrep] = useState('unspecified');
  const [renameError, setRenameError] = useState<string | null>(null);

  const handleAddIngredient = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newIngName.trim();
    if (!trimmedName) {
      setNewIngError('Please enter an ingredient name.');
      return;
    }

    const parsedQty = newIngQty.trim() === '' ? null : Number(newIngQty);
    if (
      newIngUnit !== 'unknown' &&
      (parsedQty === null || !Number.isFinite(parsedQty) || parsedQty <= 0)
    ) {
      setNewIngError('Enter a positive quantity or choose "to taste / as needed".');
      return;
    }

    const resolved = resolveIngredientMeasurement({
      id: createUserIngredientId(),
      name: trimmedName,
      spokenName: trimmedName,
      quantity: newIngUnit === 'unknown' ? null : parsedQty,
      unit: newIngUnit,
      originalExpression:
        newIngUnit === 'unknown'
          ? `${trimmedName} (added by cook)`
          : `${parsedQty} ${newIngUnit} ${trimmedName}`,
      preparationState: newIngPrep.trim() || 'unspecified',
      explicitlySpoken: true,
      katoriMl,
      ignoreQualitativeExpression: newIngUnit !== 'unknown',
    });

    const finalized: IngredientItem =
      newIngUnit === 'unknown'
        ? resolved
        : {
            ...resolved,
            provenance: 'user_confirmed',
            confidence: 'high',
            needsClarification: false,
            clarificationQuestion: null,
          };

    onChangeIngredients([...ingredients, finalized]);
    setNewIngName('');
    setNewIngQty('');
    setNewIngUnit('tsp');
    setNewIngPrep('unspecified');
    setNewIngError(null);
    setAddingIngredient(false);
  };

  const startEditingIngredientMeta = (item: IngredientItem) => {
    setEditingIngId(item.id);
    setEditIngName(item.name);
    setEditIngPrep(item.preparationState || 'unspecified');
    setRenameError(null);
  };

  const saveIngredientMeta = (item: IngredientItem) => {
    const trimmedName = editIngName.trim();
    if (!trimmedName) {
      setRenameError('Ingredient name cannot be empty.');
      return;
    }
    setRenameError(null);
    const trimmedPrep = editIngPrep.trim() || 'unspecified';

    const recomputed =
      item.quantity !== null && item.provenance !== 'unknown'
        ? resolveIngredientMeasurement({
            id: item.id,
            name: trimmedName,
            spokenName: item.spokenName,
            quantity: item.quantity,
            unit: item.unit,
            originalExpression: item.originalExpression,
            preparationState: trimmedPrep,
            explicitlySpoken: item.provenance === 'explicit' || item.provenance === 'user_confirmed',
            katoriMl,
            ignoreQualitativeExpression: item.provenance === 'user_confirmed',
          })
        : item;

    const updatedItem: IngredientItem = {
      ...recomputed,
      name: trimmedName,
      preparationState: trimmedPrep,
      provenance: item.provenance,
      confidence: item.confidence,
      needsClarification: item.needsClarification,
      clarificationQuestion: item.clarificationQuestion,
      userNote: item.userNote,
    };

    onChangeIngredients(ingredients.map((ing) => (ing.id === item.id ? updatedItem : ing)));
    setEditingIngId(null);
  };

  const removeIngredientById = (id: string) => {
    if (ingredients.length <= 1) return;
    onChangeIngredients(ingredients.filter((ing) => ing.id !== id));
    if (editingIngId === id) {
      setEditingIngId(null);
    }
  };

  return (
    <section className="lg:col-span-6 bg-white border border-[#E6DFD5] rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#231C18]">
            Ingredients &amp; Provenance
          </h2>
          <span className="text-xs text-[#5C4D43] tabular-nums">{ingredients.length} items</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setNewIngError(null);
            setAddingIngredient((prev) => !prev);
          }}
          className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 text-xs font-medium border border-[#D4C7B8] text-[#231C18] rounded-lg hover:bg-[#FAF8F4] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{addingIngredient ? 'Close' : 'Add Ingredient'}</span>
        </button>
      </div>

      {addingIngredient && (
        <form
          onSubmit={handleAddIngredient}
          className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg p-4 space-y-3"
        >
          <p className="text-xs font-semibold text-[#231C18]">Add a missing ingredient</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-ing-name" className="block text-xs font-medium text-[#5C4D43] mb-1">
                Ingredient Name
              </label>
              <input
                id="new-ing-name"
                type="text"
                maxLength={120}
                placeholder="e.g. Garam Masala"
                value={newIngName}
                onChange={(e) => {
                  setNewIngName(e.target.value);
                  if (newIngError) setNewIngError(null);
                }}
                aria-invalid={Boolean(newIngError && !newIngName.trim())}
                aria-describedby={newIngError ? 'new-ing-error' : undefined}
                className="w-full h-10 px-3 rounded border border-[#D4C7B8] bg-white text-sm text-[#231C18]"
              />
            </div>
            <div>
              <label htmlFor="new-ing-prep" className="block text-xs font-medium text-[#5C4D43] mb-1">
                Preparation (optional)
              </label>
              <input
                id="new-ing-prep"
                type="text"
                maxLength={80}
                placeholder="e.g. finely chopped"
                value={newIngPrep}
                onChange={(e) => setNewIngPrep(e.target.value)}
                className="w-full h-10 px-3 rounded border border-[#D4C7B8] bg-white text-sm text-[#231C18]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-ing-qty" className="block text-xs font-medium text-[#5C4D43] mb-1">
                Quantity
              </label>
              <input
                id="new-ing-qty"
                type="number"
                step="0.1"
                min="0.1"
                max="5000"
                disabled={newIngUnit === 'unknown'}
                placeholder={newIngUnit === 'unknown' ? 'To taste' : 'e.g. 1'}
                value={newIngQty}
                onChange={(e) => {
                  setNewIngQty(e.target.value);
                  if (newIngError) setNewIngError(null);
                }}
                aria-invalid={Boolean(newIngError && newIngUnit !== 'unknown')}
                aria-describedby={newIngError ? 'new-ing-error' : undefined}
                className="w-full h-10 px-3 rounded border border-[#D4C7B8] bg-white text-sm text-[#231C18] tabular-nums disabled:bg-[#EFE9DF]"
              />
            </div>
            <div>
              <label htmlFor="new-ing-unit" className="block text-xs font-medium text-[#5C4D43] mb-1">
                Unit
              </label>
              <select
                id="new-ing-unit"
                value={newIngUnit}
                onChange={(e) => setNewIngUnit(e.target.value)}
                className="w-full h-10 px-2.5 rounded border border-[#D4C7B8] bg-white text-sm text-[#231C18]"
              >
                {CULINARY_UNIT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                <option value="unknown">to taste / as needed</option>
              </select>
            </div>
          </div>
          {newIngError && (
            <p id="new-ing-error" role="alert" className="text-xs font-medium text-[#8C2F2B]">
              {newIngError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setAddingIngredient(false);
                setNewIngError(null);
              }}
              className="px-3 h-9 text-xs font-medium border border-[#D4C7B8] bg-white text-[#231C18] rounded cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 h-9 text-xs font-semibold bg-[#231C18] text-white rounded cursor-pointer"
            >
              Add to Recipe
            </button>
          </div>
        </form>
      )}

      <ul className="divide-y divide-[#E6DFD5]">
        {ingredients.map((item) => {
          const isEditingMeta = editingIngId === item.id;
          const metricEstimate = formatMetricEstimate(item, 'result');
          return (
            <li key={item.id} className="py-4 first:pt-1 last:pb-1 space-y-2">
              {isEditingMeta ? (
                <div className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-lg p-3 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor={`edit-ing-name-${item.id}`} className="block text-xs font-medium text-[#5C4D43] mb-1">
                        Ingredient Name
                      </label>
                      <input
                        id={`edit-ing-name-${item.id}`}
                        type="text"
                        maxLength={120}
                        value={editIngName}
                        onChange={(e) => {
                          setEditIngName(e.target.value);
                          if (renameError) setRenameError(null);
                        }}
                        aria-invalid={Boolean(renameError)}
                        aria-describedby={renameError ? `edit-ing-error-${item.id}` : undefined}
                        className="w-full h-9 px-2.5 rounded border border-[#D4C7B8] bg-white text-sm text-[#231C18]"
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-ing-prep-${item.id}`} className="block text-xs font-medium text-[#5C4D43] mb-1">
                        Preparation
                      </label>
                      <input
                        id={`edit-ing-prep-${item.id}`}
                        type="text"
                        maxLength={80}
                        value={editIngPrep}
                        onChange={(e) => setEditIngPrep(e.target.value)}
                        className="w-full h-9 px-2.5 rounded border border-[#D4C7B8] bg-white text-sm text-[#231C18]"
                      />
                    </div>
                  </div>
                  {renameError && (
                    <p id={`edit-ing-error-${item.id}`} role="alert" className="text-xs font-medium text-[#8C2F2B]">
                      {renameError}
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingIngId(null);
                        setRenameError(null);
                      }}
                      className="px-3 h-8 text-xs font-medium border border-[#D4C7B8] bg-white text-[#231C18] rounded cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => saveIngredientMeta(item)}
                      className="px-3 h-8 text-xs font-semibold bg-[#231C18] text-white rounded cursor-pointer"
                    >
                      Save Name
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#231C18]">
                      {item.name}
                      {item.preparationState !== 'unspecified' && (
                        <span className="font-normal text-[#5C4D43]"> · {item.preparationState}</span>
                      )}
                    </p>
                    <p className="text-xs text-[#5C4D43] mt-0.5">
                      Spoken: &ldquo;{item.originalExpression}&rdquo;
                    </p>
                  </div>

                  <div className="text-right space-y-1">
                    <p className="text-sm font-semibold text-[#231C18] tabular-nums">
                      {item.quantity !== null
                        ? `${formatCulinaryQuantity(item.quantity)} ${item.unit}`
                        : 'To taste / Unknown'}
                    </p>
                    {metricEstimate && (
                      <p className="text-xs text-[#5C4D43] tabular-nums">{metricEstimate}</p>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <ProvenanceLabel provenance={item.provenance} />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onClarifyIngredient(item)}
                    className="min-h-[36px] px-2 py-1.5 text-xs font-medium text-[#9C4429] hover:underline cursor-pointer"
                  >
                    {item.needsClarification || item.provenance === 'unknown'
                      ? 'Clarify measurement'
                      : 'Edit amount'}
                  </button>
                  {!isEditingMeta && (
                    <button
                      type="button"
                      onClick={() => startEditingIngredientMeta(item)}
                      aria-label={`Edit name for ${item.name}`}
                      className="min-h-[36px] px-2 py-1.5 text-xs font-medium text-[#5C4D43] hover:text-[#231C18] cursor-pointer"
                    >
                      Rename
                    </button>
                  )}
                  {ingredients.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeIngredientById(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="min-h-[36px] p-1.5 text-xs text-[#8C2F2B] hover:bg-[#FDF4F3] rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {item.userNote && <p className="text-xs text-[#2D6A4F]">Note: {item.userNote}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
