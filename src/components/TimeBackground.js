import React, { useEffect, useMemo, useState } from 'react';

const STAR_COUNT = 52;

export const getTimePhase = (date = new Date()) => {
  const hour = date.getHours() + date.getMinutes() / 60;

  if (hour >= 5 && hour < 7) return 'sunrise';
  if (hour >= 7 && hour < 17) return 'day';
  if (hour >= 17 && hour < 19) return 'sunset';
  return 'night';
};

export const getTimeScene = (date = new Date()) => {
  const hour = date.getHours() + date.getMinutes() / 60;
  const phase = getTimePhase(date);
  let progress;

  if (phase === 'sunrise') progress = (hour - 5) / 2;
  else if (phase === 'day') progress = (hour - 7) / 10;
  else if (phase === 'sunset') progress = (hour - 17) / 2;
  else progress = hour >= 19 ? (hour - 19) / 10 : (hour + 5) / 10;

  const safeProgress = Math.max(0, Math.min(1, progress));
  let orbX;
  let orbY;

  if (phase === 'sunrise') {
    orbX = 8 + safeProgress * 13;
    orbY = 76 - safeProgress * 48;
  } else if (phase === 'day') {
    orbX = 21 + safeProgress * 62;
    orbY = 18 - Math.sin(safeProgress * Math.PI) * 10;
  } else if (phase === 'sunset') {
    orbX = 82 + safeProgress * 10;
    orbY = 26 + safeProgress * 50;
  } else {
    orbX = 88 - safeProgress * 58;
    orbY = 14 - Math.sin(safeProgress * Math.PI) * 7;
  }

  return {
    phase,
    progress: safeProgress,
    orbX,
    orbY,
  };
};

const createStars = () => Array.from({ length: STAR_COUNT }, (_, index) => {
  const size = 2 + (index % 3);
  const opacity = 0.34 + (index % 5) * 0.12;

  return {
    id: `sky-star-${index}`,
    left: `${(index * 37 + 11) % 100}%`,
    top: `${(index * 53 + 7) % 78}%`,
    size: `${size}px`,
    glow: `${(size * 2.4).toFixed(1)}px`,
    delay: `${-((index * 0.37) % 4.8).toFixed(2)}s`,
    duration: `${(2.4 + (index % 7) * 0.42).toFixed(2)}s`,
    opacity: opacity.toFixed(2),
    dimOpacity: (opacity * 0.46).toFixed(2),
  };
});

const TimeBackground = () => {
  const [scene, setScene] = useState(() => getTimeScene());
  const stars = useMemo(createStars, []);
  const { phase } = scene;

  useEffect(() => {
    let minuteTimeout;
    let minuteInterval;

    const updatePhase = () => {
      if (document.visibilityState === 'hidden') return;
      setScene(getTimeScene());
    };
    const startMinuteUpdates = () => {
      const millisecondsToNextMinute = 60000 - (Date.now() % 60000) + 50;
      minuteTimeout = window.setTimeout(() => {
        updatePhase();
        minuteInterval = window.setInterval(updatePhase, 60000);
      }, millisecondsToNextMinute);
    };

    startMinuteUpdates();
    document.addEventListener('visibilitychange', updatePhase);

    return () => {
      window.clearTimeout(minuteTimeout);
      window.clearInterval(minuteInterval);
      document.removeEventListener('visibilitychange', updatePhase);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.timePhase = phase;

    return () => {
      if (document.documentElement.dataset.timePhase === phase) {
        delete document.documentElement.dataset.timePhase;
      }
    };
  }, [phase]);

  return (
    <div
      className={`time-sky-background time-sky-${phase}`}
      data-time-phase={phase}
      aria-hidden="true"
      style={{
        '--sky-progress': scene.progress.toFixed(3),
        '--sky-orb-x': `${scene.orbX.toFixed(2)}%`,
        '--sky-orb-y': `${scene.orbY.toFixed(2)}%`,
      }}
    >
      <div className="time-sky-stars">
        {stars.map((star) => (
          <span
            key={star.id}
            className="time-sky-star"
            style={{
              '--star-left': star.left,
              '--star-top': star.top,
              '--star-size': star.size,
              '--star-glow': star.glow,
              '--star-delay': star.delay,
              '--star-duration': star.duration,
              '--star-opacity': star.opacity,
              '--star-dim-opacity': star.dimOpacity,
            }}
          />
        ))}
      </div>
      <div className="time-sky-shooting-stars">
        <span />
        <span />
        <span />
      </div>
      <div className="time-sky-clouds">
        <span className="time-sky-cloud time-sky-cloud-one" />
        <span className="time-sky-cloud time-sky-cloud-two" />
        <span className="time-sky-cloud time-sky-cloud-three" />
        <span className="time-sky-cloud time-sky-cloud-four" />
        <span className="time-sky-cloud time-sky-cloud-five" />
      </div>
      <span className="time-sky-orb" />
      <span className="time-sky-horizon" />
      <span className="time-sky-haze" />
    </div>
  );
};

export default React.memo(TimeBackground);
