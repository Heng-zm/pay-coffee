import React, { useEffect, useMemo, useRef, useState } from 'react';

const DEFAULT_SECONDS = 10 * 60 + 53;

const parseTimeString = (timeString) => {
  if (typeof timeString !== 'string') return DEFAULT_SECONDS;
  const match = timeString.trim().match(/^(\d+):([0-5]\d)$/);
  if (!match) return DEFAULT_SECONDS;
  return Number(match[1]) * 60 + Number(match[2]);
};

const formatSeconds = (totalSeconds) => {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const Timer = ({ initialTime = '10:53', onExpired, paused = false }) => {
  const initialSeconds = useMemo(() => parseTimeString(initialTime), [initialTime]);
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const secondsRef = useRef(initialSeconds);
  const expiredRef = useRef(false);
  const onExpiredRef = useRef(onExpired);

  useEffect(() => {
    onExpiredRef.current = onExpired;
  }, [onExpired]);

  useEffect(() => {
    secondsRef.current = initialSeconds;
    expiredRef.current = false;
    setSecondsLeft(initialSeconds);
  }, [initialSeconds]);

  useEffect(() => {
    if (paused || secondsRef.current <= 0) return undefined;

    const targetTime = Date.now() + secondsRef.current * 1000;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((targetTime - Date.now()) / 1000));
      if (remaining === secondsRef.current) return;

      secondsRef.current = remaining;
      setSecondsLeft(remaining);

      if (remaining === 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpiredRef.current?.();
      }
    };

    update();
    const intervalId = window.setInterval(update, 1000);
    return () => window.clearInterval(intervalId);
  }, [initialSeconds, paused]);

  const isExpired = secondsLeft <= 0;

  return (
    <>
      <div className={`timer${isExpired ? ' expired' : ''}`} role="timer" aria-live="off">
        <span className="timer-icon" aria-hidden="true" />
        <span id="time-left">{isExpired ? 'Expired' : formatSeconds(secondsLeft)}</span>
      </div>
      {isExpired && <span className="sr-only" role="status">Payment timer expired.</span>}
    </>
  );
};

export default Timer;
