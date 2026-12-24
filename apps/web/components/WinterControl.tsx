'use client';

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Snowflake } from 'lucide-react';

const STORAGE_KEY = 'uzbekgram-winter-snow';
const WinterContext = createContext<{ enabled: boolean; toggle: () => void } | null>(null);

export function WinterProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const sync = () => {
      try { setEnabled(localStorage.getItem(STORAGE_KEY) === 'on'); } catch { /* storage can be disabled */ }
    };
    sync();
    const onStorage = (event: StorageEvent) => { if (event.key === STORAGE_KEY || event.key === null) sync(); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    try { localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off'); } catch { /* visual toggle still works */ }
  };

  return <WinterContext.Provider value={{ enabled, toggle }}>
    {children}
    {enabled && <div className="snow-layer" aria-hidden="true">
      {Array.from({ length: 36 }, (_, index) => <i key={index} style={{
        left: `${(index * 37) % 100}%`,
        '--fall-delay': `${-((index * 19) % 13)}s`,
        '--fall-duration': `${9 + ((index * 11) % 10)}s`,
        '--flake-scale': 0.55 + ((index % 4) * 0.16),
        opacity: 0.42 + ((index % 5) * 0.1),
      } as CSSProperties} />)}
      <svg className="snow-bank" viewBox="0 0 1200 48" preserveAspectRatio="none">
        <path d="M0 19 Q35 10 75 20 T155 19 Q200 9 250 19 T345 21 Q400 13 445 22 T540 20 Q600 8 650 19 T750 21 Q810 10 865 19 T970 22 Q1030 12 1080 20 T1200 16 V48 H0Z" fill="#d6eaf5" />
        <path d="M0 25 Q45 15 90 25 T180 24 Q225 16 275 25 T365 25 Q420 17 465 26 T560 25 Q610 15 665 24 T770 26 Q820 17 875 25 T980 27 Q1030 17 1090 24 T1200 22 V48 H0Z" fill="#f8fdff" />
      </svg>
    </div>}
  </WinterContext.Provider>;
}

export default function WinterControl({ className = '' }: { className?: string }) {
  const winter = useContext(WinterContext);
  if (!winter) return null;
  return <button type="button" className={`winter-toggle ${className}`} onClick={winter.toggle}
    aria-label={winter.enabled ? 'Qor yog‘ishini o‘chirish' : 'Qor yog‘ishini yoqish'}
    aria-pressed={winter.enabled} title={winter.enabled ? 'Qorni o‘chirish' : 'Qorni yoqish'}>
    <Snowflake size={19} aria-hidden="true" />
  </button>;
}
