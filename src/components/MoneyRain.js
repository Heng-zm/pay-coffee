import React, { useEffect, useMemo, useState } from 'react';

const SYMBOLS = ['$', '៛'];
const DEFAULT_MONEY_COUNT = 22;
const TABLET_MONEY_COUNT = 16;
const MOBILE_MONEY_COUNT = 10;

const randomBetween = (min, max) => Math.random() * (max - min) + min;
const randomPick = (items) => items[Math.floor(Math.random() * items.length)];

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

const createMoneyItems = (count) => Array.from({ length: count }, (_, index) => ({
  id: `money-${index}`,
  symbol: randomPick(SYMBOLS),
  left: `${randomBetween(-4, 104).toFixed(2)}%`,
  size: `${Math.round(randomBetween(12, 26))}px`,
  duration: `${randomBetween(13, 26).toFixed(2)}s`,
  delay: `${randomBetween(-26, 0).toFixed(2)}s`,
  drift: `${Math.round(randomBetween(-44, 44))}px`,
  rotate: `${Math.round(randomBetween(-160, 160))}deg`,
  opacity: randomBetween(0.08, 0.22).toFixed(2),
  blur: `${randomBetween(0, 0.5).toFixed(2)}px`,
}));

const MoneyRain = React.memo(() => {
  const [preference, setPreference] = useState(getAnimationPreference);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let resizeTimer = null;

    const updatePreference = () => setPreference(getAnimationPreference());
    const handleResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(updatePreference, 160);
    };

    media?.addEventListener?.('change', updatePreference);
    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', updatePreference);

    return () => {
      window.clearTimeout(resizeTimer);
      media?.removeEventListener?.('change', updatePreference);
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
