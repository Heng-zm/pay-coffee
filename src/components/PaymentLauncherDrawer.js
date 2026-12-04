import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const DRAG_CLOSE_DISTANCE = 82;
const TAP_DISTANCE = 8;

// jsdom and some older browsers do not populate clientY on pointer events.
// Falling back to 0 keeps tap/drag gestures working instead of producing NaN.
const getPointerY = (event, fallback = 0) => (
  Number.isFinite(event.clientY) ? event.clientY : fallback
);

const PaymentLauncherDrawer = ({ bank, open, onClose }) => {
  const titleId = useId();
  const descriptionId = useId();
  const drawerRef = useRef(null);
  const previousFocusRef = useRef(null);
  const startYRef = useRef(0);
  const latestYRef = useRef(0);
  const draggingRef = useRef(false);
  const [dragOffset, setDragOffset] = useState(0);

  useEffect(() => {
    if (!open || !bank) return undefined;

    previousFocusRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    setDragOffset(0);
    const focusTimer = window.setTimeout(() => drawerRef.current?.focus(), 0);

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose?.();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') onClose?.();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      previousFocusRef.current?.focus?.();
    };
  }, [bank, onClose, open]);

  const handlePointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return;

    draggingRef.current = true;
    const pointerY = getPointerY(event);
    startYRef.current = pointerY;
    latestYRef.current = pointerY;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event) => {
    if (!draggingRef.current) return;

    const pointerY = getPointerY(event, latestYRef.current);
    latestYRef.current = pointerY;
    const distance = Math.max(0, pointerY - startYRef.current);
    setDragOffset(distance);
  };

  const handlePointerEnd = (event) => {
    if (!draggingRef.current) return;

    draggingRef.current = false;
    event.currentTarget.releasePointerCapture?.(event.pointerId);

    const distance = Math.max(0, latestYRef.current - startYRef.current);

    if (distance <= TAP_DISTANCE || distance >= DRAG_CLOSE_DISTANCE) {
      onClose?.();
      return;
    }

    setDragOffset(0);
  };

  if (!open || !bank || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="bank-drawer-backdrop"
      role="presentation"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="bank-launcher-drawer-stage">
        <section
          ref={drawerRef}
          className={`bank-launcher-drawer${dragOffset > 0 ? ' is-dragging' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          tabIndex={-1}
          style={{ transform: `translate3d(0, ${dragOffset}px, 0)` }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          <div className="bank-drawer-handle" aria-hidden="true" />

          <div className="bank-drawer-heading">
            <span className={`bank-drawer-icon ${bank.className || ''}`} aria-hidden="true">
              <span className="bank-drawer-icon-fallback">{bank.fallback}</span>
              {bank.icon && (
                <img
                  src={bank.icon}
                  alt=""
                  width="38"
                  height="38"
                  draggable="false"
                  onError={(event) => {
                    event.currentTarget.hidden = true;
                  }}
                />
              )}
            </span>

            <div className="bank-drawer-copy">
              <span className="bank-drawer-kicker">Opening app</span>
              <h2 id={titleId}>{bank.method}</h2>
              <code className="bank-drawer-url" title={bank.url}>{bank.url}</code>
            </div>
          </div>

          <a
            className="bank-drawer-manual-link"
            href={bank.url}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          >
            Trouble opening? Open the payment link
          </a>

          <p id={descriptionId} className="sr-only">
            Payment app launcher. Tap the sheet, tap outside it, press Escape, or swipe down to close.
          </p>
        </section>
      </div>
    </div>,
    document.body
  );
};

export default PaymentLauncherDrawer;
