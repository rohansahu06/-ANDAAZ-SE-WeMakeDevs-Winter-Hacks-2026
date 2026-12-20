// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDialogFocusTrap } from '../src/hooks/useDialogFocusTrap';

interface HarnessProps {
  active: boolean;
  onClose: () => void;
  closeDisabled?: boolean;
  withInitialRef?: boolean;
}

function ModalHarness({ active, onClose, closeDisabled = false, withInitialRef = false }: HarnessProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const initialFocusRef = useRef<HTMLButtonElement | null>(null);

  useDialogFocusTrap({
    active,
    containerRef,
    initialFocusRef: withInitialRef ? initialFocusRef : undefined,
    onClose,
    closeDisabled,
  });

  if (!active) return null;
  return (
    <div ref={containerRef} role="dialog" aria-modal="true" aria-label="Focus test dialog">
      <button type="button" id="first-btn">
        First
      </button>
      <button type="button" id="second-btn" ref={initialFocusRef}>
        Second
      </button>
    </div>
  );
}

describe('useDialogFocusTrap keyboard and focus lifecycle', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('focuses first focusable element when initialFocusRef is omitted, wraps Tab/Shift+Tab, handles Escape, and restores focus', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Open';
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    const onClose = vi.fn();
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    act(() => {
      root.render(<ModalHarness active onClose={onClose} />);
    });

    const first = document.getElementById('first-btn')!;
    const second = document.getElementById('second-btn')!;
    expect(document.activeElement).toBe(first);

    // Shift+Tab on first wraps to last
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
    });
    expect(document.activeElement).toBe(second);

    // Tab on last wraps to first
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    });
    expect(document.activeElement).toBe(first);

    // Escape calls onClose
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Closing restores focus to original trigger
    act(() => {
      root.render(<ModalHarness active={false} onClose={onClose} />);
    });
    expect(document.activeElement).toBe(trigger);

    act(() => root.unmount());
  });

  it('respects closeDisabled on Escape and skips focus restoration when trigger is detached', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();

    const onClose = vi.fn();
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    act(() => {
      root.render(<ModalHarness active onClose={onClose} closeDisabled withInitialRef />);
    });
    expect(document.activeElement).toBe(document.getElementById('second-btn'));

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();

    // Remove trigger from DOM before closing — must not throw
    trigger.remove();
    act(() => {
      root.render(<ModalHarness active={false} onClose={onClose} />);
    });

    act(() => root.unmount());
  });
});
