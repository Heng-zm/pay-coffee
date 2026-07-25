# React frontend

This frontend contains only the payment page. The supporter list and the visible backend connection controls are removed.

Create `.env.local`:

```env
REACT_APP_BACKEND_URL=http://localhost:8000
REACT_APP_WEBSITE_VISIT_NOTIFY_ENABLED=true
REACT_APP_WEBSITE_VISIT_ENDPOINT=/api/website/visit
REACT_APP_VISIT_PUBLIC_KEY_ENDPOINT=/api/website/public-key
REACT_APP_DEBUG=false
```

Visit telemetry is encrypted in the browser with RSA-OAEP + AES-256-GCM before POSTing to FastAPI. No private key or Telegram token belongs in this frontend.
