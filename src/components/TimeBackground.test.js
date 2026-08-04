import { getTimePhase, getTimeScene } from './TimeBackground';

const localTime = (hour, minute = 0) => new Date(2026, 0, 1, hour, minute);

test('selects the expected background phase from local time', () => {
  expect(getTimePhase(localTime(6))).toBe('sunrise');
  expect(getTimePhase(localTime(12))).toBe('day');
  expect(getTimePhase(localTime(18))).toBe('sunset');
  expect(getTimePhase(localTime(19))).toBe('night');
  expect(getTimePhase(localTime(2))).toBe('night');
});

test('moves the sun lower as sunset approaches night', () => {
  const earlySunset = getTimeScene(localTime(17, 15));
  const lateSunset = getTimeScene(localTime(18, 45));

  expect(earlySunset.phase).toBe('sunset');
  expect(lateSunset.orbY).toBeGreaterThan(earlySunset.orbY);
  expect(lateSunset.progress).toBeGreaterThan(earlySunset.progress);
});
