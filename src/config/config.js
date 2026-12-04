/**
 * Public React configuration.
 *
 * Never put Telegram tokens, Supabase secrets, the RSA private key, admin
 * credentials, or hashing salts in this file. Visit data is encrypted with a
 * backend public key before it leaves the browser.
 */

const DEFAULT_ABA_PAYMENT_URL = 'https://pay.ababank.com/oRF8/46g8eilb';
const DEFAULT_WING_PAYMENT_URL = 'https://wingmoney.app.link/Ir9xtksOs4b';
const DEFAULT_ACLEDA_PAYMENT_URL = 'https://acledabank.com.kh/acleda?payment_data=qWY5B2SAUfIhLblxzOtfu5ckLzMHjaSki6Ru0bsOyNK+ylPBgZ0sHH6BeGUscKoEaK6msRM5QuN4T4WvLq020epHT+1WVUtpGCJww3z3aBbPU5LTa09U4Zu9tLeWNUNQnRD7vTxOdM8auhzZmg63PYThaYmyhlmDqJK2hc3hEEU0bJem9tWLx2aNrjGQd0/cPHZptX2v3GDs729jsB9oFdFwP2Hv+8k64jKEArZgUIGuhVdBSU1urPG3y444m/Vo&key=khqr';

export const PUBLIC_RUNTIME_DEFAULTS = Object.freeze({
  // An empty value means "same origin", which is correct for the Vercel
  // deployment where /api lives next to the static site.
  backendUrl: '',
  websiteVisitNotifyEnabled: true,
  websiteVisitEndpoint: '/api/website/visit',
  visitPublicKeyEndpoint: '/api/website/public-key',
  supportersEndpoint: '/api/supporters',
  supportersRefreshMs: 60000,
  maxSupporters: 100,
  showSupporters: true,
  debug: false,
});

const isTruthy = (value) => ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
const isFalsey = (value) => ['0', 'false', 'no', 'off'].includes(String(value).trim().toLowerCase());
const trimTrailingSlash = (value = '') => String(value).replace(/\/+$/, '');
const isAbsoluteHttpUrl = (value = '') => /^https?:\/\//i.test(String(value));

const envBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (isTruthy(value)) return true;
  if (isFalsey(value)) return false;
  return fallback;
};

const parsePositiveInt = (value, fallback, min = 1) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
};

const backendUrl = trimTrailingSlash(
  process.env.REACT_APP_BACKEND_URL || PUBLIC_RUNTIME_DEFAULTS.backendUrl,
);

const buildBackendUrl = (endpoint = '') => {
  if (isAbsoluteHttpUrl(endpoint)) return endpoint;
  return `${backendUrl}${String(endpoint).startsWith('/') ? endpoint : `/${endpoint}`}`;
};

const hasQueryParam = (url = '', name = '') => {
  if (!url || !name) return false;

  try {
    const parsed = new URL(url, 'https://example.invalid');
    return parsed.searchParams.has(name);
  } catch (_error) {
    return new RegExp(`[?&]${name}=`).test(String(url));
  }
};

