const crypto = require('crypto');
const visitHandler = require('./visit');
const publicKeyHandler = require('./public-key');

const ALGORITHM = 'rsa-oaep-aes-gcm-v1';
const AAD_TEXT = 'ozo-visit-v1';

const createResponse = () => {
  const response = {
    headers: {},
    statusCode: null,
    body: null,
    setHeader: jest.fn((name, value) => {
      response.headers[name] = value;
    }),
    status: jest.fn((statusCode) => {
      response.statusCode = statusCode;
      return response;
    }),
    json: jest.fn((body) => {
      response.body = body;
      return response;
    }),
    end: jest.fn(() => response),
  };
  return response;
};

const encryptPayload = (payload, publicKeyPem) => {
  const aesKey = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);

  cipher.setAAD(Buffer.from(AAD_TEXT, 'utf8'));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  const encryptedKey = crypto.publicEncrypt({
    key: publicKeyPem,
    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha256',
  }, aesKey);

  return {
    encryption: ALGORITHM,
    encryptedKey: encryptedKey.toString('base64'),
    iv: iv.toString('base64'),
    ciphertext: Buffer.concat([ciphertext, authTag]).toString('base64'),
  };
};

describe('visit encryption', () => {
  const originalFetch = global.fetch;
  let keyPair;

  beforeAll(() => {
    keyPair = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
  });

  beforeEach(() => {
    process.env.WEBSITE_VISIT_PRIVATE_KEY = keyPair.privateKey;
    delete process.env.WEBSITE_VISIT_PUBLIC_KEY;
    process.env.TELEGRAM_BOT_TOKEN = 'test-token';
    process.env.TELEGRAM_CHAT_ID = 'test-chat';
  });

  afterEach(() => {
    global.fetch = originalFetch;
    delete process.env.WEBSITE_VISIT_PRIVATE_KEY;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
  });

  afterAll(() => {
    delete process.env.WEBSITE_VISIT_PUBLIC_KEY;
  });

  test('publishes a base64 SPKI key derived from the private key', async () => {
    const response = createResponse();

    await publicKeyHandler({ method: 'GET', headers: {} }, response);

    expect(response.statusCode).toBe(200);
    expect(response.body.algorithm).toBe(ALGORITHM);
    expect(response.body.publicKey).toEqual(expect.any(String));
    expect(() => crypto.createPublicKey({
      key: Buffer.from(response.body.publicKey, 'base64'),
      format: 'der',
      type: 'spki',
    })).not.toThrow();
    expect(response.headers['Cache-Control']).toMatch(/public/);
  });

  test('returns 503 when no encryption key is configured', async () => {
    delete process.env.WEBSITE_VISIT_PRIVATE_KEY;
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = createResponse();

    await publicKeyHandler({ method: 'GET', headers: {} }, response);

    expect(response.statusCode).toBe(503);
    expect(response.body.error).toMatch(/not configured/i);
    consoleSpy.mockRestore();
  });

  test('decrypts the browser envelope before sending Telegram a message', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: jest.fn().mockResolvedValue({ ok: true }),
    });
    const response = createResponse();
    const envelope = encryptPayload({
      event: 'website_visit',
      url: 'https://example.com/coffee?utm_source=telegram',
      referrer: 'https://example.com/article',
      device: 'iPhone',
      browser: 'Safari',
      platform: 'iOS',
      language: 'en',
      timezone: 'Asia/Phnom_Penh',
      screen: { width: 390, height: 844, viewportWidth: 390, viewportHeight: 700 },
      connection: { effectiveType: '4g' },
      utm: { source: 'telegram' },
    }, keyPair.publicKey);

    await visitHandler({
      method: 'POST',
      body: envelope,
      headers: {},
      socket: {},
    }, response);

    expect(response.statusCode).toBe(200);
    expect(global.fetch).toHaveBeenCalledTimes(1);

    const [, options] = global.fetch.mock.calls[0];
    expect(options.body).toContain('https://example.com/coffee?utm_source=telegram');
    expect(options.body).toContain('iPhone');
    expect(options.body).toContain('telegram');
  });

  test('rejects a tampered encrypted envelope', async () => {
    const response = createResponse();
    const envelope = encryptPayload({ event: 'website_visit' }, keyPair.publicKey);
    const tampered = Buffer.from(envelope.ciphertext, 'base64');
    tampered[tampered.length - 1] ^= 0xff;

    await visitHandler({
      method: 'POST',
      body: { ...envelope, ciphertext: tampered.toString('base64') },
      headers: {},
      socket: {},
    }, response);

    expect(response.statusCode).toBe(400);
    expect(response.body.ok).toBe(false);
  });
});
