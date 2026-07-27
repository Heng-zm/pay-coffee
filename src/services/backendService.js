import config from '../config/config';

const VISIT_STORAGE_KEY = 'ozo_visit_notification_sent_at_v6';
const PUBLIC_KEY_CACHE_KEY = 'ozo_visit_public_key_v2';
const SUPPORTERS_CACHE_KEY = 'ozo_supporters_cache_v6';
const ENCRYPTION_NAME = 'rsa-oaep-aes-gcm-v1';
const AAD_TEXT = 'ozo-visit-v1';

const safeWindow = () => (typeof window !== 'undefined' ? window : null);
const safeNavigator = () => (typeof navigator !== 'undefined' ? navigator : null);
const safeDocument = () => (typeof document !== 'undefined' ? document : null);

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

const createVisitPayload = (extra = {}) => {
  const win = safeWindow();
  const nav = safeNavigator();
  const doc = safeDocument();
  const userAgent = nav?.userAgent || '';
  const connection = nav?.connection || nav?.mozConnection || nav?.webkitConnection;

  let timezone = 'Unknown';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  } catch (_error) {
    // Keep the fallback.
  }

  return {
    event: 'website_visit',
    eventId: win?.crypto?.randomUUID?.(),
    timestamp: new Date().toISOString(),
    localTime: new Date().toLocaleString(),
    url: win?.location?.href || '',
    path: win?.location?.pathname || '/',
    referrer: doc?.referrer || 'Direct visit',
    title: doc?.title || 'Donation Page',
    language: nav?.language || 'Unknown',
    timezone,
    screen: {
      width: win?.screen?.width || 0,
      height: win?.screen?.height || 0,
      viewportWidth: win?.innerWidth || 0,
      viewportHeight: win?.innerHeight || 0,
      devicePixelRatio: win?.devicePixelRatio || 1,
    },
    connection: {
      online: nav?.onLine ?? true,
      effectiveType: connection?.effectiveType || 'Unknown',
      saveData: Boolean(connection?.saveData),
    },
    ...getDeviceInfo(userAgent),
    ...extra,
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
  if (shouldThrottleVisit()) return true;

  const payload = createVisitPayload(extra);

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
