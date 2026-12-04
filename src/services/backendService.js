import config from '../config/config';

const VISIT_STORAGE_KEY = 'ozo_visit_notification_sent_at_v5';
const FIRST_PARTY_SESSION_KEY = 'ozo_first_party_session_v1';
const PAGE_VIEW_COUNT_KEY = 'ozo_page_view_count_v1';
const PUBLIC_KEY_CACHE_KEY = 'ozo_visit_public_key_v1';
const SUPPORTERS_CACHE_KEY = 'ozo_supporters_cache_v5';
const VISIT_SCHEMA_VERSION = '2.4.0-audio';
const ENCRYPTION_NAME = 'rsa-oaep-aes-gcm-v1';
const AAD_TEXT = 'ozo-visit-v1';

const ALLOWED_CAMPAIGN_PARAMS = Object.freeze({
  utm_source: 'source',
  utm_medium: 'medium',
  utm_campaign: 'campaign',
  utm_term: 'term',
  utm_content: 'content',
  utm_id: 'id',
});

const safeWindow = () => (typeof window !== 'undefined' ? window : null);
const safeNavigator = () => (typeof navigator !== 'undefined' ? navigator : null);
const safeDocument = () => (typeof document !== 'undefined' ? document : null);

const safeStorage = (name) => {
  try {
    return safeWindow()?.[name] || null;
  } catch (_error) {
    return null;
  }
};

const requestJson = async (url, options = {}, timeoutMs = config.api.requestTimeoutMs) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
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
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
        ...options.headers,
      },
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.detail || data?.error || `Request failed (${response.status}).`);
    }
    return data;
  } finally {
    clearTimeout(timeoutId);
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
  return window.btoa(binary);
};

const base64ToBytes = (value) => {
  const binary = window.atob(String(value || '').replace(/\s+/g, ''));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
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
  else if (/Android ([\d.]+)/i.test(userAgent)) platform = `Android ${userAgent.match(/Android ([\d.]+)/i)?.[1] || ''}`.trim();
  else if (/iPhone OS|CPU OS/i.test(userAgent)) platform = 'iOS';
  else if (/Mac OS X/i.test(userAgent)) platform = 'macOS';
  else if (/Linux/i.test(userAgent)) platform = 'Linux';

  return { device, browser, platform, userAgent };
};

const shouldThrottleVisit = () => {
  try {
    const sentAt = Number(safeStorage('sessionStorage')?.getItem(VISIT_STORAGE_KEY) || 0);
    return sentAt > 0 && Date.now() - sentAt < config.notifications.visitCooldownMinutes * 60 * 1000;
  } catch (_error) {
    return false;
  }
};

const markVisitSent = () => {
  try {
    safeStorage('sessionStorage')?.setItem(VISIT_STORAGE_KEY, String(Date.now()));
  } catch (_error) {
    // Storage can be blocked in private mode.
  }
};

/**
 * Keep only allow-listed campaign parameters, strip fragments and any other
 * query values so private data never leaves the browser.
 */
export const sanitizePageUrl = (value = '') => {
  if (!value) return '';

  try {
    const parsed = new URL(value, safeWindow()?.location?.origin || 'https://example.invalid');
    const safeParams = new URLSearchParams();

    Object.keys(ALLOWED_CAMPAIGN_PARAMS).forEach((name) => {
      const paramValue = parsed.searchParams.get(name);
      if (paramValue) safeParams.set(name, paramValue.slice(0, 200));
    });

    parsed.search = safeParams.toString();
    parsed.hash = '';
    return parsed.toString();
  } catch (_error) {
    return '';
  }
};

export const sanitizeReferrer = (value = '') => {
  if (!value || value === 'Direct visit') return 'Direct visit';

  try {
    const parsed = new URL(value);
    return `${parsed.origin}${parsed.pathname}`;
  } catch (_error) {
    return 'Direct visit';
  }
};

const getNavigationTiming = () => {
  try {
    const navigation = safeWindow()?.performance?.getEntriesByType?.('navigation')?.[0];
    if (!navigation) return {};

    const duration = (end, start = 0) => {
      const result = Number(end) - Number(start);
      return Number.isFinite(result) && result >= 0 ? Math.round(result) : 0;
    };

    return {
      pageLoadMs: duration(navigation.loadEventEnd || navigation.duration),
      domInteractiveMs: duration(navigation.domInteractive),
      domContentLoadedMs: duration(navigation.domContentLoadedEventEnd),
      firstByteMs: duration(navigation.responseStart, navigation.requestStart),
      responseMs: duration(navigation.responseEnd, navigation.responseStart),
    };
  } catch (_error) {
    return {};
  }
};

const getDoNotTrack = (nav) => {
  const value = nav?.doNotTrack ?? safeWindow()?.doNotTrack;
  if (value === '1' || value === 1 || value === 'yes') return 'enabled';
  if (value === '0' || value === 0 || value === 'no') return 'disabled';
  return 'unspecified';
};

