import { type ReactNode, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FocusTrap, RemoveScroll } from '@mantine/core';

interface Props {
  label: string;
  onClose: () => void;
  /** Arrow keys, e.g. to step through paintings. */
  onArrow?: (direction: -1 | 1) => void;
  className?: string;
  children: ReactNode;
}

/** Open lightboxes, newest last: only the top one answers keys, so Escape closes one layer. */
const stack: object[] = [];

/**
 * A full-screen layer for the painting viewers. Unlike Mantine's Modal it renders in the same
 * commit that opens it, which the zoom animation needs (see morph.ts).
 */
export function Lightbox({ label, onClose, onArrow, className, children }: Props) {
  // The latest handlers, so the key listener is added once.
  const handlers = useRef({ onClose, onArrow });
  handlers.current = { onClose, onArrow };

  useEffect(() => {
    const self = {};
    stack.push(self);
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== self) return;
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === 'Escape') handlers.current.onClose();
      else if (e.key === 'ArrowLeft') handlers.current.onArrow?.(-1);
      else if (e.key === 'ArrowRight') handlers.current.onArrow?.(1);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(self), 1);
    };
  }, []);

  return createPortal(
    <RemoveScroll>
      <FocusTrap active>
        <div role="dialog" aria-modal aria-label={label} className={className}>
          {/* Takes focus on open, so no button shows a focus ring until the player tabs. */}
          <FocusTrap.InitialFocus />
          {children}
        </div>
      </FocusTrap>
    </RemoveScroll>,
    document.body,
  );
}
