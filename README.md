# PAY COFFEE

A small React donation page for **OZO. DESIGNER**. Visitors scan a KHQR code or
open ABA, ACLEDA, or Wing directly, and recent supporters are shown below the
payment panel.

## Stack

- React 18 + Create React App (`react-scripts` 5)
- Static hosting on Vercel with serverless functions in `api/`
- Supabase (optional) for the supporters list
- Telegram bot (optional) for encrypted visit notifications
- No external font request; the UI uses a local `Google Sans` → `Arial` stack

## Scripts

```bash
npm install
npm run dev        # local development server
npm run build      # production build
npm run test:src   # React tests
npm run test:api   # API route tests (Node environment)
npm run test:all   # both suites
npm run lint       # ESLint for src and api
```

## Environment variables

Copy `.env.example` and fill in only what you need. Public variables must start
with `REACT_APP_`; secrets belong only in the hosting provider's environment.

### Frontend

| Variable | Purpose |
| --- | --- |
| `REACT_APP_BACKEND_URL` | Leave blank for same-origin `/api` (default). Set a full URL only for a separate backend. |
| `REACT_APP_ABA_PAYMENT_URL` | ABA payment link |
| `REACT_APP_ACLEDA_PAYMENT_URL` | ACLEDA payment link (may include `payment_data`) |
| `REACT_APP_WING_PAYMENT_URL` | Wing payment link |
| `REACT_APP_SHOW_SUPPORTERS` | Show the supporters section |
| `REACT_APP_WEBSITE_VISIT_NOTIFY_ENABLED` | Enable visit notifications |
| `REACT_APP_DEBUG` | Log service errors in the browser console |

### Server / Vercel

| Variable | Purpose |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | Bot token used by `api/website/visit` |
| `TELEGRAM_CHAT_ID` | Chat that receives visit alerts |
| `WEBSITE_VISIT_PRIVATE_KEY` | RSA private key for decrypting visit payloads |
| `WEBSITE_VISIT_PUBLIC_KEY` | Optional; derived from the private key when omitted |
| `WEBSITE_VISIT_ALLOWED_ORIGIN` | Origin allowed to POST visit events |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` or `SUPABASE_SERVICE_ROLE_KEY` | Supabase API key |
| `SUPABASE_SUPPORTERS_TABLE` | Table name, defaults to `supporters` |

## Encrypted visit notifications

The browser encrypts each visit payload with RSA-OAEP + AES-256-GCM before it
leaves the page. The server decrypts it with the matching private key, then
forwards a formatted message to Telegram. The public key is served by
`GET /api/website/public-key`.

Generate a key pair once:

```bash
node -e "const {generateKeyPairSync}=require('crypto');const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'pem'},privateKeyEncoding:{type:'pkcs8',format:'pem'}});console.log(privateKey);console.log(publicKey)"
```

Set `WEBSITE_VISIT_PRIVATE_KEY` to the private key on the server. PEM or
base64-encoded values are both accepted. If the key is not configured, the
public-key route returns `503` and visit notifications are skipped safely.

## Privacy

- Only allow-listed `utm_*` campaign parameters are sent; other query values and
  fragments are stripped.
- The session id is hashed; the raw value never leaves the browser.
- No Telegram or Supabase secret is present in the frontend bundle.
- `robots.txt` disallows `/api/`, and API responses use `no-store`.

## Deployment

`vercel.json` adds long-lived caching for hashed build assets, security headers
(including a CSP), and a `no-store` policy for `/api/*`. The app is designed to
work at the domain root (`/`).