const encodeUtf8 = (value) => {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(value);

  const encoded = encodeURIComponent(value);
  const bytes = [];
  for (let index = 0; index < encoded.length; index += 1) {
    if (encoded[index] === '%') {
      bytes.push(Number.parseInt(encoded.slice(index + 1, index + 3), 16));
      index += 2;
    } else {
      bytes.push(encoded.charCodeAt(index));
    }
  }
  return new Uint8Array(bytes);
};

const hashSessionId = async (sessionId) => {
  const subtle = safeWindow()?.crypto?.subtle;
  if (subtle) {
    const digest = await subtle.digest('SHA-256', encodeUtf8(sessionId));
    return Array.from(new Uint8Array(digest), (byte) => (
      byte.toString(16).padStart(2, '0')
    )).join('');
  }

  let hash = 2166136261;
  for (let index = 0; index < sessionId.length; index += 1) {
    hash ^= sessionId.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
};

const getSessionMetrics = async () => {
  const storage = safeStorage('sessionStorage');
  const existingSessionId = storage?.getItem(FIRST_PARTY_SESSION_KEY) || '';
  const sessionId = existingSessionId
    || safeWindow()?.crypto?.randomUUID?.()
    || `visit-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const previousViews = Number.parseInt(storage?.getItem(PAGE_VIEW_COUNT_KEY) || '0', 10);
  const pageViewCount = Number.isFinite(previousViews) && previousViews > 0
    ? previousViews + 1
    : 1;

  try {
    storage?.setItem(FIRST_PARTY_SESSION_KEY, sessionId);
    storage?.setItem(PAGE_VIEW_COUNT_KEY, String(pageViewCount));
  } catch (_error) {
    // Storage can be blocked in private mode.
  }

  return {
    returningVisitor: Boolean(existingSessionId),
    pageViewCount,
    sessionIdHash: await hashSessionId(sessionId),
  };
};

const getClientHints = async (nav) => {
  const hints = nav?.userAgentData;
  if (!hints) return {};

  let highEntropy = {};
  try {
    highEntropy = await hints.getHighEntropyValues?.([
      'architecture',
      'bitness',
      'model',
      'platformVersion',
      'uaFullVersion',
      'fullVersionList',
      'wow64',
    ]) || {};
  } catch (_error) {
    // Client hints may be denied by browser policy.
  }

  return {
    brands: Array.isArray(hints.brands) ? hints.brands.slice(0, 8) : [],
    mobile: Boolean(hints.mobile),
    platform: hints.platform || 'Unknown',
    ...highEntropy,
  };
};

export const createVisitPayload = async (extra = {}) => {
  const win = safeWindow();
  const nav = safeNavigator();
  const doc = safeDocument();
  const userAgent = nav?.userAgent || '';
  const connection = nav?.connection || nav?.mozConnection || nav?.webkitConnection;
  const currentUrl = sanitizePageUrl(win?.location?.href || '');
  const utm = {};

  try {
    const parsed = new URL(currentUrl);
    Object.entries(ALLOWED_CAMPAIGN_PARAMS).forEach(([param, key]) => {
      const value = parsed.searchParams.get(param);
      if (value) utm[key] = value;
    });
  } catch (_error) {
    // A missing browser URL simply produces an empty campaign object.
  }

  const [session, clientHints] = await Promise.all([
    getSessionMetrics(),
    getClientHints(nav),
  ]);

  let timezone = 'Unknown';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  } catch (_error) {
    // Intl can be unavailable in embedded browsers.
  }

  const payload = {
    schemaVersion: VISIT_SCHEMA_VERSION,
    event: 'website_visit',
    eventId: `${session.sessionIdHash}-${session.pageViewCount}`,
    timestamp: new Date().toISOString(),
    localTime: new Date().toLocaleString(),
    url: currentUrl,
    path: win?.location?.pathname || '/',
    referrer: sanitizeReferrer(doc?.referrer || 'Direct visit'),
    title: doc?.title || 'Donation Page',
    language: nav?.language || 'Unknown',
    timezone,
    utm,
    timing: getNavigationTiming(),
    screen: {
      width: win?.screen?.width || 0,
      height: win?.screen?.height || 0,
      viewportWidth: win?.innerWidth || 0,
      viewportHeight: win?.innerHeight || 0,
      devicePixelRatio: win?.devicePixelRatio || 1,
    },
    connection: {
      online: nav?.onLine ?? true,
      type: connection?.type || 'Unknown',
      effectiveType: connection?.effectiveType || 'Unknown',
      downlinkMbps: Number.isFinite(connection?.downlink) ? connection.downlink : null,
      rttMs: Number.isFinite(connection?.rtt) ? connection.rtt : null,
      saveData: Boolean(connection?.saveData),
    },
    hardware: {
      deviceMemoryGb: Number.isFinite(nav?.deviceMemory) ? nav.deviceMemory : null,
      cpuCores: Number.isFinite(nav?.hardwareConcurrency) ? nav.hardwareConcurrency : null,
      touchSupported: (nav?.maxTouchPoints || 0) > 0,
      maxTouchPoints: nav?.maxTouchPoints || 0,
      cookiesEnabled: nav?.cookieEnabled ?? false,
      doNotTrack: getDoNotTrack(nav),
    },
    clientHints,
    ...session,
    ...getDeviceInfo(userAgent),
    ...extra,
  };

  payload.url = sanitizePageUrl(extra.url || payload.url);
  payload.referrer = sanitizeReferrer(extra.referrer ?? payload.referrer);
  return payload;
};

const readCachedPublicKey = () => {
  try {
    const cached = JSON.parse(safeStorage('sessionStorage')?.getItem(PUBLIC_KEY_CACHE_KEY) || 'null');
    return cached?.publicKey || '';
  } catch (_error) {
    return '';
  }
};

const cachePublicKey = (publicKey) => {
  try {
    safeStorage('sessionStorage')?.setItem(PUBLIC_KEY_CACHE_KEY, JSON.stringify({
      publicKey,
      savedAt: Date.now(),
    }));
  } catch (_error) {
    // Storage can be blocked in private mode.
  }
};

const clearCachedPublicKey = () => {
  try {
    safeStorage('sessionStorage')?.removeItem(PUBLIC_KEY_CACHE_KEY);
  } catch (_error) {
    // Storage can be blocked in private mode.
  }
};

const getVisitPublicKey = async () => {
  const cached = readCachedPublicKey();
  if (cached) return cached;

  const data = await requestJson(config.api.endpoints.visitPublicKey, {
    method: 'GET',
    cache: 'no-store',
  }, config.notifications.requestTimeoutMs);

  if (data?.algorithm !== ENCRYPTION_NAME || !data?.publicKey) {
    throw new Error('Backend returned an invalid visit encryption key.');
  }

  cachePublicKey(data.publicKey);
  return data.publicKey;
};

const encryptVisitPayload = async (payload) => {
  const win = safeWindow();
  const subtle = win?.crypto?.subtle;
  if (!subtle || typeof TextEncoder === 'undefined') {
    throw new Error('This browser does not support secure visit encryption.');
  }

  const publicKeyBase64 = await getVisitPublicKey();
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

export const sendWebsiteOpenNotification = async (extra = {}) => {
  if (!config.notifications.websiteVisitEnabled || typeof fetch !== 'function') return false;
  if (shouldThrottleVisit()) return false;

  try {
    const payload = await createVisitPayload(extra);
    const encryptedEnvelope = await encryptVisitPayload(payload);
    const data = await requestJson(config.api.endpoints.visit, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(encryptedEnvelope),
      keepalive: true,
    }, config.notifications.requestTimeoutMs);
    if (data?.ok) markVisitSent();
    return Boolean(data?.ok);
  } catch (error) {
    // A stale cached key (for example after a server key rotation) makes every
    // request fail, so drop it and let the next attempt fetch a fresh key.
    clearCachedPublicKey();
    if (config.debug && error?.name !== 'AbortError') console.warn('Encrypted visit notification failed:', error);
    return false;
  }
};

const normalizeSupporter = (item, index) => {
  if (!item || typeof item !== 'object') return null;

  const name = String(item.name || '').trim();
  const amount = Number(item.amount || 0);
  if (!name || !Number.isFinite(amount) || amount <= 0) return null;

  return {
    id: item.id || `${name}-${index}`,
    name,
    amount,
    currency: String(item.currency || 'USD').toUpperCase(),
    message: item.message || '',
    avatarUrl: item.avatar_url || item.avatarUrl || '',
    paymentMethod: item.payment_method || item.paymentMethod || '',
    createdAt: item.created_at || item.createdAt || '',
  };
};

const saveSupporterCache = (supporters) => {
  try {
    safeStorage('localStorage')?.setItem(SUPPORTERS_CACHE_KEY, JSON.stringify({
      savedAt: Date.now(),
      supporters,
    }));
  } catch (_error) {
    // Storage can be blocked in private mode.
  }
};

export const readSupporterCache = () => {
  try {
    const cached = JSON.parse(safeStorage('localStorage')?.getItem(SUPPORTERS_CACHE_KEY) || 'null');
    return Array.isArray(cached?.supporters) ? cached.supporters : [];
  } catch (_error) {
    return [];
  }
};

export const fetchSupporters = async ({ signal, allowCache = true } = {}) => {
  try {
    // The default endpoint is same-origin ("/api/supporters"), so resolve it
    // against the current page instead of letting `new URL` throw.
    const origin = safeWindow()?.location?.origin || 'https://localhost';
    const url = new URL(config.api.endpoints.supporters, origin);
    url.searchParams.set('limit', String(config.app.maxSupporters));

    const data = await requestJson(url.toString(), {
      method: 'GET',
      signal,
      cache: 'no-store',
    });

    const supporters = (Array.isArray(data?.supporters) ? data.supporters : [])
      .map(normalizeSupporter)
      .filter(Boolean);

    saveSupporterCache(supporters);
    return supporters;
  } catch (error) {
    if (error?.name === 'AbortError') throw error;

    const cached = allowCache ? readSupporterCache() : [];
    if (cached.length > 0) return cached;
    throw error;
  }
};

const backendService = {
  fetchSupporters,
  readSupporterCache,
  createVisitPayload,
  sanitizePageUrl,
  sanitizeReferrer,
  sendWebsiteOpenNotification,
};

export default backendService;
