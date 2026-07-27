import React, { useEffect, useMemo, useState } from 'react';

const SYMBOLS = ['$', '៛'];
const DEFAULT_MONEY_COUNT = 18;
const TABLET_MONEY_COUNT = 12;
const MOBILE_MONEY_COUNT = 8;

const createSeededRandom = (seedValue) => {
  let seed = seedValue >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
};

const getAnimationPreference = () => {
  if (typeof window === 'undefined') return { disabled: true, count: 0 };

  const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const saveData = typeof navigator !== 'undefined' && Boolean(navigator.connection?.saveData);

  if (reducedMotion || saveData || document.visibilityState === 'hidden') {
    return { disabled: true, count: 0 };
  }
  if (window.innerWidth <= 390) return { disabled: false, count: MOBILE_MONEY_COUNT };
  if (window.innerWidth <= 700) return { disabled: false, count: TABLET_MONEY_COUNT };
  return { disabled: false, count: DEFAULT_MONEY_COUNT };
};

const createMoneyItems = (count) => {
  const random = createSeededRandom(20260727 + count);
  const between = (min, max) => random() * (max - min) + min;
  const pick = (items) => items[Math.floor(random() * items.length)];

  return Array.from({ length: count }, (_, index) => ({
    id: `money-${index}`,
    symbol: pick(SYMBOLS),
    left: `${between(-4, 104).toFixed(2)}%`,
    size: `${Math.round(between(12, 26))}px`,
    duration: `${between(13, 26).toFixed(2)}s`,
    delay: `${between(-26, 0).toFixed(2)}s`,
    drift: `${Math.round(between(-44, 44))}px`,
    rotate: `${Math.round(between(-160, 160))}deg`,
    opacity: between(0.08, 0.22).toFixed(2),
    blur: `${between(0, 0.5).toFixed(2)}px`,
  }));
};

const MoneyRain = React.memo(() => {
  const [preference, setPreference] = useState(getAnimationPreference);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let resizeTimer = null;

    const updatePreference = () => setPreference(getAnimationPreference());
    const handleResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(updatePreference, 180);
    };

    if (media?.addEventListener) media.addEventListener('change', updatePreference);
    else media?.addListener?.(updatePreference);

    window.addEventListener('resize', handleResize, { passive: true });
    document.addEventListener('visibilitychange', updatePreference);

    return () => {
      window.clearTimeout(resizeTimer);
      if (media?.removeEventListener) media.removeEventListener('change', updatePreference);
      else media?.removeListener?.(updatePreference);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', updatePreference);
    };
  }, []);

  const items = useMemo(() => createMoneyItems(preference.count), [preference.count]);

  if (preference.disabled || items.length === 0) return null;

  return (
    <div className="money-rain optimized-money-rain" aria-hidden="true">
      {items.map((item) => (
        <span
          key={item.id}
          className="money-flake optimized-money-flake"
          style={{
            '--money-left': item.left,
            '--money-size': item.size,
            '--money-duration': item.duration,
            '--money-delay': item.delay,
            '--money-drift': item.drift,
            '--money-rotate': item.rotate,
            '--money-opacity': item.opacity,
            '--money-blur': item.blur,
          }}
        >
          {item.symbol}
        </span>
      ))}
    </div>
  );
});

MoneyRain.displayName = 'MoneyRain';

export default MoneyRain;
