export type ColorSchemePreference = 'system' | 'light' | 'dark';

const COLOR_SCHEME_STORAGE_KEY = 'subq-color-scheme';

function safeStorageGet(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeStorageSet(storage: Storage | undefined, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode security errors
  }
}

function safeStorageRemove(storage: Storage | undefined, key: string): void {
  try {
    storage?.removeItem(key);
  } catch {
    // Ignore storage security errors
  }
}

export function getColorSchemeOverride(): ColorSchemePreference {
  if (typeof window === 'undefined') return 'system';
  const stored = safeStorageGet(window.localStorage, COLOR_SCHEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') {
    return stored;
  }
  return 'system';
}

export function applyColorScheme(scheme: ColorSchemePreference): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  if (scheme === 'light' || scheme === 'dark') {
    safeStorageSet(window.localStorage, COLOR_SCHEME_STORAGE_KEY, scheme);
  } else {
    safeStorageRemove(window.localStorage, COLOR_SCHEME_STORAGE_KEY);
  }

  const metaContent = scheme === 'system' ? 'light dark' : scheme;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'color-scheme';
    document.head?.appendChild(meta);
  }
  meta.content = metaContent;
}

export function subscribeStorageChanges(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handler = (event: StorageEvent) => {
    if (event.key === null || event.key === COLOR_SCHEME_STORAGE_KEY) {
      const nextScheme = getColorSchemeOverride();
      const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
      if (meta) {
        meta.content = nextScheme === 'system' ? 'light dark' : nextScheme;
      }
      onUpdate();
    }
  };

  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener('storage', handler);
  };
}
