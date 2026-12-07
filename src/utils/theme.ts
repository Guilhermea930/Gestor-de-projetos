import { useCallback, useEffect, useState } from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'mainproject-theme';

export function parseThemePreference(raw: unknown): ThemePreference {
  if (raw === 'light' || raw === 'dark' || raw === 'system') {
    return raw;
  }
  return 'system';
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean
): ResolvedTheme {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';
  return systemPrefersDark ? 'dark' : 'light';
}

export function readStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function applyResolvedThemeToDocument(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (resolved === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.dataset.theme = resolved;
}

export function setThemePreferenceGlobally(next: ThemePreference): ResolvedTheme {
  const safe = parseThemePreference(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, safe);
    } catch {
      // ignore storage restrictions
    }
  }
  const resolved = resolveTheme(safe, getSystemPrefersDark());
  applyResolvedThemeToDocument(resolved);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mainproject-theme-change', { detail: safe }));
  }
  return resolved;
}

export function useThemePreference() {
  const [preference, setPreferenceState] = useState<ThemePreference>(() =>
    readStoredThemePreference()
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    getSystemPrefersDark()
  );

  const resolvedTheme = resolveTheme(preference, systemPrefersDark);

  useEffect(() => {
    applyResolvedThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    const handleMediaChange = (ev: MediaQueryListEvent) => {
      setSystemPrefersDark(ev.matches);
    };

    const handleCustomEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<ThemePreference>).detail;
      setPreferenceState(parseThemePreference(detail));
    };

    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === THEME_STORAGE_KEY) {
        setPreferenceState(parseThemePreference(ev.newValue));
      }
    };

    mediaQuery?.addEventListener?.('change', handleMediaChange);
    window.addEventListener('mainproject-theme-change', handleCustomEvent);
    window.addEventListener('storage', handleStorage);

    return () => {
      mediaQuery?.removeEventListener?.('change', handleMediaChange);
      window.removeEventListener('mainproject-theme-change', handleCustomEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(parseThemePreference(next));
    setThemePreferenceGlobally(next);
  }, []);

  return {
    preference,
    resolvedTheme,
    isDark: resolvedTheme === 'dark',
    setPreference,
  };
}
