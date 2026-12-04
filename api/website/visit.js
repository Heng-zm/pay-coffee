const crypto = require('crypto');

const TELEGRAM_API_BASE = 'https://api.telegram.org';
const MAX_TEXT_LENGTH = 3900;
const MAX_BODY_BYTES = 32 * 1024;
const ENCRYPTION_NAME = 'rsa-oaep-aes-gcm-v1';
const LEGACY_BINARY_ENCRYPTION = 'binary-json-v1';
const AAD_TEXT = 'ozo-visit-v1';

const escapeHtml = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const trimValue = (value, max = 700) => {
  const text = String(value ?? '').trim();
  if (text.length <= max) return text || 'Unknown';
  return `${text.slice(0, max - 1)}…`;
};

const getClientIp = (request) => {
  const forwardedFor = request.headers['x-forwarded-for'];
  if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
    return forwardedFor.split(',')[0].trim();
  }

  return request.headers['x-real-ip'] || request.socket?.remoteAddress || 'Unknown';
};

const getAllowedOrigin = (request) => {
  const configuredOrigin = process.env.WEBSITE_VISIT_ALLOWED_ORIGIN || process.env.APP_ORIGIN || '';
  const origin = request.headers?.origin || '';

  if (configuredOrigin) return origin === configuredOrigin ? origin : '';
  if (!origin) return '';

  try {
    const originUrl = new URL(origin);
    const host = request.headers?.['x-forwarded-host'] || request.headers?.host || '';
    return host && originUrl.host === host ? origin : '';
  } catch (_error) {
    return '';
  }
};

const isAllowedOrigin = (request) => {
  const configuredOrigin = process.env.WEBSITE_VISIT_ALLOWED_ORIGIN || process.env.APP_ORIGIN || '';
  const origin = request.headers?.origin || '';

  if (!origin) return true;
  if (configuredOrigin) return origin === configuredOrigin;
  return Boolean(getAllowedOrigin(request));
};

const parseBody = (request) => new Promise((resolve, reject) => {
  let data = '';

  request.on('data', (chunk) => {
    data += chunk;
    if (Buffer.byteLength(data, 'utf8') > MAX_BODY_BYTES) {
      reject(new Error('Payload too large'));
      request.destroy();
    }
  });

  request.on('end', () => {
    if (!data) {
      resolve({});
      return;
    }

    try {
      resolve(JSON.parse(data));
    } catch (_error) {
      reject(new Error('Invalid JSON body'));
    }
  });

  request.on('error', reject);
});

const readRequestBody = async (request) => {
  const body = request.body;

  if (body !== undefined && body !== null) {
    if (typeof body === 'string') {
      try {
        return JSON.parse(body);
      } catch (_error) {
        throw new Error('Invalid JSON body');
      }
    }
    if (Buffer.isBuffer(body)) {
      try {
        return JSON.parse(body.toString('utf8'));
      } catch (_error) {
        throw new Error('Invalid JSON body');
      }
    }
    return body;
  }

  return parseBody(request);
};

const normalizePem = (value, label) => {
  const raw = String(value || '').trim();
  if (!raw) return '';

  if (raw.includes('-----BEGIN')) {
    return raw.replace(/\\n/g, '\n');
  }

  const base64 = raw.replace(/\s+/g, '');
  const lines = base64.match(/.{1,64}/g)?.join('\n') || base64;
  return `-----BEGIN ${label}-----\n${lines}\n-----END ${label}-----`;
};

const decodeLegacyBinary = (envelope) => {
  const binary = String(envelope.payloadBinary || '');
  if (!binary || binary.length % 8 !== 0 || /[^01]/.test(binary)) {
    throw new Error('Invalid binary payload');
  }

  const bytes = Buffer.alloc(binary.length / 8);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(binary.slice(index * 8, (index + 1) * 8), 2);
  }

  return JSON.parse(bytes.toString('utf8'));
};

const decryptEnvelope = (envelope) => {
  const privateKeyValue = process.env.WEBSITE_VISIT_PRIVATE_KEY;
  if (!privateKeyValue) {
    const error = new Error('Visit encryption is not configured on the server.');
    error.code = 'CONFIG_MISSING';
    throw error;
  }

  const privateKey = crypto.createPrivateKey(
    normalizePem(privateKeyValue, 'PRIVATE KEY'),
  );
  const encryptedKey = Buffer.from(String(envelope.encryptedKey || ''), 'base64');
  const iv = Buffer.from(String(envelope.iv || ''), 'base64');
  const ciphertext = Buffer.from(String(envelope.ciphertext || ''), 'base64');

  if (!encryptedKey.length || iv.length !== 12 || ciphertext.length <= 16) {
    throw new Error('Invalid encrypted payload');
  }

  const aesKey = crypto.privateDecrypt({
    key: privateKey,
    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha256',
  }, encryptedKey);

  const authTag = ciphertext.subarray(ciphertext.length - 16);
  const encryptedBody = ciphertext.subarray(0, ciphertext.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);

  decipher.setAAD(Buffer.from(AAD_TEXT, 'utf8'));
  decipher.setAuthTag(authTag);

  const plaintext = Buffer.concat([
    decipher.update(encryptedBody),
    decipher.final(),
  ]).toString('utf8');

  return JSON.parse(plaintext);
};

