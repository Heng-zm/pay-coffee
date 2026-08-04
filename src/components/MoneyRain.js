import React, { useEffect, useMemo, useState } from 'react';

const MONEY_SYMBOLS = ['$', '៛'];
const PARTICLE_COUNTS = {
  money: { desktop: 24, tablet: 18, mobile: 12 },
  snow: { desktop: 34, tablet: 24, mobile: 18 },
};

const createSeededRandom = (seed) => {
  let state = seed >>> 0;

  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

const randomBetween = (random, min, max) => random() * (max - min) + min;
const randomPick = (random, items) => items[Math.floor(random() * items.length)];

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

const createMoneyItems = (count) => Array.from({ length: count }, (_, index) => {
  const random = createSeededRandom(4103 + index * 7919);
  const depth = randomPick(random, ['far', 'mid', 'mid', 'near']);
  const duration = randomBetween(random, 17, 29);
  const direction = random() > 0.5 ? 1 : -1;
  const sway = Math.round(randomBetween(random, 18, 46) * -direction);
  const spin = Math.round(randomBetween(random, 120, 280) * direction);

  return {
    id: `money-${index}`,
    symbol: randomPick(random, MONEY_SYMBOLS),
    shape: index % 3 === 0 ? 'coin' : 'note',
    depth,
    left: `${randomBetween(random, -5, 105).toFixed(2)}%`,
    size: `${Math.round(randomBetween(random, 12, 21))}px`,
    duration: `${duration.toFixed(2)}s`,
    delay: `${(-randomBetween(random, 0, duration)).toFixed(2)}s`,
    drift: `${Math.round(randomBetween(random, 30, 96) * direction)}px`,
    sway: `${sway}px`,
    reverseSway: `${Math.round(sway * -0.45)}px`,
    rotate: `${Math.round(randomBetween(random, -35, 35))}deg`,
    spin: `${spin}deg`,
    spinQuarter: `${Math.round(spin * 0.25)}deg`,
    spinHalf: `${Math.round(spin * 0.52)}deg`,
    spinThreeQuarter: `${Math.round(spin * 0.78)}deg`,
    scale: randomBetween(random, 0.72, 1.12).toFixed(2),
    blur: depth === 'far' ? '1.2px' : depth === 'mid' ? '0.35px' : '0px',
    opacity: randomBetween(
      random,
      depth === 'far' ? 0.06 : 0.10,
      depth === 'near' ? 0.20 : 0.15,
    ).toFixed(2),
  };
});

const createSnowItems = (count) => Array.from({ length: count }, (_, index) => {
  const random = createSeededRandom(9209 + index * 6271);
  const depth = randomPick(random, ['far', 'far', 'mid', 'mid', 'near']);
  const shape = index % 7 === 0 ? 'crystal' : index % 3 === 0 ? 'drop' : 'soft';
  const duration = depth === 'near'
    ? randomBetween(random, 9, 14)
    : depth === 'far'
      ? randomBetween(random, 18, 27)
      : randomBetween(random, 13, 20);
  const sway = Math.round(randomBetween(random, -38, 38));
  const spin = Math.round(randomBetween(random, 80, 240) * (random() > 0.5 ? 1 : -1));

  return {
    id: `snow-${index}`,
    depth,
    shape,
    left: `${randomBetween(random, -4, 104).toFixed(2)}%`,
    size: `${Math.round(randomBetween(random, depth === 'far' ? 3 : 5, depth === 'near' ? 12 : 9))}px`,
    duration: `${duration.toFixed(2)}s`,
    delay: `${(-randomBetween(random, 0, duration)).toFixed(2)}s`,
    drift: `${Math.round(randomBetween(random, -76, 76))}px`,
    sway: `${sway}px`,
    reverseSway: `${Math.round(sway * -0.6)}px`,
    spin: `${spin}deg`,
    spinQuarter: `${Math.round(spin * 0.34)}deg`,
    spinHalf: `${Math.round(spin * 0.68)}deg`,
    scale: randomBetween(random, 0.7, 1.2).toFixed(2),
    blur: depth === 'far' ? '1.1px' : depth === 'mid' ? '0.25px' : '0px',
    opacity: randomBetween(random, 0.18, 0.48).toFixed(2),
    glintDelay: `${(-randomBetween(random, 0, 4)).toFixed(2)}s`,
  };
});

const MoneyRain = React.memo(({ theme = 'money', paused = false, className = '' }) => {
  const [preference, setPreference] = useState(() => getAnimationPreference(theme, paused));

  useEffect(() => {
    const motionMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let resizeTimer = null;

    const updatePreference = () => {
      const nextPreference = getAnimationPreference(theme, paused);
      setPreference((currentPreference) => (
        currentPreference.disabled === nextPreference.disabled
        && currentPreference.count === nextPreference.count
          ? currentPreference
          : nextPreference
      ));
    };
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
          className={theme === 'snow'
            ? `snowflake ambient-snow-particle snow-${item.shape} particle-${item.depth}`
            : `money-flake ambient-money-particle money-${item.shape} particle-${item.depth}`}
          style={{
            '--particle-left': item.left,
            '--particle-size': item.size,
            '--particle-duration': item.duration,
            '--particle-delay': item.delay,
            '--particle-drift': item.drift,
            '--particle-sway': item.sway || '0px',
            '--particle-reverse-sway': item.reverseSway || '0px',
            '--particle-rotate': item.rotate || '0deg',
            '--particle-spin': item.spin || '220deg',
            '--particle-spin-quarter': item.spinQuarter || '55deg',
            '--particle-spin-half': item.spinHalf || '114deg',
            '--particle-spin-three-quarter': item.spinThreeQuarter || '172deg',
            '--particle-glint-delay': item.glintDelay || '0s',
            '--particle-scale': item.scale || '1',
            '--particle-blur': item.blur || '0px',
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
