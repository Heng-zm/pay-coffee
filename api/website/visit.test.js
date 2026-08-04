const handler = require('./visit');

const createResponse = () => {
  const response = {
    body: null,
    statusCode: null,
    setHeader: jest.fn(),
    status: jest.fn((statusCode) => {
      response.statusCode = statusCode;
      return response;
    }),
    json: jest.fn((body) => {
      response.body = body;
      return response;
    }),
  };
  return response;
};

const createRequest = (body) => ({
  method: 'POST',
  body,
  headers: {},
  socket: {},
});

describe('website visit API', () => {
  const originalFetch = global.fetch;
  const originalToken = process.env.TELEGRAM_BOT_TOKEN;
  const originalChatId = process.env.TELEGRAM_CHAT_ID;

  beforeEach(() => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
  });

  afterAll(() => {
    global.fetch = originalFetch;
    if (originalToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = originalToken;
    if (originalChatId === undefined) delete process.env.TELEGRAM_CHAT_ID;
    else process.env.TELEGRAM_CHAT_ID = originalChatId;
  });

  test('accepts a platform-parsed JSON object', async () => {
    const response = createResponse();

    await handler(createRequest({ event: 'website_visit' }), response);

    expect(response.statusCode).toBe(500);
    expect(response.body.error).toMatch(/environment variables are missing/i);
  });

  test('rejects a non-object JSON body', async () => {
    const response = createResponse();

    await handler(createRequest([]), response);

    expect(response.statusCode).toBe(400);
    expect(response.body.error).toMatch(/must be an object/i);
  });

  test('reports upstream failures as a gateway error', async () => {
    process.env.TELEGRAM_BOT_TOKEN = 'token';
    process.env.TELEGRAM_CHAT_ID = 'chat';
    global.fetch = jest.fn().mockRejectedValue(new Error('network unavailable'));
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = createResponse();

    await handler(createRequest({ event: 'website_visit' }), response);

    expect(response.statusCode).toBe(502);
    expect(response.body.error).toBe('Notification service unavailable.');
    consoleSpy.mockRestore();
  });
});
