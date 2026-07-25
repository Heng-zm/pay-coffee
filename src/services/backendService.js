import config from '../config/config';

const VISIT_STORAGE_KEY = 'ozo_visit_notification_sent_at_v4';
const SUPPORTERS_CACHE_KEY = 'ozo_supporters_cache_v4';

const safeWindow = () => (typeof window !== 'undefined' ? window : null);
const safeNavigator = () => (typeof navigator !== 'undefined' ? navigator : null);
const safeDocument = () => (typeof document !== 'undefined' ? document : null);

const requestJson = async (url, options = {}, timeoutMs = config.api.requestTimeoutMs) => {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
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
    if (!response.ok) throw new Error(data?.detail || data?.error || `Request failed (${response.status}).`);
    return data;
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', abort);
  }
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
    const sentAt = Number(sessionStorage.getItem(VISIT_STORAGE_KEY) || 0);
    return sentAt > 0 && Date.now() - sentAt < config.notifications.visitCooldownMinutes * 60 * 1000;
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
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown',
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

export const sendWebsiteOpenNotification = async (extra = {}) => {
  if (!config.notifications.websiteVisitEnabled || typeof fetch !== 'function') return false;
  if (shouldThrottleVisit()) return false;

  try {
    const data = await requestJson(config.api.endpoints.visit, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createVisitPayload(extra)),
      keepalive: true,
    }, config.notifications.requestTimeoutMs);
    if (data?.ok) markVisitSent();
    return Boolean(data?.ok);
  } catch (error) {
    if (config.debug && error?.name !== 'AbortError') console.warn('Visit notification failed:', error);
    return false;
  }
};

const normalizeSupporter = (item, index) => ({
  id: item.id || `${item.name}-${index}`,
  name: String(item.name || '').trim(),
  amount: Number(item.amount || 0),
  currency: String(item.currency || 'USD').toUpperCase(),
  message: item.message || '',
  avatarUrl: item.avatar_url || item.avatarUrl || '',
  paymentMethod: item.payment_method || item.paymentMethod || '',
  createdAt: item.created_at || item.createdAt || '',
});

const saveSupporterCache = (supporters) => {
  try {
    localStorage.setItem(SUPPORTERS_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), supporters }));
  } catch (_error) {
    // Ignore storage errors.
  }
};

export const readSupporterCache = () => {
  try {
    const cached = JSON.parse(localStorage.getItem(SUPPORTERS_CACHE_KEY) || 'null');
    return Array.isArray(cached?.supporters) ? cached.supporters : [];
  } catch (_error) {
    return [];
  }
};

export const fetchSupporters = async ({ signal, allowCache = true } = {}) => {
  try {
    const url = new URL(config.api.endpoints.supporters);
    url.searchParams.set('limit', String(config.app.maxSupporters));
    const data = await requestJson(url.toString(), { method: 'GET', signal, cache: 'no-store' });
    const supporters = (Array.isArray(data?.supporters) ? data.supporters : [])
      .map(normalizeSupporter)
      .filter((item) => item.name && Number.isFinite(item.amount) && item.amount > 0);
    saveSupporterCache(supporters);
    return supporters;
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    const cached = allowCache ? readSupporterCache() : [];
    if (cached.length) return cached;
    throw error;
  }
};

const backendService = {
  fetchSupporters,
  readSupporterCache,
  sendWebsiteOpenNotification,
};

export default backendService;
