import React, { useEffect, useMemo, useRef, useState } from 'react';
import config from '../config/config';
import { fetchRainCondition } from '../services/weatherService';

const WEATHER_CACHE_KEY = 'ozo_weather_rain_v1';
const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
const WEATHER_STALE_MS = 30 * 60 * 1000;
const RAIN_DROP_COUNT = 48;
const NO_RAIN = Object.freeze({
  active: false,
  intensity: 'none',
  amount: 0,
  weatherCode: 0,
  windSpeed: 0,
});

const readWeatherCache = () => {
  try {
    const cached = JSON.parse(window.sessionStorage.getItem(WEATHER_CACHE_KEY) || 'null');
    if (!cached || !Number.isFinite(cached.checkedAt) || !cached.condition) return null;
    return cached;
  } catch (_error) {
    return null;
  }
};

const writeWeatherCache = (condition, checkedAt) => {
  try {
    // Store only the weather result. Coordinates never enter browser storage.
    window.sessionStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({ condition, checkedAt }));
  } catch (_error) {
    // Storage can be unavailable in private browsing modes.
  }
};

const getInitialCondition = () => {
  if (typeof window === 'undefined') return NO_RAIN;
  const cached = readWeatherCache();
  return cached && Date.now() - cached.checkedAt <= WEATHER_STALE_MS
    ? cached.condition
    : NO_RAIN;
};

const getCurrentCoordinates = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation?.getCurrentPosition) {
    reject(new Error('Geolocation is unavailable.'));
    return;
  }

  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
    reject,
    {
      enableHighAccuracy: false,
      maximumAge: WEATHER_CACHE_TTL_MS,
      timeout: 9000,
    },
  );
});

const createRainDrops = () => Array.from({ length: RAIN_DROP_COUNT }, (_, index) => ({
  id: `weather-rain-${index}`,
  left: `${(index * 43 + 7) % 101}%`,
  length: `${14 + (index % 8) * 3}px`,
  duration: `${(0.72 + (index % 7) * 0.065).toFixed(3)}s`,
  delay: `${-((index * 0.19) % 1.4).toFixed(2)}s`,
  drift: 34 + (index % 9) * 7,
  opacity: `${(0.24 + (index % 6) * 0.075).toFixed(2)}`,
}));

const WeatherRain = () => {
  const [condition, setCondition] = useState(getInitialCondition);
  const lastCheckedRef = useRef(readWeatherCache()?.checkedAt || 0);
  const activeControllerRef = useRef(null);
  const permissionDeniedRef = useRef(false);
  const drops = useMemo(createRainDrops, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.weatherRain = condition.active ? condition.intensity : 'none';

    return () => {
      if (root.dataset.weatherRain === (condition.active ? condition.intensity : 'none')) {
        delete root.dataset.weatherRain;
      }
    };
  }, [condition.active, condition.intensity]);

  useEffect(() => {
    if (!config.weather.rainEnabled || !navigator.geolocation?.getCurrentPosition) {
      return undefined;
    }

    const reducedMotion = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,
    );
    const saveData = Boolean(navigator.connection?.saveData);
    if (reducedMotion || saveData) return undefined;

    let mounted = true;

    const refreshRain = async ({ force = false } = {}) => {
      if (
        !mounted
        || permissionDeniedRef.current
        || document.visibilityState === 'hidden'
        || navigator.onLine === false
      ) {
        return;
      }

      const now = Date.now();
      if (!force && now - lastCheckedRef.current < WEATHER_CACHE_TTL_MS) return;

      try {
        const coordinates = await getCurrentCoordinates();
        if (!mounted) return;

        activeControllerRef.current?.abort();
        const controller = new AbortController();
        activeControllerRef.current = controller;
        const timeoutId = window.setTimeout(() => controller.abort(), 9000);

        try {
          const nextCondition = await fetchRainCondition({
            ...coordinates,
            signal: controller.signal,
          });
          if (!mounted || controller.signal.aborted) return;

          const checkedAt = Date.now();
          lastCheckedRef.current = checkedAt;
          setCondition(nextCondition);
          writeWeatherCache(nextCondition, checkedAt);
        } finally {
          window.clearTimeout(timeoutId);
        }
      } catch (error) {
        if (error?.code === 1) permissionDeniedRef.current = true;

        const cached = readWeatherCache();
        if (mounted && (!cached || Date.now() - cached.checkedAt > WEATHER_STALE_MS)) {
          setCondition(NO_RAIN);
        }
      }
    };

    refreshRain();
    const refreshInterval = window.setInterval(refreshRain, config.weather.refreshMs);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshRain();
    };
    const handleOnline = () => refreshRain({ force: true });

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    return () => {
      mounted = false;
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
      window.clearInterval(refreshInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (!condition.active) return null;

  const windOffset = Math.min(54, Math.max(0, Number(condition.windSpeed) || 0) * 1.35);

  return (
    <div className={`weather-rain-layer rain-${condition.intensity}`} aria-hidden="true">
      {drops.map((drop) => (
        <span
          key={drop.id}
          className="weather-rain-drop"
          style={{
            '--rain-left': drop.left,
            '--rain-length': drop.length,
            '--rain-duration': drop.duration,
            '--rain-delay': drop.delay,
            '--rain-drift': `${drop.drift + windOffset}px`,
            '--rain-opacity': drop.opacity,
          }}
        />
      ))}
    </div>
  );
};

export default React.memo(WeatherRain);
