import config from '../config/config';

const VISIT_STORAGE_KEY = 'ozo_visit_notification_sent_at_v7';
const PUBLIC_KEY_CACHE_KEY = 'ozo_visit_public_key_v2';
const SUPPORTERS_CACHE_KEY = 'ozo_supporters_cache_v6';
const VISITOR_STATE_KEY = 'ozo_visit_state_v1';
const FIRST_PARTY_SESSION_KEY = 'ozo_first_party_session_v1';
const ENCRYPTION_NAME = 'rsa-oaep-aes-gcm-v1';
const AAD_TEXT = 'ozo-visit-v1';
const TRACKING_VERSION = '2.4.0-audio';
const MAX_PAGE_VIEW_COUNT = 1_000_000;
const UTM_PARAMETERS = Object.freeze({
  utm_id: 'id',
  utm_source: 'source',
  utm_medium: 'medium',
  utm_campaign: 'campaign',
  utm_term: 'term',
  utm_content: 'content',
});

const safeWindow = () => (typeof window !== 'undefined' ? window : null);
const safeNavigator = () => (typeof navigator !== 'undefined' ? navigator : null);
const safeDocument = () => (typeof document !== 'undefined' ? document : null);
let volatileSessionId = '';

class ApiError extends Error {
  constructor(message, { status = 0, data = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

const getTimerApi = () => {
  const win = safeWindow();
  if (!win) {
    throw new ApiError('Browser timer API is not available.');
  }
  return win;
};

const requestJson = async (url, options = {}, timeoutMs = config.api.requestTimeoutMs) => {
  if (typeof fetch !== 'function') {
    throw new ApiError('Fetch API is not available in this browser.');
  }

  const controller = new AbortController();
  const timerApi = getTimerApi();
  const timeoutId = timerApi.setTimeout(() => controller.abort(), timeoutMs);
  const externalSignal = options.signal;
  const abort = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', abort, { once: true });
  }

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      credentials: config.api.credentials || 'omit',
      headers: {
        Accept: 'application/json',
        ...options.headers,
      },
    });

    const contentType = response.headers.get('content-type') || '';
    const data = response.status === 204
      ? null
      : contentType.includes('application/json')
        ? await response.json().catch(() => null)
        : await response.text().catch(() => '');

    if (!response.ok) {
      const detail = typeof data === 'object' && data
        ? data.detail || data.error || data.message
        : String(data || '').trim();
      throw new ApiError(detail || `Request failed (${response.status}).`, {
        status: response.status,
        data,
      });
    }

    return data;
  } finally {
    timerApi.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', abort);
  }
};

const bytesToBase64 = (value) => {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  let binary = '';
  const chunkSize = 0x8000;

  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }

  return safeWindow()?.btoa(binary) || '';
};

const base64ToBytes = (value) => {
  const binary = safeWindow()?.atob(String(value || '').replace(/\s+/g, '')) || '';
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
};

const trimMetricText = (value, maxLength = 200) => (
  String(value ?? '').trim().slice(0, maxLength)
);

const sanitizePageUrl = (value) => {
  const win = safeWindow();

  try {
    const parsed = new URL(value || win?.location?.href || '', win?.location?.origin);
    const safeUrl = new URL(parsed.origin + parsed.pathname);

    Object.keys(UTM_PARAMETERS).forEach((parameter) => {
      const campaignValue = trimMetricText(parsed.searchParams.get(parameter));
      if (campaignValue) safeUrl.searchParams.set(parameter, campaignValue);
    });

    return safeUrl.toString();
  } catch (_error) {
    return '';
  }
};

const sanitizeReferrer = (value) => {
  const referrer = trimMetricText(value, 1000);
  if (!referrer || referrer === 'Direct visit') return 'Direct visit';

  try {
    const parsed = new URL(referrer);
    return `${parsed.origin}${parsed.pathname}`;
  } catch (_error) {
    return 'Direct visit';
  }
};

const getCampaignAttribution = () => {
  const search = safeWindow()?.location?.search || '';
  const parameters = new URLSearchParams(search);

  return Object.entries(UTM_PARAMETERS).reduce((campaign, [parameter, field]) => {
    const value = trimMetricText(parameters.get(parameter));
    if (value) campaign[field] = value;
    return campaign;
  }, {});
};

const roundTiming = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : null;
};

