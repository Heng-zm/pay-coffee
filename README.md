# PAY COFFEE — Google Sans and KHR symbol update

Replace these files in the existing React project:

- `public/index.html`
- `src/style.css`
- `src/components/DonationsList.js`

## What changed

- KHR supporter amounts now use the Cambodian riel symbol.
- Example: `៛ 10,000` instead of `KHR 10,000`.
- KHR values display with comma grouping and no decimal places.
- Removed the Noto Sans Khmer Google Fonts request.
- Removed all `Noto Sans Khmer` font-family references.
- Supporter names now prefer only the existing `Google Sans` font stack.
- Khmer language detection and `lang="km"` remain for accessibility.
- The QR image remains `object-fit: contain` so it is never cropped.

## Build

```bash
npm run build
```

No external Google Fonts stylesheet is added by this update.