const unwrapPayload = (body) => {
  let payload = body;

  if (body?.encryption === ENCRYPTION_NAME) {
    payload = decryptEnvelope(body);
  } else if (body?.encryption === LEGACY_BINARY_ENCRYPTION) {
    payload = decodeLegacyBinary(body);
  }

  if (payload?.payload && typeof payload.payload === 'object') {
    payload = payload.payload;
  }

  return payload;
};

const buildTelegramMessage = (payload, request) => {
  const screen = payload.screen || {};
  const connection = payload.connection || {};
  const utm = payload.utm || {};
  const ip = getClientIp(request);
  const campaign = [utm.source, utm.medium, utm.campaign].filter(Boolean).join(' / ');
  const lines = [
    '🌐 <b>Website Visit Alert</b>',
    '',
    `📅 <b>Time:</b> ${escapeHtml(trimValue(payload.localTime || payload.timestamp))}`,
    `🔗 <b>URL:</b> ${escapeHtml(trimValue(payload.url, 900))}`,
    `↪️ <b>Referrer:</b> ${escapeHtml(trimValue(payload.referrer || 'Direct visit', 900))}`,
    `📱 <b>Device:</b> ${escapeHtml(trimValue(payload.device))}`,
    `💻 <b>Browser:</b> ${escapeHtml(trimValue(payload.browser))}`,
    `🖥️ <b>Platform:</b> ${escapeHtml(trimValue(payload.platform))}`,
    `📺 <b>Screen:</b> ${escapeHtml(`${screen.width || 0}x${screen.height || 0} @${screen.devicePixelRatio || 1}x`)}`,
    `📐 <b>Viewport:</b> ${escapeHtml(`${screen.viewportWidth || 0}x${screen.viewportHeight || 0}`)}`,
    `🌍 <b>Language:</b> ${escapeHtml(trimValue(payload.language))}`,
    `🕒 <b>Timezone:</b> ${escapeHtml(trimValue(payload.timezone))}`,
    `📶 <b>Network:</b> ${escapeHtml(trimValue(connection.effectiveType || 'Unknown'))}${connection.saveData ? ' / Save-Data' : ''}`,
  ];

  if (campaign) lines.push(`📣 <b>Campaign:</b> ${escapeHtml(trimValue(campaign, 300))}`);
  if (payload.returningVisitor) {
    lines.push(`🔁 <b>Visitor:</b> Returning (view ${escapeHtml(trimValue(payload.pageViewCount))})`);
  }
  if (payload.pageLoadMs || payload.timing?.pageLoadMs) {
    lines.push(`⚡ <b>Load:</b> ${escapeHtml(trimValue(payload.pageLoadMs || payload.timing?.pageLoadMs))} ms`);
  }

  lines.push(
    `🔐 <b>IP:</b> ${escapeHtml(trimValue(ip))}`,
    '',
    '👤 User opened the donation website.',
  );

  const message = lines.join('\n');
  return message.length > MAX_TEXT_LENGTH ? `${message.slice(0, MAX_TEXT_LENGTH - 1)}…` : message;
};

const sendTelegramMessage = async (text) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    return { ok: false, status: 500, body: { ok: false, error: 'Telegram environment variables are missing.' } };
  }

  const response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });

  const result = await response.json().catch(() => ({}));

  return {
    ok: response.ok && result.ok !== false,
    status: response.status,
    body: result,
  };
};

module.exports = async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Vary', 'Origin');

  const allowedOrigin = getAllowedOrigin(request);
  if (allowedOrigin) {
    response.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  }

  if (request.method === 'OPTIONS') {
    response.setHeader('Allow', 'POST, OPTIONS');
    response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type');
    response.status(204).end();
    return;
  }

  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST, OPTIONS');
    response.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  if (!isAllowedOrigin(request)) {
    response.status(403).json({ ok: false, error: 'Origin not allowed.' });
    return;
  }

  let payload;
  try {
    const body = await readRequestBody(request);

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      response.status(400).json({ ok: false, error: 'Request body must be an object.' });
      return;
    }

    payload = unwrapPayload(body);

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      response.status(400).json({ ok: false, error: 'Request body must be an object.' });
      return;
    }
  } catch (error) {
    if (error?.code === 'CONFIG_MISSING') {
      console.error('website visit API error:', error.message);
      response.status(500).json({ ok: false, error: error.message });
      return;
    }

    response.status(400).json({ ok: false, error: 'Encrypted payload could not be read.' });
    return;
  }

  try {
    const text = buildTelegramMessage(payload, request);
    const telegram = await sendTelegramMessage(text);

    if (!telegram.ok) {
      const safeError = telegram.body?.description || telegram.body?.error || 'Telegram send failed.';
      response.status(telegram.status || 500).json({ ok: false, error: safeError });
      return;
    }

    response.status(200).json({ ok: true, sent: true });
  } catch (_error) {
    console.error('website visit notification failed:', _error?.message || _error);
    response.status(502).json({ ok: false, error: 'Notification service unavailable.' });
  }
};