const getNavigationTiming = () => {
  const win = safeWindow();
  const performanceApi = win?.performance;

  try {
    const navigation = performanceApi?.getEntriesByType?.('navigation')?.[0];
    if (navigation) {
      const loadEnd = navigation.loadEventEnd || navigation.duration;

      return {
        navigationType: trimMetricText(navigation.type || 'navigate', 40),
        pageLoadMs: roundTiming(loadEnd - navigation.startTime),
        domInteractiveMs: roundTiming(navigation.domInteractive - navigation.startTime),
        domContentLoadedMs: roundTiming(
          navigation.domContentLoadedEventEnd - navigation.startTime,
        ),
        firstByteMs: roundTiming(navigation.responseStart - navigation.requestStart),
        responseMs: roundTiming(navigation.responseEnd - navigation.responseStart),
      };
    }

    const legacy = performanceApi?.timing;
    if (legacy?.navigationStart) {
      return {
        navigationType: 'navigate',
        pageLoadMs: roundTiming(legacy.loadEventEnd - legacy.navigationStart),
        domInteractiveMs: roundTiming(legacy.domInteractive - legacy.navigationStart),
        domContentLoadedMs: roundTiming(
          legacy.domContentLoadedEventEnd - legacy.navigationStart,
        ),
        firstByteMs: roundTiming(legacy.responseStart - legacy.requestStart),
        responseMs: roundTiming(legacy.responseEnd - legacy.responseStart),
      };
    }
  } catch (_error) {
    // Performance timing can be blocked or partially implemented.
  }

  return {
    navigationType: 'Unknown',
    pageLoadMs: null,
    domInteractiveMs: null,
    domContentLoadedMs: null,
    firstByteMs: null,
    responseMs: null,
  };
};

const getConnectionInfo = () => {
  const nav = safeNavigator();
  const connection = nav?.connection || nav?.mozConnection || nav?.webkitConnection;

  return {
    online: nav?.onLine ?? true,
    type: trimMetricText(connection?.type || 'Unknown', 40),
    effectiveType: trimMetricText(connection?.effectiveType || 'Unknown', 40),
    downlinkMbps: Number.isFinite(connection?.downlink)
      ? Number(connection.downlink)
      : null,
    rttMs: Number.isFinite(connection?.rtt) ? Math.max(0, Math.round(connection.rtt)) : null,
    saveData: Boolean(connection?.saveData),
  };
};

const normalizeDoNotTrack = (value) => {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (normalized === '1' || normalized === 'yes') return 'enabled';
  if (normalized === '0' || normalized === 'no') return 'disabled';
  return 'unspecified';
};

const getHardwareInfo = () => {
  const win = safeWindow();
  const nav = safeNavigator();
  const maxTouchPoints = Number.isFinite(nav?.maxTouchPoints)
    ? Math.max(0, Math.round(nav.maxTouchPoints))
    : 0;

  return {
    deviceMemoryGb: Number.isFinite(nav?.deviceMemory) ? Number(nav.deviceMemory) : null,
    cpuCores: Number.isFinite(nav?.hardwareConcurrency)
      ? Math.max(0, Math.round(nav.hardwareConcurrency))
      : null,
    touchSupported: maxTouchPoints > 0 || Boolean(win && 'ontouchstart' in win),
    maxTouchPoints,
    colorDepth: Number.isFinite(win?.screen?.colorDepth)
      ? Math.max(0, Math.round(win.screen.colorDepth))
      : null,
    cookiesEnabled: nav?.cookieEnabled ?? null,
    doNotTrack: normalizeDoNotTrack(nav?.doNotTrack || win?.doNotTrack),
  };
};

const readVisitorMetrics = () => {
  const now = new Date().toISOString();
  const fallback = {
    returningVisitor: false,
    pageViewCount: 1,
    firstSeenAt: now,
  };

  try {
    const storage = safeWindow()?.localStorage;
    if (!storage) return fallback;

    const previous = JSON.parse(storage.getItem(VISITOR_STATE_KEY) || 'null');
    const previousCount = Number(previous?.pageViewCount);
    const returningVisitor = Boolean(
      previous
      && Number.isFinite(previousCount)
      && previousCount > 0,
    );
    const pageViewCount = returningVisitor
      ? Math.min(Math.floor(previousCount) + 1, MAX_PAGE_VIEW_COUNT)
      : 1;
    const firstSeenAt = returningVisitor && previous.firstSeenAt
      ? trimMetricText(previous.firstSeenAt, 40)
      : now;

    storage.setItem(VISITOR_STATE_KEY, JSON.stringify({
      firstSeenAt,
      lastSeenAt: now,
      pageViewCount,
    }));

    return { returningVisitor, pageViewCount, firstSeenAt };
  } catch (_error) {
    return fallback;
  }
};

