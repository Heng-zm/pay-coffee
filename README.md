# PAY COFFEE — local font and deferred sections update

This update makes two performance changes:

1. It uses the open-source **Inter Variable** family as a Google Sans-compatible local font. The font is installed from Fontsource and bundled into the React production build, so the browser makes no request to Google Fonts or another font CDN.
2. It code-splits the supporter list and footer with `React.lazy`. Their JavaScript is requested only after the payment area intersects the viewport, then scheduled during an idle browser period when supported.

## Install the local font dependency

Run this once from the existing React project root:

```bash
npm install @fontsource-variable/inter@^5.2.8
```

This updates `package.json` and the project lockfile. Commit both changes.

The update ZIP intentionally contains no font binaries. Fontsource installs the licensed font package through npm and the React build emits the needed local font assets.

## Replace files

Copy these paths into the existing React project:

- `src/App.js`
- `src/App.test.js`
- `src/index.js`
- `src/index.css`
- `src/style.css`
- `src/components/*`
- `src/config/config.js`
- `src/services/*`
- `src/reportWebVitals.js`
- `src/setupTests.js`
- `public/index.html`
- `public/manifest.json`
- `public/telegram-preview.png`

`font-dependency.json` is a merge reference, not a replacement for your current `package.json`.

## Font behavior

The CSS stack prefers an installed/licensed `Google Sans`, then uses the bundled `Inter Variable` font. Khmer glyphs that are not present in those fonts fall back to the device's Khmer-capable system sans-serif font. No Noto Sans Khmer or external font stylesheet is used.

## Lazy-load behavior

- Header and payment area remain in the initial JavaScript path.
- `DonationsList` and `Footer` are dynamic chunks.
- An `IntersectionObserver` watches the payment area.
- Once visible, the chunks are requested with an idle callback when available.
- Lightweight placeholders prevent layout collapse while chunks load.
- Browsers without `IntersectionObserver` load the sections immediately after the initial render.

## Validation commands

```bash
npm test -- --watchAll=false
npm run build
```
