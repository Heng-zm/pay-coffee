const DARK_MODE_QUERY = '(prefers-color-scheme: dark)';

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const systemDark = typeof window.matchMedia === 'function'
    && window.matchMedia(DARK_MODE_QUERY).matches;
  const resolvedTheme = systemDark ? 'dark' : 'light';
  const animationTheme = systemDark ? 'snow' : 'money';

  document.documentElement.dataset.theme = resolvedTheme;
  document.documentElement.dataset.themePreference = 'system';
  document.documentElement.dataset.animationTheme = animationTheme;
  document.documentElement.style.colorScheme = resolvedTheme;
}
