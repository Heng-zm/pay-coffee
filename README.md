# React Frontend

This frontend is separated from the Python FastAPI backend. All React components are included in `src/components/` and the supporter list reads data from the backend API.

## Browser configuration

Create `.env.local`:

```env
REACT_APP_BACKEND_URL=http://localhost:8000
REACT_APP_WEBSITE_VISIT_NOTIFY_ENABLED=true
REACT_APP_WEBSITE_VISIT_ENDPOINT=/api/website/visit
REACT_APP_SUPPORTERS_ENDPOINT=/api/supporters
REACT_APP_SUPPORTERS_REFRESH_MS=60000
REACT_APP_MAX_SUPPORTERS=100
REACT_APP_DEBUG=false
```

The browser may know only the public backend address. Never put Supabase keys, Telegram tokens, the supporter admin key, or the visit hash salt in a `REACT_APP_*` variable because Create React App embeds those values into the browser bundle.

## Components

```text
src/components/
├── DonationsList.js
├── ErrorBoundary.js
├── Footer.js
├── Header.js
├── MainContent.js
├── MoneyRain.js
├── PaymentButtons.js
├── QRCode.js
└── Timer.js
```

`Timer.js` is optional and is intentionally not rendered by `App.js`.

## Public assets

Copy the original images into `public/`, including `qr.PNG`, bank icons, contact icons, `money.png`, and other configured assets.
