# PAY COFFEE frontend

React frontend for the PAY COFFEE donation page.

## Telegram link thumbnail

Telegram reads static Open Graph tags from `public/index.html`; it does not wait for React to render. This project includes:

- `public/telegram-preview.png` — 1200×630 preview containing the QR code.
- Absolute HTTPS `og:image` and `og:image:secure_url` tags.
- Matching Twitter/X preview tags.
- A version query (`?v=20260727`) to make preview updates easier to invalidate.

Deploy both `public/index.html` and `public/telegram-preview.png` together. After deployment, verify these URLs open publicly:

- `https://pay-coffee-topaz.vercel.app/`
- `https://pay-coffee-topaz.vercel.app/telegram-preview.png?v=20260727`

When changing the preview later, update both the image and the version in `public/index.html`, for example `?v=20260728`.

## Install and test

```bash
npm install
npm test -- --watchAll=false
npm run build
```

## Vercel environment

Set `REACT_APP_BACKEND_URL` to the public HTTPS backend URL. Other supported variables are listed in `.env.example`.

Do not place Telegram tokens, Supabase secrets, private encryption keys, administrator keys, or hashing salts in any `REACT_APP_*` variable. React embeds those values into public browser JavaScript.

## Main reliability improvements

- React Strict Mode no longer cancels the website-open notification.
- Production can use same-origin API paths instead of silently targeting localhost.
- Cached RSA public keys expire and refresh once after a decryption rejection.
- Supporter cache entries expire, while stale data remains available as a network fallback.
- New supporter refreshes abort older requests and reject out-of-order responses.
- QR images use `object-fit: contain` to avoid cropping the scan boundary.
- Avatar requests send no page referrer and image failures use React state.
- Payment clicks have a synchronous duplicate-click guard.
- Money animation uses fewer deterministic elements and supports older media-query listeners.
- Timer updates once per second and does not announce every tick to screen readers.

## Browserslist database maintenance

The `caniuse-lite is outdated` message is a warning and does not fail the build. Periodically update the local browser-support database from the complete project directory:

```bash
npx update-browserslist-db@latest
```

Commit the resulting lockfile changes. The build failure fixed in this revision was the ESLint `globalThis is not defined` error in `src/services/backendService.js`.

