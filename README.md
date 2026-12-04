# PAY COFFEE

A small React donation page for **OZO. DESIGNER**. Visitors scan a KHQR code or
open ABA, ACLEDA, or Wing directly, and recent supporters are shown below the
payment panel.

## Stack

- React 18 + Create React App (`react-scripts` 5)
- Static hosting on Vercel with serverless functions in `api/`
- Cloudflare Worker in `workers/supporters` for the public supporters API
- Supabase (optional) for the supporters list
- Telegram bot (optional) for encrypted visit notifications
- No external font request; the UI uses a local `Google Sans` → `Arial` stack

## Scripts

```bash
npm install
npm run dev          # local development server
npm run build        # production build
npm run test:src     # React tests
npm run test:api     # API route tests (Node environment)
npm run test:all     # both suites
npm run lint         # ESLint for src and api
npm run worker:dev   # run the Cloudflare Worker locally (wrangler)
npm run worker:test  # worker unit tests
npm run worker:deploy
```

## Environment variables

Copy `.env.example` and fill in only what you need. Public variables must start
with `REACT_APP_`; secrets belong only in the hosting provider's environment.

### Frontend

| Variable | Purpose |
| --- | --- |
| `REACT_APP_BACKEND_URL` | Visit API origin. Leave blank for same-origin `/api`. Do not point this at the old Render backend. |
| `REACT_APP_SUPPORTERS_ENDPOINT` | Cloudflare Worker URL ending in `/api/supporters`. Leave blank to use the same-origin Vercel fallback. |
| `REACT_APP_ABA_PAYMENT_URL` | ABA payment link |
| `REACT_APP_ACLEDA_PAYMENT_URL` | ACLEDA payment link (may include `payment_data`) |
| `REACT_APP_WING_PAYMENT_URL` | Wing payment link |
| `REACT_APP_SHOW_SUPPORTERS` | Show the supporters section |
| `REACT_APP_WEBSITE_VISIT_NOTIFY_ENABLED` | Enable visit notifications |
| `REACT_APP_DEBUG` | Log service errors in the browser console |

### Server / Vercel (visit notifications)

| Variable | Purpose |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | Bot token used by `api/website/visit` |
| `TELEGRAM_CHAT_ID` | Chat that receives visit alerts |
| `WEBSITE_VISIT_PRIVATE_KEY` | RSA private key for decrypting visit payloads |
| `WEBSITE_VISIT_PUBLIC_KEY` | Optional; derived from the private key when omitted |
| `WEBSITE_VISIT_ALLOWED_ORIGIN` | Origin allowed to POST visit events |
| `SUPABASE_URL` | Only needed if you keep the same-origin Vercel fallback |
| `SUPABASE_ANON_KEY` or `SUPABASE_SERVICE_ROLE_KEY` | Only needed for the fallback |
| `SUPABASE_SUPPORTERS_TABLE` | Table name, defaults to `supporters` |

## Supporters API (Cloudflare Worker)

The public supporters list is served by `workers/supporters`. It replaces the
old Render backend; the frontend calls it through
`REACT_APP_SUPPORTERS_ENDPOINT`.

Deploy it once:

```bash
cd workers/supporters
npm install
npx wrangler login
npx wrangler secret put SUPABASE_PUBLISHABLE_KEY
npm run deploy
```

`SUPABASE_URL` and the table name are already set in `wrangler.toml`. The
publishable key maps to Supabase's `anon` role, so that role needs read access
to the table. Run this once in the Supabase SQL editor:

```sql
grant select on public.donations to anon;

-- Required when row level security is enabled on the table:
create policy "Public read donations"
on public.donations
for select
to anon
using (true);
```

If you would rather not expose the table to `anon`, skip the grant and set
`SUPABASE_SERVICE_ROLE_KEY` as a worker secret instead (it bypasses RLS).

Wrangler prints a URL like
`https://pay-coffee-supporters.<your-subdomain>.workers.dev`. Then:

1. Set `REACT_APP_SUPPORTERS_ENDPOINT` in Vercel to
   `https://pay-coffee-supporters.<your-subdomain>.workers.dev/api/supporters`.
2. Make sure `REACT_APP_BACKEND_URL` is **empty** (or points only at a visit
   backend) — the supporters endpoint no longer reads it, so a leftover Render
   URL is ignored.
3. Redeploy the site so the new environment variable is baked in.

Worker variables (`wrangler.toml` `[vars]` or `wrangler secret put`):

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL (set in `wrangler.toml`) |
| `SUPABASE_PUBLISHABLE_KEY` | Public read key (`sb_publishable_...`) |
| `SUPABASE_ANON_KEY` | Legacy alias for the publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional; bypasses RLS without a public grant |
| `SUPABASE_SUPPORTERS_TABLE` | Table name, defaults to `donations` |
| `ALLOWED_ORIGIN` | Comma-separated origins, or `*` |

Test it with:

```bash
curl "https://pay-coffee-supporters.<your-subdomain>.workers.dev/api/supporters?limit=3"
```

The worker unit tests run with `npm run worker:test` (Node's test runner, no
wrangler install required).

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
- `robots.txt` disallows `/api/`; sensitive API responses use `no-store`, while
  the public supporters list is cached at the edge for 30 seconds.

## Deployment

`vercel.json` adds long-lived caching for hashed build assets, security headers
(including a CSP), and a `no-store` policy for `/api/*`. The app is designed to
work at the domain root (`/`).
