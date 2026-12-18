import { useEffect, useRef, useState } from 'react';

function focusedControl(): HTMLElement | null {
  const focusedElement = document.activeElement;

  return focusedElement instanceof HTMLElement && focusedElement !== document.body
    ? focusedElement
    : null;
}

function isShown(element: HTMLElement | null): element is HTMLElement {
  return element !== null && element.isConnected && element.getClientRects().length > 0;
}

function isToggleShortcut(event: KeyboardEvent): boolean {
  return (event.metaKey || event.ctrlKey) && event.key === 'k';
}

export function usePanelOpen() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const focusBeforeOpenRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!isToggleShortcut(event)) return;
      event.preventDefault();
      if (!open) focusBeforeOpenRef.current = focusedControl();
      setOpen(!open);
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const rememberFocus = () => {
    focusBeforeOpenRef.current = focusedControl();
  };

  const finalFocus = () => {
    const triggerElement = triggerRef.current;

    if (isShown(triggerElement)) return triggerElement;
    const focusBeforeOpen = focusBeforeOpenRef.current;

    return isShown(focusBeforeOpen) ? focusBeforeOpen : null;
  };

  return { finalFocus, open, rememberFocus, setOpen, triggerRef };
}
