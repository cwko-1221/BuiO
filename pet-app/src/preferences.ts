type PreferenceStorage = 'localStorage' | 'sessionStorage';

export function readPreference(key: string, storage: PreferenceStorage = 'localStorage'): string | null {
  try { return window[storage].getItem(key); } catch { return null; }
}

export function writePreference(key: string, value: string | null, storage: PreferenceStorage = 'localStorage'): void {
  try {
    if (value === null) window[storage].removeItem(key);
    else window[storage].setItem(key, value);
  } catch { /* Optional preferences still work for the current page. */ }
}
