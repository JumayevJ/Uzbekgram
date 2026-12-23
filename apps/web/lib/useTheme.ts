'use client';

import { useEffect, useState } from 'react';

export function useTheme() {
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
    setReady(true);
  }, []);
  function changeTheme(value: 'dark' | 'light') {
    setTheme(value);
    document.documentElement.dataset.theme = value;
    try { localStorage.setItem('uzbekgram-theme', value); } catch { /* Storage can be unavailable in private contexts. */ }
  }
  return { theme, setTheme: changeTheme, ready };
}