const createRawSessionId = () => {
  const cryptoApi = safeWindow()?.crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();

  if (cryptoApi?.getRandomValues) {
    const randomBytes = cryptoApi.getRandomValues(new Uint8Array(24));
    return Array.from(randomBytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
};

const getRawSessionId = () => {
  try {
    const storage = safeWindow()?.sessionStorage;
    const existing = storage?.getItem(FIRST_PARTY_SESSION_KEY);
    if (existing) return existing;

    const created = createRawSessionId();
    storage?.setItem(FIRST_PARTY_SESSION_KEY, created);
    return created;
  } catch (_error) {
    if (!volatileSessionId) volatileSessionId = createRawSessionId();
    return volatileSessionId;
  }
};

const getHashedSessionId = async () => {
  const subtle = safeWindow()?.crypto?.subtle;
  if (!subtle || typeof TextEncoder === 'undefined') return '';

  try {
    const digest = await subtle.digest('SHA-256', new TextEncoder().encode(getRawSessionId()));
    return Array.from(new Uint8Array(digest), (byte) => (
      byte.toString(16).padStart(2, '0')
    )).join('');
  } catch (_error) {
    return '';
  }
};

const cleanBrandList = (brands) => (
  Array.isArray(brands)
    ? brands.slice(0, 10).map((item) => ({
      brand: trimMetricText(item?.brand, 80),
      version: trimMetricText(item?.version, 40),
    })).filter((item) => item.brand)
    : []
);

const getClientHints = async () => {
  const userAgentData = safeNavigator()?.userAgentData;
  if (!userAgentData) return {};

  let lowEntropy = {};
  let highEntropy = {};

  try {
    lowEntropy = typeof userAgentData.toJSON === 'function'
      ? userAgentData.toJSON()
      : userAgentData;

    if (typeof userAgentData.getHighEntropyValues === 'function') {
      highEntropy = await userAgentData.getHighEntropyValues([
        'architecture',
        'bitness',
        'fullVersionList',
        'model',
        'platformVersion',
        'uaFullVersion',
        'wow64',
      ]);
    }
  } catch (_error) {
    // Client hints are optional and may be denied by browser policy.
  }

  return {
    brands: cleanBrandList(lowEntropy?.brands),
    mobile: Boolean(lowEntropy?.mobile),
    platform: trimMetricText(lowEntropy?.platform, 80),
    architecture: trimMetricText(highEntropy?.architecture, 40),
    bitness: trimMetricText(highEntropy?.bitness, 20),
    model: trimMetricText(highEntropy?.model, 100),
    platformVersion: trimMetricText(highEntropy?.platformVersion, 80),
    uaFullVersion: trimMetricText(highEntropy?.uaFullVersion, 80),
    fullVersionList: cleanBrandList(highEntropy?.fullVersionList),
    wow64: Boolean(highEntropy?.wow64),
  };
};

const getDeviceInfo = (userAgent = '') => {
  let device = 'Desktop Computer';
  let browser = 'Unknown Browser';
  let platform = 'Unknown Platform';

  if (/iPhone/i.test(userAgent)) device = 'iPhone';
  else if (/iPad/i.test(userAgent)) device = 'iPad';
  else if (/Android/i.test(userAgent)) device = 'Android';
  else if (/Windows/i.test(userAgent)) device = 'Windows PC';
  else if (/Macintosh|Mac OS X/i.test(userAgent)) device = 'Mac';

  if (/Edg\//i.test(userAgent)) browser = 'Microsoft Edge';
  else if (/OPR\//i.test(userAgent)) browser = 'Opera';
  else if (/Chrome\//i.test(userAgent)) browser = 'Chrome';
  else if (/Firefox\//i.test(userAgent)) browser = 'Firefox';
  else if (/Safari\//i.test(userAgent)) browser = 'Safari';

  if (/Windows NT 10/i.test(userAgent)) platform = 'Windows 10/11';
  else if (/Android ([\d.]+)/i.test(userAgent)) {
    platform = `Android ${userAgent.match(/Android ([\d.]+)/i)?.[1] || ''}`.trim();
  } else if (/iPhone OS|CPU OS/i.test(userAgent)) platform = 'iOS';
  else if (/Mac OS X/i.test(userAgent)) platform = 'macOS';
  else if (/Linux/i.test(userAgent)) platform = 'Linux';

  return { device, browser, platform, userAgent };
};

const shouldThrottleVisit = () => {
  try {
    const sentAt = Number(sessionStorage.getItem(VISIT_STORAGE_KEY) || 0);
    return sentAt > 0
      && Date.now() - sentAt < config.notifications.visitCooldownMinutes * 60 * 1000;
  } catch (_error) {
    return false;
  }
};

const markVisitSent = () => {
  try {
    sessionStorage.setItem(VISIT_STORAGE_KEY, String(Date.now()));
  } catch (_error) {
    // Storage can be blocked in private mode.
  }
};

export const createVisitPayload = async (extra = {}) => {
  const win = safeWindow();
  const nav = safeNavigator();
  const doc = safeDocument();
  const userAgent = nav?.userAgent || '';
  const visitor = readVisitorMetrics();
  const [sessionIdHash, clientHints] = await Promise.all([
    getHashedSessionId(),
    getClientHints(),
  ]);

  let timezone = 'Unknown';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  } catch (_error) {
    // Keep the fallback.
  }

  return {
    schemaVersion: TRACKING_VERSION,
    event: 'website_visit',
    eventId: extra.eventId || win?.crypto?.randomUUID?.() || createRawSessionId(),
    timestamp: extra.timestamp || new Date().toISOString(),
    localTime: new Date().toLocaleString(),
    url: sanitizePageUrl(extra.url || win?.location?.href),
    path: win?.location?.pathname || '/',
    referrer: sanitizeReferrer(extra.referrer || doc?.referrer),
    title: doc?.title || 'Donation Page',
    language: nav?.language || 'Unknown',
    languages: Array.isArray(nav?.languages) ? nav.languages.slice(0, 6) : [],
    timezone,
    utm: getCampaignAttribution(),
    timing: getNavigationTiming(),
    screen: {
      width: win?.screen?.width || 0,
      height: win?.screen?.height || 0,
      viewportWidth: win?.innerWidth || 0,
      viewportHeight: win?.innerHeight || 0,
      devicePixelRatio: win?.devicePixelRatio || 1,
    },
    connection: getConnectionInfo(),
    hardware: getHardwareInfo(),
    returningVisitor: visitor.returningVisitor,
    pageViewCount: visitor.pageViewCount,
    firstSeenAt: visitor.firstSeenAt,
    sessionIdHash,
    clientHints,
    ...getDeviceInfo(userAgent),
  };
};

const clearCachedPublicKey = () => {
  try {
    sessionStorage.removeItem(PUBLIC_KEY_CACHE_KEY);
  } catch (_error) {
    // Storage can be blocked in private mode.
  }
};

const readCachedPublicKey = () => {
  try {
    const cached = JSON.parse(sessionStorage.getItem(PUBLIC_KEY_CACHE_KEY) || 'null');
    const fetchedAt = Number(cached?.fetchedAt || 0);
    const maxAge = config.notifications.publicKeyCacheMaxAgeMs;

    if (
      cached?.algorithm !== ENCRYPTION_NAME
      || !cached?.publicKey
      || !fetchedAt
      || Date.now() - fetchedAt > maxAge
    ) {
      clearCachedPublicKey();
      return '';
    }

    return cached.publicKey;
  } catch (_error) {
    clearCachedPublicKey();
    return '';
  }
};

const cachePublicKey = (publicKey) => {
  try {
    sessionStorage.setItem(PUBLIC_KEY_CACHE_KEY, JSON.stringify({
      algorithm: ENCRYPTION_NAME,
      publicKey,
      fetchedAt: Date.now(),
    }));
  } catch (_error) {
    // Storage can be blocked in private mode.
  }
};

const getVisitPublicKey = async ({ forceRefresh = false } = {}) => {
  if (!forceRefresh) {
    const cached = readCachedPublicKey();
    if (cached) return cached;
  } else {
    clearCachedPublicKey();
  }

  const data = await requestJson(config.api.endpoints.visitPublicKey, {
    method: 'GET',
    cache: 'no-store',
  }, config.notifications.requestTimeoutMs);

  if (data?.algorithm !== ENCRYPTION_NAME || !data?.publicKey) {
    throw new ApiError('Backend returned an invalid visit encryption key.');
  }

  cachePublicKey(data.publicKey);
  return data.publicKey;
};

const encryptVisitPayload = async (payload, { forceRefreshKey = false } = {}) => {
  const win = safeWindow();
  const subtle = win?.crypto?.subtle;

  if (!subtle || typeof TextEncoder === 'undefined') {
    throw new ApiError('This browser does not support secure visit encryption.');
  }

  const publicKeyBase64 = await getVisitPublicKey({ forceRefresh: forceRefreshKey });
  const publicKey = await subtle.importKey(
    'spki',
    base64ToBytes(publicKeyBase64),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt'],
  );

  const aesKey = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt'],
  );
  const iv = win.crypto.getRandomValues(new Uint8Array(12));
  const encoder = new TextEncoder();
  const ciphertext = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: encoder.encode(AAD_TEXT),
      tagLength: 128,
    },
    aesKey,
    encoder.encode(JSON.stringify(payload)),
  );
  const rawAesKey = await subtle.exportKey('raw', aesKey);
  const encryptedKey = await subtle.encrypt(
    { name: 'RSA-OAEP' },
    publicKey,
    rawAesKey,
  );

  return {
    encryption: ENCRYPTION_NAME,
    encryptedKey: bytesToBase64(encryptedKey),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
  };
};

const postEncryptedVisit = async (payload, { forceRefreshKey = false } = {}) => {
  const encryptedEnvelope = await encryptVisitPayload(payload, { forceRefreshKey });
  return requestJson(config.api.endpoints.visit, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(encryptedEnvelope),
    keepalive: true,
  }, config.notifications.requestTimeoutMs);
};

export const sendWebsiteOpenNotification = async (extra = {}) => {
  if (!config.notifications.websiteVisitEnabled || typeof fetch !== 'function') return false;

  const payload = await createVisitPayload(extra);
  if (shouldThrottleVisit()) return true;

  try {
    let data;
    try {
      data = await postEncryptedVisit(payload);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 400) throw error;
      data = await postEncryptedVisit(payload, { forceRefreshKey: true });
    }

    if (data?.ok) markVisitSent();
    return Boolean(data?.ok);
  } catch (error) {
    if (config.debug && error?.name !== 'AbortError') {
      console.warn('Encrypted visit notification failed:', error);
    }
    return false;
  }
};

const normalizeHttpUrl = (value) => {
  const candidate = String(value || '').trim();
  return /^https?:\/\//i.test(candidate) ? candidate : '';
};

const normalizeSupporter = (item, index) => ({
  id: item.id || `${item.name}-${index}`,
  name: String(item.name || '').trim(),
  amount: Number(item.amount || 0),
  currency: String(item.currency || 'USD').toUpperCase(),
  message: String(item.message || '').trim(),
  avatarUrl: normalizeHttpUrl(item.avatar_url || item.avatarUrl),
  paymentMethod: String(item.payment_method || item.paymentMethod || '').trim(),
  createdAt: item.created_at || item.createdAt || '',
});

const saveSupporterCache = (supporters) => {
  try {
    localStorage.setItem(SUPPORTERS_CACHE_KEY, JSON.stringify({
      savedAt: Date.now(),
      supporters,
    }));
  } catch (_error) {
    // Storage can be blocked in private mode.
  }
};

export const readSupporterCache = ({ allowStale = false } = {}) => {
  try {
    const cached = JSON.parse(localStorage.getItem(SUPPORTERS_CACHE_KEY) || 'null');
    if (!Array.isArray(cached?.supporters)) return [];

    const savedAt = Number(cached.savedAt || 0);
    const expired = !savedAt
      || Date.now() - savedAt > config.app.supportersCacheMaxAgeMs;

    if (expired && !allowStale) return [];
    return cached.supporters;
  } catch (_error) {
    return [];
  }
};

export const fetchSupporters = async ({ signal, allowCache = true } = {}) => {
  try {
    const endpoint = config.api.endpoints.supporters;
    const base = safeWindow()?.location?.href || config.site.url || 'https://example.invalid/';
    const url = new URL(endpoint, base);
    url.searchParams.set('limit', String(config.app.maxSupporters));

    const data = await requestJson(url.toString(), {
      method: 'GET',
      signal,
      cache: 'no-store',
    });

    const supporters = (Array.isArray(data?.supporters) ? data.supporters : [])
      .map(normalizeSupporter)
      .filter((item) => item.name && Number.isFinite(item.amount) && item.amount > 0)
      .sort((left, right) => right.amount - left.amount)
      .slice(0, config.app.maxSupporters);

    saveSupporterCache(supporters);
    return supporters;
  } catch (error) {
    if (error?.name === 'AbortError') throw error;

    const cached = allowCache ? readSupporterCache({ allowStale: true }) : [];
    if (cached.length > 0) return cached;
    throw error;
  }
};

const backendService = {
  fetchSupporters,
  readSupporterCache,
  sendWebsiteOpenNotification,
};

export default backendService;
