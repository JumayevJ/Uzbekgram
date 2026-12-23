'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { Snowflake } from 'lucide-react';

const STORAGE_KEY = 'uzbekgram-winter-snow';

export default function WinterControl({ className = '' }: { className?: string }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    try { setEnabled(localStorage.getItem(STORAGE_KEY) === 'on'); } catch { /* storage can be disabled */ }
  }, []);
  const toggle = () => setEnabled(value => {
    const next = !value;
    try { localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off'); } catch { /* visual toggle still works */ }
    return next;
  });

  return <>
    <button type="button" className={`winter-toggle ${className}`} onClick={toggle} aria-label={enabled ? 'Qor yog‘ishini o‘chirish' : 'Qor yog‘ishini yoqish'} aria-pressed={enabled} title={enabled ? 'Qorni o‘chirish' : 'Qorni yoqish'}>
      <Snowflake size={19} aria-hidden="true" />
    </button>
    {enabled && <div className="snow-layer" aria-hidden="true">{Array.from({ length: 30 }, (_, index) => <i key={index} style={{
      left: `${(index * 37) % 100}%`,
      animationDelay: `${-((index * 19) % 13)}s`,
      animationDuration: `${9 + ((index * 11) % 10)}s`,
      opacity: 0.42 + ((index % 5) * 0.1),
      transform: `scale(${0.55 + ((index % 4) * 0.16)})`,
    } as CSSProperties} />)}</div>}
  </>;
}
