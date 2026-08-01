import { useEffect, useState } from 'react';

const DARK_MODE_QUERY = '(prefers-color-scheme: dark)';

const getSystemTheme = () => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }

  return window.matchMedia(DARK_MODE_QUERY).matches ? 'dark' : 'light';
};

const getSystemMediaQuery = () => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return null;
  }

  return window.matchMedia(DARK_MODE_QUERY);
};

const getAnimationTheme = (resolvedTheme) => (
  resolvedTheme === 'dark' ? 'snow' : 'money'
);

const applyAppearance = (resolvedTheme) => {
  const animationTheme = getAnimationTheme(resolvedTheme);
  const root = document.documentElement;

  root.dataset.theme = resolvedTheme;
  root.dataset.themePreference = 'system';
  root.dataset.animationTheme = animationTheme;
  root.style.colorScheme = resolvedTheme;

  const themeColor = document.querySelector('meta[name="theme-color"]');
  themeColor?.setAttribute(
    'content',
    resolvedTheme === 'dark' ? '#090d14' : '#e10a17',
  );

  return animationTheme;
};

const useAppearance = () => {
  const [resolvedTheme, setResolvedTheme] = useState(getSystemTheme);
  const [animationTheme, setAnimationTheme] = useState(() => (
    getAnimationTheme(getSystemTheme())
  ));

  useEffect(() => {
    const mediaQuery = getSystemMediaQuery();

    const updateFromSystem = () => {
      const nextTheme = mediaQuery?.matches ? 'dark' : 'light';
      const nextAnimation = applyAppearance(nextTheme);
      setResolvedTheme(nextTheme);
      setAnimationTheme(nextAnimation);
    };

    updateFromSystem();

    if (mediaQuery?.addEventListener) {
      mediaQuery.addEventListener('change', updateFromSystem);
    } else {
      mediaQuery?.addListener?.(updateFromSystem);
    }

    // Remove preferences used by earlier versions. Appearance now always
    // follows the operating-system setting.
    try {
      window.localStorage.removeItem('ozo-theme');
      window.localStorage.removeItem('ozo-animation-theme');
    } catch (_error) {
      // Storage can be unavailable in private or restricted browsing modes.
    }

    return () => {
      if (mediaQuery?.removeEventListener) {
        mediaQuery.removeEventListener('change', updateFromSystem);
      } else {
        mediaQuery?.removeListener?.(updateFromSystem);
      }
    };
  }, []);

  return {
    theme: 'system',
    resolvedTheme,
    animationTheme,
  };
};

export default useAppearance;
