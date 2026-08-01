import React, { useEffect, useMemo, useState } from 'react';

const MONEY_SYMBOLS = ['$', '៛'];
const PARTICLE_COUNTS = {
  money: { desktop: 34, tablet: 24, mobile: 16 },
  snow: { desktop: 46, tablet: 32, mobile: 22 },
};

const randomBetween = (min, max) => Math.random() * (max - min) + min;
const randomPick = (items) => items[Math.floor(Math.random() * items.length)];

const getViewportSize = () => {
  if (window.innerWidth <= 430) return 'mobile';
  if (window.innerWidth <= 760) return 'tablet';
  return 'desktop';
};

const getAnimationPreference = (theme, paused) => {
  if (typeof window === 'undefined' || theme === 'off' || paused) {
    return { disabled: true, count: 0 };
  }

  const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const saveData = typeof navigator !== 'undefined' && Boolean(navigator.connection?.saveData);
  const hidden = document.visibilityState === 'hidden';

  if (reducedMotion || saveData || hidden) {
    return { disabled: true, count: 0 };
  }

  const viewportSize = getViewportSize();
  return {
    disabled: false,
    count: PARTICLE_COUNTS[theme]?.[viewportSize] || 0,
  };
};

const createMoneyItems = (count) => Array.from({ length: count }, (_, index) => ({
  id: `money-${index}`,
  symbol: randomPick(MONEY_SYMBOLS),
  left: `${randomBetween(-8, 108).toFixed(2)}%`,
  size: `${Math.round(randomBetween(12, 21))}px`,
  duration: `${randomBetween(18, 31).toFixed(2)}s`,
  delay: `${randomBetween(-31, 0).toFixed(2)}s`,
  drift: `${Math.round(randomBetween(-68, 68))}px`,
  rotate: `${Math.round(randomBetween(-190, 190))}deg`,
  opacity: randomBetween(0.10, 0.22).toFixed(2),
}));

const createSnowItems = (count) => Array.from({ length: count }, (_, index) => ({
  id: `snow-${index}`,
  left: `${randomBetween(-6, 106).toFixed(2)}%`,
  size: `${Math.round(randomBetween(4, 11))}px`,
  duration: `${randomBetween(11, 19).toFixed(2)}s`,
  delay: `${randomBetween(-19, 0).toFixed(2)}s`,
  drift: `${Math.round(randomBetween(-90, 90))}px`,
  opacity: randomBetween(0.22, 0.56).toFixed(2),
}));

const MoneyRain = React.memo(({ theme = 'money', paused = false, className = '' }) => {
  const [preference, setPreference] = useState(() => getAnimationPreference(theme, paused));

  useEffect(() => {
    const motionMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let resizeTimer = null;

    const updatePreference = () => setPreference(getAnimationPreference(theme, paused));
    const handleResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(updatePreference, 160);
    };

    updatePreference();
    motionMedia?.addEventListener?.('change', updatePreference);
    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', updatePreference);

    return () => {
      window.clearTimeout(resizeTimer);
      motionMedia?.removeEventListener?.('change', updatePreference);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', updatePreference);
    };
  }, [paused, theme]);

  const items = useMemo(() => {
    if (preference.disabled || preference.count === 0) return [];
    return theme === 'snow'
      ? createSnowItems(preference.count)
      : createMoneyItems(preference.count);
  }, [preference.count, preference.disabled, theme]);

  if (preference.disabled || items.length === 0) return null;

  return (
    <div className={`money-rain particle-layer ${theme}-particle-layer ${className}`.trim()} aria-hidden="true">
      {items.map((item) => (
        <span
          key={item.id}
          className={theme === 'snow' ? 'snowflake' : 'money-flake optimized-money-flake'}
          style={{
            '--particle-left': item.left,
            '--particle-size': item.size,
            '--particle-duration': item.duration,
            '--particle-delay': item.delay,
            '--particle-drift': item.drift,
            '--particle-rotate': item.rotate || '0deg',
            '--particle-opacity': item.opacity,
          }}
        >
          {item.symbol || ''}
        </span>
      ))}
    </div>
  );
});

MoneyRain.displayName = 'MoneyRain';

export default MoneyRain;
