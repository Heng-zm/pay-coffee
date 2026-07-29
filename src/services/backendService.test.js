import { createVisitPayload } from './backendService';

const defineNavigatorValue = (name, value) => {
  Object.defineProperty(window.navigator, name, {
    configurable: true,
    value,
  });
};

describe('Website Visit Alert 2.4.0-audio payload', () => {
  const originalCrypto = window.crypto;
  const originalGetEntriesByType = window.performance.getEntriesByType;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState(
      {},
      '',
      '/campaign?utm_source=telegram&utm_medium=social&utm_campaign=coffee&secret=do-not-send#private',
    );

    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: {
        ...originalCrypto,
        randomUUID: () => 'raw-first-party-session',
        subtle: {
          digest: jest.fn(async () => new Uint8Array([1, 2, 3, 4]).buffer),
        },
      },
    });

    defineNavigatorValue('connection', {
      type: 'wifi',
      effectiveType: '4g',
      downlink: 12.5,
      rtt: 40,
      saveData: true,
    });
    defineNavigatorValue('deviceMemory', 8);
    defineNavigatorValue('hardwareConcurrency', 12);
    defineNavigatorValue('maxTouchPoints', 5);
    defineNavigatorValue('cookieEnabled', true);
    defineNavigatorValue('doNotTrack', '1');
    defineNavigatorValue('userAgentData', {
      brands: [{ brand: 'Chromium', version: '126' }],
      mobile: false,
      platform: 'Windows',
      getHighEntropyValues: jest.fn(async () => ({
        architecture: 'x86',
        bitness: '64',
        model: '',
        platformVersion: '15.0.0',
        uaFullVersion: '126.0.0.0',
        fullVersionList: [{ brand: 'Chromium', version: '126.0.0.0' }],
        wow64: false,
      })),
    });

    Object.defineProperty(window.performance, 'getEntriesByType', {
      configurable: true,
      value: jest.fn(() => [{
        type: 'navigate',
        startTime: 0,
        requestStart: 10,
        responseStart: 50,
        responseEnd: 80,
        domInteractive: 120,
        domContentLoadedEventEnd: 150,
        loadEventEnd: 200,
        duration: 200,
      }]),
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: originalCrypto,
    });
    Object.defineProperty(window.performance, 'getEntriesByType', {
      configurable: true,
      value: originalGetEntriesByType,
    });
    [
      'connection',
      'deviceMemory',
      'hardwareConcurrency',
      'maxTouchPoints',
      'cookieEnabled',
      'doNotTrack',
      'userAgentData',
    ].forEach((name) => {
      delete window.navigator[name];
    });
  });

  test('collects the upgraded metrics without leaking arbitrary query parameters', async () => {
    const payload = await createVisitPayload({
      referrer: 'https://example.com/article?account=private#section',
    });

    expect(payload.schemaVersion).toBe('2.4.0-audio');
    expect(payload.utm).toEqual({
      source: 'telegram',
      medium: 'social',
      campaign: 'coffee',
    });
    expect(payload.url).toContain('utm_source=telegram');
    expect(payload.url).not.toContain('secret');
    expect(payload.url).not.toContain('#private');
    expect(payload.referrer).toBe('https://example.com/article');

    expect(payload.timing).toMatchObject({
      pageLoadMs: 200,
      domInteractiveMs: 120,
      domContentLoadedMs: 150,
      firstByteMs: 40,
      responseMs: 30,
    });
    expect(payload.connection).toEqual({
      online: true,
      type: 'wifi',
      effectiveType: '4g',
      downlinkMbps: 12.5,
      rttMs: 40,
      saveData: true,
    });
    expect(payload.hardware).toMatchObject({
      deviceMemoryGb: 8,
      cpuCores: 12,
      touchSupported: true,
      maxTouchPoints: 5,
      cookiesEnabled: true,
      doNotTrack: 'enabled',
    });
    expect(payload.clientHints).toMatchObject({
      mobile: false,
      platform: 'Windows',
      architecture: 'x86',
      bitness: '64',
    });

    expect(window.sessionStorage.getItem('ozo_first_party_session_v1'))
      .toBe('raw-first-party-session');
    expect(payload.sessionIdHash).toBe('01020304');
    expect(JSON.stringify(payload)).not.toContain('raw-first-party-session');
    expect(payload.returningVisitor).toBe(false);
    expect(payload.pageViewCount).toBe(1);
  });

  test('increments the first-party page-view count', async () => {
    const firstPayload = await createVisitPayload();
    const secondPayload = await createVisitPayload();

    expect(firstPayload.returningVisitor).toBe(false);
    expect(firstPayload.pageViewCount).toBe(1);
    expect(secondPayload.returningVisitor).toBe(true);
    expect(secondPayload.pageViewCount).toBe(2);
    expect(secondPayload.sessionIdHash).toBe(firstPayload.sessionIdHash);
  });
});
