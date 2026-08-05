const TELEGRAM_API_BASE = 'https://api.telegram.org';
const MAX_TEXT_LENGTH = 3900;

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

const isAllowedOrigin = (request) => {
  const allowedOrigin = process.env.WEBSITE_VISIT_ALLOWED_ORIGIN || process.env.APP_ORIGIN || '';
  if (!allowedOrigin) return true;

  const origin = request.headers.origin || '';
  return origin === allowedOrigin;
};

const parseBody = (request) => {
  if (request.body !== undefined && request.body !== null) {
    if (typeof request.body === 'object' && !Buffer.isBuffer(request.body)) {
      if (Array.isArray(request.body)) {
        return Promise.reject(new Error('JSON body must be an object'));
      }

      const bodySize = Buffer.byteLength(JSON.stringify(request.body), 'utf8');
      if (bodySize > 32 * 1024) {
        return Promise.reject(new Error('Payload too large'));
      }
      return Promise.resolve(request.body);
    }

    const bodyText = Buffer.isBuffer(request.body)
      ? request.body.toString('utf8')
      : request.body instanceof Uint8Array
        ? Buffer.from(request.body).toString('utf8')
        : String(request.body);
    if (Buffer.byteLength(bodyText, 'utf8') > 32 * 1024) {
      return Promise.reject(new Error('Payload too large'));
    }

    try {
      const parsed = bodyText ? JSON.parse(bodyText) : {};
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return Promise.reject(new Error('JSON body must be an object'));
      }
      return Promise.resolve(parsed);
    } catch (_error) {
      return Promise.reject(new Error('Invalid JSON body'));
    }
  }

  return new Promise((resolve, reject) => {
    let data = '';
    let rejected = false;

    request.on('data', (chunk) => {
      if (rejected) return;
      data += chunk;
      if (Buffer.byteLength(data, 'utf8') > 32 * 1024) {
        rejected = true;
        reject(new Error('Payload too large'));
      }
    });

    request.on('end', () => {
      if (rejected) return;
      if (!data) {
        resolve({});
        return;
      }

      try {
        const parsed = JSON.parse(data);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('JSON body must be an object'));
          return;
        }
        resolve(parsed);
      } catch (_error) {
        reject(new Error('Invalid JSON body'));
      }
    });

    request.on('error', reject);
  });
};

const decodeBinaryJson = (value) => {
  if (typeof value !== 'string' || !/^[01]+$/.test(value) || value.length % 8 !== 0) {
    throw new Error('Invalid binary payload.');
  }

  const bytes = Buffer.alloc(value.length / 8);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 8, index * 8 + 8), 2);
  }

  const decoded = JSON.parse(bytes.toString('utf8'));
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
    throw new Error('Decoded payload must be an object.');
  }
  return decoded.payload && typeof decoded.payload === 'object'
    ? decoded.payload
    : decoded;
};

const normalizePayload = (body) => {
  if (body?.encrypted === true && body.encryption === 'binary-json-v1') {
    return decodeBinaryJson(body.payloadBinary);
  }

  // Accept the envelope emitted by the legacy notification service.
  if (body?.event && body.payload && typeof body.payload === 'object') {
    return body.payload;
  }

  return body;
};

const buildTelegramMessage = (payload, request) => {
  const screen = payload.screen || {};
  const connection = payload.connection || {};
  const ip = getClientIp(request);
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
    `🔐 <b>IP:</b> ${escapeHtml(trimValue(ip))}`,
    '',
    '👤 User opened the donation website.',
  ];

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
    signal: typeof AbortSignal?.timeout === 'function'
      ? AbortSignal.timeout(8000)
      : undefined,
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

  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    response.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  if (!isAllowedOrigin(request)) {
    response.status(403).json({ ok: false, error: 'Origin not allowed.' });
    return;
  }

  let payload;
  try {
    payload = await parseBody(request);
  } catch (error) {
    response.status(400).json({ ok: false, error: error.message || 'Bad request.' });
    return;
  }

  try {
    payload = normalizePayload(payload);
  } catch (error) {
    response.status(400).json({ ok: false, error: error.message || 'Invalid payload.' });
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
  } catch (error) {
    console.error('website visit notification error:', error);
    response.status(502).json({ ok: false, error: 'Notification service unavailable.' });
  }
};