const config = {
  environment: process.env.REACT_APP_ENVIRONMENT || process.env.NODE_ENV || 'development',

  get isProduction() {
    return this.environment === 'production';
  },

  get isDevelopment() {
    return this.environment === 'development';
  },

  debug: envBoolean(process.env.REACT_APP_DEBUG, PUBLIC_RUNTIME_DEFAULTS.debug),

  api: {
    backendUrl,
    requestTimeoutMs: parsePositiveInt(process.env.REACT_APP_API_TIMEOUT_MS, 8000, 1000),
    endpoints: {
      visit: buildBackendUrl(
        process.env.REACT_APP_WEBSITE_VISIT_ENDPOINT || PUBLIC_RUNTIME_DEFAULTS.websiteVisitEndpoint,
      ),
      visitPublicKey: buildBackendUrl(
        process.env.REACT_APP_VISIT_PUBLIC_KEY_ENDPOINT || PUBLIC_RUNTIME_DEFAULTS.visitPublicKeyEndpoint,
      ),
      // Supporters are served by a Cloudflare Worker in production. Keep this
      // independent of REACT_APP_BACKEND_URL so a leftover Render URL cannot
      // silently keep being used. Leave the env var blank to fall back to the
      // same-origin Vercel function.
      supporters: process.env.REACT_APP_SUPPORTERS_ENDPOINT
        || PUBLIC_RUNTIME_DEFAULTS.supportersEndpoint,
    },
  },

  payment: {
    aba: {
      url: process.env.REACT_APP_ABA_PAYMENT_URL || DEFAULT_ABA_PAYMENT_URL,
    },

    acleda: {
      url: process.env.REACT_APP_ACLEDA_PAYMENT_URL || DEFAULT_ACLEDA_PAYMENT_URL,
      paymentData: process.env.REACT_APP_ACLEDA_PAYMENT_DATA || '',
      key: process.env.REACT_APP_ACLEDA_KEY || 'khqr',

      get fullUrl() {
        if (!this.url) return '';
        if (hasQueryParam(this.url, 'payment_data') || hasQueryParam(this.url, 'key')) {
          return this.url;
        }
        if (!this.paymentData) return this.url;

        const separator = this.url.includes('?') ? '&' : '?';
        return `${this.url}${separator}payment_data=${encodeURIComponent(this.paymentData)}&key=${encodeURIComponent(this.key)}`;
      },
    },

    wing: {
      url: process.env.REACT_APP_WING_PAYMENT_URL || DEFAULT_WING_PAYMENT_URL,
    },
  },

  assets: {
    images: {
      aba: process.env.REACT_APP_ABA_ICON_URL || '/aba.PNG',
      acleda: process.env.REACT_APP_ACLEDA_ICON_URL || '/acleda.PNG',
      wing: process.env.REACT_APP_WING_ICON_URL || '/wing.png',
      moneySticker: process.env.REACT_APP_MONEY_STICKER_URL || '/money.png',
      qr: process.env.REACT_APP_QR_IMAGE_URL || '/qr.PNG',
      thankYou: process.env.REACT_APP_THANK_YOU_IMAGE_URL || '/Thank.gif',
      facebook: process.env.REACT_APP_FACEBOOK_ICON_URL || '/facebook.png',
      telegramBot: process.env.REACT_APP_TELEGRAM_BOT_ICON_URL || '/telegram-bot.png',
      telegramChannel: process.env.REACT_APP_TELEGRAM_CHANNEL_ICON_URL || '/telegram-channel.png',
      telegramPersonal: process.env.REACT_APP_TELEGRAM_PERSONAL_ICON_URL || '/telegram-personal.png',
      behance: process.env.REACT_APP_BEHANCE_ICON_URL || '/behance.png',
      logo: process.env.REACT_APP_LOGO_URL || '/logo.svg',
    },

    getImageUrl(imageName) {
      return this.images[imageName] || '';
    },
  },

  social: {
    facebook: process.env.REACT_APP_FACEBOOK_URL || '#',
    telegramBot: process.env.REACT_APP_TELEGRAM_BOT_URL || '#',
    telegramChannel: process.env.REACT_APP_TELEGRAM_CHANNEL_URL || '#',
    telegramPersonal: process.env.REACT_APP_TELEGRAM_PERSONAL_URL || 'https://t.me/m11mmm112',
    behance: process.env.REACT_APP_BEHANCE_URL || 'https://www.behance.net/anhheng',
  },

  weather: {
    endpoint: process.env.REACT_APP_WEATHER_ENDPOINT
      || 'https://api.open-meteo.com/v1/forecast',
  },

  app: {
    showSupporters: envBoolean(
      process.env.REACT_APP_SHOW_SUPPORTERS,
      PUBLIC_RUNTIME_DEFAULTS.showSupporters,
    ),
    supportersRefreshMs: parsePositiveInt(
      process.env.REACT_APP_SUPPORTERS_REFRESH_MS,
      PUBLIC_RUNTIME_DEFAULTS.supportersRefreshMs,
      10000,
    ),
    maxSupporters: parsePositiveInt(
      process.env.REACT_APP_MAX_SUPPORTERS,
      PUBLIC_RUNTIME_DEFAULTS.maxSupporters,
      1,
    ),
    supporters: [],
  },

  notifications: {
    websiteVisitEnabled: envBoolean(
      process.env.REACT_APP_WEBSITE_VISIT_NOTIFY_ENABLED,
      PUBLIC_RUNTIME_DEFAULTS.websiteVisitNotifyEnabled,
    ),
    visitCooldownMinutes: parsePositiveInt(process.env.REACT_APP_WEBSITE_VISIT_COOLDOWN_MINUTES, 30, 1),
    requestTimeoutMs: parsePositiveInt(process.env.REACT_APP_NOTIFICATION_TIMEOUT_MS, 6000, 1000),
  },
};

const isValidPaymentLink = (url) => {
  if (!url) return false;
  if (isAbsoluteHttpUrl(url)) return true;
  return /^(aba|acleda|wing|intent|bank|khqr|tel|mailto):/i.test(url);
};

export const validateConfig = () => {
  const errors = [];

  if (!isValidPaymentLink(config.payment.aba.url)) {
    errors.push('ABA payment URL is missing or invalid.');
  }
  if (!isValidPaymentLink(config.payment.acleda.fullUrl)) {
    errors.push('ACLEDA payment URL is missing or invalid.');
  }
  if (!isValidPaymentLink(config.payment.wing.url)) {
    errors.push('Wing payment URL is missing or invalid.');
  }

  if (errors.length > 0) {
    console.error('Configuration validation errors:', errors);
    return false;
  }

  return true;
};

export default config;
