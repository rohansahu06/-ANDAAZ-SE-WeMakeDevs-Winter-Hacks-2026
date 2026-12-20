import { useRef } from 'react';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';

interface ConfirmDialogProps {
  open: boolean;
  titleId: string;
  title: string;
  description: string;
  confirmLabel: string;
  confirmingLabel?: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  titleId,
  title,
  description,
  confirmLabel,
  confirmingLabel = 'Processing...',
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);

  useDialogFocusTrap({
    active: open,
    containerRef: dialogRef,
    initialFocusRef: cancelButtonRef,
    closeDisabled: busy,
    onClose: onCancel,
  });

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#231C18]/50 flex items-center justify-center p-4"
      onClick={() => {
        if (!busy) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md bg-white border border-[#E6DFD5] rounded-xl p-6 space-y-4 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="font-display text-xl font-semibold text-[#231C18]">
          {title}
        </h2>
        <p className="text-sm text-[#5C4D43] leading-relaxed">{description}</p>
        {error && (
          <p role="alert" className="text-xs font-medium text-[#8C2F2B]">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3 pt-1">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 text-sm font-medium border border-[#D4C7B8] rounded-lg text-[#231C18] hover:bg-[#FAF8F4] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className="min-h-[44px] px-4 py-2 text-sm font-medium bg-[#8C2F2B] text-white rounded-lg hover:bg-[#702320] disabled:opacity-60 cursor-pointer"
          >
            {busy ? confirmingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
