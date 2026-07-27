# PAY COFFEE — build-safe local font and deferred sections update

This version removes the unresolved `@fontsource-variable/inter/wght.css` import that caused the Vercel production build to fail.

## Font behavior

No font npm package or external Google Fonts request is required.

The application uses this build-safe stack:

```css
font-family: 'Google Sans', 'Google Sans Text', Arial, system-ui, sans-serif;
```

- Google Sans is used when it is already installed or supplied by the deployment environment.
- Arial/system UI is the fallback when Google Sans is unavailable.
- No proprietary Google Sans font file is redistributed by this update.
- No `@fontsource-variable/inter` dependency is needed.

Remove this dependency from `package.json` if it was added only for the previous update:

```bash
npm uninstall @fontsource-variable/inter
```

## Build

```bash
npm install
npm run build
```

The Node `fs.F_OK` deprecation and old Browserslist database messages are warnings; they do not fail compilation. The missing font module was the actual build blocker.

## Deferred sections

The supporter list and footer remain code-split with `React.lazy` and load after the payment area becomes visible.
