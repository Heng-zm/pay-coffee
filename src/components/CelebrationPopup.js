import React, { useEffect, useMemo, useRef } from 'react';

const BURST_SYMBOLS = ['$', '៛'];
const BURST_COUNT = 24;

const randomBetween = (min, max) => Math.random() * (max - min) + min;

const createBurstParticles = () => Array.from({ length: BURST_COUNT }, (_, index) => {
  const angle = randomBetween(0, Math.PI * 2);
  const distance = randomBetween(110, 300);

  return {
    id: `burst-${index}`,
    symbol: BURST_SYMBOLS[index % BURST_SYMBOLS.length],
    x: `${Math.cos(angle) * distance}px`,
    y: `${Math.sin(angle) * distance}px`,
    rotation: `${Math.round(randomBetween(-380, 380))}deg`,
    delay: `${Math.round(randomBetween(0, 180))}ms`,
    duration: `${Math.round(randomBetween(1300, 1900))}ms`,
  };
});

const CelebrationPopup = ({
  open,
  title = 'Thank you so much!',
  message = 'Your support means a lot to OZO. DESIGNER.',
  onClose,
  autoCloseMs = 4800,
}) => {
  const closeButtonRef = useRef(null);
  const dialogRef = useRef(null);
  const particles = useMemo(() => (open ? createBurstParticles() : []), [open]);

  useEffect(() => {
    if (!open) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = Array.from(dialogRef.current?.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) || []);

      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const autoCloseId = window.setTimeout(() => onClose?.(), autoCloseMs);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(autoCloseId);
    };
  }, [autoCloseMs, onClose, open]);

  if (!open) return null;

  return (
    <div className="celebration-backdrop" role="presentation" onMouseDown={onClose}>
      <div className="celebration-burst" aria-hidden="true">
        {particles.map((particle) => (
          <span
            key={particle.id}
            className="celebration-particle"
            style={{
              '--burst-x': particle.x,
              '--burst-y': particle.y,
              '--burst-rotation': particle.rotation,
              '--burst-delay': particle.delay,
              '--burst-duration': particle.duration,
            }}
          >
            {particle.symbol}
          </span>
        ))}
      </div>

      <section
        ref={dialogRef}
        className="celebration-popup"
        role="dialog"
        aria-modal="true"
        aria-labelledby="celebration-title"
        aria-describedby="celebration-message"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          ref={closeButtonRef}
          type="button"
          className="celebration-close-button"
          aria-label="Close thank-you popup"
          onClick={onClose}
        >
          ×
        </button>

        <div className="celebration-icon" aria-hidden="true">❤</div>
        <span className="celebration-kicker">Payment received</span>
        <h2 id="celebration-title">{title}</h2>
        <p id="celebration-message">{message}</p>
        <button type="button" className="celebration-done-button" onClick={onClose}>
          Done
        </button>
      </section>
    </div>
  );
};

export default CelebrationPopup;
