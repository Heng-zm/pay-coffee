import {
  getRainCondition,
  roundWeatherCoordinate,
} from './weatherService';

test('classifies dry, light, and heavy rain safely', () => {
  expect(getRainCondition({ weather_code: 1, precipitation: 0 })).toMatchObject({
    active: false,
    intensity: 'none',
  });
  expect(getRainCondition({ weather_code: 61, rain: 0.2 })).toMatchObject({
    active: true,
    intensity: 'light',
  });
  expect(getRainCondition({ weather_code: 65, rain: 3 })).toMatchObject({
    active: true,
    intensity: 'heavy',
  });
});

test('does not mistake snowfall for rain and rounds shared coordinates', () => {
  expect(getRainCondition({ weather_code: 73, precipitation: 1, snowfall: 0.8 })).toMatchObject({
    active: false,
  });
  expect(roundWeatherCoordinate(11.55642)).toBe(11.56);
  expect(roundWeatherCoordinate(104.92821)).toBe(104.93);
});
