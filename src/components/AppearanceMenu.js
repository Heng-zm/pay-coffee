import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

const THEME_OPTIONS = [
  { value: 'system', label: 'System', icon: '◐' },
  { value: 'light', label: 'Light', icon: '☀' },
  { value: 'dark', label: 'Dark', icon: '☾' },
];

const ANIMATION_OPTIONS = [
  { value: 'money', label: 'Money', icon: '៛' },
  { value: 'snow', label: 'Snow', icon: '❄' },
  { value: 'off', label: 'Off', icon: '—' },
];

const POPOVER_WIDTH = 320;
const VIEWPORT_MARGIN = 12;
const MOBILE_BREAKPOINT = 560;

const getFocusableElements = (container) => (
  Array.from(container?.querySelectorAll(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  ) || [])
);

const ChoiceButton = ({ active, icon, label, onClick }) => (
  <button
    type="button"
    className={`appearance-choice${active ? ' is-active' : ''}`}
    aria-pressed={active}
    onClick={onClick}
  >
    <span className="appearance-choice-icon" aria-hidden="true">{icon}</span>
    <span>{label}</span>
  </button>
);

const AppearanceMenu = ({
  theme,
  animationTheme,
  onThemeChange,
  onAnimationThemeChange,
  onPreviewCelebration,
}) => {
  const [open, setOpen] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState({
    top: VIEWPORT_MARGIN,
    left: VIEWPORT_MARGIN,
    width: POPOVER_WIDTH,
    maxHeight: 420,
    ready: false,
  });
  const menuRef = useRef(null);
  const buttonRef = useRef(null);
  const menuId = useId();

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;

    const updatePosition = () => {
      const button = buttonRef.current;
      if (!button) return;

      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
      const buttonRect = button.getBoundingClientRect();
      const sticker = document.querySelector('.header-money-sticker');
      const stickerRect = sticker?.getBoundingClientRect();
      const stickerIsVisible = Boolean(stickerRect?.width && stickerRect?.height);
      const anchorBottom = Math.max(
        buttonRect.bottom,
        stickerIsVisible ? stickerRect.bottom : buttonRect.bottom,
      );

      const isMobile = viewportWidth <= MOBILE_BREAKPOINT;
      const width = isMobile
        ? Math.max(0, viewportWidth - (VIEWPORT_MARGIN * 2))
        : Math.min(POPOVER_WIDTH, viewportWidth - (VIEWPORT_MARGIN * 2));
      const preferredLeft = buttonRect.right - width;
      const left = isMobile
        ? VIEWPORT_MARGIN
        : Math.min(
          Math.max(preferredLeft, VIEWPORT_MARGIN),
          Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN),
        );
      let top = Math.max(VIEWPORT_MARGIN, anchorBottom + 10);
      let maxHeight = viewportHeight - top - VIEWPORT_MARGIN;

      // On short desktop windows, open above the trigger when that creates more room.
      if (!isMobile && maxHeight < 280 && buttonRect.top > 300) {
        maxHeight = Math.min(440, buttonRect.top - (VIEWPORT_MARGIN * 2));
        top = Math.max(VIEWPORT_MARGIN, buttonRect.top - maxHeight - 10);
      }

      setPopoverStyle({
        top: Math.round(top),
        left: Math.round(left),
        width: Math.round(width),
        maxHeight: Math.max(160, Math.floor(maxHeight)),
        ready: true,
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    const html = document.documentElement;
    html.classList.add('appearance-menu-open');

    const focusTimer = window.setTimeout(() => {
      const activeChoice = menuRef.current?.querySelector('.appearance-choice.is-active');
      const firstFocusable = activeChoice || getFocusableElements(menuRef.current)[0];
      firstFocusable?.focus();
    }, 0);

    const handlePointerDown = (event) => {
      if (menuRef.current?.contains(event.target) || buttonRef.current?.contains(event.target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }

      if (event.key !== 'Tab' || !menuRef.current) return;

      const focusableElements = getFocusableElements(menuRef.current);
      if (focusableElements.length === 0) {
        event.preventDefault();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      html.classList.remove('appearance-menu-open');
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const closeMenu = () => {
    setOpen(false);
    window.setTimeout(() => buttonRef.current?.focus(), 0);
  };

  const popover = open && typeof document !== 'undefined'
    ? createPortal(
      <>
        <div className="appearance-menu-backdrop" aria-hidden="true" />
        <div
          ref={menuRef}
          id={menuId}
          className="appearance-menu-popover"
          role="dialog"
          aria-modal="true"
          aria-label="Appearance settings"
          data-ready={popoverStyle.ready ? 'true' : 'false'}
          style={{
            top: popoverStyle.top,
            left: popoverStyle.left,
            width: popoverStyle.width,
            maxHeight: popoverStyle.maxHeight,
          }}
        >
          <div className="appearance-menu-heading">
            <div className="appearance-menu-heading-copy">
              <strong>Appearance</strong>
              <span>Choose your preferred look.</span>
            </div>
            <button
              type="button"
              className="appearance-menu-close"
              aria-label="Close appearance settings"
              onClick={closeMenu}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>

          <div className="appearance-setting-group">
            <span className="appearance-setting-label">Theme</span>
            <div className="appearance-choice-grid" role="group" aria-label="Theme">
              {THEME_OPTIONS.map((option) => (
                <ChoiceButton
                  key={option.value}
                  active={theme === option.value}
                  icon={option.icon}
                  label={option.label}
                  onClick={() => onThemeChange?.(option.value)}
                />
              ))}
            </div>
          </div>

          <div className="appearance-setting-group">
            <span className="appearance-setting-label">Background animation</span>
            <div className="appearance-choice-grid" role="group" aria-label="Background animation">
              {ANIMATION_OPTIONS.map((option) => (
                <ChoiceButton
                  key={option.value}
                  active={animationTheme === option.value}
                  icon={option.icon}
                  label={option.label}
                  onClick={() => onAnimationThemeChange?.(option.value)}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            className="celebration-preview-button"
            onClick={() => {
              setOpen(false);
              onPreviewCelebration?.();
            }}
          >
            <span aria-hidden="true">🎉</span>
            Preview thank-you popup
          </button>
        </div>
      </>,
      document.body,
    )
    : null;

  return (
    <div className="appearance-menu-wrap">
      <button
        ref={buttonRef}
        type="button"
        className="appearance-menu-button"
        aria-label="Open appearance settings"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="appearance-menu-sun" aria-hidden="true">☀</span>
        <span className="appearance-menu-moon" aria-hidden="true">☾</span>
      </button>
      {popover}
    </div>
  );
};

export default AppearanceMenu;
