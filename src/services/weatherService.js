import config from '../config/config';

const RAIN_CODES = new Set([
  51, 53, 55, 56, 57,
  61, 63, 65, 66, 67,
  80, 81, 82,
  95, 96, 99,
]);
const MEDIUM_RAIN_CODES = new Set([53, 57, 63, 66, 80, 81, 95, 96]);
const HEAVY_RAIN_CODES = new Set([55, 65, 67, 82, 99]);

const safeNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

export const roundWeatherCoordinate = (value) => (
  Math.round(Number(value) * 100) / 100
);

export const getRainCondition = (current = {}) => {
  const rain = safeNumber(current.rain);
  const showers = safeNumber(current.showers);
  const precipitation = safeNumber(current.precipitation);
  const snowfall = safeNumber(current.snowfall);
  const weatherCode = Math.round(safeNumber(current.weather_code));
  const liquidAmount = rain + showers;
  const codeReportsRain = RAIN_CODES.has(weatherCode);
  const precipitationReportsRain = precipitation >= 0.05 && snowfall === 0;
  const active = liquidAmount >= 0.05 || codeReportsRain || precipitationReportsRain;

  if (!active) {
    return {
      active: false,
      intensity: 'none',
      amount: 0,
      weatherCode,
      windSpeed: safeNumber(current.wind_speed_10m),
    };
  }

  let intensity = 'light';
  if (liquidAmount >= 2.5 || HEAVY_RAIN_CODES.has(weatherCode)) intensity = 'heavy';
  else if (liquidAmount >= 0.5 || MEDIUM_RAIN_CODES.has(weatherCode)) intensity = 'medium';

  return {
    active: true,
    intensity,
    amount: Math.max(liquidAmount, precipitation),
    weatherCode,
    windSpeed: safeNumber(current.wind_speed_10m),
  };
};

export const fetchRainCondition = async ({ latitude, longitude, signal } = {}) => {
  const coarseLatitude = roundWeatherCoordinate(latitude);
  const coarseLongitude = roundWeatherCoordinate(longitude);

  if (
    !Number.isFinite(coarseLatitude)
    || !Number.isFinite(coarseLongitude)
    || coarseLatitude < -90
    || coarseLatitude > 90
    || coarseLongitude < -180
    || coarseLongitude > 180
  ) {
    throw new TypeError('Valid coordinates are required for weather lookup.');
  }

  const url = new URL(config.weather.endpoint);
  url.searchParams.set('latitude', String(coarseLatitude));
  url.searchParams.set('longitude', String(coarseLongitude));
  url.searchParams.set(
    'current',
    'precipitation,rain,showers,snowfall,weather_code,wind_speed_10m',
  );
  url.searchParams.set('forecast_days', '1');

  const response = await fetch(url.toString(), {
    method: 'GET',
    signal,
    cache: 'no-store',
    credentials: 'omit',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Weather request failed (${response.status}).`);
  }

  const data = await response.json();
  if (!data?.current || typeof data.current !== 'object') {
    throw new TypeError('Weather service returned an invalid payload.');
  }

  return getRainCondition(data.current);
};
